import SwiftUI

struct WorkspaceRootView: View {
    let auth: AuthViewModel
    let language: LanguageManager
    @State private var selected: UUID?
    @State private var showCreate = false
    var body: some View {
        Group {
            if let workspace = auth.workspaces.first(where: { $0.id == selected }) {
                WorkspaceTabs(auth: auth, language: language, workspace: workspace, selected: $selected, showCreate: $showCreate)
                    .id(workspace.id)
            } else {
                NavigationStack {
                    VStack(spacing: 24) {
                        Image(systemName: "square.stack.3d.up.fill").font(.system(size: 60)).foregroundStyle(.mint)
                        Text(verbatim: language.text(.workspaceChoose)).font(.title.bold())
                        if auth.workspaces.isEmpty {
                            Text(verbatim: language.text(.workspaceStart)).foregroundStyle(.secondary).multilineTextAlignment(.center)
                        }
                        ForEach(auth.workspaces) { w in
                            Button { selected = w.id } label: { Label(w.name, systemImage: "arrow.right.circle") }.buttonStyle(.bordered)
                        }
                        Button(language.text(.workspaceCreate)) { showCreate = true }.buttonStyle(.borderedProminent)
                        Button(language.text(.authLogout), role: .destructive) { Task { await auth.logout() } }
                    }.padding(24)
                    .navigationTitle(language.text(.appTitle))
                    .toolbar { NavigationLink { SettingsView(language: language) } label: { Image(systemName: "gearshape") } }
                }
            }
        }
        .sheet(isPresented: $showCreate) { CreateWorkspaceView(auth: auth, language: language) { selected = $0 } }
        .task { if selected == nil, auth.workspaces.count == 1 { selected = auth.workspaces.first?.id } }
    }
}

struct WorkspaceTabs: View {
    let auth: AuthViewModel
    let language: LanguageManager
    @Binding var selected: UUID?
    @Binding var showCreate: Bool
    @State private var store: WorkspaceStore
    init(auth: AuthViewModel, language: LanguageManager, workspace: WorkspaceSummary, selected: Binding<UUID?>, showCreate: Binding<Bool>) {
        self.auth = auth; self.language = language; _selected = selected; _showCreate = showCreate
        _store = State(initialValue: WorkspaceStore(auth: auth, workspace: workspace))
    }
    var body: some View {
        TabView {
            MatchesView(store: store, language: language).tabItem { Label(language.text(.navMatches), systemImage: "sportscourt") }
            LeaguesView(store: store, language: language).tabItem { Label(language.text(.navLeagues), systemImage: "trophy") }
            PlayersView(store: store, language: language).tabItem { Label(language.text(.navPlayers), systemImage: "person.2") }
            StatisticsView(store: store, language: language).tabItem { Label(language.text(.navDashboard), systemImage: "chart.bar") }
            NavigationStack {
                Form {
                    Section(language.text(.authAccount)) {
                        Text(verbatim: auth.admin?.displayName ?? "")
                        Text(verbatim: auth.admin?.email ?? "").foregroundStyle(.secondary)
                        Text(verbatim: language.role(store.workspace.role))
                    }
                    Section(language.text(.workspaceChoose)) {
                        Picker(language.text(.workspaceTitle), selection: $selected) {
                            ForEach(auth.workspaces) { w in Text(verbatim: w.name).tag(Optional(w.id)) }
                        }
                        Button(language.text(.workspaceCreate)) { showCreate = true }
                    }
                    NavigationLink { ReportsView(store: store, language: language) } label: { Label(language.text(.navReports), systemImage: "doc.text") }
                    NavigationLink { SettingsView(language: language) } label: { Label(language.text(.settingsTitle), systemImage: "gearshape") }
                    Button(language.text(.authLogout), role: .destructive) { Task { await auth.logout() } }.disabled(auth.isBusy)
                    if let key = auth.errorKey { Text(verbatim: language.text(key)).foregroundStyle(.red) }
                }.navigationTitle(language.text(.navAccount))
            }.tabItem { Label(language.text(.navAccount), systemImage: "person.crop.circle") }
        }
        .task {
            while !Task.isCancelled {
                await store.reload()
                do { try await Task.sleep(for: .seconds(20)) } catch { break }
            }
        }
    }
}

struct CreateWorkspaceView: View {
    let auth: AuthViewModel
    let language: LanguageManager
    let created: (UUID) -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var name = ""
    @State private var busy = false
    @State private var error: L10nKey?
    var body: some View {
        NavigationStack {
            Form {
                TextField(language.text(.workspaceName), text: $name)
                if let error { Text(verbatim: language.text(error)).foregroundStyle(.red) }
                Button(language.text(.commonCreate)) {
                    busy = true
                    Task {
                        defer { busy = false }
                        do {
                            let data = try JSONSerialization.data(withJSONObject: ["name": name.trimmingCharacters(in: .whitespacesAndNewlines), "timezone": TimeZone.current.identifier])
                            let response = try await auth.send("v1/workspaces", method: "POST", body: data)
                            let value = try WireCodec.decoder().decode(WorkspaceDTO.self, from: response)
                            try await auth.reloadWorkspaces(); created(value.id); dismiss()
                        } catch { self.error = .errorRequestFailed }
                    }
                }.disabled(busy || name.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty || name.count > 100)
                if busy { ProgressView() }
            }.navigationTitle(language.text(.workspaceCreate))
                .toolbar { Button(language.text(.commonCancel)) { dismiss() }.disabled(busy) }
        }
    }
}

struct OperationMessageView: View {
    let store: WorkspaceStore
    let language: LanguageManager
    var body: some View {
        if let key = store.errorKey {
            VStack(alignment: .leading, spacing: 10) {
                Label(language.text(key), systemImage: "exclamationmark.triangle").foregroundStyle(.orange)
                if let conflict = store.conflict {
                    Text(verbatim: language.text(.conflictHelp)).font(.caption)
                    conflictSection(.conflictServer, values: conflict.details.current)
                    conflictSection(.conflictDraft, values: conflict.details.submitted)
                }
            }.padding(.vertical, 8)
        }
        if let key = store.notice { Label(language.text(key), systemImage: "checkmark.circle").foregroundStyle(.mint) }
        if store.isOffline { Label(language.text(.syncOffline), systemImage: "wifi.slash").font(.caption).foregroundStyle(.orange) }
    }
    private func conflictSection(_ title: L10nKey, values: [String: JSONValue]) -> some View {
        VStack(alignment: .leading) {
            Text(verbatim: language.text(title)).font(.headline)
            ForEach(["version", "expectedVersion", "multiplier", "coins", "name", "isActive"], id: \.self) { key in
                if let value = values[key] {
                    LabeledContent(language.text(label(key)), value: display(value, key: key))
                }
            }
        }
    }
    private func label(_ key: String) -> L10nKey {
        switch key { case "multiplier": .oddsMultiplier; case "coins": .betsCoins; case "name": .commonName; case "isActive": .oddsActive; default: .conflictVersion }
    }
    private func display(_ value: JSONValue, key: String) -> String {
        switch value {
        case .string(let raw): if key == "multiplier", let n = Int64(raw) { return EntryFormatting.multiplier(n, language: language) }; return raw
        case .number(let n): return language.decimal(n)
        case .bool(let active): return language.text(active ? .oddsActive : .oddsInactive)
        default: return "—"
        }
    }
}
