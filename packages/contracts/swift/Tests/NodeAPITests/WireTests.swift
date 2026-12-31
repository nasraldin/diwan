import NodeAPI
import SwiftProtobuf
import XCTest

/// Check the fields clients depend on across both Connect encodings.
final class WireTests: XCTestCase {
    private func decode<M: Message & Equatable>(_ type: M.Type, _ json: String) throws -> M {
        let value = try M(jsonString: json)
        let wire = try value.serializedBytes() as [UInt8]
        let decoded = try M(serializedBytes: wire)
        XCTAssertEqual(decoded, value)
        return decoded
    }

    func testApprovalDistinguishesAbsentAndExplicitFields() throws {
        let approval = try decode(App_Domain_V1_Approval.self, """
            {
              "id":"00000000-0000-4000-8000-000000000030",
              "workItemId":null,"runId":"00000000-0000-4000-8000-000000000020",
              "action":"git.merge","risk":"medium","state":"pending","decidedBy":null,
              "context":{"branch":"main","paths":["src/refunds.ts"],"costUsd":null,
                         "diffStats":{"files":2,"additions":40,"deletions":3}},
              "expiresAt":"2026-11-07T19:13:00.000Z"
            }
            """)
        XCTAssertEqual(approval.action, "git.merge")
        XCTAssertEqual(approval.runID, "00000000-0000-4000-8000-000000000020")
        XCTAssertFalse(approval.hasWorkItemID)
        XCTAssertFalse(approval.hasLockedAt)
        XCTAssertFalse(approval.hasDecidedBy)
        XCTAssertEqual(approval.context.diffStats.additions, 40)
        XCTAssertFalse(approval.context.hasCostUsd)
        XCTAssertEqual(approval.expiresAt, "2026-11-07T19:13:00.000Z")
    }

    func testRunEventsPreserveRateLimitAndTimestampStrings() throws {
        // The schema carries RFC 3339 strings, including the original offset and precision.
        let limited = try decode(App_Domain_V1_RunEventRateLimited.self, """
            {"runId":"00000000-0000-4000-8000-000000000020","seq":7,
             "at":"2026-11-07T07:13:00Z","type":"rate_limited","payload":{"resetAt":null}}
            """)
        XCTAssertEqual(limited.seq, 7)
        XCTAssertEqual(limited.at, "2026-11-07T07:13:00Z")
        XCTAssertFalse(limited.payload.hasResetAt)
        let reset = try decode(App_Domain_V1_RunEventRateLimited.self, """
            {"runId":"00000000-0000-4000-8000-000000000020","seq":8,
             "at":"2026-11-07T07:14:00Z","type":"rate_limited",
             "payload":{"resetAt":"2026-11-07T12:13:00.250+04:00"}}
            """)
        XCTAssertEqual(reset.payload.resetAt, "2026-11-07T12:13:00.250+04:00")
    }

    func testUnpricedUsageIsDifferentFromBothKindsOfZero() throws {
        let unknown = try decode(App_Domain_V1_RunUsageDelta.self, #"{"costUsd":null,"exact":false}"#)
        XCTAssertFalse(unknown.hasCostUsd)
        for exact in [true, false] {
            let priced = try decode(App_Domain_V1_RunUsageDelta.self, """
                {"costUsd":0,"exact":\(exact)}
                """)
            XCTAssertTrue(priced.hasCostUsd)
            XCTAssertEqual(priced.costUsd, 0)
            XCTAssertEqual(priced.exact, exact)
        }
    }

    func testStreamSeparatesRunSequenceFromLogCursor() throws {
        typealias Response = App_Events_V1_StreamEventsResponse
        let first = try decode(Response.self, """
            {"event":{"seq":12,"at":"2026-11-07T07:13:00.000Z","type":"run.event",
              "payload":{"runId":"00000000-0000-4000-8000-000000000020","seq":3,
                         "at":"2026-11-07T07:13:00.000Z","type":"activity",
                         "payload":{"summary":"Writing tests for refund rules"}}}}
            """)
        let second = try decode(Response.self, #"{"caughtUp":{"lastSeq":"12"}}"#)
        let third = try decode(Response.self, #"{"heartbeat":{"lastSeq":"12"}}"#)
        guard case .event(let event) = first.frame,
              case .caughtUp(let marker) = second.frame,
              case .heartbeat(let heartbeat) = third.frame else {
            return XCTFail("Expected an event, a caught-up marker and a heartbeat")
        }
        XCTAssertEqual(event.type, "run.event")
        XCTAssertEqual(event.seq, 12)
        let activity = try App_Domain_V1_RunEventActivity(jsonString: event.payload.jsonString())
        XCTAssertEqual(activity.type, "activity")
        XCTAssertEqual(activity.seq, 3)
        XCTAssertEqual(activity.payload.summary, "Writing tests for refund rules")
        XCTAssertEqual(marker.lastSeq, 12)
        XCTAssertEqual(heartbeat.lastSeq, marker.lastSeq)
    }

    func testEventPageAndTypedRefusals() throws {
        let page = try decode(App_Events_V1_ListEventsResponse.self,
                              #"{"events":[],"lastSeq":"40","hasMore":false}"#)
        XCTAssertEqual(page.lastSeq, 40)
        XCTAssertFalse(page.hasMore_p)
        let request = try decode(App_Events_V1_ListEventsRequest.self, #"{"after":"40","limit":100}"#)
        XCTAssertEqual(request.after, page.lastSeq)
        XCTAssertEqual(request.limit, 100)
        let invalid = try decode(App_Domain_V1_ApiError.self, """
            {"code":"bad_request","issues":[{"path":["query","limit"],"message":"validation.issue.too_big"}]}
            """)
        XCTAssertEqual(invalid.code, "bad_request")
        XCTAssertEqual(invalid.issues.first?.path, ["query", "limit"])
        XCTAssertEqual(invalid.issues.first?.message, "validation.issue.too_big")
        XCTAssertFalse(invalid.hasRetryAfterSeconds)
        let locked = try decode(App_Domain_V1_ApiError.self,
                                #"{"code":"too_many_attempts","retryAfterSeconds":300}"#)
        XCTAssertEqual(locked.code, "too_many_attempts")
        XCTAssertEqual(locked.retryAfterSeconds, 300)
    }

    func testOwnerAndSessionRetainAuthenticationState() throws {
        let owner = try decode(App_Domain_V1_Owner.self, """
            {"id":"00000000-0000-4000-8000-000000000001","twoStepEnabled":true,
             "timezone":"Asia/Dubai","workingHours":{"days":[1,2,3,4,5],"start":"09:00","end":"18:00"},
             "passkeys":[{"deviceType":"multiDevice","backedUp":true,"lastUsedAt":null,
                          "transports":["internal","hybrid"]}]}
            """)
        XCTAssertTrue(owner.twoStepEnabled)
        XCTAssertEqual(owner.workingHours.days, [1, 2, 3, 4, 5])
        let key = try XCTUnwrap(owner.passkeys.first)
        XCTAssertEqual(key.deviceType, "multiDevice")
        XCTAssertTrue(key.backedUp)
        XCTAssertFalse(key.hasLastUsedAt)
        let session = try decode(App_Domain_V1_Session.self, """
            {"idleLockMinutes":30,"authenticatedAt":"2026-11-07T07:13:00.000Z",
             "lastActiveAt":"2026-11-07T07:14:00.000Z","expiresAt":"2026-12-07T07:13:00.000Z"}
            """)
        XCTAssertEqual(session.idleLockMinutes, 30)
        XCTAssertEqual(session.authenticatedAt, "2026-11-07T07:13:00.000Z")
        XCTAssertEqual(session.lastActiveAt, "2026-11-07T07:14:00.000Z")
    }

    func testDeviceRevocationAndNotificationIdentifyTheSameDevice() throws {
        let event = try decode(App_Domain_V1_DomainEventDeviceUpdated.self, """
            {"seq":41,"type":"device.updated","at":"2026-11-07T07:13:00.000Z",
             "payload":{"id":"00000000-0000-4000-8000-000000000002","platform":"macos","locale":"ar",
                        "revokedAt":"2026-11-07T07:13:00.000Z","createdAt":"2026-11-01T07:13:00.000Z"}}
            """)
        let notice = try decode(App_Domain_V1_Notification.self, """
            {"event":"auth.new_device","severity":"critical","readAt":null,
             "deviceId":"00000000-0000-4000-8000-000000000002",
             "title":{"en":"New sign-in","ar":"تسجيل دخول جديد"}}
            """)
        XCTAssertTrue(event.payload.hasRevokedAt)
        XCTAssertFalse(event.payload.hasConfirmedAt)
        XCTAssertEqual(event.payload.platform, "macos")
        XCTAssertEqual(event.payload.id, notice.deviceID)
        XCTAssertEqual(notice.title.ar, "تسجيل دخول جديد")
        XCTAssertFalse(notice.hasReadAt)
    }

    func testRecoverySignInReturnsCountWithoutReissuingCodesOrDeviceKey() throws {
        let response = try decode(App_Auth_V1_SignInWithRecoveryCodeResponse.self, """
            {"signIn":{"deviceId":"00000000-0000-4000-8000-000000000002",
              "tokens":{"accessExpiresAt":"2026-11-07T07:28:00.000Z",
                        "refreshExpiresAt":"2026-12-07T07:13:00.000Z"}},"recoveryCodesLeft":9}
            """)
        XCTAssertEqual(response.recoveryCodesLeft, 9)
        XCTAssertTrue(response.signIn.recoveryCodes.isEmpty)
        XCTAssertTrue(response.signIn.deviceKey.isEmpty)
        XCTAssertFalse(response.signIn.newDevice)
        XCTAssertEqual(response.signIn.tokens.accessExpiresAt, "2026-11-07T07:28:00.000Z")
    }

    func testWebAuthnChallengePreservesExtensionData() throws {
        let response = try decode(App_Auth_V1_GetPasskeySignInOptionsResponse.self, """
            {"challenge":{"challengeId":"00000000-0000-4000-8000-000000000050",
              "options":{"challenge":"Y2hhbGxlbmdl","timeout":60000,
                         "allowCredentials":[{"id":"Y3JlZA","type":"public-key"}],
                         "somethingNew":{"nested":true}}}}
            """)
        XCTAssertEqual(response.challenge.challengeID, "00000000-0000-4000-8000-000000000050")
        let fields = response.challenge.options.fields
        XCTAssertEqual(fields["challenge"]?.stringValue, "Y2hhbGxlbmdl")
        XCTAssertEqual(fields["timeout"]?.numberValue, 60_000)
        let credential = try XCTUnwrap(fields["allowCredentials"]?.listValue.values.first)
        XCTAssertEqual(credential.structValue.fields["id"]?.stringValue, "Y3JlZA")
        XCTAssertEqual(fields["somethingNew"]?.structValue.fields["nested"]?.boolValue, true)
    }

    func testOpenProviderAndWorkspaceValuesArePreserved() throws {
        let account = try decode(App_Domain_V1_ProviderAccount.self,
                                 #"{"provider":"future-provider","kind":"apiKey","state":"active"}"#)
        XCTAssertEqual(account.provider, "future-provider")
        XCTAssertFalse(account.hasResetAt)
        let space = try decode(App_Domain_V1_Workspace.self,
                               #"{"color":"tile/future","icon":"FutureIcon","archivedAt":null}"#)
        XCTAssertEqual(space.color, "tile/future")
        XCTAssertEqual(space.icon, "FutureIcon")
        XCTAssertFalse(space.hasArchivedAt)
    }

    func testSettingKeepsStructuredJSON() throws {
        let setting = try decode(App_Domain_V1_Setting.self, """
            {"key":"notifications.quietHours","scope":{"level":"global","refId":null},
             "value":{"start":"23:00","end":"07:00"},"locked":false,"version":1}
            """)
        XCTAssertEqual(setting.scope.level, "global")
        XCTAssertFalse(setting.scope.hasRefID)
        XCTAssertEqual(setting.value.structValue.fields["start"]?.stringValue, "23:00")
        XCTAssertEqual(setting.value.structValue.fields["end"]?.stringValue, "07:00")
    }
}
