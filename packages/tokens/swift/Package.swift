// swift-tools-version: 6.0
//
// DiwanTokens: the Diwan design tokens for SwiftUI (Color.dw.*, CGFloat.dw.*, DWLanguage).
// Sources/DiwanTokens/Tokens.swift is generated from the Figma variables by @diwan/tokens
// (`pnpm --filter @diwan/tokens generate`); the other sources are written by hand.
import PackageDescription

let package = Package(
  name: "DiwanTokens",
  // The lowest versions with Locale.Language (DWLanguage(locale:)).
  // apps/ios sets its own, higher deployment target.
  platforms: [.iOS(.v16), .macOS(.v13)],
  products: [
    .library(name: "DiwanTokens", targets: ["DiwanTokens"])
  ],
  targets: [
    .target(name: "DiwanTokens"),
    .testTarget(name: "DiwanTokensTests", dependencies: ["DiwanTokens"]),
  ]
)
