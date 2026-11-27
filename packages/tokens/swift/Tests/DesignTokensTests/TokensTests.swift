import SwiftUI
import Testing

@testable import DesignTokens

#if canImport(UIKit)
  import UIKit
#elseif canImport(AppKit)
  import AppKit
#endif

/// Generated tokens resolve to the Figma values (packages/tokens/figma/variables.json).
@Suite struct TokensTests {
  /// The sRGB components of a token colour in light or dark appearance, rounded to 8-bit.
  private func rgba(_ color: Color, dark: Bool) -> [Int] {
    #if canImport(UIKit)
      let traits = UITraitCollection(userInterfaceStyle: dark ? .dark : .light)
      let resolved = UIColor(color).resolvedColor(with: traits)
      var r: CGFloat = 0
      var g: CGFloat = 0
      var b: CGFloat = 0
      var a: CGFloat = 0
      resolved.getRed(&r, green: &g, blue: &b, alpha: &a)
      return [r, g, b, a].map { Int(($0 * 255).rounded()) }
    #else
      var components: [Int] = []
      let appearance = NSAppearance(named: dark ? .darkAqua : .aqua)!
      appearance.performAsCurrentDrawingAppearance {
        let c = NSColor(color).usingColorSpace(.sRGB)!
        components = [c.redComponent, c.greenComponent, c.blueComponent, c.alphaComponent]
          .map { Int(($0 * 255).rounded()) }
      }
      return components
    #endif
  }

  @Test func rgbaLiteralSplitsIntoComponents() {
    let c = DWRGBA(0xFF80_0033)
    #expect(c.red == 1)
    #expect(c.green == 128.0 / 255)
    #expect(c.blue == 0)
    #expect(c.alpha == 0x33 / 255.0)
  }

  @Test func semanticColoursFollowTheAppearance() {
    // bg/canvas: ink/50 #F6F7F9 · ink/950 #0D0F12
    #expect(rgba(Color.dw.bgCanvas, dark: false) == [0xF6, 0xF7, 0xF9, 255])
    #expect(rgba(Color.dw.bgCanvas, dark: true) == [0x0D, 0x0F, 0x12, 255])
    // status/running: lapis/500 #4461D6 · lapis/300 #8FA2EA (docs/12 §7)
    #expect(rgba(Color.dw.statusRunning, dark: false) == [0x44, 0x61, 0xD6, 255])
    #expect(rgba(Color.dw.statusRunning, dark: true) == [0x8F, 0xA2, 0xEA, 255])
  }

  @Test func translucentMaterialsKeepTheirAlpha() {
    // material/glass: #FFFFFF94 · #1C1F2694
    #expect(rgba(Color.dw.materialGlass, dark: false) == [0xFF, 0xFF, 0xFF, 0x94])
    #expect(rgba(Color.dw.materialGlass, dark: true) == [0x1C, 0x1F, 0x26, 0x94])
  }

  @Test func dimensionsArePoints() {
    #expect(CGFloat.dw.space4 == 4)
    #expect(CGFloat.dw.radiusMd == 8)
    #expect(CGFloat.dw.radiusFull == 999)
    #expect(CGFloat.dw.layoutSidebarExpanded == 272)
    #expect(CGFloat.dw.layoutSidebarCollapsed == 72)
  }

  @Test func languagesCarryTheirFontAndMetrics() {
    #expect(DesignLanguage.english.fontSans == "Geist")
    #expect(DesignLanguage.arabic.fontSans == "Readex Pro")
    #expect(DesignLanguage.english.displayLineHeight == 40)
    #expect(DesignLanguage.arabic.displayLineHeight == 52)
    #expect(DesignLanguage.english.displayLetterSpacing == -0.8)
    // Arabic never uses letter-spacing (docs/12 §3).
    #expect(DesignLanguage.arabic.displayLetterSpacing == 0)
  }

  @Test func languageFollowsTheLocale() {
    #expect(DesignLanguage(locale: Locale(identifier: "ar")) == .arabic)
    #expect(DesignLanguage(locale: Locale(identifier: "ar_AE")) == .arabic)
    #expect(DesignLanguage(locale: Locale(identifier: "en_GB")) == .english)
  }

  @Test func environmentDefaultsToEnglish() {
    #expect(EnvironmentValues().dwLanguage == .english)
    var values = EnvironmentValues()
    values.dwLanguage = .arabic
    #expect(values.dwLanguage == .arabic)
  }
}
