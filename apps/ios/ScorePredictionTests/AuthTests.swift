import XCTest
import Security
@testable import ScorePrediction

@MainActor
final class AuthTests: XCTestCase {
    private func fixture(_ access: String = "access", _ refresh: String = "refresh") -> StoredAuth {
        StoredAuth(admin: AdminIdentity(id: UUID(), email: "test@example.test", displayName: "Test"), tokens: AuthTokens(accessToken: access, refreshToken: refresh, accessExpiresAt: "2026-12-07T00:00:00Z", refreshExpiresAt: "2027-01-01T00:00:00Z"))
    }

    func testKeychainRoundTripUpdatesAndDeviceOnlyProtection() throws {
        let service = "test.scoreprediction.\(UUID().uuidString)"
        let store = KeychainTokenStore(service: service)
        defer { try? store.clear() }
        XCTAssertNil(try store.load())
        try store.save(fixture())
        XCTAssertEqual(try store.load()?.tokens.accessToken, "access")
        try store.save(fixture("rotated-access", "rotated-refresh"))
        XCTAssertEqual(try store.load()?.tokens.refreshToken, "rotated-refresh")
        var attributes: CFTypeRef?
        let query: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: service, kSecReturnAttributes as String: true]
        XCTAssertEqual(SecItemCopyMatching(query as CFDictionary, &attributes), errSecSuccess)
        let result = try XCTUnwrap(attributes as? [String: Any])
        XCTAssertEqual(result[kSecAttrAccessible as String] as? String, kSecAttrAccessibleWhenUnlockedThisDeviceOnly as String)
        try store.clear()
        XCTAssertNil(try store.load())
    }

    func testDomainRequestPreservesQueryAndIdempotencyHeader() async throws {
        defer { MockAuthProtocol.handler = nil }
        let key = UUID()
        MockAuthProtocol.handler = { request in
            XCTAssertEqual(request.url?.path, "/v1/workspaces/example/players")
            let components = URLComponents(url: request.url!, resolvingAgainstBaseURL: false)
            XCTAssertEqual(components?.queryItems?.first?.value, "Nguyễn A")
            XCTAssertEqual(request.value(forHTTPHeaderField: "Idempotency-Key"), key.uuidString)
            return (200, Data("[]".utf8))
        }
        let configuration = URLSessionConfiguration.ephemeral
        configuration.protocolClasses = [MockAuthProtocol.self]
        let client = AuthClient(baseURL: URL(string: "http://localhost:3000")!, session: URLSession(configuration: configuration))
        _ = try await client.send("v1/workspaces/example/players?q=Nguy%E1%BB%85n%20A", idempotencyKey: key)
    }

    func testConfiguredDevelopmentURLIsInAppBundle() {
        #if targetEnvironment(simulator)
        XCTAssertEqual(AuthClient.configuredBaseURL.absoluteString, "http://localhost:3000")
        #else
        XCTAssertEqual(AuthClient.configuredBaseURL.absoluteString, Bundle.main.object(forInfoDictionaryKey: "API_DEVICE_BASE_URL") as? String)
        #endif
    }

    func testDebugDeviceHostAllowsHTTPAndPublicHostRejectsHTTP() async throws {
        defer { MockAuthProtocol.handler = nil }
        let deviceURL = try XCTUnwrap(Bundle.main.object(forInfoDictionaryKey: "API_DEVICE_BASE_URL") as? String)
        let configuration = URLSessionConfiguration.ephemeral
        configuration.protocolClasses = [MockAuthProtocol.self]
        MockAuthProtocol.handler = { request in
            XCTAssertEqual(request.url?.host, URL(string: deviceURL)?.host)
            return (200, Data("ok".utf8))
        }
        let client = AuthClient(baseURL: try XCTUnwrap(URL(string: deviceURL)), session: URLSession(configuration: configuration))
        let data = try await client.send("health")
        XCTAssertEqual(String(data: data, encoding: .utf8), "ok")
        let publicClient = AuthClient(baseURL: URL(string: "http://example.com")!, session: URLSession(configuration: configuration))
        do {
            _ = try await publicClient.send("health")
            XCTFail("Public HTTP must be rejected")
        } catch AuthClientError.insecureURL {
            // Expected: only loopback and the configured device host allow HTTP in Debug.
        }
    }

    func testRestoreRefreshesOnceAndPersistsRotatedTokens() async throws {
        let store = KeychainTokenStore(service: "test.scoreprediction.\(UUID().uuidString)")
        defer { try? store.clear(); MockAuthProtocol.handler = nil }
        let initial = fixture("expired-access", "old-refresh")
        let rotated = StoredAuth(admin: initial.admin, tokens: fixture("new-access", "new-refresh").tokens)
        try store.save(initial)
        let meJSON = try JSONEncoder().encode(initial.admin)
        let authJSON = try JSONEncoder().encode(rotated)
        MockAuthProtocol.handler = { request in
            if request.url!.path == "/v1/auth/refresh" { return (200, authJSON) }
            if request.value(forHTTPHeaderField: "Authorization") == "Bearer expired-access" { return (401, Data()) }
            return (200, Data("{\"admin\":".utf8) + meJSON + Data(",\"workspaces\":[]}".utf8))
        }
        let configuration = URLSessionConfiguration.ephemeral
        configuration.protocolClasses = [MockAuthProtocol.self]
        let model = AuthViewModel(client: AuthClient(baseURL: URL(string: "http://localhost:3000")!, session: URLSession(configuration: configuration)), store: store)
        await model.restore()
        XCTAssertEqual(model.admin?.email, initial.admin.email)
        XCTAssertEqual(try store.load()?.tokens.refreshToken, "new-refresh")
        XCTAssertNil(model.errorKey)
    }

    func testLoginAndLogoutPersistThenClearKeychain() async throws {
        let store = KeychainTokenStore(service: "test.scoreprediction.\(UUID().uuidString)")
        defer { try? store.clear(); MockAuthProtocol.handler = nil }
        let auth = fixture()
        let authJSON = try JSONEncoder().encode(auth)
        let adminJSON = try JSONEncoder().encode(auth.admin)
        MockAuthProtocol.handler = { request in
            switch request.url!.path {
            case "/v1/auth/login": return (200, authJSON)
            case "/v1/auth/logout": return (204, Data())
            default: return (200, Data("{\"admin\":".utf8) + adminJSON + Data(",\"workspaces\":[]}".utf8))
            }
        }
        let configuration = URLSessionConfiguration.ephemeral
        configuration.protocolClasses = [MockAuthProtocol.self]
        let model = AuthViewModel(client: AuthClient(baseURL: URL(string: "http://localhost:3000")!, session: URLSession(configuration: configuration)), store: store)
        await model.login(email: auth.admin.email, password: "not-persisted-password")
        XCTAssertNotNil(model.admin)
        XCTAssertEqual(try store.load()?.tokens.accessToken, "access")
        await model.logout()
        XCTAssertNil(model.admin)
        XCTAssertNil(try store.load())
    }

    func testServerFailurePreservesStoredSessionForRetry() async throws {
        let store = KeychainTokenStore(service: "test.scoreprediction.\(UUID().uuidString)")
        defer { try? store.clear(); MockAuthProtocol.handler = nil }
        try store.save(fixture())
        MockAuthProtocol.handler = { _ in (503, Data()) }
        let configuration = URLSessionConfiguration.ephemeral
        configuration.protocolClasses = [MockAuthProtocol.self]
        let model = AuthViewModel(client: AuthClient(baseURL: URL(string: "http://localhost:3000")!, session: URLSession(configuration: configuration)), store: store)
        await model.restore()
        XCTAssertNil(model.admin)
        XCTAssertNotNil(try store.load())
        XCTAssertNotNil(model.errorKey)
    }

    func testInvalidRefreshClearsLocalSession() async throws {
        let store = KeychainTokenStore(service: "test.scoreprediction.\(UUID().uuidString)")
        defer { try? store.clear(); MockAuthProtocol.handler = nil }
        try store.save(fixture())
        MockAuthProtocol.handler = { _ in (401, Data()) }
        let configuration = URLSessionConfiguration.ephemeral
        configuration.protocolClasses = [MockAuthProtocol.self]
        let model = AuthViewModel(client: AuthClient(baseURL: URL(string: "http://localhost:3000")!, session: URLSession(configuration: configuration)), store: store)
        await model.restore()
        XCTAssertNil(model.admin)
        XCTAssertNil(try store.load())
        XCTAssertNotNil(model.errorKey)
    }
}

final class MockAuthProtocol: URLProtocol {
    nonisolated(unsafe) static var handler: ((URLRequest) -> (Int, Data))?
    override class func canInit(with request: URLRequest) -> Bool { true }
    override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }
    override func startLoading() {
        guard let handler = Self.handler else { return }
        let (status, data) = handler(request)
        let response = HTTPURLResponse(url: request.url!, statusCode: status, httpVersion: nil, headerFields: ["Content-Type": "application/json"])!
        client?.urlProtocol(self, didReceive: response, cacheStoragePolicy: .notAllowed)
        client?.urlProtocol(self, didLoad: data)
        client?.urlProtocolDidFinishLoading(self)
    }
    override func stopLoading() {}
}
