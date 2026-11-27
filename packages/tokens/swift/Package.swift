// swift-tools-version: 6.0
//
// DesignTokens: the Moca Studio design tokens for SwiftUI (Color.dw.*, CGFloat.dw.*, DesignLanguage).
// Sources/DesignTokens/Tokens.swift is generated from the Figma variables by @repo/tokens
// (`pnpm --filter @repo/tokens generate`); the other sources are written by hand.
import PackageDescription

let package = Package(
  name: "DesignTokens",
  // The lowest versions with Locale.Language (DesignLanguage(locale:)).
  // apps/ios sets its own, higher deployment target.
  platforms: [.iOS(.v16), .macOS(.v13)],
  products: [
    .library(name: "DesignTokens", targets: ["DesignTokens"])
  ],
  targets: [
    .target(name: "DesignTokens"),
    .testTarget(name: "DesignTokensTests", dependencies: ["DesignTokens"]),
  ]
)
