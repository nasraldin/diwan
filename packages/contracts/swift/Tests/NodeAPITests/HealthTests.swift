import NodeAPI
import SwiftProtobuf
import XCTest

/// The generated messages read the node's JSON (proto3 JSON, as `curl` sees it) and write it back.
final class HealthTests: XCTestCase {
    func testDecodesTheNodesHealthJSON() throws {
        let json = #"{"status":"HEALTH_STATUS_OK","database":"DATABASE_STATE_UP","version":"1.2.3"}"#
        let health = try App_System_V1_GetHealthResponse(jsonString: json)
        XCTAssertEqual(health.status, .ok)
        XCTAssertEqual(health.database, .up)
        XCTAssertEqual(health.version, "1.2.3")
        XCTAssertEqual(try App_System_V1_GetHealthResponse(jsonString: health.jsonString()), health)
    }
}
