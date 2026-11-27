import SwiftUI

#if canImport(UIKit)
  import UIKit
#elseif canImport(AppKit)
  import AppKit
#endif

/// Splits a `0xRRGGBBAA` literal into sRGB components in 0...1.
struct DWRGBA: Equatable, Sendable {
  let red: Double
  let green: Double
  let blue: Double
  let alpha: Double

  init(_ value: UInt32) {
    red = Double((value >> 24) & 0xFF) / 255
    green = Double((value >> 16) & 0xFF) / 255
    blue = Double((value >> 8) & 0xFF) / 255
    alpha = Double(value & 0xFF) / 255
  }
}

extension Color {
  /// A colour that resolves to `light` or `dark` (sRGB `0xRRGGBBAA`) with the appearance of
  /// the view that draws it. Used by the generated `Color.dw` tokens.
  init(dwLight light: UInt32, dark: UInt32) {
    let light = DWRGBA(light)
    let dark = DWRGBA(dark)
    #if canImport(UIKit)
      self.init(
        uiColor: UIColor { traits in
          let c = traits.userInterfaceStyle == .dark ? dark : light
          return UIColor(red: c.red, green: c.green, blue: c.blue, alpha: c.alpha)
        })
    #elseif canImport(AppKit)
      self.init(
        nsColor: NSColor(name: nil) { appearance in
          let isDark = appearance.bestMatch(from: [.aqua, .darkAqua]) == .darkAqua
          let c = isDark ? dark : light
          return NSColor(srgbRed: c.red, green: c.green, blue: c.blue, alpha: c.alpha)
        })
    #endif
  }
}
