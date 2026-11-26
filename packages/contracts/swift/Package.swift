// swift-tools-version: 6.0
//
// StudioAPI: Swift client for the Moca Studio API, generated at build time from
// ../openapi/openapi.json (emitted by @repo/contracts) by swift-openapi-generator.
// Regenerate and build with packages/contracts/scripts/generate-swift-client.sh.
//
// NodeAPI and NodeAPIClient: the Swift client of the Go node's API (ADR-0025), generated from
// proto/ (`pnpm proto`; DIW-953). NodeAPI holds the messages (swift-protobuf) and builds on every
// platform; NodeAPIClient holds the Connect client (connect-swift), which builds on Apple
// platforms only, so it is declared only there. They replace StudioAPI as each part of the API
// is ported.
import PackageDescription

var products: [Product] = [
  .library(name: "StudioAPI", targets: ["StudioAPI"]),
  .library(name: "NodeAPI", targets: ["NodeAPI"]),
]
var targets: [Target] = [
  .target(
    name: "StudioAPI",
    dependencies: [
      .product(name: "OpenAPIRuntime", package: "swift-openapi-runtime"),
      .product(name: "OpenAPIURLSession", package: "swift-openapi-urlsession"),
    ],
    plugins: [
      .plugin(name: "OpenAPIGenerator", package: "swift-openapi-generator")
    ]
  ),
  .testTarget(name: "StudioAPITests", dependencies: ["StudioAPI"]),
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
  name: "StudioAPI",
  // The lowest versions with Date.ISO8601FormatStyle (APIDateTranscoder); the OpenAPI
  // runtime and URLSession transport need less.
  // apps/ios sets its own, higher deployment target.
  platforms: [.iOS(.v15), .macOS(.v12)],
  products: products,
  dependencies: [
    .package(url: "https://github.com/apple/swift-openapi-generator", exact: "1.14.4"),
    .package(url: "https://github.com/apple/swift-openapi-runtime", exact: "1.13.4"),
    .package(url: "https://github.com/apple/swift-openapi-urlsession", exact: "1.4.0"),
    .package(url: "https://github.com/connectrpc/connect-swift", exact: "1.2.3"),
    .package(url: "https://github.com/apple/swift-protobuf", exact: "1.41.0"),
  ],
  targets: targets
)
