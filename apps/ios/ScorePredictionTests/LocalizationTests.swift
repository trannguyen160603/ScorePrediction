import XCTest
@testable import ScorePrediction

@MainActor
final class LocalizationTests: XCTestCase {
    private func defaults() -> UserDefaults {
        UserDefaults(suiteName: "test.localization.\(UUID().uuidString)")!
    }

    func testDefaultsToSupportedSystemLanguage() {
        let language = LanguageManager(defaults: defaults(), preferredLanguages: { ["vi-VN", "en-US"] }, systemLocale: { Locale(identifier: "vi_VN") })
        XCTAssertEqual(language.selection, .system)
        XCTAssertEqual(language.languageCode, "vi")
        XCTAssertEqual(language.text(.authLogin), "Đăng nhập")
        XCTAssertEqual(language.locale.identifier, "vi_VN")
    }

    func testUnsupportedLanguageFallsBackToEnglish() {
        let language = LanguageManager(defaults: defaults(), preferredLanguages: { ["fr-FR"] })
        XCTAssertEqual(language.languageCode, "en")
        XCTAssertEqual(language.text(.authLogin), "Sign in")
    }

    func testLanguageChangesImmediatelyAndPersists() {
        let storage = defaults()
        defer { storage.removeObject(forKey: LanguageManager.preferenceKey) }
        let language = LanguageManager(defaults: storage, preferredLanguages: { ["vi-VN"] })
        language.selection = .en
        XCTAssertEqual(language.text(.authLogin), "Sign in")
        language.selection = .vi
        XCTAssertEqual(language.text(.authLogin), "Đăng nhập")
        XCTAssertEqual(language.role("viewer"), "Người xem")
        let restored = LanguageManager(defaults: storage, preferredLanguages: { ["en-US"] })
        XCTAssertEqual(restored.selection, .vi)
        restored.selection = .system
        XCTAssertEqual(restored.languageCode, "en")
        XCTAssertEqual(restored.text(.authLogin), "Sign in")
    }

    func testEveryGeneratedKeyResolvesInBothBundledLanguages() {
        let language = LanguageManager(defaults: defaults())
        for selection in [LanguageManager.Selection.en, .vi] {
            language.selection = selection
            for key in L10nKey.allCases {
                XCTAssertFalse(language.text(key).isEmpty)
                XCTAssertNotEqual(language.text(key), key.rawValue, "Missing bundled translation: \(selection) \(key)")
            }
        }
    }

    func testNumberDecimalDateAndTimezoneFormatting() {
        let language = LanguageManager(defaults: defaults())
        let date = ISO8601DateFormatter().date(from: "2026-12-07T15:04:00Z")!
        let utc = TimeZone(secondsFromGMT: 0)!
        language.selection = .en
        XCTAssertEqual(language.number(1234567), "1,234,567")
        XCTAssertEqual(language.decimal(Decimal(string: "1234.5")!), "1,234.5")
        XCTAssertEqual(language.text(.workspaceCount, language.number(1234)), "Workspaces: 1,234")
        let englishDate = language.date(date, timeZone: utc)
        XCTAssertTrue(englishDate.contains("Dec"))
        language.selection = .vi
        XCTAssertEqual(language.number(1234567), "1.234.567")
        XCTAssertEqual(language.decimal(Decimal(string: "1234.5")!), "1.234,5")
        XCTAssertEqual(language.text(.workspaceCount, language.number(1234)), "Số workspace: 1.234")
        let vietnameseDate = language.date(date, timeZone: utc)
        XCTAssertNotEqual(vietnameseDate, englishDate)
        XCTAssertTrue(vietnameseDate.contains("15:04"))
        XCTAssertTrue(language.date(date, timeZone: TimeZone(identifier: "Asia/Ho_Chi_Minh")!).contains("22:04"))
    }

    func testDisplayedAuthErrorCanChangeLanguageWithoutAnotherRequest() async throws {
        let store = KeychainTokenStore(service: "test.localization.auth.\(UUID().uuidString)")
        defer { try? store.clear(); MockAuthProtocol.handler = nil }
        MockAuthProtocol.handler = { _ in (401, Data("{\"code\":\"INVALID_CREDENTIALS\"}".utf8)) }
        let configuration = URLSessionConfiguration.ephemeral
        configuration.protocolClasses = [MockAuthProtocol.self]
        let model = AuthViewModel(client: AuthClient(baseURL: URL(string: "http://localhost:3000")!, session: URLSession(configuration: configuration)), store: store)
        await model.login(email: "test@example.test", password: "incorrect")
        let key = try XCTUnwrap(model.errorKey)
        XCTAssertEqual(key, .errorInvalidCredentials)
        let language = LanguageManager(defaults: defaults())
        language.selection = .en
        XCTAssertEqual(language.text(key), "The email or password is incorrect.")
        language.selection = .vi
        XCTAssertEqual(language.text(key), "Email hoặc mật khẩu không đúng.")
        XCTAssertEqual(model.errorKey, key)
    }

    func testUnknownServerCodesHaveNoTranslationInsteadOfRenderingServerText() {
        XCTAssertNil(L10nKey.apiError("UNRECOGNIZED_ERROR"))
        XCTAssertEqual(L10nKey.apiError("VERSION_CONFLICT"), .errorConflict)
        let language = LanguageManager(defaults: defaults())
        language.selection = .en
        XCTAssertEqual(language.role("unexpected"), "Unknown role")
    }
}
