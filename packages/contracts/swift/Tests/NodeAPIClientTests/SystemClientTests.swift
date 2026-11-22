import NodeAPIClient
import XCTest

/// The generated Connect client calls the schema's procedures (Apple platforms only).
final class SystemClientTests: XCTestCase {
    func testTheClientCallsTheGetHealthProcedure() {
        let spec = App_System_V1_SystemServiceClient.Metadata.Methods.getHealth
        XCTAssertEqual(spec.service, "app.system.v1.SystemService")
        XCTAssertEqual(spec.name, "GetHealth")
    }
}
