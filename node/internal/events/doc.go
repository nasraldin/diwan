// Package events holds the append-only event log and the resumable event stream (DIW-959): the
// port of apps/server/src/events and the stream of apps/server/src/routes/events.ts.
//
// Log appends events in the transaction that makes a change, with gapless seqs in commit order,
// and checks every event against its contract on the way in and out. Notifier listens on the
// database, so every copy of the node hears an append whichever copy made it. Follow replays the
// log from a client's cursor, says it has caught up, then follows the log live with heartbeats.
package events
