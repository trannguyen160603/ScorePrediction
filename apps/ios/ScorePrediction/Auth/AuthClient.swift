import Foundation

@MainActor
final class AuthClient {
    let baseURL: URL
    private let session: URLSession

    init(baseURL: URL, session: URLSession? = nil) {
        self.baseURL = baseURL
        if let session { self.session = session } else {
            let configuration = URLSessionConfiguration.ephemeral
            configuration.timeoutIntervalForRequest = 20
            configuration.timeoutIntervalForResource = 30
            configuration.urlCache = nil
            self.session = URLSession(configuration: configuration)
        }
    }

    static var configuredBaseURL: URL {
        #if DEBUG && !targetEnvironment(simulator)
        if let value = Bundle.main.object(forInfoDictionaryKey: "API_DEVICE_BASE_URL") as? String,
           let url = URL(string: value), url.host != nil {
            return url
        }
        #endif
        let fallback = "https://localhost:3000"
        return URL(string: Bundle.main.object(forInfoDictionaryKey: "API_BASE_URL") as? String ?? fallback)!
    }

    private func request(_ path: String, method: String = "GET", body: [String: String]? = nil, accessToken: String? = nil) async throws -> Data {
        let data = try body.map { try JSONEncoder().encode($0) }
        return try await send(path, method: method, body: data, accessToken: accessToken)
    }

    func send(_ path: String, method: String = "GET", body: Data? = nil, accessToken: String? = nil, idempotencyKey: UUID? = nil) async throws -> Data {
        let parts = path.split(separator: "?", maxSplits: 1, omittingEmptySubsequences: false)
        var components = URLComponents(url: baseURL.appendingPathComponent(String(parts[0])), resolvingAgainstBaseURL: false)
        if parts.count > 1 { components?.percentEncodedQuery = String(parts[1]) }
        guard let url = components?.url else { throw AuthClientError.invalidResponse }
        #if DEBUG
        let deviceHost = (Bundle.main.object(forInfoDictionaryKey: "API_DEVICE_BASE_URL") as? String)
            .flatMap(URL.init(string:))?.host
        let isLocal = ["localhost", "127.0.0.1", "::1"].contains(url.host ?? "")
            || (deviceHost != nil && url.host == deviceHost)
        let allowed = url.scheme == "https" || (url.scheme == "http" && isLocal)
        #else
        let allowed = url.scheme == "https"
        #endif
        guard allowed else { throw AuthClientError.insecureURL }
        var request = URLRequest(url: url)
        request.httpMethod = method
        request.cachePolicy = .reloadIgnoringLocalCacheData
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        if let accessToken { request.setValue("Bearer \(accessToken)", forHTTPHeaderField: "Authorization") }
        if let idempotencyKey { request.setValue(idempotencyKey.uuidString, forHTTPHeaderField: "Idempotency-Key") }
        if let body {
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            request.httpBody = body
        }
        let (data, response) = try await session.data(for: request)
        guard let http = response as? HTTPURLResponse else { throw AuthClientError.invalidResponse }
        guard (200..<300).contains(http.statusCode) else {
            if let error = try? JSONDecoder().decode(APIErrorResponse.self, from: data) {
                if error.code == "VERSION_CONFLICT" { throw AuthClientError.versionConflict(data) }
                throw AuthClientError.api(code: error.code, status: http.statusCode)
            }
            throw AuthClientError.http(http.statusCode)
        }
        return data
    }

    func login(email: String, password: String) async throws -> StoredAuth {
        try JSONDecoder().decode(StoredAuth.self, from: await request("v1/auth/login", method: "POST", body: ["email": email, "password": password]))
    }
    func refresh(_ token: String) async throws -> StoredAuth {
        try JSONDecoder().decode(StoredAuth.self, from: await request("v1/auth/refresh", method: "POST", body: ["refreshToken": token]))
    }
    func me(_ accessToken: String) async throws -> MeResponse {
        try JSONDecoder().decode(MeResponse.self, from: await request("v1/me", accessToken: accessToken))
    }
    func logout(_ accessToken: String) async throws {
        _ = try await request("v1/auth/logout", method: "POST", accessToken: accessToken)
    }
}
