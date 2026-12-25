package com.starxflow.shared.auth

import java.nio.file.Files
import java.nio.file.Path
import java.nio.file.Paths
import java.nio.file.StandardCopyOption
import java.nio.file.attribute.PosixFilePermissions
import java.security.SecureRandom
import java.util.Base64
import java.util.concurrent.ConcurrentHashMap
import javax.crypto.Cipher
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json

/**
 * Desktop JVM AES-256-GCM encrypted vault (M05).
 * Eliminates plaintext session tokens in java.util.prefs / Windows Registry.
 * Stores base64(iv || ciphertext || tag) inside user-private OS app data (`vault.enc`).
 */
actual class SecureStorage(
    private val vaultDir: Path = defaultVaultDir()
) {
    private val keyFile: Path = vaultDir.resolve("vault.key")
    private val dataFile: Path = vaultDir.resolve("vault.enc")
    private val ivLengthBytes = 12
    private val gcmTagBits = 128
    private val json = Json { ignoreUnknownKeys = true }
    private val lock = Any()
    private val cache = ConcurrentHashMap<String, String>()
    private var loaded = false
    private var loadFailed = false

    private fun ensureDir() {
        if (!Files.exists(vaultDir)) {
            Files.createDirectories(vaultDir)
        }
        runCatching {
            Files.setPosixFilePermissions(vaultDir, PosixFilePermissions.fromString("rwx------"))
        }
    }

    private fun loadOrCreateKey(): SecretKey {
        ensureDir()
        if (Files.exists(keyFile)) {
            val raw = Base64.getDecoder().decode(Files.readString(keyFile, Charsets.UTF_8).trim())
            check(raw.size == 32) { "Desktop vault key corrupted — refusing to overwrite existing key." }
            return SecretKeySpec(raw, "AES")
        }
        val keyBytes = ByteArray(32).also { SecureRandom().nextBytes(it) }
        val tmpKey = vaultDir.resolve("vault.key.tmp")
        Files.writeString(tmpKey, Base64.getEncoder().encodeToString(keyBytes), Charsets.UTF_8)
        runCatching { Files.setPosixFilePermissions(tmpKey, PosixFilePermissions.fromString("rw-------")) }
        Files.move(tmpKey, keyFile, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE)
        return SecretKeySpec(keyBytes, "AES")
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
            val decoded = String(cipher.doFinal(ct), Charsets.UTF_8)
            val map = json.decodeFromString<Map<String, String>>(decoded)
            cache.putAll(map)
        } catch (_: Exception) {
            // Preserve existing ciphertext file instead of silently overwriting it on the next write (M6)
            loadFailed = true
        }
    }

    private fun persist() {
        check(!loadFailed) { "Desktop vault could not be decrypted; call clearAll() explicitly to reset." }
        ensureDir()
        val plaintext = json.encodeToString(cache.toMap()).toByteArray(Charsets.UTF_8)
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, loadOrCreateKey())
        val iv = cipher.iv
        val ct = cipher.doFinal(plaintext)
        val packed = ByteArray(iv.size + ct.size)
        System.arraycopy(iv, 0, packed, 0, iv.size)
        System.arraycopy(ct, 0, packed, iv.size, ct.size)
        val tmpData = vaultDir.resolve("vault.enc.tmp")
        Files.writeString(tmpData, Base64.getEncoder().encodeToString(packed), Charsets.UTF_8)
        runCatching { Files.setPosixFilePermissions(tmpData, PosixFilePermissions.fromString("rw-------")) }
        Files.move(tmpData, dataFile, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE)
    }

    actual fun getString(key: String): String? = synchronized(lock) {
        loadIfNeeded()
        cache[key]
    }

    actual fun putString(key: String, value: String) = synchronized(lock) {
        loadIfNeeded()
        cache[key] = value
        persist()
    }

    actual fun remove(key: String) = synchronized(lock) {
        loadIfNeeded()
        cache.remove(key)
        persist()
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
