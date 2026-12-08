import SwiftUI
import PhotosUI

struct OddsImportPreviewView: View {
    let store: WorkspaceStore
    let language: LanguageManager
    let detail: MatchDetail
    @Environment(\.dismiss) private var dismiss
    @State private var photo: PhotosPickerItem?
    @State private var image: UIImage?
    @State private var rows: [OddsDraftRow] = []
    @State private var mode = "merge"
    @State private var acknowledged = false
    @State private var busy = false
    @State private var failed = false
    @State private var confirm = false
    private var duplicates: Set<String> { Set(Dictionary(grouping: rows, by: \.label).filter { $0.value.count > 1 }.keys) }
    var body: some View {
        NavigationStack {
            Form {
                Section {
                    PhotosPicker(selection: $photo, matching: .images) { Label(language.text(.ocrChoose), systemImage: "photo") }.disabled(busy || store.isWriting)
                    if let image { Image(uiImage: image).resizable().scaledToFit().frame(maxHeight: 170).accessibilityHidden(true) }
                    Text(verbatim: language.text(.ocrHelp)).font(.caption).foregroundStyle(.secondary)
                    if busy { ProgressView(language.text(.ocrRecognizing)) }
                    if failed { Text(verbatim: language.text(.ocrFailed)).foregroundStyle(.orange) }
                    Picker(language.text(.ocrMode), selection: $mode) {
                        Text(verbatim: language.text(.ocrMerge)).tag("merge"); Text(verbatim: language.text(.ocrReplace)).tag("replace")
                    }
                }
                if rows.isEmpty { Text(verbatim: language.text(.ocrEmpty)).foregroundStyle(.secondary) }
                ForEach($rows) { $row in
                    Section {
                        Text(verbatim: row.text).font(.caption).foregroundStyle(.secondary)
                        LabeledContent(language.text(.ocrConfidence), value: Double(row.confidence).formatted(.percent.precision(.fractionLength(0)).locale(language.locale)))
                        Toggle(language.text(.oddsOther), isOn: $row.isOther)
                        if !row.isOther {
                            TextField(language.text(.oddsHome), text: $row.home).keyboardType(.numberPad)
                            TextField(language.text(.oddsAway), text: $row.away).keyboardType(.numberPad)
                        }
                        TextField(language.text(.oddsMultiplier), text: $row.multiplier).keyboardType(.decimalPad)
                        if !row.isValid { Text(verbatim: language.text(.ocrInvalid)).foregroundStyle(.red) }
                        if duplicates.contains(row.label) { Text(verbatim: language.text(.ocrDuplicate)).foregroundStyle(.red) }
                        if row.warnings.contains(.lowConfidence) { Text(verbatim: language.text(.ocrLowConfidence)).foregroundStyle(.orange) }
                        if row.warnings.contains(.ambiguous) { Text(verbatim: language.text(.ocrAmbiguous)).foregroundStyle(.orange) }
                        if !row.pairingCandidates.isEmpty { Text(verbatim: "\(language.text(.ocrCandidates)): \(row.pairingCandidates.joined(separator: " · "))").font(.caption) }
                        Button(language.text(.ocrRemove), role: .destructive) { let id = row.id; rows.removeAll { $0.id == id }; acknowledged = false }
                    }
                }
                Button(language.text(.oddsAdd)) { rows.append(OddsDraftRow(text: "", boundingBox: .zero, confidence: 0, warnings: [.lowConfidence])); acknowledged = false }.disabled(rows.count >= 100)
                Toggle(language.text(.ocrAcknowledge), isOn: $acknowledged)
                OperationMessageView(store: store, language: language)
                Button(language.text(.ocrApply)) { confirm = true }.disabled(busy || store.isWriting || !acknowledged || rows.isEmpty || rows.count > 100 || rows.contains { !$0.isValid } || !duplicates.isEmpty || !store.canEdit)
            }.navigationTitle(language.text(.ocrTitle))
                .toolbar {
                    ToolbarItem(placement: .cancellationAction) { Button(language.text(.commonCancel)) { dismiss() }.disabled(store.isWriting) }
                    ToolbarItemGroup(placement: .keyboard) { Spacer(); Button(language.text(.commonClose)) { hideKeyboard() } }
                }
                .task(id: photo) { await recognize() }
                .confirmationDialog(language.text(.ocrConfirm), isPresented: $confirm, titleVisibility: .visible) {
                    Button(language.text(.commonConfirm)) { Task { await apply() } }
                } message: { Text(verbatim: language.text(.ocrHelp)) }
        }
    }
    private func recognize() async {
        guard let photo else { return }
        busy = true; failed = false; acknowledged = false
        defer { busy = false }
        do {
            guard let data = try await photo.loadTransferable(type: Data.self), data.count <= 12 * 1024 * 1024, let uiImage = UIImage(data: data) else { throw CocoaError(.fileReadCorruptFile) }
            let recognized = try await OCRTextRecognitionService().recognize(data)
            try Task.checkCancellation()
            image = uiImage; rows = OddsGridParser.parse(recognized)
        } catch { if !Task.isCancelled { failed = true; rows = [] } }
    }
    private func apply() async {
        guard let revision = detail.oddsRevision else { store.errorKey = .errorPreviewChanged; return }
        let payload: [[String: Any]] = rows.map { row in ["homeScore": row.isOther ? NSNull() : Int(row.home)! as Any, "awayScore": row.isOther ? NSNull() : Int(row.away)! as Any, "isOtherScore": row.isOther, "multiplier": String(EntryFormatting.scaledMultiplier(row.multiplier)!), "sourceConfidence": Double(row.confidence)] }
        do {
            try await store.write("/matches/\(detail.match.id)/score-odds/import", body: ["expectedVersion": detail.match.version, "expectedGridRevision": revision, "mode": mode, "acknowledged": true, "rows": payload]); dismiss()
        } catch { store.record(error) }
    }
}
