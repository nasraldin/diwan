import Connect
import EventClient
import Foundation
import XCTest

/// Follows the harness's stream through its fault-injecting proxy and posts what was received to
/// the harness, which checks it. The harness passes its addresses in the environment
/// (TEST_RUNNER_SPIKE_* for xcodebuild); without them the test is skipped.
final class FollowTests: XCTestCase {
    func testFollowsTheStreamAcrossDroppedConnections() async throws {
        let env = ProcessInfo.processInfo.environment
        guard let api = env["SPIKE_API"], let results = env["SPIKE_RESULTS"],
              let target = env["SPIKE_TARGET"].flatMap(UInt64.init)
        else { throw XCTSkip("run by the spike's harness") }
        let watchdog = env["SPIKE_WATCHDOG_MS"].flatMap(Int.init) ?? 3000

        let fresh = env["SPIKE_FRESH_SESSION"] == "1"
        let makeClient = {
            let configuration = URLSessionConfiguration.ephemeral
            configuration.timeoutIntervalForRequest = 600
            let client = ProtocolClient(
                httpClient: URLSessionHTTPClient(configuration: configuration),
                config: ProtocolClientConfig(host: api, networkProtocol: .connect, codec: ProtoCodec())
            )
            return Spike_Events_V1_EventServiceClient(client: client) as Spike_Events_V1_EventServiceClientInterface
        }
        var sequences: [UInt64] = []
        var failure: String?
        var stats = FollowStats()
        do {
            stats = try await follow(
                makeClient: makeClient, freshAfterSilence: fresh,
                after: 0, watchdog: .milliseconds(watchdog), backoff: .milliseconds(100)
            ) { event in
                sequences.append(event.sequence)
                return event.sequence < target
            }
        } catch {
            failure = String(describing: error)
        }
        try await post(results, client: fresh ? "ios-fresh" : "ios", fresh: fresh,
                       sequences: sequences, stats: stats, error: failure)
        XCTAssertNil(failure)
    }

    private func post(
        _ url: String, client: String, fresh: Bool, sequences: [UInt64], stats: FollowStats,
        error: String?
    ) async throws {
        struct Result: Encodable {
            let client: String
            let sequences: [UInt64]
            let stats: FollowStats
            let userAgent: String
            let error: String?
        }
        let device = ProcessInfo.processInfo.operatingSystemVersionString
        var request = URLRequest(url: URL(string: url)!)
        request.httpMethod = "POST"
        request.httpBody = try JSONEncoder().encode(
            Result(client: client, sequences: sequences, stats: stats,
                   userAgent: "iOS simulator \(device)\(fresh ? ", new URLSession after a silence" : "")", error: error))
        _ = try await URLSession.shared.data(for: request)
    }
}
