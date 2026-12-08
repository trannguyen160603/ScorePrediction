import SwiftUI

struct ContentView: View {
    @State private var auth = AuthViewModel()
    @State private var language = LanguageManager()
    @State private var email = ""
    @State private var password = ""

    var body: some View {
        Group {
            if auth.admin != nil {
                WorkspaceRootView(auth: auth, language: language)
            } else {
                NavigationStack {
                    Form {
                        Section {
                            VStack(alignment: .leading, spacing: 12) {
                                Image(systemName: "sportscourt.fill").font(.system(size: 44)).foregroundStyle(.mint)
                                Text(verbatim: language.text(.appTitle)).font(.largeTitle.bold())
                                Text(verbatim: language.text(.authLoginSection)).foregroundStyle(.secondary)
                            }.padding(.vertical, 18)
                        }.listRowBackground(Color.clear)
                        Section(language.text(.authLoginSection)) {
                            TextField(language.text(.authEmail), text: $email)
                                .textContentType(.username).keyboardType(.emailAddress)
                                .textInputAutocapitalization(.never).autocorrectionDisabled()
                                .accessibilityIdentifier("login.email")
                            SecureField(language.text(.authPassword), text: $password)
                                .textContentType(.password).accessibilityIdentifier("login.password")
                            Button(language.text(.authLogin)) {
                                let submittedPassword = password
                                Task {
                                    await auth.login(email: email, password: submittedPassword)
                                    if auth.admin != nil { password = "" }
                                }
                            }
                            .disabled(auth.isBusy || email.isEmpty || password.isEmpty)
                            .accessibilityIdentifier("login.submit")
                        }
                        if auth.isBusy { ProgressView(language.text(.authProcessing)) }
                        if let key = auth.errorKey { Text(verbatim: language.text(key)).foregroundStyle(.red).accessibilityIdentifier("auth.error") }
                        NavigationLink { SettingsView(language: language) } label: {
                            Label(language.text(.settingsTitle), systemImage: "gearshape")
                        }.accessibilityIdentifier("settings.open")
                    }
                }
            }
        }
        .preferredColorScheme(.dark).tint(.mint)
        .environment(\.locale, language.locale)
        .task { await auth.restore() }
    }
}

#Preview { ContentView() }
