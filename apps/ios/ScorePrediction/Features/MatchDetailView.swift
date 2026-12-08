import SwiftUI

enum MatchSheet: Identifiable {
    case settlement, reopen, ocr, editMatch, template, addOdd, editOdd(ScoreOddDTO), entry(ScoreOddDTO), editEntry(BetEntryDTO)
    var id: String {
        switch self { case .settlement: "settlement"; case .reopen: "reopen"; case .ocr: "ocr"; case .editMatch: "editMatch"; case .template: "template"; case .addOdd: "addOdd"; case .editOdd(let o): "odd\(o.id)"; case .entry(let o): "entry\(o.id)"; case .editEntry(let b): "bet\(b.id)" }
    }
}
struct MatchDetailView: View {
    let store: WorkspaceStore
    let language: LanguageManager
    let matchId: UUID
    @State private var detail: MatchDetail?
    @State private var sheet: MatchSheet?
    @State private var confirmBetting = false
    @State private var loading = true
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 22) {
                OperationMessageView(store: store, language: language)
                if let detail {
                    header(detail)
                    if store.canEdit && detail.match.provider == nil && detail.match.bettingStatus != .settled {
                        Button(language.text(.matchesEdit)) { sheet = .editMatch }
                    }
                    if store.canEdit && detail.match.bettingStatus != .settled {
                        Button(language.text(detail.match.bettingStatus == .open ? .bettingLock : .bettingOpen)) { confirmBetting = true }
                            .buttonStyle(.borderedProminent).disabled(store.isWriting)
                    }
                    if store.canEdit {
                        if detail.match.bettingStatus == .settled { Button(language.text(.settlementReopen), role: .destructive) { sheet = .reopen } }
                        else { Button(language.text(.settlementPreview)) { sheet = .settlement }.buttonStyle(.bordered) }
                    }
                    syncSection(detail)
                    HStack { Text(verbatim: language.text(.oddsTitle)).font(.title2.bold()); Spacer()
                        if store.canEdit && detail.match.bettingStatus != .settled {
                            Menu {
                                Button(language.text(.ocrTitle)) { sheet = .ocr }
                                Button(language.text(.oddsTemplate)) { sheet = .template }
                                Button(language.text(.oddsAdd)) { sheet = .addOdd }
                            } label: { Image(systemName: "plus.circle.fill").font(.title2) }
                        }
                    }
                    if detail.odds.isEmpty { Text(verbatim: language.text(.oddsEmpty)).foregroundStyle(.secondary) }
                    LazyVGrid(columns: [GridItem(.adaptive(minimum: 130), spacing: 12)], spacing: 12) {
                        ForEach(detail.odds) { odd in oddCard(odd, detail) }
                    }
                    VStack(alignment: .leading, spacing: 12) {
                        Text(verbatim: language.text(.betsTitle)).font(.title2.bold())
                        LabeledContent(language.text(.betsTotal), value: language.decimal(detail.bets.reduce(Decimal.zero) { $0 + Decimal($1.coins.value) }))
                        LabeledContent(language.text(.betsCount), value: language.number(Int64(detail.bets.count)))
                        if detail.bets.isEmpty { Text(verbatim: language.text(.betsEmpty)).foregroundStyle(.secondary) }
                        ForEach(detail.players) { player in
                            DisclosureGroup {
                                ForEach(detail.bets.filter { $0.playerId == player.id }) { bet in
                                    HStack {
                                        VStack(alignment: .leading, spacing: 5) {
                                            Text(verbatim: bet.scoreLabelSnapshot == "otherScore" ? language.text(.oddsOther) : bet.scoreLabelSnapshot).font(.headline)
                                            Text(verbatim: language.text(bet.status == .won ? .statusBetWon : bet.status == .lost ? .statusBetLost : bet.status == .voided ? .statusBetVoided : .statusBetPending)).font(.caption).foregroundStyle(.mint)
                                            if let paid = bet.settledPayout { LabeledContent(language.text(.settlementTotal), value: language.number(paid.value)).font(.caption) }
                                            Text(verbatim: "\(language.number(bet.coins.value)) × \(EntryFormatting.multiplier(bet.multiplierSnapshot.value, language: language))").font(.subheadline.monospacedDigit())
                                        }
                                        Spacer()
                                        if store.canEdit && detail.match.bettingStatus != .settled {
                                            Button { sheet = .editEntry(bet) } label: { Image(systemName: "pencil") }.accessibilityLabel(language.text(.betsEdit))
                                        }
                                    }.padding(.vertical, 6)
                                }
                            } label: {
                                HStack { Text(verbatim: player.name); Spacer(); Text(verbatim: language.decimal(detail.bets.filter { $0.playerId == player.id }.reduce(Decimal.zero) { $0 + Decimal($1.coins.value) })).foregroundStyle(.mint).monospacedDigit() }
                            }
                        }
                    }.padding(16).background(Color.white.opacity(0.04), in: RoundedRectangle(cornerRadius: 16))
                } else if loading { ProgressView() }
                else { Button(language.text(.commonRetry)) { Task { await load() } } }
            }.padding(16)
        }
        .background(Color(red: 0.035, green: 0.045, blue: 0.06))
        .navigationTitle(language.text(.navMatches)).navigationBarTitleDisplayMode(.inline)
        .refreshable { await load() }
        .task {
            while !Task.isCancelled {
                await load()
                do { try await Task.sleep(for: .seconds(15)) } catch { break }
            }
        }
        .confirmationDialog(language.text(.bettingConfirm), isPresented: $confirmBetting, titleVisibility: .visible) {
            if let detail {
                Button(language.text(detail.match.bettingStatus == .open ? .bettingLock : .bettingOpen)) {
                    Task {
                        do { try await store.write("/matches/\(matchId)/betting-status", method: "PATCH", body: ["expectedVersion": detail.match.version, "bettingStatus": detail.match.bettingStatus == .open ? "locked" : "open"]); await load(); await store.reload() }
                        catch { store.record(error) }
                    }
                }
            }
        } message: { Text(verbatim: language.text(.bettingHelp)) }
        .sheet(item: $sheet, onDismiss: { Task { await load() } }) { selected in
            if let detail {
                switch selected {
                case .settlement: SettlementView(store: store, language: language, detail: detail)
                case .reopen: ReopenMatchView(store: store, language: language, detail: detail)
                case .ocr: OddsImportPreviewView(store: store, language: language, detail: detail)
                case .editMatch: CreateMatchView(store: store, language: language, editing: detail.match)
                case .template: OddsEditorView(store: store, language: language, detail: detail, mode: .template)
                case .addOdd: OddsEditorView(store: store, language: language, detail: detail, mode: .create)
                case .editOdd(let odd): OddsEditorView(store: store, language: language, detail: detail, mode: .edit(odd))
                case .entry(let odd): BetEntryView(store: store, language: language, detail: detail, odd: odd)
                case .editEntry(let bet): EditBetView(store: store, language: language, bet: bet, locked: detail.match.bettingStatus != .open)
                }
            }
        }
    }
    private func load() async {
        do { detail = try await store.get("/matches/\(matchId)") } catch { store.record(error) }
        loading = false
    }
    private func header(_ detail: MatchDetail) -> some View {
        VStack(spacing: 16) {
            Text(verbatim: language.date(detail.match.matchDate, timeZone: store.timeZone)).font(.caption).foregroundStyle(.secondary)
            HStack(alignment: .center, spacing: 12) {
                VStack(spacing: 10) { TeamBadgeView(url: store.teams.first { $0.id == detail.match.homeTeamId }?.logoUrl); Text(verbatim: detail.match.homeTeam).font(.headline).multilineTextAlignment(.center) }.frame(maxWidth: .infinity)
                Text(verbatim: "\(detail.match.actualHomeScore.map { language.number(Int64($0)) } ?? "–") : \(detail.match.actualAwayScore.map { language.number(Int64($0)) } ?? "–")").font(.largeTitle.bold().monospacedDigit()).minimumScaleFactor(0.6)
                VStack(spacing: 10) { TeamBadgeView(url: store.teams.first { $0.id == detail.match.awayTeamId }?.logoUrl); Text(verbatim: detail.match.awayTeam).font(.headline).multilineTextAlignment(.center) }.frame(maxWidth: .infinity)
            }
            Text(verbatim: language.text(.matchesResult)).font(.caption2).foregroundStyle(.secondary)
            HStack { Text(verbatim: language.text(EntryFormatting.status(detail.match.matchStatus))); Text(verbatim: "·"); Text(verbatim: language.text(bettingKey(detail.match.bettingStatus))) }.font(.caption).foregroundStyle(.mint)
            if let home = detail.match.providerHomeScoreRaw, let away = detail.match.providerAwayScoreRaw {
                LabeledContent(language.text(.matchesRaw), value: "\(home)–\(away)").font(.caption).foregroundStyle(.secondary)
            }
        }.padding(20).frame(maxWidth: .infinity).background(LinearGradient(colors: [.mint.opacity(0.12), .white.opacity(0.03)], startPoint: .topLeading, endPoint: .bottomTrailing), in: RoundedRectangle(cornerRadius: 20))
    }
    private func syncSection(_ detail: MatchDetail) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            if detail.match.provider == "mock" { Text(verbatim: language.text(.syncMock)).font(.caption).foregroundStyle(.orange) }
            if let date = detail.sync.lastSyncAt { LabeledContent(language.text(.syncLast), value: language.date(date, timeZone: store.timeZone)).font(.caption) }
            else { Text(verbatim: language.text(.syncNever)).font(.caption) }
            if detail.match.provider != nil && detail.sync.stale { Text(verbatim: language.text(.syncStale)).foregroundStyle(.orange).font(.caption) }
            if detail.sync.status == "ok" { Label(language.text(.syncOk), systemImage: "checkmark.circle").font(.caption).foregroundStyle(.mint) }
            if detail.sync.status == "error" { Text(verbatim: language.text(.syncError)).foregroundStyle(.orange).font(.caption) }
        }
    }
    private func oddCard(_ odd: ScoreOddDTO, _ detail: MatchDetail) -> some View {
        let bets = detail.bets.filter { $0.scoreOddId == odd.id }
        let total = bets.reduce(Decimal.zero) { $0 + Decimal($1.coins.value) }
        return VStack(alignment: .leading, spacing: 10) {
            HStack {
                Text(verbatim: EntryFormatting.score(odd, language: language)).font(.title3.bold())
                Spacer()
                if store.canEdit && detail.match.bettingStatus != .settled {
                    Button { sheet = .editOdd(odd) } label: { Image(systemName: "pencil.circle") }.accessibilityLabel(language.text(.oddsEdit))
                }
            }
            Text(verbatim: "× \(EntryFormatting.multiplier(odd.multiplier.value, language: language))").font(.headline.monospacedDigit()).foregroundStyle(.mint)
            Text(verbatim: "\(language.text(.betsTotal)): \(language.decimal(total))").font(.caption)
            Text(verbatim: "\(language.text(.betsCount)): \(language.number(Int64(bets.count)))").font(.caption2).foregroundStyle(.secondary)
            if !odd.isActive { Text(verbatim: language.text(.oddsInactive)).font(.caption).foregroundStyle(.orange) }
            Button(language.text(.betsAdd)) { sheet = .entry(odd) }
                .font(.caption.bold()).buttonStyle(.bordered)
                .disabled(!store.canEdit || detail.match.bettingStatus != .open || !odd.isActive)
        }.padding(14).frame(maxWidth: .infinity, alignment: .leading)
            .background(total > 0 ? Color.mint.opacity(0.1) : Color.white.opacity(0.04), in: RoundedRectangle(cornerRadius: 16))
            .overlay(RoundedRectangle(cornerRadius: 16).stroke(total > 0 ? Color.mint.opacity(0.4) : Color.clear))
    }
}
