import SwiftUI

private struct DWLanguageKey: EnvironmentKey {
  static let defaultValue = DWLanguage.english
}

extension EnvironmentValues {
  /// The Language tokens for the interface language. English by default; set
  /// `.environment(\.dwLanguage, .arabic)` at the root when the app runs in Arabic.
  public var dwLanguage: DWLanguage {
    get { self[DWLanguageKey.self] }
    set { self[DWLanguageKey.self] = newValue }
  }
}

extension DWLanguage {
  /// The tokens for a locale: Arabic for any `ar` locale, English otherwise.
  public init(locale: Locale) {
    self = locale.language.languageCode == .arabic ? .arabic : .english
  }
}
