package com.starxflow.shared.auth

import java.nio.file.Files
import java.nio.file.Path
import java.nio.file.attribute.PosixFilePermissions
import java.util.concurrent.ConcurrentHashMap
import java.util.prefs.Preferences
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json

/**
 * Desktop JVM SecureStorage baseline.
 * M05 upgrades this to native Windows DPAPI / Linux Secret Service / macOS Keychain adapters.
 * Never writes values to logs, workspace files, or repo directories.
 */
actual class SecureStorage(
    private val namespace: String = "com.starxflow.desktop.vault"
) {
    private val prefs: Preferences = Preferences.userRoot().node(namespace.replace('.', '/'))
    private val inMemoryCache = ConcurrentHashMap<String, String>()

    actual fun getString(key: String): String? {
        return inMemoryCache[key] ?: prefs.get(key, null)?.also { inMemoryCache[key] = it }
    }

    actual fun putString(key: String, value: String) {
        inMemoryCache[key] = value
        prefs.put(key, value)
        prefs.flush()
    }

    actual fun remove(key: String) {
        inMemoryCache.remove(key)
        prefs.remove(key)
        prefs.flush()
    }

    actual fun clearAll() {
        inMemoryCache.clear()
        prefs.clear()
        prefs.flush()
    }

    companion object {
        internal fun ensureRestrictedDirectory(path: Path) {
            if (!Files.exists(path)) {
                Files.createDirectories(path)
            }
            runCatching {
                Files.setPosixFilePermissions(path, PosixFilePermissions.fromString("rwx------"))
            }
        }
    }
}
