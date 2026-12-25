package com.starxflow.shared.auth

import java.nio.file.Files
import java.nio.file.Path
import java.nio.file.Paths
import java.nio.file.StandardCopyOption
import java.nio.file.attribute.PosixFilePermissions
import java.security.SecureRandom
import java.util.Base64
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.TimeUnit
import javax.crypto.Cipher
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json

enum class DesktopVaultProtectionTier {
    WINDOWS_DPAPI_CURRENT_USER,
    LINUX_SECRET_SERVICE,
    MACOS_KEYCHAIN,
    POSIX_0600_FALLBACK
}

/**
 * Production-hardened Desktop JVM SecureStorage (M05 / Section 2 closure).
 * - Windows: 256-bit AES master key wrapped with Windows DPAPI (CurrentUser scope via stdin/stdout,
 *   never CLI args) + owner-only NTFS ACLs via icacls (no inheritance).
 * - Linux: freedesktop Secret Service (`secret-tool`) when available, otherwise explicit 0700/0600 fallback.
 * - macOS: Keychain (`security` CLI, source-ready pending macOS verification).
 * - Payload: AES-256-GCM with AAD, atomic temp-write + move, refuses blind overwrite on decrypt failure.
 */
actual class SecureStorage(
    private val vaultDir: Path = defaultVaultDir()
) {
    private val dpapiKeyFile: Path = vaultDir.resolve("vault.key.dpapi")
    private val legacyKeyFile: Path = vaultDir.resolve("vault.key")
    private val dataFile: Path = vaultDir.resolve("vault.enc")
    private val ivLengthBytes = 12
    private val gcmTagBits = 128
    private val vaultAad = "starx-desktop-vault-v2".toByteArray(Charsets.UTF_8)
    private val json = Json { ignoreUnknownKeys = true }
    private val lock = Any()
    private val cache = ConcurrentHashMap<String, String>()
    private var loaded = false
    private var loadFailed = false

    @Volatile
    var protectionTier: DesktopVaultProtectionTier = DesktopVaultProtectionTier.POSIX_0600_FALLBACK
        private set

    private val osName = System.getProperty("os.name").lowercase()
    private val isWindows = osName.contains("win")
    private val isMac = osName.contains("mac")

    private fun restrictOwnerOnly(path: Path, isDirectory: Boolean) {
        if (isWindows) {
            val user = System.getenv("USERNAME")?.takeIf { it.isNotBlank() } ?: return
            val perm = if (isDirectory) "$user:(OI)(CI)F" else "$user:F"
            runCatching {
                val proc = ProcessBuilder(
                    "icacls.exe", path.toAbsolutePath().toString(),
                    "/inheritance:r", "/grant:r", perm
                ).redirectErrorStream(true).start()
                proc.inputStream.bufferedReader(Charsets.UTF_8).readText()
                val ok = proc.waitFor(5, TimeUnit.SECONDS) && proc.exitValue() == 0
                if (!ok) {
                    System.err.println("[StarX Vault] Warning: icacls ACL tightening exited non-zero for ${path.fileName}")
                }
            }
        } else {
            val mode = if (isDirectory) "rwx------" else "rw-------"
            runCatching {
                Files.setPosixFilePermissions(path, PosixFilePermissions.fromString(mode))
            }
        }
    }

    private fun ensureDir() {
        if (!Files.exists(vaultDir)) {
            Files.createDirectories(vaultDir)
        }
        restrictOwnerOnly(vaultDir, isDirectory = true)
    }

    private fun runExitOk(command: List<String>, inputText: String? = null): Boolean = runCatching {
        val proc = ProcessBuilder(command).redirectErrorStream(true).start()
        if (inputText != null) {
            proc.outputStream.bufferedWriter(Charsets.UTF_8).use { it.write(inputText) }
        } else {
            proc.outputStream.close()
        }
        proc.inputStream.bufferedReader(Charsets.UTF_8).readText()
        val finished = proc.waitFor(10, TimeUnit.SECONDS)
        if (!finished) {
            proc.destroyForcibly()
            return false
        }
        proc.exitValue() == 0
    }.getOrDefault(false)

    private fun runStdinStdout(command: List<String>, inputText: String? = null): String? = runCatching {
        val proc = ProcessBuilder(command).redirectErrorStream(false).start()
        if (inputText != null) {
            proc.outputStream.bufferedWriter(Charsets.UTF_8).use { it.write(inputText) }
        } else {
            proc.outputStream.close()
        }
        val out = proc.inputStream.bufferedReader(Charsets.UTF_8).readText().trim()
        val finished = proc.waitFor(10, TimeUnit.SECONDS)
        if (!finished) {
            proc.destroyForcibly()
            return null
        }
        if (proc.exitValue() == 0 && out.isNotEmpty()) out else null
    }.getOrNull()

    private fun dpapiProtect(rawKeyB64: String): String? {
        val script = "Add-Type -AssemblyName System.Security; " +
            "\$raw = [Console]::In.ReadToEnd().Trim(); " +
            "\$bytes = [Convert]::FromBase64String(\$raw); " +
            "\$enc = [System.Security.Cryptography.ProtectedData]::Protect(\$bytes, \$null, [System.Security.Cryptography.DataProtectionScope]::CurrentUser); " +
            "[Console]::Out.Write([Convert]::ToBase64String(\$enc))"
        return runStdinStdout(
            listOf("powershell.exe", "-NoProfile", "-NonInteractive", "-Command", script),
            rawKeyB64
        )
    }

    private fun dpapiUnprotect(protectedB64: String): String? {
        val script = "Add-Type -AssemblyName System.Security; " +
            "\$enc = [Convert]::FromBase64String([Console]::In.ReadToEnd().Trim()); " +
            "\$dec = [System.Security.Cryptography.ProtectedData]::Unprotect(\$enc, \$null, [System.Security.Cryptography.DataProtectionScope]::CurrentUser); " +
            "[Console]::Out.Write([Convert]::ToBase64String(\$dec))"
        return runStdinStdout(
            listOf("powershell.exe", "-NoProfile", "-NonInteractive", "-Command", script),
            protectedB64
        )
    }

    private fun loadFromOsKeyring(): ByteArray? {
        if (isWindows) {
            if (!Files.exists(dpapiKeyFile)) return null
            val wrapped = Files.readString(dpapiKeyFile, Charsets.UTF_8).trim()
            val rawB64 = dpapiUnprotect(wrapped) ?: error("DPAPI unwrap failed — refusing to overwrite existing key.")
            val raw = Base64.getDecoder().decode(rawB64)
            check(raw.size == 32) { "Unwrapped DPAPI key invalid length." }
            protectionTier = DesktopVaultProtectionTier.WINDOWS_DPAPI_CURRENT_USER
            return raw
        }
        if (isMac) {
            val found = runStdinStdout(
                listOf("/usr/bin/security", "find-generic-password", "-s", "com.starxflow.desktop.vault", "-a", vaultDir.toAbsolutePath().toString(), "-w")
            ) ?: return null
            val raw = Base64.getDecoder().decode(found)
            if (raw.size == 32) {
                protectionTier = DesktopVaultProtectionTier.MACOS_KEYCHAIN
                return raw
            }
            return null
        }
        // Linux freedesktop Secret Service (`secret-tool`)
        val found = runStdinStdout(
            listOf("secret-tool", "lookup", "service", "starx-flow-desktop", "vault", vaultDir.toAbsolutePath().toString())
        )
        if (found != null) {
            val raw = Base64.getDecoder().decode(found)
            if (raw.size == 32) {
                protectionTier = DesktopVaultProtectionTier.LINUX_SECRET_SERVICE
                return raw
            }
        }
        if (Files.exists(legacyKeyFile)) {
            val raw = Base64.getDecoder().decode(Files.readString(legacyKeyFile, Charsets.UTF_8).trim())
            check(raw.size == 32) { "Fallback vault key invalid length." }
            protectionTier = DesktopVaultProtectionTier.POSIX_0600_FALLBACK
            return raw
        }
        return null
    }

    private fun storeInOsKeyring(rawKey: ByteArray) {
        val rawB64 = Base64.getEncoder().encodeToString(rawKey)
        if (isWindows) {
            val wrapped = dpapiProtect(rawB64)
            if (wrapped != null) {
                atomicWriteRestricted(dpapiKeyFile, wrapped)
                runCatching { Files.deleteIfExists(legacyKeyFile) }
                protectionTier = DesktopVaultProtectionTier.WINDOWS_DPAPI_CURRENT_USER
                return
            }
            error("Windows DPAPI protection unavailable — refusing to persist plaintext vault key.")
        }
        if (isMac) {
            // Pass secret via `/usr/bin/security -i` stdin ONLY (never CLI args `-w` visible in `ps`) — H1!
            val acct = vaultDir.toAbsolutePath().toString().replace("\\", "\\\\").replace("\"", "\\\"")
            val script = "add-generic-password -U -s \"com.starxflow.desktop.vault\" -a \"$acct\" -w \"$rawB64\"\n"
            val ok = runExitOk(listOf("/usr/bin/security", "-i"), script)
            if (ok) {
                runCatching { Files.deleteIfExists(legacyKeyFile) }
                protectionTier = DesktopVaultProtectionTier.MACOS_KEYCHAIN
                return
            }
        } else {
            val stored = runCatching {
                val proc = ProcessBuilder(
                    "secret-tool", "store", "--label=StarX Flow Vault Key",
                    "service", "starx-flow-desktop", "vault", vaultDir.toAbsolutePath().toString()
                ).start()
                proc.outputStream.bufferedWriter(Charsets.UTF_8).use { it.write(rawB64) }
                proc.waitFor(5, TimeUnit.SECONDS) && proc.exitValue() == 0
            }.getOrDefault(false)
            if (stored) {
                runCatching { Files.deleteIfExists(legacyKeyFile) }
                protectionTier = DesktopVaultProtectionTier.LINUX_SECRET_SERVICE
                return
            }
        }
        // Headless POSIX fallback (explicitly tagged POSIX_0600_FALLBACK, never mislabelled keyring-backed)
        atomicWriteRestricted(legacyKeyFile, rawB64)
        protectionTier = DesktopVaultProtectionTier.POSIX_0600_FALLBACK
    }

    private fun atomicWriteRestricted(target: Path, content: String) {
        ensureDir()
        val tmp = target.resolveSibling("${target.fileName}.tmp")
        Files.writeString(tmp, content, Charsets.UTF_8)
        restrictOwnerOnly(tmp, isDirectory = false)
        Files.move(tmp, target, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE)
        restrictOwnerOnly(target, isDirectory = false)
    }

    private fun loadOrCreateKey(): SecretKey {
        ensureDir()
        loadFromOsKeyring()?.let { return SecretKeySpec(it, "AES") }

        // Migrate legacy plaintext key file on Windows/macOS into DPAPI/Keychain automatically
        if (Files.exists(legacyKeyFile)) {
            val migrated = Base64.getDecoder().decode(Files.readString(legacyKeyFile, Charsets.UTF_8).trim())
            check(migrated.size == 32) { "Legacy vault key corrupted — refusing to overwrite." }
            storeInOsKeyring(migrated)
            return SecretKeySpec(migrated, "AES")
        }

        val generated = ByteArray(32).also { SecureRandom().nextBytes(it) }
        storeInOsKeyring(generated)
        return SecretKeySpec(generated, "AES")
    }

    private fun loadIfNeeded() {
        if (loaded) return
        loaded = true
        if (!Files.exists(dataFile)) return
        try {
            val packed = Base64.getDecoder().decode(Files.readString(dataFile, Charsets.UTF_8).trim())
            check(packed.size > ivLengthBytes) { "Truncated vault ciphertext" }
            val iv = packed.copyOfRange(0, ivLengthBytes)
            val ct = packed.copyOfRange(ivLengthBytes, packed.size)
            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(Cipher.DECRYPT_MODE, loadOrCreateKey(), GCMParameterSpec(gcmTagBits, iv))
            cipher.updateAAD(vaultAad)
            val decoded = String(cipher.doFinal(ct), Charsets.UTF_8)
            val map = json.decodeFromString<Map<String, String>>(decoded)
            cache.putAll(map)
        } catch (_: Exception) {
            // Legacy ciphertext (without AAD) fallback migration read
            val migrated = runCatching {
                val packed = Base64.getDecoder().decode(Files.readString(dataFile, Charsets.UTF_8).trim())
                val iv = packed.copyOfRange(0, ivLengthBytes)
                val ct = packed.copyOfRange(ivLengthBytes, packed.size)
                val cipher = Cipher.getInstance("AES/GCM/NoPadding")
                cipher.init(Cipher.DECRYPT_MODE, loadOrCreateKey(), GCMParameterSpec(gcmTagBits, iv))
                val decoded = String(cipher.doFinal(ct), Charsets.UTF_8)
                json.decodeFromString<Map<String, String>>(decoded)
            }.getOrNull()
            if (migrated != null) {
                cache.putAll(migrated)
                runCatching { persist() }
            } else {
                loadFailed = true
            }
        }
    }

    private fun persist() {
        check(!loadFailed) { "Desktop vault could not be decrypted; call clearAll() explicitly to reset." }
        val plaintext = json.encodeToString(cache.toMap()).toByteArray(Charsets.UTF_8)
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, loadOrCreateKey())
        cipher.updateAAD(vaultAad)
        val iv = cipher.iv
        val ct = cipher.doFinal(plaintext)
        val packed = ByteArray(iv.size + ct.size)
        System.arraycopy(iv, 0, packed, 0, iv.size)
        System.arraycopy(ct, 0, packed, iv.size, ct.size)
        atomicWriteRestricted(dataFile, Base64.getEncoder().encodeToString(packed))
    }

    actual fun getString(key: String): String? = synchronized(lock) {
        loadIfNeeded()
        cache[key]
    }

    actual fun putString(key: String, value: String) {
        synchronized(lock) {
            loadIfNeeded()
            if (loadFailed) error("Vault is corrupted/locked — refusing to overwrite existing encrypted store.")
            val prev = cache[key]
            cache[key] = value
            try {
                persist()
            } catch (t: Throwable) {
                if (prev == null) cache.remove(key) else cache[key] = prev
                throw t
            }
        }
    }

    actual fun remove(key: String) {
        synchronized(lock) {
            loadIfNeeded()
            if (loadFailed) error("Vault is corrupted/locked — refusing to overwrite existing encrypted store.")
            val had = cache.containsKey(key)
            val prev = cache.remove(key)
            try {
                persist()
            } catch (t: Throwable) {
                if (had && prev != null) cache[key] = prev
                throw t
            }
        }
    }

    actual fun clearAll() {
        synchronized(lock) {
            loaded = true
            loadFailed = false
            cache.clear()
            runCatching { Files.deleteIfExists(dataFile) }
        }
    }

    companion object {
        fun defaultVaultDir(): Path {
            val os = System.getProperty("os.name").lowercase()
            val base = when {
                os.contains("win") -> System.getenv("LOCALAPPDATA")?.let { Paths.get(it) }
                    ?: Paths.get(System.getProperty("user.home"), "AppData", "Local")
                os.contains("mac") -> Paths.get(System.getProperty("user.home"), "Library", "Application Support")
                else -> System.getenv("XDG_DATA_HOME")?.let { Paths.get(it) }
                    ?: Paths.get(System.getProperty("user.home"), ".local", "share")
            }
            return base.resolve("StarXFlow").resolve("vault")
        }
    }
}
