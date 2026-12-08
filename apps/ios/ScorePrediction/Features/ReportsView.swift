import SwiftUI
import UIKit

struct ShareFile: Identifiable { let url: URL; var id: String { url.absoluteString } }
struct ReportShareSheet: UIViewControllerRepresentable {
    let url: URL
    func makeUIViewController(context: Context) -> UIActivityViewController { UIActivityViewController(activityItems: [url], applicationActivities: nil) }
    func updateUIViewController(_ controller: UIActivityViewController, context: Context) {}
}
struct ReportsView: View {
    let store: WorkspaceStore
    let language: LanguageManager
    @State private var date = Date()
    @State private var format = "xlsx"
    @State private var reports: [DailyReportExportDTO] = []
    @State private var sharing: ShareFile?
    @State private var downloading = false
    var body: some View {
        List {
            Section {
                DatePicker(language.text(.reportsDate), selection: $date, displayedComponents: .date).environment(\.timeZone, store.timeZone)
                Picker(language.text(.reportsFormat), selection: $format) { Text(verbatim: "XLSX").tag("xlsx"); Text(verbatim: "CSV").tag("csv") }.pickerStyle(.segmented)
                Text(verbatim: language.text(.reportsHelp)).font(.caption).foregroundStyle(.secondary)
                if store.canEdit {
                    Button(language.text(.reportsCreate)) { Task {
                        do { try await store.write("/reports/daily", body: ["reportDate": workspaceDate(date, store: store), "fileFormat": format]); await load() }
                        catch { store.record(error) }
                    } }.disabled(store.isWriting)
                }
            }
            OperationMessageView(store: store, language: language)
            if reports.isEmpty { Text(verbatim: language.text(.reportsEmpty)).foregroundStyle(.secondary) }
            if downloading { ProgressView() }
            ForEach(reports) { report in
                VStack(alignment: .leading, spacing: 8) {
                    Text(verbatim: "\(report.reportDate) · \(report.fileFormat.rawValue.uppercased())").font(.headline)
                    Text(verbatim: report.timezone).font(.caption).foregroundStyle(.secondary)
                    Text(verbatim: language.text(report.status == .completed ? .reportsCompleted : report.status == .failed ? .reportsFailed : report.status == .generating ? .reportsGenerating : .reportsQueued)).foregroundStyle(report.status == .failed ? .orange : .mint)
                    if let generated = report.generatedAt { Text(verbatim: language.date(generated, timeZone: store.timeZone)).font(.caption) }
                    Text(verbatim: "\(language.text(.reportsSnapshot)): \(report.snapshotVersion.prefix(12))").font(.caption2).foregroundStyle(.secondary)
                    if report.status == .completed {
                        Button(language.text(.reportsDownload)) { Task { await download(report, csv: false) } }.disabled(downloading)
                        if report.fileFormat == .xlsx { Button(language.text(.reportsCsv)) { Task { await download(report, csv: true) } }.disabled(downloading) }
                    }
                }.padding(.vertical, 6)
            }
        }.navigationTitle(language.text(.navReports)).refreshable { await load() }
            .sheet(item: $sharing) { ReportShareSheet(url: $0.url) }
            .task { while !Task.isCancelled { await load(); do { try await Task.sleep(for: .seconds(5)) } catch { break } } }
    }
    private func load() async { do { reports = try await store.get("/reports") } catch { store.record(error) } }
    private func download(_ report: DailyReportExportDTO, csv: Bool) async {
        downloading = true; defer { downloading = false }
        do {
            let data = try await store.auth.send(store.path + "/reports/\(report.id)/download" + (csv ? "?format=csv" : ""))
            let url = FileManager.default.temporaryDirectory.appendingPathComponent("ScorePrediction-\(report.reportDate)-\(report.id.uuidString.prefix(8)).\(csv ? "csv" : report.fileFormat.rawValue)")
            try data.write(to: url, options: .atomic); sharing = ShareFile(url: url)
        } catch { store.record(error) }
    }
}
