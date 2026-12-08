import SwiftUI

enum OddsEditorMode { case template, create, edit(ScoreOddDTO) }
struct OddsEditorView: View {
    let store: WorkspaceStore
    let language: LanguageManager
    let detail: MatchDetail
    let mode: OddsEditorMode
    @Environment(\.dismiss) private var dismiss
    @State private var home = "0"
    @State private var away = "0"
    @State private var other = false
    @State private var multiplier = ""
    @State private var active = true
    @State private var invalid = false
    private var editing: ScoreOddDTO? { if case .edit(let odd) = mode { return odd }; return nil }
    private var template: Bool { if case .template = mode { return true }; return false }
    var body: some View {
        NavigationStack {
            Form {
                if template { Text(verbatim: language.text(.oddsTemplateHelp)).font(.caption).foregroundStyle(.secondary) }
                else if editing == nil {
                    Toggle(language.text(.oddsOther), isOn: $other)
                    if !other {
                        TextField(language.text(.oddsHome), text: $home).keyboardType(.numberPad)
                        TextField(language.text(.oddsAway), text: $away).keyboardType(.numberPad)
                    }
                } else if let editing {
                    Text(verbatim: EntryFormatting.score(editing, language: language)).font(.title.bold())
                    LabeledContent(language.text(.oddsSource), value: language.text(editing.source == .manual ? .oddsManual : editing.source == .template ? .oddsTemplateSource : .oddsOcr))
                    if detail.bets.contains(where: { $0.scoreOddId == editing.id }) {
                        Label(language.text(.oddsWarning), systemImage: "exclamationmark.triangle").foregroundStyle(.orange)
                    }
                    Toggle(language.text(.oddsActive), isOn: $active)
                }
                TextField(language.text(.oddsMultiplier), text: $multiplier).keyboardType(.decimalPad)
                if invalid { Text(verbatim: language.text(.errorValidation)).foregroundStyle(.red) }
                OperationMessageView(store: store, language: language)
                Button(language.text(.commonSave)) { Task { await save() } }.disabled(store.isWriting || !store.canEdit)
            }.navigationTitle(language.text(template ? .oddsTemplate : editing == nil ? .oddsAdd : .oddsEdit))
                .toolbar {
                    ToolbarItem(placement: .cancellationAction) { Button(language.text(.commonCancel)) { dismiss() }.disabled(store.isWriting) }
                    ToolbarItemGroup(placement: .keyboard) { Spacer(); Button(language.text(.commonClose)) { hideKeyboard() } }
                }
                .onAppear {
                    store.errorKey = nil; store.conflict = nil
                    if let editing { multiplier = NSDecimalNumber(decimal: Decimal(editing.multiplier.value) / 100).stringValue.replacingOccurrences(of: ".", with: language.locale.decimalSeparator ?? "."); active = editing.isActive }
                }
        }
    }
    private func save() async {
        guard let value = EntryFormatting.scaledMultiplier(multiplier) else { invalid = true; return }
        do {
            if let editing {
                try await store.write("/score-odds/\(editing.id)", method: "PATCH", body: ["multiplier": String(value), "multiplierScale": 100, "isActive": active, "expectedVersion": editing.version])
            } else if template {
                try await store.write("/matches/\(detail.match.id)/score-odds/template", body: ["multiplier": String(value), "expectedVersion": detail.match.version])
            } else {
                guard other || (Int(home).map { (0...99).contains($0) } == true && Int(away).map { (0...99).contains($0) } == true) else { invalid = true; return }
                try await store.write("/matches/\(detail.match.id)/score-odds", body: ["homeScore": other ? NSNull() : Int(home)! as Any, "awayScore": other ? NSNull() : Int(away)! as Any, "isOtherScore": other, "multiplier": String(value), "multiplierScale": 100, "displayOrder": detail.odds.count])
            }
            dismiss()
        } catch { store.record(error) }
    }
}
@MainActor
func hideKeyboard() { UIApplication.shared.sendAction(#selector(UIResponder.resignFirstResponder), to: nil, from: nil, for: nil) }
