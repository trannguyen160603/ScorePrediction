import SwiftUI

struct SettlementView: View {
    let store: WorkspaceStore
    let language: LanguageManager
    let detail: MatchDetail
    @Environment(\.dismiss) private var dismiss
    @State private var mode = "score"
    @State private var source = "manualOverride"
    @State private var home = ""
    @State private var away = ""
    @State private var reason = ""
    @State private var preview: SettlementPreviewDTO?
    @State private var busy = false
    @State private var invalid = false
    @State private var confirm = false
    private var fingerprint: String { "\(mode)|\(source)|\(home)|\(away)|\(reason)" }
    var body: some View {
        NavigationStack {
            Form {
                Section {
                    Text(verbatim: language.text(.settlementHelp)).font(.caption).foregroundStyle(.secondary)
                    Picker(language.text(.settlementMode), selection: $mode) {
                        Text(verbatim: language.text(.settlementScore)).tag("score")
                        Text(verbatim: language.text(.settlementVoid)).tag("void")
                    }
                    if mode == "score" {
                        Picker(language.text(.settlementSource), selection: $source) {
                            Text(verbatim: language.text(.settlementManual)).tag("manualOverride")
                            Text(verbatim: language.text(.settlementApi)).tag("api")
                        }
                        TextField(language.text(.settlementHome), text: $home).keyboardType(.numberPad).disabled(source == "api")
                        TextField(language.text(.settlementAway), text: $away).keyboardType(.numberPad).disabled(source == "api")
                    }
                    if source != "api" || mode == "void" {
                        TextField(language.text(.settlementReason), text: $reason, axis: .vertical)
                        Text(verbatim: language.text(.settlementReasonHelp)).font(.caption).foregroundStyle(.secondary)
                    }
                    if detail.match.bettingStatus == .open { Text(verbatim: language.text(.settlementLockFirst)).foregroundStyle(.orange) }
                }
                if invalid { Text(verbatim: language.text(.errorValidation)).foregroundStyle(.red) }
                OperationMessageView(store: store, language: language)
                Button(language.text(.settlementPreview)) { Task { await loadPreview() } }.disabled(busy || store.isWriting)
                if busy { ProgressView() }
                if let preview {
                    Section(language.text(.settlementPreview)) {
                        LabeledContent(language.text(.betsTotal), value: moneyText(preview.totalCoins, language))
                        LabeledContent(language.text(.settlementPrevious), value: moneyText(preview.previousPayout, language))
                        LabeledContent(language.text(.settlementTotal), value: moneyText(preview.totalPayout, language))
                        LabeledContent(language.text(.settlementDelta), value: moneyText(preview.delta, language))
                        LabeledContent(language.text(.settlementProfit), value: moneyText(preview.profit, language))
                    }
                    Section(language.text(.navPlayers)) {
                        ForEach(preview.players) { p in
                            VStack(alignment: .leading, spacing: 5) {
                                Text(verbatim: p.name).font(.headline)
                                LabeledContent(language.text(.settlementPrevious), value: moneyText(p.previousPayout, language))
                                LabeledContent(language.text(.settlementTotal), value: moneyText(p.payout, language))
                                LabeledContent(language.text(.settlementDelta), value: moneyText(p.delta, language))
                            }.font(.caption)
                        }
                    }
                    Button(language.text(.settlementConfirm)) { confirm = true }
                        .disabled(busy || store.isWriting || detail.match.bettingStatus == .open || !store.canEdit)
                }
            }.navigationTitle(language.text(.settlementTitle))
                .toolbar {
                    ToolbarItem(placement: .cancellationAction) { Button(language.text(.commonCancel)) { dismiss() }.disabled(busy || store.isWriting) }
                    ToolbarItemGroup(placement: .keyboard) { Spacer(); Button(language.text(.commonClose)) { hideKeyboard() } }
                }
                .onAppear { home = detail.match.actualHomeScore.map(String.init) ?? "0"; away = detail.match.actualAwayScore.map(String.init) ?? "0"; store.errorKey = nil; store.conflict = nil }
                .onChange(of: fingerprint) { preview = nil }
                .onChange(of: source) { if source == "api" { home = detail.match.actualHomeScore.map(String.init) ?? ""; away = detail.match.actualAwayScore.map(String.init) ?? "" } }
                .confirmationDialog(language.text(.settlementConfirm), isPresented: $confirm, titleVisibility: .visible) {
                    Button(language.text(.commonConfirm)) { Task { await settle() } }
                } message: { Text(verbatim: language.text(.settlementHelp)) }
        }
    }
    private func input() -> [String: Any]? {
        guard mode == "void" || (Int(home).map { $0 >= 0 && $0 <= Int(Int32.max) } == true && Int(away).map { $0 >= 0 && $0 <= Int(Int32.max) } == true) else { return nil }
        let automatic = source == "api" && mode == "score"
        guard automatic || reason.trimmingCharacters(in: .whitespacesAndNewlines).count >= 3 else { return nil }
        return ["expectedVersion": detail.match.version, "mode": mode, "homeScore": mode == "void" ? NSNull() : Int(home)! as Any, "awayScore": mode == "void" ? NSNull() : Int(away)! as Any, "source": automatic ? "api" : "manualOverride", "reason": automatic ? "provider.result" : reason]
    }
    private func loadPreview() async {
        guard let body = input() else { invalid = true; return }
        busy = true; invalid = false; preview = nil; store.errorKey = nil
        defer { busy = false }
        do {
            let data = try await store.auth.send(store.path + "/matches/\(detail.match.id)/settlement-preview", method: "POST", body: JSONSerialization.data(withJSONObject: body))
            preview = try WireCodec.decoder().decode(SettlementPreviewDTO.self, from: data)
        } catch { store.record(error) }
    }
    private func settle() async {
        guard var body = input(), let preview else { return }
        body["previewToken"] = preview.previewToken
        do { try await store.write("/matches/\(detail.match.id)/settle", body: body); dismiss() }
        catch { self.preview = nil; store.record(error) }
    }
}

struct ReopenMatchView: View {
    let store: WorkspaceStore
    let language: LanguageManager
    let detail: MatchDetail
    @Environment(\.dismiss) private var dismiss
    @State private var reason = ""
    @State private var confirm = false
    var body: some View {
        NavigationStack {
            Form {
                Text(verbatim: language.text(.settlementReopenWarning)).foregroundStyle(.orange)
                LabeledContent(language.text(.settlementPrevious), value: language.decimal(detail.bets.reduce(Decimal.zero) { $0 + Decimal($1.settledPayout?.value ?? 0) }))
                TextField(language.text(.settlementReason), text: $reason, axis: .vertical)
                OperationMessageView(store: store, language: language)
                Button(language.text(.settlementReopen), role: .destructive) { confirm = true }.disabled(reason.trimmingCharacters(in: .whitespacesAndNewlines).count < 3 || reason.count > 500 || store.isWriting)
            }.navigationTitle(language.text(.settlementReopen))
                .toolbar { Button(language.text(.commonCancel)) { dismiss() }.disabled(store.isWriting) }
                .confirmationDialog(language.text(.settlementReopen), isPresented: $confirm, titleVisibility: .visible) {
                    Button(language.text(.commonConfirm), role: .destructive) { Task {
                        do { try await store.write("/matches/\(detail.match.id)/reopen", body: ["expectedVersion": detail.match.version, "reason": reason]); dismiss() }
                        catch { store.record(error) }
                    } }
                }
        }
    }
}
