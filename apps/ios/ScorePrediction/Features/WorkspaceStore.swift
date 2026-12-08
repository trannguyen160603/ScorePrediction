import Foundation
import Observation
import SwiftData

struct MatchFeed: Codable {
    let items: [MatchDTO]
    let followedMatchIds: [UUID]
    let nextCursor: UUID?
}
struct MatchDetail: Codable {
    let oddsRevision: String?
    let match: MatchDTO
    let odds: [ScoreOddDTO]
    let bets: [BetEntryDTO]
    let players: [PlayerDTO]
    let isFollowed: Bool
    let sync: SyncInfo
}
struct SyncInfo: Codable {
    let status: String
    let lastSyncAt: Date?
    let errorCode: String?
    let stale: Bool
    let regulationTimeComplete: Bool
}
struct FootballSourceInfo: Decodable {
    let id: String
    let keyConfigured: Bool
    let delayed: Bool
}
struct SyncOverview: Decodable { let provider: FootballSourceInfo?; let jobs: [SyncJobDTO] }
struct ConflictResponse: Decodable {
    struct Details: Decodable { let current: [String: JSONValue]; let submitted: [String: JSONValue] }
    let details: Details
}

@MainActor @Observable
final class WorkspaceStore {
    let auth: AuthViewModel
    let workspace: WorkspaceSummary
    var leagues: [LeagueDTO] = []
    var teams: [TeamDTO] = []
    var matches: [MatchDTO] = []
    var followed: Set<UUID> = []
    var jobs: [SyncJobDTO] = []
    var provider: FootballSourceInfo?
    var isLoading = false
    var isWriting = false
    var isOffline = false
    var errorKey: L10nKey?
    var conflict: ConflictResponse?
    var notice: L10nKey?
    private var pendingKeys: [String: UUID] = [:]
    private let cache: ModelContainer?
    private var context: ModelContext? { cache?.mainContext }
    var canEdit: Bool { workspace.role != "viewer" && !isOffline }
    var timeZone: TimeZone { TimeZone(identifier: workspace.timezone ?? "UTC") ?? TimeZone(secondsFromGMT: 0)! }
    var calendar: Calendar { var value = Calendar(identifier: .gregorian); value.timeZone = timeZone; return value }
    var path: String { "v1/workspaces/\(workspace.id.uuidString.lowercased())" }

    init(auth: AuthViewModel, workspace: WorkspaceSummary) {
        self.auth = auth; self.workspace = workspace
        cache = try? ServerCache.container(accountId: auth.admin?.id)
    }
    private func cached(_ key: String) throws -> CachedScreenSnapshot? {
        var query = FetchDescriptor<CachedScreenSnapshot>(predicate: #Predicate { $0.key == key })
        query.fetchLimit = 1
        return try context?.fetch(query).first
    }
    private func saveCache(_ data: Data, key: String) throws {
        guard let context else { return }
        if let row = try cached(key) { row.payload = data; row.savedAt = Date() }
        else { context.insert(CachedScreenSnapshot(key: key, payload: data)) }
        try context.save()
    }
    func get<T: Decodable>(_ suffix: String, as type: T.Type = T.self) async throws -> T {
        let url = path + suffix
        do {
            let data = try await auth.send(url)
            let value = try WireCodec.decoder().decode(T.self, from: data)
            isOffline = false
            try? saveCache(data, key: url)
            return value
        } catch let error as URLError {
            if error.code == .cancelled { throw CancellationError() }
            isOffline = true
            if let data = try? cached(url)?.payload { return try WireCodec.decoder().decode(T.self, from: data) }
            throw error
        }
    }
    @discardableResult
    func write(_ suffix: String, method: String = "POST", body: [String: Any]) async throws -> Data {
        guard canEdit, !isWriting else { throw AuthClientError.http(403) }
        let data = try JSONSerialization.data(withJSONObject: body, options: [.sortedKeys])
        let identity = method + suffix + data.base64EncodedString()
        let key = pendingKeys[identity] ?? UUID()
        pendingKeys[identity] = key
        isWriting = true; errorKey = nil; conflict = nil; notice = nil
        defer { isWriting = false }
        do {
            let response = try await auth.send(path + suffix, method: method, body: data, key: key)
            pendingKeys.removeValue(forKey: identity)
            return response
        } catch { record(error); throw error }
    }
    func record(_ error: Error) {
        if error is CancellationError { return }
        if case AuthClientError.versionConflict(let data) = error {
            conflict = try? WireCodec.decoder().decode(ConflictResponse.self, from: data)
            errorKey = .conflictTitle
        } else if case AuthClientError.api(let code, _) = error {
            errorKey = L10nKey.apiError(code) ?? .errorRequestFailed
        } else if error is URLError { errorKey = .syncOffline }
        else { errorKey = .errorRequestFailed }
    }
    func reload() async {
        guard !isLoading else { return }
        isLoading = true
        defer { isLoading = false }
        do {
            leagues = try await get("/leagues")
            teams = try await get("/teams")
            var all: [MatchDTO] = []; var ids = Set<UUID>(); var cursor: UUID?
            repeat {
                let feed: MatchFeed = try await get("/matches" + (cursor.map { "?cursor=\($0.uuidString.lowercased())" } ?? ""))
                all += feed.items; ids.formUnion(feed.followedMatchIds); cursor = feed.nextCursor
            } while cursor != nil
            matches = all; followed = ids
            if !isOffline { let overview: SyncOverview = try await get("/sync/status"); jobs = overview.jobs; provider = overview.provider }
        } catch { record(error) }
    }
    func sync(_ type: String = "competitions") async {
        do { try await write("/sync", body: ["type": type]); notice = .syncQueued }
        catch { record(error) }
    }
    func follow(_ league: LeagueDTO) async {
        do {
            try await write("/leagues/\(league.id)/follow", body: ["expectedVersion": league.version, "isFollowed": !league.isFollowed])
            if !league.isFollowed { await sync("fixtures") }
            await reload()
        } catch { record(error) }
    }
    func follow(_ match: MatchDTO) async {
        do { try await write("/matches/\(match.id)/follow", body: ["expectedVersion": match.version, "isFollowed": !followed.contains(match.id)]); await reload() }
        catch { record(error) }
    }
    func playerName(_ id: UUID, in detail: MatchDetail) -> String { detail.players.first { $0.id == id }?.name ?? "—" }
}

extension MatchDTO: Identifiable {}
extension LeagueDTO: Identifiable {}
extension TeamDTO: Identifiable {}
extension PlayerDTO: Identifiable {}
extension ScoreOddDTO: Identifiable {}
extension BetEntryDTO: Identifiable {}

@MainActor
enum EntryFormatting {
    static func scaledMultiplier(_ text: String) -> Int64? {
        let raw = text.trimmingCharacters(in: .whitespaces).replacingOccurrences(of: ",", with: ".")
        guard raw.range(of: #"^[0-9]+(?:\.[0-9]{1,2})?$"#, options: .regularExpression) != nil,
              let decimal = Decimal(string: raw, locale: Locale(identifier: "en_US_POSIX")) else { return nil }
        let value = decimal * 100
        guard value > 0, value <= 100_000_000 else { return nil }
        return NSDecimalNumber(decimal: value).int64Value
    }
    static func multiplier(_ value: Int64, language: LanguageManager) -> String { language.decimal(Decimal(value) / 100) }
    static func score(_ odd: ScoreOddDTO, language: LanguageManager) -> String { odd.isOtherScore ? language.text(.oddsOther) : "\(odd.homeScore ?? 0)–\(odd.awayScore ?? 0)" }
    static func status(_ status: MatchStatus) -> L10nKey {
        switch status {
        case .upcoming: .statusMatchUpcoming
        case .live: .statusMatchLive
        case .finished: .statusMatchFinished
        case .postponed: .statusMatchPostponed
        case .cancelled: .statusMatchCancelled
        }
    }
}
