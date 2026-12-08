import SwiftUI

struct MatchesView: View {
    let store: WorkspaceStore
    let language: LanguageManager
    @State private var day = Date()
    @State private var filter = "all"
    @State private var search = ""
    @State private var leagueId: UUID?
    @State private var showCreate = false
    private var visible: [MatchDTO] {
        store.matches.filter { m in
            store.calendar.isDate(m.matchDate, inSameDayAs: day) &&
            (leagueId == nil || m.leagueId == leagueId) &&
            (filter == "all" || m.matchStatus.rawValue == filter || (filter == "followed" && (store.followed.contains(m.id) || store.leagues.contains { $0.id == m.leagueId && $0.isFollowed }))) &&
            (search.isEmpty || "\(m.homeTeam) \(m.awayTeam) \(store.leagues.first { $0.id == m.leagueId }?.name ?? "")".localizedStandardContains(search))
        }
    }
    var body: some View {
        NavigationStack {
            List {
                Section {
                    VStack(alignment: .leading, spacing: 8) {
                        Text(verbatim: store.workspace.name).font(.title2.bold())
                        HStack { Text(verbatim: language.text(.navMatches)).foregroundStyle(.secondary); Spacer(); if store.isLoading { ProgressView() } }
                    }.padding(.vertical, 4)
                    FootballSourceBanner(store: store, language: language)
                    OperationMessageView(store: store, language: language)
                    if let date = store.jobs.filter({ $0.status == .completed }).compactMap(\.finishedAt).max() {
                        LabeledContent(language.text(.syncLast), value: language.date(date, timeZone: store.timeZone)).font(.caption).foregroundStyle(.secondary)
                    }
                    if store.jobs.contains(where: { $0.status == .running || $0.status == .queued && $0.type != .settlement }) {
                        Label(language.text(.syncRunning), systemImage: "arrow.triangle.2.circlepath").font(.caption).foregroundStyle(.mint)
                    }
                    if store.provider?.id == "mock" || (store.provider == nil && (store.matches.contains(where: { $0.provider == "mock" }) || store.leagues.contains(where: { $0.provider == "mock" }))) {
                        Label(language.text(.syncMock), systemImage: "testtube.2").font(.caption).foregroundStyle(.orange)
                    }
                    if store.matches.contains(where: { $0.provider != nil && ($0.providerLastUpdatedAt == nil || Date().timeIntervalSince($0.providerLastUpdatedAt!) > 900) }) {
                        Text(verbatim: language.text(.syncStale)).font(.caption).foregroundStyle(.orange)
                    }
                    if let failed = store.jobs.first(where: { $0.status == .deadLetter || $0.status == .failed }) {
                        Text(verbatim: language.text(.syncError)).font(.caption).foregroundStyle(.orange)
                        Text(verbatim: failed.lastErrorCode ?? "").font(.caption2).foregroundStyle(.secondary)
                    }
                }.listRowBackground(Color.clear)
                Section {
                    if store.provider?.id == "football-data", let nearest = store.matches.filter({ $0.provider == "football-data" }).min(by: { abs($0.matchDate.timeIntervalSince(day)) < abs($1.matchDate.timeIntervalSince(day)) }), !store.matches.contains(where: { $0.provider == "football-data" && store.calendar.isDate($0.matchDate, inSameDayAs: day) }) {
                        Button(language.text(.matchesNearest)) { day = nearest.matchDate; filter = "all"; leagueId = nearest.leagueId; search = "" }.font(.caption)
                    }
                    DatePicker(language.text(.matchesDate), selection: $day, displayedComponents: .date)
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 8) {
                            ForEach(-3...3, id: \.self) { offset in
                                let date = store.calendar.date(byAdding: .day, value: offset, to: store.calendar.startOfDay(for: Date()))!
                                Button { day = date } label: {
                                    VStack(spacing: 6) {
                                        Text(verbatim: date.formatted(Date.FormatStyle(locale: language.locale, timeZone: store.timeZone).weekday(.abbreviated)))
                                        Text(verbatim: date.formatted(Date.FormatStyle(locale: language.locale, timeZone: store.timeZone).day())).font(.headline)
                                    }.frame(minWidth: 46).padding(.vertical, 10).padding(.horizontal, 6)
                                        .background(store.calendar.isDate(day, inSameDayAs: date) ? Color.mint.opacity(0.25) : Color.white.opacity(0.04), in: RoundedRectangle(cornerRadius: 12))
                                }.buttonStyle(.plain)
                            }
                        }
                    }
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack {
                            chip("all", .commonAll); chip("live", .statusMatchLive); chip("upcoming", .statusMatchUpcoming)
                            chip("finished", .statusMatchFinished); chip("followed", .commonFollowed)
                        }
                    }
                    Picker(language.text(.matchesLeague), selection: $leagueId) {
                        Text(verbatim: language.text(.commonAll)).tag(Optional<UUID>.none)
                        ForEach(store.leagues.sorted { a, b in a.isFollowed != b.isFollowed ? a.isFollowed : a.name.localizedStandardCompare(b.name) == .orderedAscending }) { league in Text(verbatim: league.name).tag(Optional(league.id)) }
                    }
                }.listRowBackground(Color.white.opacity(0.04))
                if visible.isEmpty && !store.isLoading {
                    ContentUnavailableView { Label(language.text(.navMatches), systemImage: "sportscourt") } description: {
                        Text(verbatim: language.text(.matchesEmpty))
                    } actions: { Button(language.text(.commonRetry)) { Task { await store.reload() } } }
                    .listRowBackground(Color.clear)
                }
                ForEach(groupIds, id: \.self) { key in
                    Section {
                        ForEach(visible.filter { ($0.leagueId?.uuidString ?? "other") == key }) { match in
                            HStack(spacing: 8) {
                                NavigationLink {
                                    MatchDetailView(store: store, language: language, matchId: match.id)
                                } label: { MatchRowView(match: match, teams: store.teams, language: language, timeZone: store.timeZone) }
                                Button { Task { await store.follow(match) } } label: {
                                    Image(systemName: store.followed.contains(match.id) ? "star.fill" : "star")
                                }.buttonStyle(.borderless).disabled(!store.canEdit || store.isWriting)
                                    .accessibilityLabel(language.text(store.followed.contains(match.id) ? .matchesUnfollow : .matchesFollow))
                            }.padding(.vertical, 5)
                        }
                    } header: { Text(verbatim: store.leagues.first { $0.id.uuidString == key }?.name ?? language.text(.matchesNoLeague)) }
                }
            }
            .scrollContentBackground(.hidden).background(Color(red: 0.035, green: 0.045, blue: 0.06))
            .navigationTitle(language.text(.appTitle)).navigationBarTitleDisplayMode(.inline)
            .environment(\.timeZone, store.timeZone)
            .searchable(text: $search, prompt: language.text(.commonSearch))
            .refreshable { await store.reload() }
            .toolbar {
                if store.canEdit {
                    Button { Task { await store.sync(); await store.sync("fixtures") } } label: { Image(systemName: "arrow.triangle.2.circlepath") }
                        .accessibilityLabel(language.text(.syncRun)).disabled(store.isWriting)
                    Button { showCreate = true } label: { Image(systemName: "plus") }.accessibilityLabel(language.text(.matchesCreate))
                }
            }
            .sheet(isPresented: $showCreate) { CreateMatchView(store: store, language: language) }
        }
    }
    private var groupIds: [String] { Array(Set(visible.map { $0.leagueId?.uuidString ?? "other" })).sorted() }
    private func chip(_ value: String, _ title: L10nKey) -> some View {
        Button { filter = value } label: {
            Text(verbatim: language.text(title)).font(.subheadline.weight(.semibold)).padding(.horizontal, 13).padding(.vertical, 8)
                .background(filter == value ? Color.mint.opacity(0.2) : Color.white.opacity(0.05), in: Capsule())
                .foregroundStyle(filter == value ? .mint : .secondary)
        }.buttonStyle(.plain)
    }
}

struct TeamBadgeView: View {
    let url: String?
    var body: some View {
        AsyncImage(url: url.flatMap(URL.init(string:))) { image in image.resizable().scaledToFit() } placeholder: {
            Image(systemName: "shield.lefthalf.filled").foregroundStyle(.secondary)
        }.frame(width: 24, height: 24).accessibilityHidden(true)
    }
}
struct MatchRowView: View {
    let match: MatchDTO
    let teams: [TeamDTO]
    let language: LanguageManager
    var timeZone: TimeZone = .current
    var body: some View {
        HStack(spacing: 12) {
            VStack(spacing: 6) {
                Text(verbatim: match.matchDate.formatted(Date.FormatStyle(locale: language.locale, timeZone: timeZone).hour().minute())).font(.caption.monospacedDigit())
                if match.matchStatus == .live { Circle().fill(.mint).frame(width: 6, height: 6) }
            }.frame(width: 48)
            VStack(alignment: .leading, spacing: 10) {
                HStack { TeamBadgeView(url: teams.first { $0.id == match.homeTeamId }?.logoUrl); Text(verbatim: match.homeTeam).font(.subheadline.weight(.medium)).lineLimit(2); Spacer(); Text(verbatim: score(home: true)).font(.headline.monospacedDigit()) }
                HStack { TeamBadgeView(url: teams.first { $0.id == match.awayTeamId }?.logoUrl); Text(verbatim: match.awayTeam).font(.subheadline.weight(.medium)).lineLimit(2); Spacer(); Text(verbatim: score(home: false)).font(.headline.monospacedDigit()) }
                HStack {
                    Text(verbatim: language.text(EntryFormatting.status(match.matchStatus)))
                    Text(verbatim: "·")
                    Text(verbatim: language.text(bettingKey(match.bettingStatus)))
                }.font(.caption2).foregroundStyle(.secondary)
            }
        }
    }
    private func score(home: Bool) -> String {
        let value = match.matchStatus == .live ? (home ? match.providerHomeScoreRaw : match.providerAwayScoreRaw) : (home ? match.actualHomeScore : match.actualAwayScore)
        return value.map { language.number(Int64($0)) } ?? "–"
    }
}
func bettingKey(_ status: BettingStatus) -> L10nKey {
    switch status { case .open: .statusBettingOpen; case .locked: .statusBettingLocked; case .suspended: .statusBettingSuspended; case .settled: .statusBettingSettled }
}

struct LeaguesView: View {
    let store: WorkspaceStore
    let language: LanguageManager
    @State private var create = false
    @State private var editLeague: LeagueDTO?
    var body: some View {
        NavigationStack {
            List {
                FootballSourceBanner(store: store, language: language)
                OperationMessageView(store: store, language: language)
                if store.leagues.isEmpty { Text(verbatim: language.text(.leaguesEmpty)).foregroundStyle(.secondary) }
                ForEach(store.leagues.sorted { a, b in a.isFollowed != b.isFollowed ? a.isFollowed : a.name.localizedStandardCompare(b.name) == .orderedAscending }) { league in
                    HStack {
                        Image(systemName: "trophy.fill").foregroundStyle(.mint)
                        VStack(alignment: .leading) {
                            Text(verbatim: league.name).font(.headline)
                            if let season = league.season { Text(verbatim: season).font(.caption).foregroundStyle(.secondary) }
                            if league.provider == "football-data" { Text(verbatim: "football-data.org").font(.caption2).foregroundStyle(.mint) }
                            if league.provider == "mock" { Text(verbatim: language.text(.syncMock)).font(.caption2).foregroundStyle(.orange) }
                        }
                        Spacer()
                        if store.canEdit {
                            Button { editLeague = league } label: { Image(systemName: "pencil") }.buttonStyle(.borderless).accessibilityLabel(language.text(.leaguesEdit))
                        }
                        Button { Task { await store.follow(league) } } label: { Image(systemName: league.isFollowed ? "star.fill" : "star") }
                            .disabled(!store.canEdit || store.isWriting)
                            .accessibilityLabel(language.text(league.isFollowed ? .leaguesUnfollow : .leaguesFollow))
                    }.padding(.vertical, 6)
                }
            }.navigationTitle(language.text(.navLeagues))
                .refreshable { await store.reload() }
                .toolbar {
                    if store.canEdit {
                        Button(language.text(.syncRun)) { Task { await store.sync() } }.disabled(store.isWriting)
                        Button { create = true } label: { Image(systemName: "plus") }.accessibilityLabel(language.text(.leaguesCreate))
                    }
                }
                .sheet(isPresented: $create) { CreateLeagueView(store: store, language: language) }
                .sheet(item: $editLeague) { league in CreateLeagueView(editing: league, store: store, language: language) }
        }
    }
}

struct FootballSourceBanner: View {
    let store: WorkspaceStore
    let language: LanguageManager
    var body: some View {
        if let source = store.provider, source.id == "football-data" {
            VStack(alignment: .leading, spacing: 8) {
                Label(language.text(.providerFootballData), systemImage: "network").font(.subheadline.bold()).foregroundStyle(.mint)
                if source.delayed { Text(verbatim: language.text(.providerDelayed)).font(.caption).foregroundStyle(.secondary) }
                if !source.keyConfigured { Text(verbatim: language.text(.providerKeyRequired)).font(.caption).foregroundStyle(.orange) }
                if store.jobs.first(where: { $0.provider == source.id && $0.type == .fixtures })?.lastErrorCode == "UNAUTHORIZED" {
                    Text(verbatim: language.text(.providerAccessError)).font(.caption).foregroundStyle(.orange)
                }
            }.padding(.vertical, 8)
        }
    }
}
