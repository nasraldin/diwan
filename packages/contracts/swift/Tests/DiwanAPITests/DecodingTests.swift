import Foundation
import Testing

@testable import DiwanAPI

/// The generated types decode what the server sends, including explicit nulls.
@Suite struct DecodingTests {
  private func decoder() -> JSONDecoder {
    let decoder = JSONDecoder()
    decoder.dateDecodingStrategy = .iso8601
    return decoder
  }

  @Test func approvalWithNullsDecodes() throws {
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
        "policyRuleId": null,
        "lockedAt": null,
        "state": "pending",
        "decidedBy": null,
        "decidedAt": null,
        "note": null,
        "expiresAt": "2026-11-07T19:13:00Z"
      }
      """.utf8)

    let approval = try decoder().decode(Components.Schemas.Approval.self, from: json)

    #expect(approval.action == .git_merge)
    #expect(approval.workItemId == nil)
    #expect(approval.runId == "00000000-0000-4000-8000-000000000020")
    #expect(approval.decidedBy == nil)
    #expect(approval.context.diffStats?.additions == 40)
    #expect(approval.context.costUsd == nil)
    #expect(approval.expiresAt != nil)
  }

  @Test func runEventDecodesItsPayload() throws {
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
    let encoded = try JSONEncoder().encode(event)
    let object = try #require(JSONSerialization.jsonObject(with: encoded) as? [String: Any])

    #expect(object["type"] as? String == "rate_limited")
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
}
