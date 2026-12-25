import SwiftUI

/// StarX Flow macOS Host Wrapper (M24 — source-ready only; native Xcode build deferred).
/// Primary macOS Business OS UI ships via Compose Desktop JVM (`:desktopApp:packageDmg`) with
/// real macOS Keychain interop (`security find-generic-password` / `add-generic-password`).
@main
struct StarXMacApp: App {
    @State private var showCommandPalette = false

    var body: some Scene {
        WindowGroup("StarX Flow") {
            VStack(spacing: 14) {
                Text("StarX Flow — Business OS for macOS")
                    .font(.title2.bold())
                Text("Build & sign `:desktopApp:packageDmg` on macOS host. Keychain & Creem system browser checkout are pre-wired.")
                    .multilineTextAlignment(.center)
                    .foregroundStyle(.secondary)
                Button("Open Command Palette (⌘K)") {
                    showCommandPalette = true
                }
                .keyboardShortcut("k", modifiers: .command)
            }
            .frame(minWidth: 960, minHeight: 640)
            .padding()
            .sheet(isPresented: $showCommandPalette) {
                VStack(spacing: 12) {
                    Text("Command Palette").font(.headline)
                    Text("Full live search runs inside the shared Compose Multiplatform `:app-ui` shell.")
                        .foregroundStyle(.secondary)
                    Button("Close") { showCommandPalette = false }
                }
                .padding(24)
            }
        }
    }
}
