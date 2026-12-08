import Foundation
import Observation

@MainActor
@Observable
final class AuthViewModel {
    private let client: AuthClient
    private let store: KeychainTokenStore
    private var current: StoredAuth?
    private var didRestore = false
    private var refreshTask: Task<StoredAuth, Error>?
    var admin: AdminIdentity?
    var workspaces: [WorkspaceSummary] = []
    var isBusy = false
    var errorKey: L10nKey?

    var sessionExpiresAt: Date? {
        guard let rawValue = current?.tokens.refreshExpiresAt else { return nil }
        let formatter = ISO8601DateFormatter()
        formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        if let date = formatter.date(from: rawValue) { return date }
        formatter.formatOptions = [.withInternetDateTime]
        return formatter.date(from: rawValue)
    }

    init(client: AuthClient? = nil, store: KeychainTokenStore? = nil) {
        self.client = client ?? AuthClient(baseURL: AuthClient.configuredBaseURL)
        self.store = store ?? KeychainTokenStore()
    }

    private func persist(_ auth: StoredAuth) async throws {
        do { try store.save(auth) }
        catch {
            // A rotated token must not leave an untracked active session on save failure.
            try? await client.logout(auth.tokens.accessToken)
            throw error
        }
        current = auth
    }

    private func fetchIdentity() async throws -> MeResponse {
        guard let auth = current else { throw AuthClientError.http(401) }
        do { return try await client.me(auth.tokens.accessToken) }
        catch let error as AuthClientError where error.statusCode == 401 {
            let refreshed = try await rotate(auth.tokens.refreshToken)
            return try await client.me(refreshed.tokens.accessToken)
        }
    }

    private func rotate(_ token: String) async throws -> StoredAuth {
        if let refreshTask { return try await refreshTask.value }
        let task = Task { @MainActor in
            let refreshed = try await client.refresh(token)
            try await persist(refreshed)
            return refreshed
        }
        refreshTask = task
        defer { refreshTask = nil }
        return try await task.value
    }

    func send(_ path: String, method: String = "GET", body: Data? = nil, key: UUID? = nil) async throws -> Data {
        guard let auth = current else { throw AuthClientError.http(401) }
        do {
            return try await client.send(path, method: method, body: body, accessToken: auth.tokens.accessToken, idempotencyKey: key)
        } catch let error as AuthClientError where error.statusCode == 401 {
            do {
                // A concurrent request may already have rotated this token.
                let refreshed: StoredAuth
                if let current, current.tokens.accessToken != auth.tokens.accessToken { refreshed = current }
                else { refreshed = try await rotate(auth.tokens.refreshToken) }
                return try await client.send(path, method: method, body: body, accessToken: refreshed.tokens.accessToken, idempotencyKey: key)
            } catch { handle(error); throw error }
        }
    }

    func reloadWorkspaces() async throws {
        let me = try await fetchIdentity()
        admin = me.admin
        workspaces = me.workspaces
    }

    func restore() async {
        guard !didRestore, !isBusy else { return }
        didRestore = true
        isBusy = true
        defer { isBusy = false }
        do {
            current = try store.load()
            guard current != nil else { return }
            let me = try await fetchIdentity()
            admin = me.admin
            workspaces = me.workspaces
        } catch { handle(error) }
    }

    func login(email: String, password: String) async {
        guard !isBusy else { return }
        isBusy = true
        errorKey = nil
        defer { isBusy = false }
        do {
            // Revoke a stored session before switching accounts; do not orphan it on network errors.
            if current != nil {
                _ = try await fetchIdentity()
                if let current { try await client.logout(current.tokens.accessToken) }
                try store.clear()
                current = nil
            }
            let auth = try await client.login(email: email.trimmingCharacters(in: .whitespacesAndNewlines), password: password)
            try await persist(auth)
            let me = try await fetchIdentity()
            admin = me.admin
            workspaces = me.workspaces
        } catch { handle(error) }
    }

    func logout() async {
        guard !isBusy, current != nil else { return }
        isBusy = true
        errorKey = nil
        defer { isBusy = false }
        do {
            _ = try await fetchIdentity()
            if let current { try await client.logout(current.tokens.accessToken) }
            try store.clear()
            current = nil
            admin = nil
            workspaces = []
        } catch { handle(error) }
    }

    private func handle(_ error: Error) {
        if let authError = error as? AuthClientError, authError.statusCode == 401 {
            do {
                try store.clear()
                current = nil
                admin = nil
                workspaces = []
                if case .api(let code, _) = authError {
                    errorKey = L10nKey.apiError(code) ?? .errorSessionExpired
                } else { errorKey = .errorSessionExpired }
            } catch { errorKey = .errorKeychain }
        } else if let authError = error as? AuthClientError, authError.statusCode == 429 {
            errorKey = .errorRateLimited
        } else if case let AuthClientError.api(code, _) = error {
            errorKey = L10nKey.apiError(code) ?? .errorRequestFailed
        } else {
            errorKey = .errorRequestFailed
        }
    }
}
