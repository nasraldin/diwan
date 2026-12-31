// swift-tools-version: 6.0
// NodeAPI contains generated messages. The Connect transport requires Apple platforms.
import PackageDescription

var products: [Product] = [
  .library(name: "NodeAPI", targets: ["NodeAPI"]),
]
var targets: [Target] = [
  .target(
    name: "NodeAPI",
    dependencies: [.product(name: "SwiftProtobuf", package: "swift-protobuf")]
  ),
  .testTarget(name: "NodeAPITests", dependencies: ["NodeAPI"]),
]
#if canImport(Darwin)
  // connect-swift imports os.log, which only Apple platforms have.
  products.append(.library(name: "NodeAPIClient", targets: ["NodeAPIClient"]))
  targets += [
    .target(
      name: "NodeAPIClient",
      dependencies: ["NodeAPI", .product(name: "Connect", package: "connect-swift")]
    ),
    .testTarget(name: "NodeAPIClientTests", dependencies: ["NodeAPIClient"]),
  ]
#endif

let package = Package(
  name: "DiwanAPI",
  platforms: [.iOS(.v15), .macOS(.v12)],
  products: products,
  dependencies: [
    .package(url: "https://github.com/connectrpc/connect-swift", exact: "1.2.3"),
    .package(url: "https://github.com/apple/swift-protobuf", exact: "1.43.0"),
  ],
  targets: targets
)
