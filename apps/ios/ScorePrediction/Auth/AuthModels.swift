import Foundation

struct AdminIdentity: Codable, Sendable {
    let id: UUID
    let email: String
    let displayName: String
}

struct AuthTokens: Codable, Sendable {
    let accessToken: String
    let refreshToken: String
    let accessExpiresAt: String
    let refreshExpiresAt: String
}

struct StoredAuth: Codable, Sendable {
    let admin: AdminIdentity
    let tokens: AuthTokens
}

struct WorkspaceSummary: Decodable, Identifiable, Sendable {
    let id: UUID
    let name: String
    let role: String
    let timezone: String?
}

struct MeResponse: Decodable, Sendable {
    let admin: AdminIdentity
    let workspaces: [WorkspaceSummary]
}

enum AuthClientError: Error {
    case http(Int)
    case api(code: String, status: Int)
    case versionConflict(Data)
    case invalidResponse
    case insecureURL

    var statusCode: Int? {
        switch self {
        case .versionConflict: return 409
        case .http(let status), .api(_, let status): return status
        default: return nil
        }
    }
}

struct APIErrorResponse: Decodable {
    let code: String
}
