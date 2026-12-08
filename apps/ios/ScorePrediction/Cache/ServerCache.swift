import Foundation
import SwiftData

@Model
final class CachedScreenSnapshot {
    @Attribute(.unique) var key: String
    var payload: Data
    var savedAt: Date
    init(key: String, payload: Data) { self.key = key; self.payload = payload; self.savedAt = Date() }
}

@Model
final class CachedWorkspace {
    @Attribute(.unique) var cacheKey: String
    var serverId: UUID
    var workspaceId: UUID?
    var version: Int
    var updatedAt: Date
    var deletedAt: Date?
    var payload: Data

    @MainActor
    init(dto: WorkspaceDTO, payload: Data) {
        self.cacheKey = CacheMapper.key(dto)
        self.serverId = dto.id
        self.workspaceId = dto.cacheScopeId
        self.version = dto.version
        self.updatedAt = dto.updatedAt
        self.deletedAt = dto.deletedAt
        self.payload = payload
    }
}

@Model
final class CachedAdminProfile {
    @Attribute(.unique) var cacheKey: String
    var serverId: UUID
    var workspaceId: UUID?
    var version: Int
    var updatedAt: Date
    var deletedAt: Date?
    var payload: Data

    @MainActor
    init(dto: AdminProfileDTO, payload: Data) {
        self.cacheKey = CacheMapper.key(dto)
        self.serverId = dto.id
        self.workspaceId = dto.cacheScopeId
        self.version = dto.version
        self.updatedAt = dto.updatedAt
        self.deletedAt = dto.deletedAt
        self.payload = payload
    }
}

@Model
final class CachedMembership {
    @Attribute(.unique) var cacheKey: String
    var serverId: UUID
    var workspaceId: UUID?
    var version: Int
    var updatedAt: Date
    var deletedAt: Date?
    var payload: Data

    @MainActor
    init(dto: MembershipDTO, payload: Data) {
        self.cacheKey = CacheMapper.key(dto)
        self.serverId = dto.id
        self.workspaceId = dto.cacheScopeId
        self.version = dto.version
        self.updatedAt = dto.updatedAt
        self.deletedAt = dto.deletedAt
        self.payload = payload
    }
}

@Model
final class CachedLeague {
    @Attribute(.unique) var cacheKey: String
    var serverId: UUID
    var workspaceId: UUID?
    var version: Int
    var updatedAt: Date
    var deletedAt: Date?
    var payload: Data

    @MainActor
    init(dto: LeagueDTO, payload: Data) {
        self.cacheKey = CacheMapper.key(dto)
        self.serverId = dto.id
        self.workspaceId = dto.cacheScopeId
        self.version = dto.version
        self.updatedAt = dto.updatedAt
        self.deletedAt = dto.deletedAt
        self.payload = payload
    }
}

@Model
final class CachedTeam {
    @Attribute(.unique) var cacheKey: String
    var serverId: UUID
    var workspaceId: UUID?
    var version: Int
    var updatedAt: Date
    var deletedAt: Date?
    var payload: Data

    @MainActor
    init(dto: TeamDTO, payload: Data) {
        self.cacheKey = CacheMapper.key(dto)
        self.serverId = dto.id
        self.workspaceId = dto.cacheScopeId
        self.version = dto.version
        self.updatedAt = dto.updatedAt
        self.deletedAt = dto.deletedAt
        self.payload = payload
    }
}

@Model
final class CachedMatch {
    @Attribute(.unique) var cacheKey: String
    var serverId: UUID
    var workspaceId: UUID?
    var version: Int
    var updatedAt: Date
    var deletedAt: Date?
    var payload: Data

    @MainActor
    init(dto: MatchDTO, payload: Data) {
        self.cacheKey = CacheMapper.key(dto)
        self.serverId = dto.id
        self.workspaceId = dto.cacheScopeId
        self.version = dto.version
        self.updatedAt = dto.updatedAt
        self.deletedAt = dto.deletedAt
        self.payload = payload
    }
}

@Model
final class CachedScoreOdd {
    @Attribute(.unique) var cacheKey: String
    var serverId: UUID
    var workspaceId: UUID?
    var version: Int
    var updatedAt: Date
    var deletedAt: Date?
    var payload: Data

    @MainActor
    init(dto: ScoreOddDTO, payload: Data) {
        self.cacheKey = CacheMapper.key(dto)
        self.serverId = dto.id
        self.workspaceId = dto.cacheScopeId
        self.version = dto.version
        self.updatedAt = dto.updatedAt
        self.deletedAt = dto.deletedAt
        self.payload = payload
    }
}

@Model
final class CachedPlayer {
    @Attribute(.unique) var cacheKey: String
    var serverId: UUID
    var workspaceId: UUID?
    var version: Int
    var updatedAt: Date
    var deletedAt: Date?
    var payload: Data

    @MainActor
    init(dto: PlayerDTO, payload: Data) {
        self.cacheKey = CacheMapper.key(dto)
        self.serverId = dto.id
        self.workspaceId = dto.cacheScopeId
        self.version = dto.version
        self.updatedAt = dto.updatedAt
        self.deletedAt = dto.deletedAt
        self.payload = payload
    }
}

@Model
final class CachedBetEntry {
    @Attribute(.unique) var cacheKey: String
    var serverId: UUID
    var workspaceId: UUID?
    var version: Int
    var updatedAt: Date
    var deletedAt: Date?
    var payload: Data

    @MainActor
    init(dto: BetEntryDTO, payload: Data) {
        self.cacheKey = CacheMapper.key(dto)
        self.serverId = dto.id
        self.workspaceId = dto.cacheScopeId
        self.version = dto.version
        self.updatedAt = dto.updatedAt
        self.deletedAt = dto.deletedAt
        self.payload = payload
    }
}

@Model
final class CachedAuditEvent {
    @Attribute(.unique) var cacheKey: String
    var serverId: UUID
    var workspaceId: UUID?
    var version: Int
    var updatedAt: Date
    var deletedAt: Date?
    var payload: Data

    @MainActor
    init(dto: AuditEventDTO, payload: Data) {
        self.cacheKey = CacheMapper.key(dto)
        self.serverId = dto.id
        self.workspaceId = dto.cacheScopeId
        self.version = dto.version
        self.updatedAt = dto.updatedAt
        self.deletedAt = dto.deletedAt
        self.payload = payload
    }
}

@Model
final class CachedDailyReportExport {
    @Attribute(.unique) var cacheKey: String
    var serverId: UUID
    var workspaceId: UUID?
    var version: Int
    var updatedAt: Date
    var deletedAt: Date?
    var payload: Data

    @MainActor
    init(dto: DailyReportExportDTO, payload: Data) {
        self.cacheKey = CacheMapper.key(dto)
        self.serverId = dto.id
        self.workspaceId = dto.cacheScopeId
        self.version = dto.version
        self.updatedAt = dto.updatedAt
        self.deletedAt = dto.deletedAt
        self.payload = payload
    }
}

@Model
final class CachedSyncJob {
    @Attribute(.unique) var cacheKey: String
    var serverId: UUID
    var workspaceId: UUID?
    var version: Int
    var updatedAt: Date
    var deletedAt: Date?
    var payload: Data

    @MainActor
    init(dto: SyncJobDTO, payload: Data) {
        self.cacheKey = CacheMapper.key(dto)
        self.serverId = dto.id
        self.workspaceId = dto.cacheScopeId
        self.version = dto.version
        self.updatedAt = dto.updatedAt
        self.deletedAt = dto.deletedAt
        self.payload = payload
    }
}

@Model
final class CachedSessionInfo {
    @Attribute(.unique) var cacheKey: String
    var serverId: UUID
    var workspaceId: UUID?
    var version: Int
    var updatedAt: Date
    var deletedAt: Date?
    var payload: Data

    @MainActor
    init(dto: SessionInfoDTO, payload: Data) {
        self.cacheKey = CacheMapper.key(dto)
        self.serverId = dto.id
        self.workspaceId = dto.cacheScopeId
        self.version = dto.version
        self.updatedAt = dto.updatedAt
        self.deletedAt = dto.deletedAt
        self.payload = payload
    }
}

enum CacheWriteResult { case inserted, updated, unchanged, ignoredOlderVersion }
enum CacheMappingError: Error { case conflictingSnapshot, missingAccountScope }

@MainActor
enum CacheMapper {
    static func key<T: ServerCacheDTO>(_ dto: T) -> String {
        "\(dto.cacheScopeId?.uuidString.lowercased() ?? "global")/\(dto.id.uuidString.lowercased())"
    }

    @discardableResult
    static func apply(_ dto: WorkspaceDTO, in context: ModelContext) throws -> CacheWriteResult {
        let key = key(dto)
        var query = FetchDescriptor<CachedWorkspace>(predicate: #Predicate { $0.cacheKey == key })
        query.fetchLimit = 1
        let payload = try WireCodec.encoder().encode(dto)
        if let cached = try context.fetch(query).first {
            if cached.version > dto.version { return .ignoredOlderVersion }
            if cached.version == dto.version {
                guard cached.payload == payload else { throw CacheMappingError.conflictingSnapshot }
                return .unchanged
            }
            cached.payload = payload
            cached.version = dto.version
            cached.updatedAt = dto.updatedAt
            cached.deletedAt = dto.deletedAt
            try context.save()
            return .updated
        }
        context.insert(CachedWorkspace(dto: dto, payload: payload))
        try context.save()
        return .inserted
    }

    @discardableResult
    static func apply(_ dto: AdminProfileDTO, in context: ModelContext) throws -> CacheWriteResult {
        let key = key(dto)
        var query = FetchDescriptor<CachedAdminProfile>(predicate: #Predicate { $0.cacheKey == key })
        query.fetchLimit = 1
        let payload = try WireCodec.encoder().encode(dto)
        if let cached = try context.fetch(query).first {
            if cached.version > dto.version { return .ignoredOlderVersion }
            if cached.version == dto.version {
                guard cached.payload == payload else { throw CacheMappingError.conflictingSnapshot }
                return .unchanged
            }
            cached.payload = payload
            cached.version = dto.version
            cached.updatedAt = dto.updatedAt
            cached.deletedAt = dto.deletedAt
            try context.save()
            return .updated
        }
        context.insert(CachedAdminProfile(dto: dto, payload: payload))
        try context.save()
        return .inserted
    }

    @discardableResult
    static func apply(_ dto: MembershipDTO, in context: ModelContext) throws -> CacheWriteResult {
        let key = key(dto)
        var query = FetchDescriptor<CachedMembership>(predicate: #Predicate { $0.cacheKey == key })
        query.fetchLimit = 1
        let payload = try WireCodec.encoder().encode(dto)
        if let cached = try context.fetch(query).first {
            if cached.version > dto.version { return .ignoredOlderVersion }
            if cached.version == dto.version {
                guard cached.payload == payload else { throw CacheMappingError.conflictingSnapshot }
                return .unchanged
            }
            cached.payload = payload
            cached.version = dto.version
            cached.updatedAt = dto.updatedAt
            cached.deletedAt = dto.deletedAt
            try context.save()
            return .updated
        }
        context.insert(CachedMembership(dto: dto, payload: payload))
        try context.save()
        return .inserted
    }

    @discardableResult
    static func apply(_ dto: LeagueDTO, in context: ModelContext) throws -> CacheWriteResult {
        let key = key(dto)
        var query = FetchDescriptor<CachedLeague>(predicate: #Predicate { $0.cacheKey == key })
        query.fetchLimit = 1
        let payload = try WireCodec.encoder().encode(dto)
        if let cached = try context.fetch(query).first {
            if cached.version > dto.version { return .ignoredOlderVersion }
            if cached.version == dto.version {
                guard cached.payload == payload else { throw CacheMappingError.conflictingSnapshot }
                return .unchanged
            }
            cached.payload = payload
            cached.version = dto.version
            cached.updatedAt = dto.updatedAt
            cached.deletedAt = dto.deletedAt
            try context.save()
            return .updated
        }
        context.insert(CachedLeague(dto: dto, payload: payload))
        try context.save()
        return .inserted
    }

    @discardableResult
    static func apply(_ dto: TeamDTO, in context: ModelContext) throws -> CacheWriteResult {
        let key = key(dto)
        var query = FetchDescriptor<CachedTeam>(predicate: #Predicate { $0.cacheKey == key })
        query.fetchLimit = 1
        let payload = try WireCodec.encoder().encode(dto)
        if let cached = try context.fetch(query).first {
            if cached.version > dto.version { return .ignoredOlderVersion }
            if cached.version == dto.version {
                guard cached.payload == payload else { throw CacheMappingError.conflictingSnapshot }
                return .unchanged
            }
            cached.payload = payload
            cached.version = dto.version
            cached.updatedAt = dto.updatedAt
            cached.deletedAt = dto.deletedAt
            try context.save()
            return .updated
        }
        context.insert(CachedTeam(dto: dto, payload: payload))
        try context.save()
        return .inserted
    }

    @discardableResult
    static func apply(_ dto: MatchDTO, in context: ModelContext) throws -> CacheWriteResult {
        let key = key(dto)
        var query = FetchDescriptor<CachedMatch>(predicate: #Predicate { $0.cacheKey == key })
        query.fetchLimit = 1
        let payload = try WireCodec.encoder().encode(dto)
        if let cached = try context.fetch(query).first {
            if cached.version > dto.version { return .ignoredOlderVersion }
            if cached.version == dto.version {
                guard cached.payload == payload else { throw CacheMappingError.conflictingSnapshot }
                return .unchanged
            }
            cached.payload = payload
            cached.version = dto.version
            cached.updatedAt = dto.updatedAt
            cached.deletedAt = dto.deletedAt
            try context.save()
            return .updated
        }
        context.insert(CachedMatch(dto: dto, payload: payload))
        try context.save()
        return .inserted
    }

    @discardableResult
    static func apply(_ dto: ScoreOddDTO, in context: ModelContext) throws -> CacheWriteResult {
        let key = key(dto)
        var query = FetchDescriptor<CachedScoreOdd>(predicate: #Predicate { $0.cacheKey == key })
        query.fetchLimit = 1
        let payload = try WireCodec.encoder().encode(dto)
        if let cached = try context.fetch(query).first {
            if cached.version > dto.version { return .ignoredOlderVersion }
            if cached.version == dto.version {
                guard cached.payload == payload else { throw CacheMappingError.conflictingSnapshot }
                return .unchanged
            }
            cached.payload = payload
            cached.version = dto.version
            cached.updatedAt = dto.updatedAt
            cached.deletedAt = dto.deletedAt
            try context.save()
            return .updated
        }
        context.insert(CachedScoreOdd(dto: dto, payload: payload))
        try context.save()
        return .inserted
    }

    @discardableResult
    static func apply(_ dto: PlayerDTO, in context: ModelContext) throws -> CacheWriteResult {
        let key = key(dto)
        var query = FetchDescriptor<CachedPlayer>(predicate: #Predicate { $0.cacheKey == key })
        query.fetchLimit = 1
        let payload = try WireCodec.encoder().encode(dto)
        if let cached = try context.fetch(query).first {
            if cached.version > dto.version { return .ignoredOlderVersion }
            if cached.version == dto.version {
                guard cached.payload == payload else { throw CacheMappingError.conflictingSnapshot }
                return .unchanged
            }
            cached.payload = payload
            cached.version = dto.version
            cached.updatedAt = dto.updatedAt
            cached.deletedAt = dto.deletedAt
            try context.save()
            return .updated
        }
        context.insert(CachedPlayer(dto: dto, payload: payload))
        try context.save()
        return .inserted
    }

    @discardableResult
    static func apply(_ dto: BetEntryDTO, in context: ModelContext) throws -> CacheWriteResult {
        let key = key(dto)
        var query = FetchDescriptor<CachedBetEntry>(predicate: #Predicate { $0.cacheKey == key })
        query.fetchLimit = 1
        let payload = try WireCodec.encoder().encode(dto)
        if let cached = try context.fetch(query).first {
            if cached.version > dto.version { return .ignoredOlderVersion }
            if cached.version == dto.version {
                guard cached.payload == payload else { throw CacheMappingError.conflictingSnapshot }
                return .unchanged
            }
            cached.payload = payload
            cached.version = dto.version
            cached.updatedAt = dto.updatedAt
            cached.deletedAt = dto.deletedAt
            try context.save()
            return .updated
        }
        context.insert(CachedBetEntry(dto: dto, payload: payload))
        try context.save()
        return .inserted
    }

    @discardableResult
    static func apply(_ dto: AuditEventDTO, in context: ModelContext) throws -> CacheWriteResult {
        let key = key(dto)
        var query = FetchDescriptor<CachedAuditEvent>(predicate: #Predicate { $0.cacheKey == key })
        query.fetchLimit = 1
        let payload = try WireCodec.encoder().encode(dto)
        if let cached = try context.fetch(query).first {
            if cached.version > dto.version { return .ignoredOlderVersion }
            if cached.version == dto.version {
                guard cached.payload == payload else { throw CacheMappingError.conflictingSnapshot }
                return .unchanged
            }
            cached.payload = payload
            cached.version = dto.version
            cached.updatedAt = dto.updatedAt
            cached.deletedAt = dto.deletedAt
            try context.save()
            return .updated
        }
        context.insert(CachedAuditEvent(dto: dto, payload: payload))
        try context.save()
        return .inserted
    }

    @discardableResult
    static func apply(_ dto: DailyReportExportDTO, in context: ModelContext) throws -> CacheWriteResult {
        let key = key(dto)
        var query = FetchDescriptor<CachedDailyReportExport>(predicate: #Predicate { $0.cacheKey == key })
        query.fetchLimit = 1
        let payload = try WireCodec.encoder().encode(dto)
        if let cached = try context.fetch(query).first {
            if cached.version > dto.version { return .ignoredOlderVersion }
            if cached.version == dto.version {
                guard cached.payload == payload else { throw CacheMappingError.conflictingSnapshot }
                return .unchanged
            }
            cached.payload = payload
            cached.version = dto.version
            cached.updatedAt = dto.updatedAt
            cached.deletedAt = dto.deletedAt
            try context.save()
            return .updated
        }
        context.insert(CachedDailyReportExport(dto: dto, payload: payload))
        try context.save()
        return .inserted
    }

    @discardableResult
    static func apply(_ dto: SyncJobDTO, in context: ModelContext) throws -> CacheWriteResult {
        let key = key(dto)
        var query = FetchDescriptor<CachedSyncJob>(predicate: #Predicate { $0.cacheKey == key })
        query.fetchLimit = 1
        let payload = try WireCodec.encoder().encode(dto)
        if let cached = try context.fetch(query).first {
            if cached.version > dto.version { return .ignoredOlderVersion }
            if cached.version == dto.version {
                guard cached.payload == payload else { throw CacheMappingError.conflictingSnapshot }
                return .unchanged
            }
            cached.payload = payload
            cached.version = dto.version
            cached.updatedAt = dto.updatedAt
            cached.deletedAt = dto.deletedAt
            try context.save()
            return .updated
        }
        context.insert(CachedSyncJob(dto: dto, payload: payload))
        try context.save()
        return .inserted
    }

    @discardableResult
    static func apply(_ dto: SessionInfoDTO, in context: ModelContext) throws -> CacheWriteResult {
        let key = key(dto)
        var query = FetchDescriptor<CachedSessionInfo>(predicate: #Predicate { $0.cacheKey == key })
        query.fetchLimit = 1
        let payload = try WireCodec.encoder().encode(dto)
        if let cached = try context.fetch(query).first {
            if cached.version > dto.version { return .ignoredOlderVersion }
            if cached.version == dto.version {
                guard cached.payload == payload else { throw CacheMappingError.conflictingSnapshot }
                return .unchanged
            }
            cached.payload = payload
            cached.version = dto.version
            cached.updatedAt = dto.updatedAt
            cached.deletedAt = dto.deletedAt
            try context.save()
            return .updated
        }
        context.insert(CachedSessionInfo(dto: dto, payload: payload))
        try context.save()
        return .inserted
    }

}

@MainActor
enum ServerCache {
    static func container(inMemory: Bool = false, accountId: UUID? = nil) throws -> ModelContainer {
        guard inMemory || accountId != nil else { throw CacheMappingError.missingAccountScope }
        let schema = Schema([CachedScreenSnapshot.self, CachedWorkspace.self, CachedAdminProfile.self, CachedMembership.self, CachedLeague.self, CachedTeam.self, CachedMatch.self, CachedScoreOdd.self, CachedPlayer.self, CachedBetEntry.self, CachedAuditEvent.self, CachedDailyReportExport.self, CachedSyncJob.self, CachedSessionInfo.self])
        // No implicit iCloud synchronization: the backend remains authoritative.
        let name = accountId.map { "scoreprediction-cache-\($0.uuidString.lowercased())" } ?? "scoreprediction-cache"
        let configuration: ModelConfiguration
        if inMemory {
            configuration = ModelConfiguration(name, schema: schema, isStoredInMemoryOnly: true, cloudKitDatabase: .none)
        } else {
            let url = storeURL(for: accountId!)
            try FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
            configuration = ModelConfiguration(name, schema: schema, url: url, cloudKitDatabase: .none)
        }
        return try ModelContainer(for: schema, configurations: [configuration])
    }
    static func storeURL(for accountId: UUID) -> URL {
        URL.cachesDirectory.appending(path: "ScorePrediction", directoryHint: .isDirectory)
            .appending(path: "\(accountId.uuidString.lowercased()).store")
    }

}

