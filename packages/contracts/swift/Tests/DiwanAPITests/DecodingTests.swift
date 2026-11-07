import Foundation
import OpenAPIRuntime
import Testing

@testable import DiwanAPI

/// The generated types decode what the server sends: explicit nulls, missing optional keys,
/// JavaScript timestamps with milliseconds, values added after this client was built.
@Suite struct DecodingTests {
  /// A JSONDecoder that reads dates the way `Configuration.diwan` does.
  private func decoder() -> JSONDecoder {
    let decoder = JSONDecoder()
    let transcoder = DiwanDateTranscoder()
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
    let transcoder = DiwanDateTranscoder()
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
    let configuration = Configuration.diwan
    let date = try configuration.dateTranscoder.decode("2026-11-07T07:13:00.000Z")
    #expect(date == Date(timeIntervalSince1970: 1_794_035_580))
  }
}
