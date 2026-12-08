import SwiftUI

struct SettingsView: View {
    @Bindable var language: LanguageManager

    var body: some View {
        Form {
            Section {
                Picker(language.text(.settingsLanguage), selection: $language.selection) {
                    ForEach(LanguageManager.Selection.allCases) { selection in
                        Text(verbatim: language.text(selection.titleKey)).tag(selection)
                    }
                }
                .pickerStyle(.inline)
                .accessibilityIdentifier("settings.language")
            } footer: {
                Text(verbatim: language.text(.settingsLanguageHelp))
            }
        }
        .navigationTitle(language.text(.settingsTitle))
    }
}
