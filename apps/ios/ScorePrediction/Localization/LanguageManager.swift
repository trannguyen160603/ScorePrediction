import Foundation
import Observation

@MainActor
@Observable
final class LanguageManager {
    enum Selection: String, CaseIterable, Identifiable {
        case system, en, vi
        var id: String { rawValue }
        var titleKey: L10nKey {
            switch self {
            case .system: return .languageSystem
            case .en: return .languageEnglish
            case .vi: return .languageVietnamese
            }
        }
    }

    private let defaults: UserDefaults
    private let preferredLanguages: () -> [String]
    private let systemLocale: () -> Locale
    static let preferenceKey = "settings.language"
    var selection: Selection {
        didSet { defaults.set(selection.rawValue, forKey: Self.preferenceKey) }
    }

    init(defaults: UserDefaults = .standard,
         preferredLanguages: @escaping () -> [String] = { Locale.preferredLanguages },
         systemLocale: @escaping () -> Locale = { .autoupdatingCurrent }) {
        self.defaults = defaults
        self.preferredLanguages = preferredLanguages
        self.systemLocale = systemLocale
        self.selection = Selection(rawValue: defaults.string(forKey: Self.preferenceKey) ?? "") ?? .system
    }

    var languageCode: String {
        if selection != .system { return selection.rawValue }
        return Bundle.preferredLocalizations(from: ["en", "vi"], forPreferences: preferredLanguages()).first ?? "en"
    }

    var locale: Locale {
        switch selection {
        case .system: return systemLocale()
        case .en: return Locale(identifier: "en_US")
        case .vi: return Locale(identifier: "vi_VN")
        }
    }

    func text(_ key: L10nKey, _ arguments: String...) -> String {
        let bundle = Bundle.main.url(forResource: languageCode, withExtension: "lproj")
            .flatMap(Bundle.init(url:)) ?? .main
        let template = bundle.localizedString(forKey: key.rawValue, value: key.rawValue, table: "Localizable")
        guard !arguments.isEmpty else { return template }
        return String(format: template, locale: locale, arguments: arguments.map { $0 as CVarArg })
    }

    func role(_ code: String) -> String {
        switch code {
        case "owner": return text(.roleOwner)
        case "admin": return text(.roleAdmin)
        case "viewer": return text(.roleViewer)
        default: return text(.roleUnknown)
        }
    }

    func number(_ value: Int64) -> String { value.formatted(.number.locale(locale)) }
    func decimal(_ value: Decimal) -> String { value.formatted(.number.locale(locale)) }
    func date(_ value: Date, timeZone: TimeZone = .current) -> String {
        value.formatted(Date.FormatStyle(date: .abbreviated, time: .shortened, locale: locale, timeZone: timeZone))
    }
}
