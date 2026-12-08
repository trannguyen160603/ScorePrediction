import SwiftUI

struct BetEntryView: View {
    let store: WorkspaceStore
    let language: LanguageManager
    @State private var odd: ScoreOddDTO
    @Environment(\.dismiss) private var dismiss
    @State private var detail: MatchDetail
    @State private var query = ""
    @State private var players: [PlayerDTO] = []
    @State private var selected: PlayerDTO?
    @State private var coins = ""
    @State private var note = ""
    @State private var showCreate = false
    @State private var invalid = false
    @State private var saved = false
    @FocusState private var coinsFocused: Bool
    init(store: WorkspaceStore, language: LanguageManager, detail: MatchDetail, odd: ScoreOddDTO) {
        self.store = store; self.language = language; _odd = State(initialValue: odd); _detail = State(initialValue: detail)
    }
    var body: some View {
        NavigationStack {
            Form {
                Section {
                    Text(verbatim: EntryFormatting.score(odd, language: language)).font(.title.bold())
                    LabeledContent(language.text(.betsSnapshot), value: EntryFormatting.multiplier(odd.multiplier.value, language: language))
                }
                Section(language.text(.playersChoose)) {
                    TextField(language.text(.playersSearch), text: $query).textInputAutocapitalization(.words)
                    if let selected {
                        Label(selected.name, systemImage: "checkmark.circle.fill").foregroundStyle(.mint)
                        LabeledContent(language.text(.betsPlayerTotal), value: language.decimal(detail.bets.filter { $0.playerId == selected.id }.reduce(Decimal.zero) { $0 + Decimal($1.coins.value) }))
                    }
                    ForEach(selected == nil ? Array(players.prefix(8)) : []) { player in
                        Button { selected = player; saved = false; coinsFocused = true } label: {
                            HStack { Text(verbatim: player.name); Spacer(); if selected?.id == player.id { Image(systemName: "checkmark") } }
                        }
                    }
                    if selected != nil { Button(language.text(.playersChoose)) { selected = nil; query = "" } }
                    Button(language.text(.playersCreate)) { showCreate = true }
                }
                Section(language.text(.betsCoins)) {
                    TextField(language.text(.betsCoins), text: $coins).keyboardType(.numberPad).font(.largeTitle.monospacedDigit()).focused($coinsFocused)
                    HStack {
                        ForEach([50, 100, 500, 1000], id: \.self) { amount in
                            Button { add(Int64(amount)) } label: { Text(verbatim: "+\(language.number(Int64(amount)))").font(.caption.bold()).frame(maxWidth: .infinity) }
                                .buttonStyle(.bordered)
                        }
                    }
                    TextField(language.text(.commonNote), text: $note, axis: .vertical)
                    if let n = Int64(coins), n > 0 {
                        LabeledContent(language.text(.betsPotential), value: language.decimal(Decimal(n) * Decimal(odd.multiplier.value) / 100))
                    }
                }
                if invalid { Text(verbatim: language.text(.errorValidation)).foregroundStyle(.red) }
                if saved { Label(language.text(.betsSaved), systemImage: "checkmark.circle").foregroundStyle(.mint) }
                OperationMessageView(store: store, language: language)
                Button(language.text(.commonSave)) { Task { await save(next: false) } }.disabled(!canSave)
                Button(language.text(.betsSaveNext)) { Task { await save(next: true) } }.disabled(!canSave)
                Section(language.text(.betsTitle)) {
                    ForEach(detail.bets.filter { $0.scoreOddId == odd.id }) { bet in
                        LabeledContent(store.playerName(bet.playerId, in: detail), value: language.number(bet.coins.value))
                    }
                }
            }.navigationTitle(language.text(.betsAdd))
                .toolbar {
                    ToolbarItem(placement: .cancellationAction) { Button(language.text(.commonCancel)) { dismiss() }.disabled(store.isWriting) }
                    ToolbarItemGroup(placement: .keyboard) { Spacer(); Button(language.text(.commonClose)) { coinsFocused = false } }
                }
                .task(id: query) {
                    do { players = try await store.get("/players?q=\(query.addingPercentEncoding(withAllowedCharacters: .alphanumerics) ?? "")") }
                    catch { store.record(error) }
                }
                .sheet(isPresented: $showCreate) { CreatePlayerView(store: store, language: language) { player in selected = player; players.insert(player, at: 0); coinsFocused = true } }
                .onAppear { store.errorKey = nil; store.conflict = nil }
        }
    }
    private var canSave: Bool { selected != nil && Int64(coins).map { $0 > 0 } == true && !store.isWriting && store.canEdit }
    private func add(_ n: Int64) {
        let (sum, overflow) = (Int64(coins) ?? 0).addingReportingOverflow(n)
        if !overflow { coins = String(sum) }
    }
    private func save(next: Bool) async {
        guard let selected, let n = Int64(coins), n > 0, note.count <= 10000 else { invalid = true; return }
        do {
            try await store.write("/matches/\(detail.match.id)/bets", body: ["playerId": selected.id.uuidString, "scoreOddId": odd.id.uuidString, "coins": String(n), "expectedOddVersion": odd.version, "note": note.isEmpty ? NSNull() : note as Any])
            if next {
                coins = ""; note = ""; self.selected = nil; query = ""; saved = true; invalid = false; coinsFocused = true
                detail = try await store.get("/matches/\(detail.match.id)")
                if let latest = detail.odds.first(where: { $0.id == odd.id }) { odd = latest }
            } else { dismiss() }
        } catch { store.record(error) }
    }
}

struct EditBetView: View {
    let store: WorkspaceStore
    let language: LanguageManager
    let bet: BetEntryDTO
    let locked: Bool
    @Environment(\.dismiss) private var dismiss
    @State private var coins = ""
    @State private var note = ""
    @State private var confirmDelete = false
    @State private var confirmSave = false
    @State private var invalid = false
    var body: some View {
        NavigationStack {
            Form {
                Text(verbatim: bet.scoreLabelSnapshot == "otherScore" ? language.text(.oddsOther) : bet.scoreLabelSnapshot).font(.title.bold())
                LabeledContent(language.text(.betsSnapshot), value: EntryFormatting.multiplier(bet.multiplierSnapshot.value, language: language))
                TextField(language.text(.betsCoins), text: $coins).keyboardType(.numberPad)
                TextField(language.text(.commonNote), text: $note, axis: .vertical)
                if invalid { Text(verbatim: language.text(.errorValidation)).foregroundStyle(.red) }
                OperationMessageView(store: store, language: language)
                if locked { Label(language.text(.betsLockedWarning), systemImage: "exclamationmark.triangle").foregroundStyle(.orange) }
                Button(language.text(.commonSave)) {
                    if locked { confirmSave = true } else { Task { await save() } }
                }.disabled(store.isWriting || !store.canEdit)
                Button(language.text(.commonDelete), role: .destructive) { confirmDelete = true }.disabled(store.isWriting || !store.canEdit)
            }.navigationTitle(language.text(.betsEdit))
                .onAppear { coins = String(bet.coins.value); note = bet.note ?? ""; store.errorKey = nil; store.conflict = nil }
                .toolbar {
                    ToolbarItem(placement: .cancellationAction) { Button(language.text(.commonCancel)) { dismiss() }.disabled(store.isWriting) }
                    ToolbarItemGroup(placement: .keyboard) { Spacer(); Button(language.text(.commonClose)) { hideKeyboard() } }
                }
                .confirmationDialog(language.text(.betsConfirmEdit), isPresented: $confirmSave, titleVisibility: .visible) {
                    Button(language.text(.commonConfirm)) { Task { await save() } }
                } message: { Text(verbatim: language.text(.betsLockedWarning)) }
                .confirmationDialog(language.text(.betsDeleteConfirm), isPresented: $confirmDelete, titleVisibility: .visible) {
                    Button(language.text(.commonDelete), role: .destructive) {
                        Task {
                            do { try await store.write("/bets/\(bet.id)", method: "DELETE", body: ["expectedVersion": bet.version]); dismiss() }
                            catch { store.record(error) }
                        }
                    }
                }
        }
    }
    private func save() async {
        guard let n = Int64(coins), n > 0, note.count <= 10000 else { invalid = true; return }
        do { try await store.write("/bets/\(bet.id)", method: "PATCH", body: ["coins": String(n), "note": note.isEmpty ? NSNull() : note as Any, "expectedVersion": bet.version]); dismiss() }
        catch { store.record(error) }
    }

}
