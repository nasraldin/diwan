import Foundation
import OpenAPIRuntime
import Testing

@testable import StudioAPI

/// The generated types decode what the server sends: explicit nulls, missing optional keys,
/// JavaScript timestamps with milliseconds, values added after this client was built.
@Suite struct DecodingTests {
  /// A JSONDecoder that reads dates the way `Configuration.studio` does.
  private func decoder() -> JSONDecoder {
    let decoder = JSONDecoder()
    let transcoder = APIDateTranscoder()
    decoder.dateDecodingStrategy = .custom { decoder in
      try transcoder.decode(try decoder.singleValueContainer().decode(String.self))
    }
    return decoder
  }

  @Test func approvalWithNullsAndMillisecondsDecodes() throws {
    let json = Data(
      """
      {
        "id": "00000000-0000-4000-8000-000000000030",
        "workItemId": null,
        "runId": "00000000-0000-4000-8000-000000000020",
        "action": "git.merge",
        "context": {
          "branch": "main",
          "paths": ["src/refunds.ts"],
          "diffStats": { "files": 2, "additions": 40, "deletions": 3 },
          "costUsd": null
        },
        "risk": "medium",
        "state": "pending",
        "decidedBy": null,
        "expiresAt": "2026-11-07T19:13:00.000Z"
      }
      """.utf8)

    let approval = try decoder().decode(Components.Schemas.Approval.self, from: json)

    #expect(approval.action == "git.merge")
    #expect(approval.workItemId == nil)
    #expect(approval.lockedAt == nil)  // key left out entirely
    #expect(approval.runId == "00000000-0000-4000-8000-000000000020")
    #expect(approval.decidedBy == nil)
    #expect(approval.context.diffStats?.additions == 40)
    #expect(approval.context.costUsd == nil)
    #expect(approval.expiresAt == Date(timeIntervalSince1970: 1_794_078_780))
  }

  @Test func timestampsWithAndWithoutFractionsRoundTrip() throws {
    let transcoder = APIDateTranscoder()
    let whole = try transcoder.decode("2026-11-07T07:13:00Z")
    let fractional = try transcoder.decode("2026-11-07T07:13:00.250+04:00")

    #expect(whole == Date(timeIntervalSince1970: 1_794_035_580))
    #expect(fractional.timeIntervalSince1970 == 1_794_021_180.25)
    #expect(try transcoder.decode(try transcoder.encode(fractional)) == fractional)
    #expect(throws: DecodingError.self) { try transcoder.decode("7 Nov 2026") }
  }

  @Test func runEventsAreNamedCases() throws {
    let json = Data(
      """
      {
        "runId": "00000000-0000-4000-8000-000000000020",
        "seq": 7,
        "at": "2026-11-07T07:13:00Z",
        "type": "rate_limited",
        "payload": { "resetAt": null }
      }
      """.utf8)

    let event = try decoder().decode(Components.Schemas.RunEvent.self, from: json)

    guard case .rateLimited(let limited) = event else {
      Issue.record("Expected .rateLimited, got \(event)")
      return
    }
    #expect(limited.seq == 7)
    #expect(limited.payload.resetAt == nil)
  }

  @Test func eventStreamFramesAreNamedCases() throws {
    let event = Data(
      """
      {
        "kind": "event",
        "event": {
          "seq": 12,
          "at": "2026-11-07T07:13:00.000Z",
          "type": "run.event",
          "payload": {
            "runId": "00000000-0000-4000-8000-000000000020",
            "seq": 3,
            "at": "2026-11-07T07:13:00.000Z",
            "type": "activity",
            "payload": { "summary": "Writing tests for refund rules" }
          }
        }
      }
      """.utf8)
    let caughtUp = Data(#"{ "kind": "caught_up", "lastSeq": 12 }"#.utf8)

    let first = try decoder().decode(Components.Schemas.EventStreamFrame.self, from: event)
    let second = try decoder().decode(Components.Schemas.EventStreamFrame.self, from: caughtUp)

    guard case .event(let frame) = first, case .run_event(let domain) = frame.event,
      case .activity(let activity) = domain.payload
    else {
      Issue.record("Expected an event frame with a run activity, got \(first)")
      return
    }
    #expect(domain.seq == 12)
    #expect(activity.payload.summary == "Writing tests for refund rules")
    guard case .caughtUp(let marker) = second else {
      Issue.record("Expected .caughtUp, got \(second)")
      return
    }
    #expect(marker.lastSeq == 12)
  }

  @Test func eventPageAndErrorsDecode() throws {
    let page = try decoder().decode(
      Components.Schemas.EventPage.self,
      from: Data(#"{ "events": [], "lastSeq": 40, "hasMore": false }"#.utf8))
    let error = try decoder().decode(
      Components.Schemas.ApiError.self,
      from: Data(
        #"{ "code": "bad_request", "issues": [{ "path": ["query", "limit"], "message": "validation.issue.too_big" }] }"#
          .utf8))

    #expect(page.lastSeq == 40)
    #expect(page.hasMore == false)
    #expect(error.code == "bad_request")
    #expect(error.issues?.first?.message == "validation.issue.too_big")
  }

  @Test func authShapesDecode() throws {
    let device = Data(
      """
      {
        "id": "00000000-0000-4000-8000-000000000002",
        "name": "MacBook",
        "platform": "macos",
        "locale": "ar",
        "lastSeenAt": "2026-11-07T07:13:00.000Z",
        "revokedAt": null,
        "createdAt": "2026-11-07T07:13:00.000Z",
        "confirmedAt": null
      }
      """.utf8)
    let session = Data(
      """
      {
        "id": "00000000-0000-4000-8000-000000000003",
        "deviceId": "00000000-0000-4000-8000-000000000002",
        "createdAt": "2026-11-07T07:13:00.000Z",
        "lastActiveAt": "2026-11-07T07:13:00.000Z",
        "authenticatedAt": "2026-11-07T07:13:00.000Z",
        "expiresAt": "2026-12-07T07:13:00.000Z",
        "idleLockMinutes": 30
      }
      """.utf8)
    let owner = Data(
      """
      {
        "id": "00000000-0000-4000-8000-000000000001",
        "fullName": "Layla Haddad",
        "preferredName": "Layla",
        "email": "owner@example.com",
        "passkeys": [{
          "id": "Y3JlZGVudGlhbA",
          "name": "MacBook Touch ID",
          "publicKey": "cHVibGljLWtleQ",
          "counter": 3,
          "transports": ["internal", "hybrid"],
          "deviceId": "00000000-0000-4000-8000-000000000002",
          "deviceType": "multiDevice",
          "backedUp": true,
          "createdAt": "2026-11-07T07:13:00.000Z",
          "lastUsedAt": null
        }],
        "timezone": "Asia/Dubai",
        "workingHours": { "days": [1, 2, 3, 4, 5], "start": "09:00", "end": "18:00" },
        "updatePreference": "balanced",
        "createdAt": "2026-11-07T07:13:00.000Z",
        "twoStepEnabled": true
      }
      """.utf8)

    let decodedDevice = try decoder().decode(Components.Schemas.Device.self, from: device)
    let decodedSession = try decoder().decode(Components.Schemas.Session.self, from: session)
    let decodedOwner = try decoder().decode(Components.Schemas.Owner.self, from: owner)

    #expect(decodedDevice.confirmedAt == nil)
    #expect(decodedDevice.createdAt == Date(timeIntervalSince1970: 1_794_035_580))
    #expect(decodedSession.idleLockMinutes == 30)
    #expect(decodedSession.lastActiveAt == Date(timeIntervalSince1970: 1_794_035_580))
    #expect(decodedSession.authenticatedAt == Date(timeIntervalSince1970: 1_794_035_580))
    #expect(decodedOwner.twoStepEnabled)
    #expect(decodedOwner.passkeys.first?.deviceType == .multiDevice)
    #expect(decodedOwner.passkeys.first?.lastUsedAt == nil)
  }

  @Test func deviceEventsAndNotificationsDecode() throws {
    let event = Data(
      """
      {
        "seq": 41,
        "at": "2026-11-07T07:13:00.000Z",
        "type": "device.updated",
        "payload": {
          "id": "00000000-0000-4000-8000-000000000002",
          "name": "MacBook",
          "platform": "macos",
          "locale": "en",
          "lastSeenAt": "2026-11-07T07:13:00.000Z",
          "revokedAt": "2026-11-07T07:13:00.000Z",
          "createdAt": "2026-11-07T07:13:00.000Z"
        }
      }
      """.utf8)
    let notification = Data(
      """
      {
        "id": "00000000-0000-4000-8000-000000000040",
        "event": "auth.new_device",
        "severity": "critical",
        "title": { "en": "New sign-in", "ar": "تسجيل دخول جديد" },
        "body": { "en": "", "ar": "" },
        "workItemId": null,
        "deviceId": "00000000-0000-4000-8000-000000000002",
        "threadKey": "auth",
        "actions": [],
        "readAt": null,
        "deliveries": []
      }
      """.utf8)

    let decodedEvent = try decoder().decode(Components.Schemas.DomainEvent.self, from: event)
    let decodedNotification = try decoder().decode(
      Components.Schemas.Notification.self, from: notification)

    guard case .device_updated(let updated) = decodedEvent else {
      Issue.record("Expected .device_updated, got \(decodedEvent)")
      return
    }
    #expect(updated.payload.revokedAt != nil)
    #expect(updated.payload.confirmedAt == nil)  // key left out entirely
    #expect(decodedNotification.deviceId == "00000000-0000-4000-8000-000000000002")
  }

  @Test func lockedSignInSaysWhenToRetry() throws {
    let error = try decoder().decode(
      Components.Schemas.ApiError.self,
      from: Data(#"{ "code": "too_many_attempts", "issues": [], "retryAfterSeconds": 300 }"#.utf8))

    #expect(error.code == "too_many_attempts")
    #expect(error.retryAfterSeconds == 300)
  }

  @Test func signInResultDecodes() throws {
    let json = Data(
      """
      {
        "owner": {
          "id": "00000000-0000-4000-8000-000000000001",
          "fullName": "Layla Haddad",
          "preferredName": "Layla",
          "email": "owner@example.com",
          "passkeys": [],
          "timezone": "Asia/Dubai",
          "workingHours": { "days": [7, 1, 2, 3, 4], "start": "09:00", "end": "18:00" },
          "updatePreference": "balanced",
          "createdAt": "2026-11-07T07:13:00.000Z",
          "twoStepEnabled": false
        },
        "device": {
          "id": "00000000-0000-4000-8000-000000000002",
          "name": "MacBook",
          "platform": "macos",
          "locale": "ar",
          "lastSeenAt": "2026-11-07T07:13:00.000Z",
          "revokedAt": null,
          "createdAt": "2026-11-07T07:13:00.000Z",
          "confirmedAt": "2026-11-07T07:13:00.000Z"
        },
        "session": {
          "id": "00000000-0000-4000-8000-000000000003",
          "deviceId": "00000000-0000-4000-8000-000000000002",
          "createdAt": "2026-11-07T07:13:00.000Z",
          "lastActiveAt": "2026-11-07T07:13:00.000Z",
          "authenticatedAt": "2026-11-07T07:13:00.000Z",
          "expiresAt": "2026-12-07T07:13:00.000Z",
          "idleLockMinutes": 30
        },
        "tokens": {
          "accessToken": "dwa_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "accessExpiresAt": "2026-11-07T07:28:00.000Z",
          "refreshToken": "dwr_bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
          "refreshExpiresAt": "2026-12-07T07:13:00.000Z"
        },
        "deviceKey": null,
        "recoveryCodesLeft": 9
      }
      """.utf8)

    let result = try decoder().decode(Components.Schemas.SignInResult.self, from: json)

    #expect(result.deviceKey == nil)
    #expect(result.recoveryCodesLeft == 9)
    #expect(result.tokens.accessToken.hasPrefix("dwa_"))
    #expect(result.session.idleLockMinutes == 30)
    #expect(result.device.platform == .macos)
  }

  @Test func passkeySignInOptionsKeepWebAuthnExtras() throws {
    // What @simplewebauthn/server generates, plus a member a newer version might add.
    let json = Data(
      """
      {
        "challengeId": "00000000-0000-4000-8000-000000000050",
        "options": {
          "challenge": "Y2hhbGxlbmdl",
          "timeout": 60000,
          "rpId": "moca.local",
          "allowCredentials": [{ "id": "Y3JlZA", "type": "public-key", "transports": ["internal"] }],
          "userVerification": "preferred",
          "somethingNew": { "nested": true }
        }
      }
      """.utf8)

    let options = try decoder().decode(Components.Schemas.PasskeySignInOptions.self, from: json)

    #expect(options.challengeId == "00000000-0000-4000-8000-000000000050")
    #expect(options.options.challenge == "Y2hhbGxlbmdl")
    #expect(options.options.timeout == 60000)
    #expect(options.options.allowCredentials?.first?.id == "Y3JlZA")
    #expect(options.options.additionalProperties["somethingNew"] != nil)
  }

  @Test func clientHasTheServerOperations() throws {
    // Compile-time check that the generated client exposes each route by its operationId.
    let operations: [Any] = [
      Client.getHealth, Client.listEvents, Client.getAuthStatus, Client.createOwner,
      Client.getOwner, Client.updateOwner, Client.signInWithPassword,
      Client.signInWithRecoveryCode, Client.getPasskeySignInOptions, Client.signInWithPasskey,
      Client.refreshSession, Client.signOut, Client.getUnlockOptions, Client.unlockSession,
      Client.getPasskeyRegistrationOptions, Client.addPasskey, Client.startTotpEnrolment,
      Client.confirmTotp, Client.disableTotp, Client.regenerateRecoveryCodes, Client.listDevices,
      Client.revokeDevice, Client.confirmDevice, Client.createRunnerEnrollment,
      Client.enrollRunner, Client.listRunners, Client.revokeRunner, Client.listProviderAccounts,
      Client.listRuns, Client.startRun, Client.getRun, Client.listRunEvents, Client.pauseRun,
      Client.resumeRun, Client.stopRun, Client.listWorkspaces, Client.createWorkspace,
      Client.getUsage,
    ]
    // Every operation in the document is listed above, so a new route fails here until it is.
    let documented = try documentOperationIds()
    #expect(operations.count == documented.count)
    #expect(Operations.ListEvents.Input.Query(after: 40, limit: 100).after == 40)
  }

  @Test func infoNamesTheDocumentsOpenAPIVersion() throws {
    let document = try JSONSerialization.jsonObject(with: Data(contentsOf: documentURL()))
    #expect((document as? [String: Any])?["openapi"] as? String == StudioAPIInfo.openAPIVersion)
  }

  @Test func valuesAddedLaterStillDecode() throws {
    let json = Data(
      """
      {
        "id": "00000000-0000-4000-8000-000000000009",
        "provider": "a-provider-added-next-year",
        "kind": "apiKey",
        "label": "New provider",
        "state": "active",
        "limits": []
      }
      """.utf8)

    let account = try decoder().decode(Components.Schemas.ProviderAccount.self, from: json)

    #expect(account.provider == "a-provider-added-next-year")
    #expect(account.resetAt == nil)
  }

  @Test func workspaceWithAColourAndIconAddedLaterDecodes() throws {
    let json = Data(
      """
      {
        "id": "00000000-0000-4000-8000-000000000005",
        "name": "Work",
        "color": "tile/a-colour-added-next-year",
        "icon": "AnIconAddedNextYear",
        "defaultPresetId": "balanced",
        "archivedAt": null
      }
      """.utf8)

    let workspace = try decoder().decode(Components.Schemas.Workspace.self, from: json)

    #expect(workspace.color == "tile/a-colour-added-next-year")
    #expect(workspace.icon == "AnIconAddedNextYear")
    #expect(workspace.archivedAt == nil)
  }

  @Test func settingValueKeepsAnyJson() throws {
    let json = Data(
      """
      {
        "key": "notifications.quietHours",
        "scope": { "level": "global", "refId": null },
        "value": { "start": "23:00", "end": "07:00" },
        "locked": false,
        "version": 1
      }
      """.utf8)

    let setting = try decoder().decode(Components.Schemas.Setting.self, from: json)

    #expect(setting.scope.level == .global)
    #expect(setting.scope.refId == nil)
  }

  @Test func clientConfigurationUsesDiwanDates() throws {
    let configuration = Configuration.studio
    let date = try configuration.dateTranscoder.decode("2026-11-07T07:13:00.000Z")
    #expect(date == Date(timeIntervalSince1970: 1_794_035_580))
  }
}

/// The OpenAPI document the client is generated from (Sources/StudioAPI/openapi.json).
private func documentURL() -> URL {
  URL(fileURLWithPath: #filePath)
    .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
    .appendingPathComponent("Sources/StudioAPI/openapi.json")
}

/// Every operationId in the document.
private func documentOperationIds() throws -> Set<String> {
  let document = try JSONSerialization.jsonObject(with: Data(contentsOf: documentURL()))
  let paths = (document as? [String: Any])?["paths"] as? [String: [String: Any]] ?? [:]
  return Set(
    paths.values.flatMap { $0.values }.compactMap { ($0 as? [String: Any])?["operationId"] as? String })
}
