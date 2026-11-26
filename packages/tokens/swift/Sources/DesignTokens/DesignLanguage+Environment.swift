import SwiftUI

private struct DesignLanguageKey: EnvironmentKey {
  static let defaultValue = DesignLanguage.english
}

extension EnvironmentValues {
  /// The Language tokens for the interface language. English by default; set
  /// `.environment(\.dwLanguage, .arabic)` at the root when the app runs in Arabic.
  public var dwLanguage: DesignLanguage {
    get { self[DesignLanguageKey.self] }
    set { self[DesignLanguageKey.self] = newValue }
  }
}

extension DesignLanguage {
  /// The tokens for a locale: Arabic for any `ar` locale, English otherwise.
  public init(locale: Locale) {
    self = locale.language.languageCode == .arabic ? .arabic : .english
  }
}
