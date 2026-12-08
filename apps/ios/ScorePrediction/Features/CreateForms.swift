import SwiftUI

struct CreateLeagueView: View {
    var editing: LeagueDTO? = nil
    let store: WorkspaceStore
    let language: LanguageManager
    @Environment(\.dismiss) private var dismiss
    @State private var name = ""
    @State private var season = ""
    @State private var followed = true
    var body: some View {
        NavigationStack {
            Form {
                TextField(language.text(.commonName), text: $name)
                TextField(language.text(.leaguesSeason), text: $season)
                Toggle(language.text(.commonFollowed), isOn: $followed)
                OperationMessageView(store: store, language: language)
                Button(language.text(.commonCreate)) {
                    Task {
                        do {
                            try await store.write(editing.map { "/leagues/\($0.id)" } ?? "/leagues", method: editing == nil ? "POST" : "PATCH", body: ["name": name, "season": season.isEmpty ? NSNull() : season as Any, "sport": "football", "isFollowed": followed, "iconName": NSNull()].merging(editing.map { ["expectedVersion": $0.version] } ?? [:]) { _, new in new })
                            await store.reload(); dismiss()
                        } catch { store.record(error) }
                    }
                }.disabled(name.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty || name.count > 255 || store.isWriting)
            }.navigationTitle(language.text(editing == nil ? .leaguesCreate : .leaguesEdit))
                .onAppear { if let editing { name = editing.name; season = editing.season ?? ""; followed = editing.isFollowed } }
                .toolbar { Button(language.text(.commonCancel)) { dismiss() }.disabled(store.isWriting) }
        }
    }
}
struct CreateMatchView: View {
    let store: WorkspaceStore
    let language: LanguageManager
    @Environment(\.dismiss) private var dismiss
    var editing: MatchDTO? = nil
    @State private var home = ""
    @State private var away = ""
    @State private var kickoff = Date().addingTimeInterval(3600)
    @State private var leagueId: UUID?
    var body: some View {
        NavigationStack {
            Form {
                Picker(language.text(.matchesLeague), selection: $leagueId) {
                    Text(verbatim: language.text(.matchesNoLeague)).tag(Optional<UUID>.none)
                    ForEach(store.leagues) { league in Text(verbatim: league.name).tag(Optional(league.id)) }
                }
                TextField(language.text(.matchesHome), text: $home)
                TextField(language.text(.matchesAway), text: $away)
                DatePicker(language.text(.matchesKickoff), selection: $kickoff).environment(\.timeZone, store.timeZone)
                OperationMessageView(store: store, language: language)
                Button(language.text(.commonCreate)) {
                    Task {
                        do {
                            let date = ISO8601DateFormatter().string(from: kickoff)
                            if let editing {
                                try await store.write("/matches/\(editing.id)", method: "PATCH", body: ["expectedVersion": editing.version, "leagueId": leagueId?.uuidString as Any? ?? NSNull(), "homeTeam": home, "awayTeam": away, "matchDate": date])
                            } else {
                            try await store.write("/matches", body: ["leagueId": leagueId?.uuidString as Any? ?? NSNull(), "homeTeamId": NSNull(), "awayTeamId": NSNull(), "homeTeam": home.trimmingCharacters(in: .whitespacesAndNewlines), "awayTeam": away.trimmingCharacters(in: .whitespacesAndNewlines), "matchDate": date, "provider": NSNull(), "externalId": NSNull()])
                            }
                            await store.reload(); dismiss()
                        } catch { store.record(error) }
                    }
                }.disabled(home.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty || away.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty || home.caseInsensitiveCompare(away) == .orderedSame || home.count > 255 || away.count > 255 || store.isWriting)
            }.navigationTitle(language.text(editing == nil ? .matchesCreate : .matchesEdit))
                .onAppear { if let editing { home = editing.homeTeam; away = editing.awayTeam; kickoff = editing.matchDate; leagueId = editing.leagueId } }
                .toolbar { Button(language.text(.commonCancel)) { dismiss() }.disabled(store.isWriting) }
        }
    }
}

struct PlayersView: View {
    let store: WorkspaceStore
    let language: LanguageManager
    @State private var query = ""
    @State private var players: [PlayerDTO] = []
    @State private var create = false
    var body: some View {
        NavigationStack {
            List {
                OperationMessageView(store: store, language: language)
                if players.isEmpty { Text(verbatim: language.text(.playersEmpty)).foregroundStyle(.secondary) }
                ForEach(players) { player in
                    VStack(alignment: .leading, spacing: 5) {
                        Text(verbatim: player.name).font(.headline)
                        if let note = player.note { Text(verbatim: note).font(.caption).foregroundStyle(.secondary) }
                    }
                }
            }.navigationTitle(language.text(.navPlayers))
                .searchable(text: $query, prompt: language.text(.playersSearch))
                .task(id: query) { await load() }
                .refreshable { await load() }
                .toolbar { if store.canEdit { Button { create = true } label: { Image(systemName: "plus") }.accessibilityLabel(language.text(.playersCreate)) } }
                .sheet(isPresented: $create) { CreatePlayerView(store: store, language: language) { _ in Task { await load() } } }
        }
    }
    private func load() async {
        do { players = try await store.get("/players?q=\(query.addingPercentEncoding(withAllowedCharacters: .alphanumerics) ?? "")") }
        catch { store.record(error) }
    }
}
struct CreatePlayerView: View {
    let store: WorkspaceStore
    let language: LanguageManager
    let created: (PlayerDTO) -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var name = ""
    @State private var note = ""
    var body: some View {
        NavigationStack {
            Form {
                TextField(language.text(.commonName), text: $name)
                TextField(language.text(.commonNote), text: $note, axis: .vertical)
                OperationMessageView(store: store, language: language)
                Button(language.text(.commonCreate)) {
                    Task {
                        do {
                            let data = try await store.write("/players", body: ["name": name.trimmingCharacters(in: .whitespacesAndNewlines), "note": note.isEmpty ? NSNull() : note as Any])
                            created(try WireCodec.decoder().decode(PlayerDTO.self, from: data)); dismiss()
                        } catch { store.record(error) }
                    }
                }.disabled(name.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty || name.count > 255 || note.count > 10000 || store.isWriting)
            }.navigationTitle(language.text(.playersCreate))
                .toolbar { Button(language.text(.commonCancel)) { dismiss() }.disabled(store.isWriting) }
        }
    }
}
