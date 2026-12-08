import Foundation

enum Sport: String, Codable, Sendable {
    case `football`
}

enum MatchStatus: String, Codable, Sendable {
    case `upcoming`
    case `live`
    case `finished`
    case `postponed`
    case `cancelled`
}

enum ProviderPeriod: String, Codable, Sendable {
    case `notStarted`
    case `firstHalf`
    case `halftime`
    case `secondHalf`
    case `finished`
}

enum BettingStatus: String, Codable, Sendable {
    case `open`
    case `locked`
    case `suspended`
    case `settled`
}

enum ResultSource: String, Codable, Sendable {
    case `api`
    case `manualOverride`
}

enum ResultType: String, Codable, Sendable {
    case `exactScore`
    case `otherScore`
    case `cancelled`
    case `undecided`
}

enum OddSource: String, Codable, Sendable {
    case `manual`
    case `template`
    case `ocr`
}

enum PayoutRoundingMode: String, Codable, Sendable {
    case `halfUp`
    case `down`
    case `up`
}

enum BetStatus: String, Codable, Sendable {
    case `pending`
    case `won`
    case `lost`
    case `voided`
}

enum ReportFormat: String, Codable, Sendable {
    case `xlsx`
    case `csv`
}

enum ReportStatus: String, Codable, Sendable {
    case `queued`
    case `generating`
    case `completed`
    case `failed`
}

enum SyncJobType: String, Codable, Sendable {
    case `competitions`
    case `fixtures`
    case `liveScores`
    case `finalScores`
    case `settlement`
    case `dailyReport`
    case `tokenCleanup`
}

enum SyncJobStatus: String, Codable, Sendable {
    case `queued`
    case `running`
    case `completed`
    case `failed`
    case `deadLetter`
}

enum MemberRole: String, Codable, Sendable {
    case `owner`
    case `admin`
    case `viewer`
}

protocol ServerCacheDTO: Codable {
    var id: UUID { get }
    var version: Int { get }
    var updatedAt: Date { get }
    var deletedAt: Date? { get }
    var cacheScopeId: UUID? { get }
}

struct WorkspaceDTO: Codable, Equatable, Sendable, ServerCacheDTO {
    let timezone: String?
    let id: UUID
    let version: Int
    let createdAt: Date
    let updatedAt: Date
    let deletedAt: Date?
    let name: String
    let createdByAdminId: UUID?
    let updatedByAdminId: UUID?
    func encode(to encoder: Encoder) throws {
        var container = encoder.container(keyedBy: CodingKeys.self)
        try container.encodeIfPresent(timezone, forKey: .timezone)
        try container.encode(id, forKey: .id)
        try container.encode(version, forKey: .version)
        try container.encode(createdAt, forKey: .createdAt)
        try container.encode(updatedAt, forKey: .updatedAt)
        try container.encode(deletedAt, forKey: .deletedAt)
        try container.encode(name, forKey: .name)
        try container.encode(createdByAdminId, forKey: .createdByAdminId)
        try container.encode(updatedByAdminId, forKey: .updatedByAdminId)
    }

    var cacheScopeId: UUID? { id }
}

struct AdminProfileDTO: Codable, Equatable, Sendable, ServerCacheDTO {
    let updatedByAdminId: UUID?
    let id: UUID
    let version: Int
    let createdAt: Date
    let updatedAt: Date
    let deletedAt: Date?
    let email: String
    let displayName: String
    let lastSeenAt: Date?
    func encode(to encoder: Encoder) throws {
        var container = encoder.container(keyedBy: CodingKeys.self)
        try container.encode(updatedByAdminId, forKey: .updatedByAdminId)
        try container.encode(id, forKey: .id)
        try container.encode(version, forKey: .version)
        try container.encode(createdAt, forKey: .createdAt)
        try container.encode(updatedAt, forKey: .updatedAt)
        try container.encode(deletedAt, forKey: .deletedAt)
        try container.encode(email, forKey: .email)
        try container.encode(displayName, forKey: .displayName)
        try container.encode(lastSeenAt, forKey: .lastSeenAt)
    }

    var cacheScopeId: UUID? { nil }
}

struct MembershipDTO: Codable, Equatable, Sendable, ServerCacheDTO {
    let id: UUID
    let version: Int
    let createdAt: Date
    let updatedAt: Date
    let deletedAt: Date?
    let workspaceId: UUID
    let createdByAdminId: UUID?
    let updatedByAdminId: UUID?
    let adminId: UUID
    let role: MemberRole
    func encode(to encoder: Encoder) throws {
        var container = encoder.container(keyedBy: CodingKeys.self)
        try container.encode(id, forKey: .id)
        try container.encode(version, forKey: .version)
        try container.encode(createdAt, forKey: .createdAt)
        try container.encode(updatedAt, forKey: .updatedAt)
        try container.encode(deletedAt, forKey: .deletedAt)
        try container.encode(workspaceId, forKey: .workspaceId)
        try container.encode(createdByAdminId, forKey: .createdByAdminId)
        try container.encode(updatedByAdminId, forKey: .updatedByAdminId)
        try container.encode(adminId, forKey: .adminId)
        try container.encode(role, forKey: .role)
    }

    var cacheScopeId: UUID? { workspaceId }
}

struct LeagueDTO: Codable, Equatable, Sendable, ServerCacheDTO {
    let id: UUID
    let version: Int
    let createdAt: Date
    let updatedAt: Date
    let deletedAt: Date?
    let workspaceId: UUID
    let createdByAdminId: UUID?
    let updatedByAdminId: UUID?
    let name: String
    let season: String?
    let sport: Sport
    let isFollowed: Bool
    let iconName: String?
    let isArchived: Bool
    let provider: String?
    let externalId: String?
    func encode(to encoder: Encoder) throws {
        var container = encoder.container(keyedBy: CodingKeys.self)
        try container.encode(id, forKey: .id)
        try container.encode(version, forKey: .version)
        try container.encode(createdAt, forKey: .createdAt)
        try container.encode(updatedAt, forKey: .updatedAt)
        try container.encode(deletedAt, forKey: .deletedAt)
        try container.encode(workspaceId, forKey: .workspaceId)
        try container.encode(createdByAdminId, forKey: .createdByAdminId)
        try container.encode(updatedByAdminId, forKey: .updatedByAdminId)
        try container.encode(name, forKey: .name)
        try container.encode(season, forKey: .season)
        try container.encode(sport, forKey: .sport)
        try container.encode(isFollowed, forKey: .isFollowed)
        try container.encode(iconName, forKey: .iconName)
        try container.encode(isArchived, forKey: .isArchived)
        try container.encode(provider, forKey: .provider)
        try container.encode(externalId, forKey: .externalId)
    }

    var cacheScopeId: UUID? { workspaceId }
}

struct TeamDTO: Codable, Equatable, Sendable, ServerCacheDTO {
    let id: UUID
    let version: Int
    let createdAt: Date
    let updatedAt: Date
    let deletedAt: Date?
    let workspaceId: UUID
    let createdByAdminId: UUID?
    let updatedByAdminId: UUID?
    let name: String
    let logoUrl: String?
    let provider: String?
    let externalId: String?
    func encode(to encoder: Encoder) throws {
        var container = encoder.container(keyedBy: CodingKeys.self)
        try container.encode(id, forKey: .id)
        try container.encode(version, forKey: .version)
        try container.encode(createdAt, forKey: .createdAt)
        try container.encode(updatedAt, forKey: .updatedAt)
        try container.encode(deletedAt, forKey: .deletedAt)
        try container.encode(workspaceId, forKey: .workspaceId)
        try container.encode(createdByAdminId, forKey: .createdByAdminId)
        try container.encode(updatedByAdminId, forKey: .updatedByAdminId)
        try container.encode(name, forKey: .name)
        try container.encode(logoUrl, forKey: .logoUrl)
        try container.encode(provider, forKey: .provider)
        try container.encode(externalId, forKey: .externalId)
    }

    var cacheScopeId: UUID? { workspaceId }
}

struct MatchDTO: Codable, Equatable, Sendable, ServerCacheDTO {
    let id: UUID
    let version: Int
    let createdAt: Date
    let updatedAt: Date
    let deletedAt: Date?
    let workspaceId: UUID
    let createdByAdminId: UUID?
    let updatedByAdminId: UUID?
    let leagueId: UUID?
    let homeTeamId: UUID?
    let awayTeamId: UUID?
    let homeTeam: String
    let awayTeam: String
    let matchDate: Date
    let provider: String?
    let externalId: String?
    let matchStatus: MatchStatus
    let bettingStatus: BettingStatus
    let providerPeriod: ProviderPeriod
    let providerLastUpdatedAt: Date?
    let isExtraTime: Bool
    let isPenaltyShootout: Bool
    let actualHomeScore: Int?
    let actualAwayScore: Int?
    let providerHomeScoreRaw: Int?
    let providerAwayScoreRaw: Int?
    let providerResultConfidence: Double?
    let resultSource: ResultSource
    let resultSyncedAt: Date?
    let resultType: ResultType
    let settledAt: Date?
    let notes: String?
    func encode(to encoder: Encoder) throws {
        var container = encoder.container(keyedBy: CodingKeys.self)
        try container.encode(id, forKey: .id)
        try container.encode(version, forKey: .version)
        try container.encode(createdAt, forKey: .createdAt)
        try container.encode(updatedAt, forKey: .updatedAt)
        try container.encode(deletedAt, forKey: .deletedAt)
        try container.encode(workspaceId, forKey: .workspaceId)
        try container.encode(createdByAdminId, forKey: .createdByAdminId)
        try container.encode(updatedByAdminId, forKey: .updatedByAdminId)
        try container.encode(leagueId, forKey: .leagueId)
        try container.encode(homeTeamId, forKey: .homeTeamId)
        try container.encode(awayTeamId, forKey: .awayTeamId)
        try container.encode(homeTeam, forKey: .homeTeam)
        try container.encode(awayTeam, forKey: .awayTeam)
        try container.encode(matchDate, forKey: .matchDate)
        try container.encode(provider, forKey: .provider)
        try container.encode(externalId, forKey: .externalId)
        try container.encode(matchStatus, forKey: .matchStatus)
        try container.encode(bettingStatus, forKey: .bettingStatus)
        try container.encode(providerPeriod, forKey: .providerPeriod)
        try container.encode(providerLastUpdatedAt, forKey: .providerLastUpdatedAt)
        try container.encode(isExtraTime, forKey: .isExtraTime)
        try container.encode(isPenaltyShootout, forKey: .isPenaltyShootout)
        try container.encode(actualHomeScore, forKey: .actualHomeScore)
        try container.encode(actualAwayScore, forKey: .actualAwayScore)
        try container.encode(providerHomeScoreRaw, forKey: .providerHomeScoreRaw)
        try container.encode(providerAwayScoreRaw, forKey: .providerAwayScoreRaw)
        try container.encode(providerResultConfidence, forKey: .providerResultConfidence)
        try container.encode(resultSource, forKey: .resultSource)
        try container.encode(resultSyncedAt, forKey: .resultSyncedAt)
        try container.encode(resultType, forKey: .resultType)
        try container.encode(settledAt, forKey: .settledAt)
        try container.encode(notes, forKey: .notes)
    }

    var cacheScopeId: UUID? { workspaceId }
}

struct ScoreOddDTO: Codable, Equatable, Sendable, ServerCacheDTO {
    let id: UUID
    let version: Int
    let createdAt: Date
    let updatedAt: Date
    let deletedAt: Date?
    let workspaceId: UUID
    let createdByAdminId: UUID?
    let updatedByAdminId: UUID?
    let matchId: UUID
    let homeScore: Int?
    let awayScore: Int?
    let isOtherScore: Bool
    let multiplier: PositiveInt64String
    let multiplierScale: MultiplierScale
    let displayOrder: Int
    let source: OddSource
    let sourceConfidence: Double?
    let isActive: Bool
    func encode(to encoder: Encoder) throws {
        var container = encoder.container(keyedBy: CodingKeys.self)
        try container.encode(id, forKey: .id)
        try container.encode(version, forKey: .version)
        try container.encode(createdAt, forKey: .createdAt)
        try container.encode(updatedAt, forKey: .updatedAt)
        try container.encode(deletedAt, forKey: .deletedAt)
        try container.encode(workspaceId, forKey: .workspaceId)
        try container.encode(createdByAdminId, forKey: .createdByAdminId)
        try container.encode(updatedByAdminId, forKey: .updatedByAdminId)
        try container.encode(matchId, forKey: .matchId)
        try container.encode(homeScore, forKey: .homeScore)
        try container.encode(awayScore, forKey: .awayScore)
        try container.encode(isOtherScore, forKey: .isOtherScore)
        try container.encode(multiplier, forKey: .multiplier)
        try container.encode(multiplierScale, forKey: .multiplierScale)
        try container.encode(displayOrder, forKey: .displayOrder)
        try container.encode(source, forKey: .source)
        try container.encode(sourceConfidence, forKey: .sourceConfidence)
        try container.encode(isActive, forKey: .isActive)
    }

    var cacheScopeId: UUID? { workspaceId }
}

struct PlayerDTO: Codable, Equatable, Sendable, ServerCacheDTO {
    let id: UUID
    let version: Int
    let createdAt: Date
    let updatedAt: Date
    let deletedAt: Date?
    let workspaceId: UUID
    let createdByAdminId: UUID?
    let updatedByAdminId: UUID?
    let name: String
    let normalizedName: String
    let note: String?
    let isArchived: Bool
    func encode(to encoder: Encoder) throws {
        var container = encoder.container(keyedBy: CodingKeys.self)
        try container.encode(id, forKey: .id)
        try container.encode(version, forKey: .version)
        try container.encode(createdAt, forKey: .createdAt)
        try container.encode(updatedAt, forKey: .updatedAt)
        try container.encode(deletedAt, forKey: .deletedAt)
        try container.encode(workspaceId, forKey: .workspaceId)
        try container.encode(createdByAdminId, forKey: .createdByAdminId)
        try container.encode(updatedByAdminId, forKey: .updatedByAdminId)
        try container.encode(name, forKey: .name)
        try container.encode(normalizedName, forKey: .normalizedName)
        try container.encode(note, forKey: .note)
        try container.encode(isArchived, forKey: .isArchived)
    }

    var cacheScopeId: UUID? { workspaceId }
}

struct BetEntryDTO: Codable, Equatable, Sendable, ServerCacheDTO {
    let id: UUID
    let version: Int
    let createdAt: Date
    let updatedAt: Date
    let deletedAt: Date?
    let workspaceId: UUID
    let createdByAdminId: UUID?
    let updatedByAdminId: UUID?
    let matchId: UUID
    let scoreOddId: UUID
    let playerId: UUID
    let coins: PositiveInt64String
    let multiplierSnapshot: PositiveInt64String
    let multiplierScale: MultiplierScale
    let payoutRoundingMode: PayoutRoundingMode
    let scoreLabelSnapshot: String
    let status: BetStatus
    let settledPayout: Int64String?
    let note: String?
    func encode(to encoder: Encoder) throws {
        var container = encoder.container(keyedBy: CodingKeys.self)
        try container.encode(id, forKey: .id)
        try container.encode(version, forKey: .version)
        try container.encode(createdAt, forKey: .createdAt)
        try container.encode(updatedAt, forKey: .updatedAt)
        try container.encode(deletedAt, forKey: .deletedAt)
        try container.encode(workspaceId, forKey: .workspaceId)
        try container.encode(createdByAdminId, forKey: .createdByAdminId)
        try container.encode(updatedByAdminId, forKey: .updatedByAdminId)
        try container.encode(matchId, forKey: .matchId)
        try container.encode(scoreOddId, forKey: .scoreOddId)
        try container.encode(playerId, forKey: .playerId)
        try container.encode(coins, forKey: .coins)
        try container.encode(multiplierSnapshot, forKey: .multiplierSnapshot)
        try container.encode(multiplierScale, forKey: .multiplierScale)
        try container.encode(payoutRoundingMode, forKey: .payoutRoundingMode)
        try container.encode(scoreLabelSnapshot, forKey: .scoreLabelSnapshot)
        try container.encode(status, forKey: .status)
        try container.encode(settledPayout, forKey: .settledPayout)
        try container.encode(note, forKey: .note)
    }

    var cacheScopeId: UUID? { workspaceId }
}

struct AuditEventDTO: Codable, Equatable, Sendable, ServerCacheDTO {
    let updatedByAdminId: UUID?
    let id: UUID
    let version: Int
    let createdAt: Date
    let updatedAt: Date
    let deletedAt: Date?
    let workspaceId: UUID?
    let actorId: UUID?
    let action: String
    let entityType: String
    let entityId: UUID?
    let summary: String
    let before: JSONValue?
    let after: JSONValue?
    func encode(to encoder: Encoder) throws {
        var container = encoder.container(keyedBy: CodingKeys.self)
        try container.encode(updatedByAdminId, forKey: .updatedByAdminId)
        try container.encode(id, forKey: .id)
        try container.encode(version, forKey: .version)
        try container.encode(createdAt, forKey: .createdAt)
        try container.encode(updatedAt, forKey: .updatedAt)
        try container.encode(deletedAt, forKey: .deletedAt)
        try container.encode(workspaceId, forKey: .workspaceId)
        try container.encode(actorId, forKey: .actorId)
        try container.encode(action, forKey: .action)
        try container.encode(entityType, forKey: .entityType)
        try container.encode(entityId, forKey: .entityId)
        try container.encode(summary, forKey: .summary)
        try container.encode(before, forKey: .before)
        try container.encode(after, forKey: .after)
    }

    var cacheScopeId: UUID? { workspaceId }
}

struct DailyReportExportDTO: Codable, Equatable, Sendable, ServerCacheDTO {
    let id: UUID
    let version: Int
    let createdAt: Date
    let updatedAt: Date
    let deletedAt: Date?
    let workspaceId: UUID
    let createdByAdminId: UUID?
    let updatedByAdminId: UUID?
    let reportDate: String
    let timezone: String
    let fileFormat: ReportFormat
    let generatedAt: Date?
    let generatedByAdminId: UUID?
    let snapshotVersion: String
    let fileChecksum: String?
    let status: ReportStatus
    let errorCode: String?
    func encode(to encoder: Encoder) throws {
        var container = encoder.container(keyedBy: CodingKeys.self)
        try container.encode(id, forKey: .id)
        try container.encode(version, forKey: .version)
        try container.encode(createdAt, forKey: .createdAt)
        try container.encode(updatedAt, forKey: .updatedAt)
        try container.encode(deletedAt, forKey: .deletedAt)
        try container.encode(workspaceId, forKey: .workspaceId)
        try container.encode(createdByAdminId, forKey: .createdByAdminId)
        try container.encode(updatedByAdminId, forKey: .updatedByAdminId)
        try container.encode(reportDate, forKey: .reportDate)
        try container.encode(timezone, forKey: .timezone)
        try container.encode(fileFormat, forKey: .fileFormat)
        try container.encode(generatedAt, forKey: .generatedAt)
        try container.encode(generatedByAdminId, forKey: .generatedByAdminId)
        try container.encode(snapshotVersion, forKey: .snapshotVersion)
        try container.encode(fileChecksum, forKey: .fileChecksum)
        try container.encode(status, forKey: .status)
        try container.encode(errorCode, forKey: .errorCode)
    }

    var cacheScopeId: UUID? { workspaceId }
}

struct SyncJobDTO: Codable, Equatable, Sendable, ServerCacheDTO {
    let id: UUID
    let version: Int
    let createdAt: Date
    let updatedAt: Date
    let deletedAt: Date?
    let workspaceId: UUID
    let createdByAdminId: UUID?
    let updatedByAdminId: UUID?
    let type: SyncJobType
    let provider: String?
    let idempotencyKey: String
    let status: SyncJobStatus
    let attempts: Int
    let maxAttempts: Int
    let availableAt: Date
    let lockedAt: Date?
    let finishedAt: Date?
    let lastErrorCode: String?
    let payload: JSONValue?
    func encode(to encoder: Encoder) throws {
        var container = encoder.container(keyedBy: CodingKeys.self)
        try container.encode(id, forKey: .id)
        try container.encode(version, forKey: .version)
        try container.encode(createdAt, forKey: .createdAt)
        try container.encode(updatedAt, forKey: .updatedAt)
        try container.encode(deletedAt, forKey: .deletedAt)
        try container.encode(workspaceId, forKey: .workspaceId)
        try container.encode(createdByAdminId, forKey: .createdByAdminId)
        try container.encode(updatedByAdminId, forKey: .updatedByAdminId)
        try container.encode(type, forKey: .type)
        try container.encode(provider, forKey: .provider)
        try container.encode(idempotencyKey, forKey: .idempotencyKey)
        try container.encode(status, forKey: .status)
        try container.encode(attempts, forKey: .attempts)
        try container.encode(maxAttempts, forKey: .maxAttempts)
        try container.encode(availableAt, forKey: .availableAt)
        try container.encode(lockedAt, forKey: .lockedAt)
        try container.encode(finishedAt, forKey: .finishedAt)
        try container.encode(lastErrorCode, forKey: .lastErrorCode)
        try container.encode(payload, forKey: .payload)
    }

    var cacheScopeId: UUID? { workspaceId }
}

struct SessionInfoDTO: Codable, Equatable, Sendable, ServerCacheDTO {
    let updatedByAdminId: UUID?
    let id: UUID
    let version: Int
    let createdAt: Date
    let updatedAt: Date
    let deletedAt: Date?
    let adminId: UUID
    let accessExpiresAt: Date
    let expiresAt: Date
    let revokedAt: Date?
    func encode(to encoder: Encoder) throws {
        var container = encoder.container(keyedBy: CodingKeys.self)
        try container.encode(updatedByAdminId, forKey: .updatedByAdminId)
        try container.encode(id, forKey: .id)
        try container.encode(version, forKey: .version)
        try container.encode(createdAt, forKey: .createdAt)
        try container.encode(updatedAt, forKey: .updatedAt)
        try container.encode(deletedAt, forKey: .deletedAt)
        try container.encode(adminId, forKey: .adminId)
        try container.encode(accessExpiresAt, forKey: .accessExpiresAt)
        try container.encode(expiresAt, forKey: .expiresAt)
        try container.encode(revokedAt, forKey: .revokedAt)
    }

    var cacheScopeId: UUID? { nil }
}


struct CreateMatchRequest: Codable, Sendable {
    let leagueId: UUID?
    let homeTeamId: UUID?
    let awayTeamId: UUID?
    let homeTeam: String
    let awayTeam: String
    let matchDate: Date
    let provider: String?
    let externalId: String?
}
struct UpdateMatchNotesRequest: Codable, Sendable { let expectedVersion: Int; let notes: String? }
struct MatchListResponseDTO: Codable, Sendable { let items: [MatchDTO]; let nextCursor: UUID? }
struct MatchVersionConflictDTO: Codable, Sendable {
    let code: String
    let details: Details
    struct Details: Codable, Sendable { let current: MatchDTO; let submitted: UpdateMatchNotesRequest }
}
struct CreateLeagueRequest: Codable, Sendable { let name: String; let season: String?; let sport: Sport; let isFollowed: Bool; let iconName: String? }
struct CreateTeamRequest: Codable, Sendable { let name: String; let logoUrl: String? }
struct CreatePlayerRequest: Codable, Sendable { let name: String; let note: String? }
struct CreateScoreOddRequest: Codable, Sendable { let homeScore: Int?; let awayScore: Int?; let isOtherScore: Bool; let multiplier: PositiveInt64String; let multiplierScale: MultiplierScale; let displayOrder: Int }
struct UpdateScoreOddRequest: Codable, Sendable { let multiplier: PositiveInt64String; let multiplierScale: MultiplierScale; let isActive: Bool; let expectedVersion: Int }
struct CreateBetEntryRequest: Codable, Sendable { let playerId: UUID; let scoreOddId: UUID; let coins: PositiveInt64String; let note: String?; var expectedOddVersion: Int? = nil }
struct UpdateBetEntryRequest: Codable, Sendable { let coins: PositiveInt64String; let note: String?; let expectedVersion: Int }
struct CreateDailyReportRequest: Codable, Sendable { let reportDate: String; let timezone: String; let fileFormat: ReportFormat }
struct CreateSyncJobRequest: Codable, Sendable { let type: SyncJobType; let provider: String?; let idempotencyKey: String; let payload: JSONValue? }

extension CreateMatchRequest {
    func encode(to encoder: Encoder) throws {
        var container = encoder.container(keyedBy: CodingKeys.self)
        try container.encode(leagueId, forKey: .leagueId)
        try container.encode(homeTeamId, forKey: .homeTeamId)
        try container.encode(awayTeamId, forKey: .awayTeamId)
        try container.encode(homeTeam, forKey: .homeTeam)
        try container.encode(awayTeam, forKey: .awayTeam)
        try container.encode(matchDate, forKey: .matchDate)
        try container.encode(provider, forKey: .provider)
        try container.encode(externalId, forKey: .externalId)
    }
}

extension UpdateMatchNotesRequest {
    func encode(to encoder: Encoder) throws {
        var container = encoder.container(keyedBy: CodingKeys.self)
        try container.encode(expectedVersion, forKey: .expectedVersion)
        try container.encode(notes, forKey: .notes)
    }
}

extension CreateLeagueRequest {
    func encode(to encoder: Encoder) throws {
        var container = encoder.container(keyedBy: CodingKeys.self)
        try container.encode(name, forKey: .name)
        try container.encode(season, forKey: .season)
        try container.encode(sport, forKey: .sport)
        try container.encode(isFollowed, forKey: .isFollowed)
        try container.encode(iconName, forKey: .iconName)
    }
}

extension CreateTeamRequest {
    func encode(to encoder: Encoder) throws {
        var container = encoder.container(keyedBy: CodingKeys.self)
        try container.encode(name, forKey: .name)
        try container.encode(logoUrl, forKey: .logoUrl)
    }
}

extension CreatePlayerRequest {
    func encode(to encoder: Encoder) throws {
        var container = encoder.container(keyedBy: CodingKeys.self)
        try container.encode(name, forKey: .name)
        try container.encode(note, forKey: .note)
    }
}

extension CreateScoreOddRequest {
    func encode(to encoder: Encoder) throws {
        var container = encoder.container(keyedBy: CodingKeys.self)
        try container.encode(homeScore, forKey: .homeScore)
        try container.encode(awayScore, forKey: .awayScore)
        try container.encode(isOtherScore, forKey: .isOtherScore)
        try container.encode(multiplier, forKey: .multiplier)
        try container.encode(multiplierScale, forKey: .multiplierScale)
        try container.encode(displayOrder, forKey: .displayOrder)
    }
}

extension UpdateScoreOddRequest {
    func encode(to encoder: Encoder) throws {
        var container = encoder.container(keyedBy: CodingKeys.self)
        try container.encode(multiplier, forKey: .multiplier)
        try container.encode(multiplierScale, forKey: .multiplierScale)
        try container.encode(isActive, forKey: .isActive)
        try container.encode(expectedVersion, forKey: .expectedVersion)
    }
}

extension CreateBetEntryRequest {
    func encode(to encoder: Encoder) throws {
        var container = encoder.container(keyedBy: CodingKeys.self)
        try container.encode(playerId, forKey: .playerId)
        try container.encode(scoreOddId, forKey: .scoreOddId)
        try container.encode(coins, forKey: .coins)
        try container.encode(note, forKey: .note)
    }
}

extension UpdateBetEntryRequest {
    func encode(to encoder: Encoder) throws {
        var container = encoder.container(keyedBy: CodingKeys.self)
        try container.encode(coins, forKey: .coins)
        try container.encode(note, forKey: .note)
        try container.encode(expectedVersion, forKey: .expectedVersion)
    }
}

extension CreateDailyReportRequest {
    func encode(to encoder: Encoder) throws {
        var container = encoder.container(keyedBy: CodingKeys.self)
        try container.encode(reportDate, forKey: .reportDate)
        try container.encode(timezone, forKey: .timezone)
        try container.encode(fileFormat, forKey: .fileFormat)
    }
}

extension CreateSyncJobRequest {
    func encode(to encoder: Encoder) throws {
        var container = encoder.container(keyedBy: CodingKeys.self)
        try container.encode(type, forKey: .type)
        try container.encode(provider, forKey: .provider)
        try container.encode(idempotencyKey, forKey: .idempotencyKey)
        try container.encode(payload, forKey: .payload)
    }
}
