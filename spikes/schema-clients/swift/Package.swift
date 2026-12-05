// swift-tools-version:6.0
// The DIW-950 spike's Swift client: the generated messages and Connect client, and the logic
// that follows the event stream across dropped connections. The tests run on the iOS simulator.
import PackageDescription

let package = Package(
    name: "EventClient",
    platforms: [.iOS(.v17), .macOS(.v14)],
    products: [.library(name: "EventClient", targets: ["EventClient"])],
    dependencies: [
        .package(url: "https://github.com/connectrpc/connect-swift.git", exact: "1.2.3"),
        .package(url: "https://github.com/apple/swift-protobuf.git", exact: "1.42.1"),
    ],
    targets: [
        .target(
            name: "EventClient",
            dependencies: [
                .product(name: "Connect", package: "connect-swift"),
                .product(name: "SwiftProtobuf", package: "swift-protobuf"),
            ]
        ),
        .testTarget(name: "EventClientTests", dependencies: ["EventClient"]),
    ]
)
