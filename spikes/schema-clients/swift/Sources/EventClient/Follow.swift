import Connect
import Foundation

/// What happened while following the stream.
public struct FollowStats: Sendable, Codable {
    public var connections = 0
    public var caughtUps = 0
    public var heartbeats = 0
    public var silences = 0
    /// The longest time between two events, in milliseconds, outages and quiet periods included.
    public var maxGapMs = 0

    public init() {}
}

public enum FollowError: Error {
    /// The server sent a sequence number that is not the next one.
    case outOfOrder(received: UInt64, after: UInt64)
    /// The server's log ends before the requested sequence number.
    case beyondTheLog
}

/// Follows the event stream from `after`, reconnecting from the last sequence number received
/// after any failure, and treating a stream silent for longer than `watchdog` as dead.
/// `onEvent` is called for each event in order; returning false stops following.
/// `makeClient` is called again after a silence: a new URLSession opens a new connection,
/// where the old one would reuse a dead HTTP/2 connection (measured in DIW-950).
public func follow(
    makeClient: () -> Spike_Events_V1_EventServiceClientInterface,
    freshAfterSilence: Bool,
    after start: UInt64,
    watchdog: Duration,
    backoff: Duration,
    onEvent: (Spike_Events_V1_Event) -> Bool
) async throws -> FollowStats {
    var stats = FollowStats()
    var after = start
    var wait = backoff
    var lastEvent: ContinuousClock.Instant?
    var maxGap = Duration.zero
    var client = makeClient()
    while true {
        try Task.checkCancellation()
        stats.connections += 1
        let before = after
        let silencesBefore = stats.silences
        let outcome = try await followOnce(
            client: client, after: &after, watchdog: watchdog, stats: &stats
        ) { event in
            let now = ContinuousClock.now
            if let last = lastEvent { maxGap = max(maxGap, now - last) }
            lastEvent = now
            return onEvent(event)
        }
        stats.maxGapMs = Int(maxGap / .milliseconds(1))
        if freshAfterSilence && stats.silences > silencesBefore { client = makeClient() }
        if outcome == .stopped { return stats }
        if after > before { wait = backoff }  // the connection worked
        try await Task.sleep(for: wait)
        wait = min(wait * 2, .seconds(2))
    }
}

private enum Outcome { case stopped, ended }

/// Reads one stream until it ends, fails, or stays silent past the watchdog.
private func followOnce(
    client: Spike_Events_V1_EventServiceClientInterface,
    after: inout UInt64,
    watchdog: Duration,
    stats: inout FollowStats,
    onEvent: (Spike_Events_V1_Event) -> Bool
) async throws -> Outcome {
    let stream = client.streamEvents(headers: [:])
    var request = Spike_Events_V1_StreamEventsRequest()
    request.afterSequence = after
    try stream.send(request)
    // The watchdog: a task that cancels the stream if no message arrives in time.
    let lastMessage = Clock()
    let watcher = Task {
        while !Task.isCancelled {
            try await Task.sleep(for: watchdog / 4)
            if lastMessage.elapsed() > watchdog {
                lastMessage.markSilent()
                stream.cancel()
                return
            }
        }
    }
    defer {
        watcher.cancel()
        if lastMessage.wasSilent { stats.silences += 1 }
    }
    for await result in stream.results() {
        lastMessage.touch()
        switch result {
        case .headers:
            continue
        case .message(let message):
            switch message.item {
            case .event(let event):
                guard event.sequence == after + 1 else {
                    throw FollowError.outOfOrder(received: event.sequence, after: after)
                }
                after = event.sequence
                if !onEvent(event) {
                    stream.cancel()
                    return .stopped
                }
            case .caughtUp:
                stats.caughtUps += 1
            case .heartbeat:
                stats.heartbeats += 1
            case .none:
                continue
            }
        case .complete(let code, _, _):
            if code == .outOfRange { throw FollowError.beyondTheLog }
            return .ended
        }
    }
    return .ended
}

/// The time of the last message on a stream, shared with its watchdog task.
private final class Clock: @unchecked Sendable {
    private let lock = NSLock()
    private var last = ContinuousClock.now
    private var silent = false

    func touch() { lock.withLock { last = .now } }
    func elapsed() -> Duration { lock.withLock { ContinuousClock.now - last } }
    func markSilent() { lock.withLock { silent = true } }
    var wasSilent: Bool { lock.withLock { silent } }
}
