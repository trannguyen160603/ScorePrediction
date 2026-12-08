import SwiftUI
import Charts

struct StatisticsView: View {
    let store: WorkspaceStore
    let language: LanguageManager
    @State private var period = "day"
    @State private var date = Date()
    @State private var leagueId: UUID?
    @State private var metric = "wins"
    @State private var minimum = "1"
    @State private var leaderboard = false
    @State private var stats: StatisticsDTO?
    @State private var busy = false
    private var query: String {
        "/dashboard?period=\(period)&date=\(workspaceDate(date, store: store))&minimumMatches=\(max(1, min(10000, Int(minimum) ?? 1)))&metric=\(metric)" + (leagueId.map { "&leagueId=\($0.uuidString)" } ?? "")
    }
    var body: some View {
        NavigationStack {
            List {
                Section {
                    Picker(language.text(.navDashboard), selection: $leaderboard) {
                        Text(verbatim: language.text(.navDashboard)).tag(false)
                        Text(verbatim: language.text(.navLeaderboard)).tag(true)
                    }.pickerStyle(.segmented)
                    Picker(language.text(.statsPeriod), selection: $period) {
                        Text(verbatim: language.text(.statsDay)).tag("day"); Text(verbatim: language.text(.statsWeek)).tag("week")
                        Text(verbatim: language.text(.statsMonth)).tag("month"); Text(verbatim: language.text(.statsAll)).tag("all")
                    }.pickerStyle(.segmented)
                    if period != "all" { DatePicker(language.text(.matchesDate), selection: $date, displayedComponents: .date).environment(\.timeZone, store.timeZone) }
                    Picker(language.text(.matchesLeague), selection: $leagueId) {
                        Text(verbatim: language.text(.commonAll)).tag(Optional<UUID>.none)
                        ForEach(store.leagues) { league in Text(verbatim: league.name).tag(Optional(league.id)) }
                    }
                    Text(verbatim: store.workspace.timezone ?? "UTC").font(.caption).foregroundStyle(.secondary)
                }
                OperationMessageView(store: store, language: language)
                if busy { ProgressView() }
                if let stats {
                    if stats.betCount == 0 { Text(verbatim: language.text(.statsEmpty)).foregroundStyle(.secondary) }
                    if leaderboard {
                        Section {
                            Picker(language.text(.statsMetric), selection: $metric) {
                                Text(verbatim: language.text(.statsWonMatches)).tag("wins")
                                Text(verbatim: language.text(.statsPayout)).tag("payout")
                                Text(verbatim: language.text(.statsWinRate)).tag("rate")
                            }
                            TextField(language.text(.statsMinimum), text: $minimum).keyboardType(.numberPad)
                            Text(verbatim: language.text(.statsRateHelp)).font(.caption).foregroundStyle(.secondary)
                        }
                        ForEach(stats.leaderboard) { p in
                            VStack(alignment: .leading, spacing: 8) {
                                Text(verbatim: p.name).font(.headline)
                                LabeledContent(language.text(.statsSample), value: "\(language.number(Int64(p.wonMatches)))/\(language.number(Int64(p.totalMatches)))")
                                LabeledContent(language.text(.statsWinRate), value: p.winRate.formatted(.percent.precision(.fractionLength(1)).locale(language.locale)))
                                LabeledContent(language.text(.statsPayout), value: moneyText(p.payout, language))
                            }.font(.subheadline)
                        }
                    } else {
                        Section(language.text(.navDashboard)) {
                            metricRow(.statsMatchCount, language.number(Int64(stats.matchCount)))
                            metricRow(.statsBetCount, language.number(Int64(stats.betCount)))
                            metricRow(.statsCoins, moneyText(stats.totalCoins, language))
                            metricRow(.statsSettledCoins, moneyText(stats.settledCoins, language))
                            metricRow(.statsPendingCoins, moneyText(stats.pendingCoins, language))
                            metricRow(.settlementTotal, moneyText(stats.totalPayout, language))
                            metricRow(.statsGrossProfit, moneyText(stats.profit, language))
                            metricRow(.settlementProfit, moneyText(stats.settledProfit, language))
                            metricRow(.statsWins, language.number(Int64(stats.won)))
                            metricRow(.statsLosses, language.number(Int64(stats.lost)))
                            metricRow(.statsVoided, language.number(Int64(stats.voided)))
                            metricRow(.statsWinRate, "\(stats.winRate.formatted(.percent.precision(.fractionLength(1)).locale(language.locale))) · \(language.number(Int64(stats.won)))/\(language.number(Int64(stats.decidedEntries)))")
                            Text(verbatim: language.text(.statsRateHelp)).font(.caption).foregroundStyle(.secondary)
                        }
                        if stats.decidedEntries > 0 {
                            Chart {
                                BarMark(x: .value(language.text(.settlementResult), language.text(.statsWins)), y: .value(language.text(.betsCount), stats.won)).foregroundStyle(.mint)
                                BarMark(x: .value(language.text(.settlementResult), language.text(.statsLosses)), y: .value(language.text(.betsCount), stats.lost)).foregroundStyle(.orange)
                            }.frame(height: 150)
                        }
                        Section(language.text(.statsTopScores)) {
                            ForEach(stats.topScores) { row in
                                LabeledContent(row.label == "otherScore" ? language.text(.oddsOther) : row.label, value: "\(language.number(Int64(row.entries))) · \(moneyText(row.coins, language))")
                            }
                        }
                        Section(language.text(.statsBigWins)) {
                            ForEach(stats.bigWins) { row in LabeledContent(row.playerName, value: moneyText(row.payout, language)) }
                        }
                        Section(language.text(.statsSyncErrors)) {
                            ForEach(stats.syncErrors) { row in Text(verbatim: "\(row.type) · \(row.code ?? "")").font(.caption).foregroundStyle(.orange) }
                        }
                        if let last = stats.lastSyncAt { LabeledContent(language.text(.syncLast), value: language.date(last, timeZone: store.timeZone)).font(.caption) }
                    }
                }
            }.navigationTitle(language.text(leaderboard ? .navLeaderboard : .navDashboard))
                .task(id: query) { await load() }.refreshable { await load() }
                .toolbar { ToolbarItemGroup(placement: .keyboard) { Spacer(); Button(language.text(.commonClose)) { hideKeyboard() } } }
        }
    }
    private func metricRow(_ key: L10nKey, _ value: String) -> some View { LabeledContent(language.text(key), value: value) }
    private func load() async { busy = true; defer { busy = false }; do { stats = try await store.get(query) } catch { store.record(error) } }
}
