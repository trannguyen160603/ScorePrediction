import Foundation
struct SettlementLine: Decodable, Identifiable {
    let betId: UUID; let playerId: UUID; let coins: String; let status: String
    let payout: String; let previousPayout: String; let delta: String
    var id: UUID { betId }
}
struct PlayerSettlementLine: Decodable, Identifiable {
    let playerId: UUID; let name: String; let coins: String; let payout: String; let previousPayout: String; let delta: String
    var id: UUID { playerId }
}
struct SettlementPreviewDTO: Decodable {
    let matchVersion: Int; let previewToken: String; let totalCoins: String; let totalPayout: String; let previousPayout: String; let profit: String; let delta: String
    let players: [PlayerSettlementLine]; let lines: [SettlementLine]
}
struct LeaderboardRow: Decodable, Identifiable {
    let playerId: UUID; let name: String; let wonMatches: Int; let totalMatches: Int; let payout: String; let winRate: Double
    var id: UUID { playerId }
}
struct TopScoreRow: Decodable, Identifiable { let label: String; let entries: Int; let coins: String; var id: String { label } }
struct BigWinRow: Decodable, Identifiable { let betId: UUID; let playerName: String; let scoreLabel: String; let payout: String; var id: UUID { betId } }
struct StatsSyncError: Decodable, Identifiable { let id: UUID; let code: String?; let type: String; let updatedAt: Date }
struct StatisticsDTO: Decodable {
    let matchCount: Int; let betCount: Int; let playerCount: Int
    let totalCoins: String; let settledCoins: String; let pendingCoins: String; let totalPayout: String; let profit: String; let settledProfit: String
    let won: Int; let lost: Int; let voided: Int; let decidedEntries: Int; let winRate: Double
    let topScores: [TopScoreRow]; let bigWins: [BigWinRow]; let leaderboard: [LeaderboardRow]; let syncErrors: [StatsSyncError]
    let timezone: String; let date: String; let lastSyncAt: Date?
}
@MainActor
func moneyText(_ raw: String, _ language: LanguageManager) -> String { Decimal(string: raw, locale: Locale(identifier: "en_US_POSIX")).map(language.decimal) ?? raw }
@MainActor
func workspaceDate(_ date: Date, store: WorkspaceStore) -> String {
    let formatter = DateFormatter(); formatter.locale = Locale(identifier: "en_US_POSIX"); formatter.calendar = store.calendar; formatter.timeZone = store.timeZone; formatter.dateFormat = "yyyy-MM-dd"
    return formatter.string(from: date)
}
extension DailyReportExportDTO: Identifiable {}
