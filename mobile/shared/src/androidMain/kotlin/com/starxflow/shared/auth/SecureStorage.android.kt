package com.starxflow.shared.auth

import android.content.Context
import android.content.SharedPreferences
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * Hardware/OS-backed Android Keystore AES-256-GCM AEAD secure storage.
 * Replaces deprecated/alpha androidx.security:security-crypto:1.1.0-alpha06 (D-702 / M05).
 * Stores only base64(iv || ciphertext || tag) inside MODE_PRIVATE preferences (excluded from backup).
 */
actual class SecureStorage(private val context: Context) {
    private val keyAlias = "starx_flow_vault_master_key_v1"
    private val prefsName = "starx_secure_vault_v2"
    private val legacyPrefsName = "starx_secure_vault"
    private val gcmTagLengthBits = 128
    private val ivLengthBytes = 12

    private val prefs: SharedPreferences by lazy {
        context.getSharedPreferences(prefsName, Context.MODE_PRIVATE)
    }

    @Synchronized
    private fun getOrCreateKey(): SecretKey {
        val ks = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (ks.getKey(keyAlias, null) as? SecretKey)?.let { return it }
        val spec = KeyGenParameterSpec.Builder(
            keyAlias,
            KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
        )
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .build()
        return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore").run {
            init(spec)
            generateKey()
        }
    }

    private fun encrypt(key: String, plainText: String): String {
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, getOrCreateKey())
        cipher.updateAAD(key.toByteArray(Charsets.UTF_8))
        val iv = cipher.iv
        val cipherText = cipher.doFinal(plainText.toByteArray(Charsets.UTF_8))
        val packed = ByteArray(iv.size + cipherText.size)
        System.arraycopy(iv, 0, packed, 0, iv.size)
        System.arraycopy(cipherText, 0, packed, iv.size, cipherText.size)
        return Base64.encodeToString(packed, Base64.NO_WRAP)
    }

    private fun decrypt(key: String, encoded: String): String? = runCatching {
        val packed = Base64.decode(encoded, Base64.NO_WRAP)
        if (packed.size <= ivLengthBytes) return null
        val iv = packed.copyOfRange(0, ivLengthBytes)
        val cipherText = packed.copyOfRange(ivLengthBytes, packed.size)
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.DECRYPT_MODE, getOrCreateKey(), GCMParameterSpec(gcmTagLengthBits, iv))
        cipher.updateAAD(key.toByteArray(Charsets.UTF_8))
        String(cipher.doFinal(cipherText), Charsets.UTF_8)
    }.getOrNull()

    actual fun getString(key: String): String? {
        val raw = prefs.getString(key, null) ?: return null
        return decrypt(key, raw)
    }

    actual fun putString(key: String, value: String) {
        val encrypted = encrypt(key, value)
        check(prefs.edit().putString(key, encrypted).commit()) { "SecureStorage write failed to persist." }
    }

    actual fun remove(key: String) {
        prefs.edit().remove(key).commit()
    }

    actual fun clearAll() {
        prefs.edit().clear().commit()
        runCatching {
            context.getSharedPreferences(legacyPrefsName, Context.MODE_PRIVATE).edit().clear().commit()
        }
    }
}
