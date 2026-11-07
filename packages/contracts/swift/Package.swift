// swift-tools-version: 6.0
//
// DiwanAPI: Swift client for the Diwan API, generated at build time from
// ../openapi/openapi.json (emitted by @diwan/contracts) by swift-openapi-generator.
// Regenerate and build with packages/contracts/scripts/generate-swift-client.sh.
import PackageDescription

let package = Package(
  name: "DiwanAPI",
  // The lowest versions with Date.ISO8601FormatStyle (DiwanDateTranscoder); the OpenAPI
  // runtime and URLSession transport need less.
  // apps/ios sets its own, higher deployment target.
  platforms: [.iOS(.v15), .macOS(.v12)],
  products: [
    .library(name: "DiwanAPI", targets: ["DiwanAPI"])
  ],
  dependencies: [
    .package(url: "https://github.com/apple/swift-openapi-generator", exact: "1.14.4"),
    .package(url: "https://github.com/apple/swift-openapi-runtime", exact: "1.13.4"),
    .package(url: "https://github.com/apple/swift-openapi-urlsession", exact: "1.4.0"),
  ],
  targets: [
    .target(
      name: "DiwanAPI",
      dependencies: [
        .product(name: "OpenAPIRuntime", package: "swift-openapi-runtime"),
        .product(name: "OpenAPIURLSession", package: "swift-openapi-urlsession"),
      ],
      plugins: [
        .plugin(name: "OpenAPIGenerator", package: "swift-openapi-generator")
      ]
    ),
    .testTarget(name: "DiwanAPITests", dependencies: ["DiwanAPI"]),
  ]
)
