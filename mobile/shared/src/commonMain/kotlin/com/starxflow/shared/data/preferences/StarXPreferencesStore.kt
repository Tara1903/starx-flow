package com.starxflow.shared.data.preferences

import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.longPreferencesKey
import androidx.datastore.preferences.core.stringPreferencesKey
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map

data class StarXPreferencesSnapshot(
    val themeMode: String = "system",
    val qualityTier: String = "high",
    val reducedTransparency: Boolean = false,
    val reducedMotion: Boolean = false
)

/**
 * Non-secret user/workspace preference storage backed by DataStore Preferences (D-703).
 * STRICTLY FOR NON-SECRET UI & CURSOR PREFERENCES — NEVER store access tokens, refresh tokens, or API keys here.
 */
class StarXPreferencesStore(
    private val dataStore: DataStore<Preferences>
) {
    private val themeModeKey = stringPreferencesKey("ui_theme_mode")
    private val qualityTierKey = stringPreferencesKey("liquid_quality_tier")
    private val reducedTransparencyKey = booleanPreferencesKey("a11y_reduced_transparency")
    private val reducedMotionKey = booleanPreferencesKey("a11y_reduced_motion")

    private fun encodeKeyPart(value: String): String =
        value.encodeToByteArray().joinToString("") { (it.toInt() and 0xFF).toString(16).padStart(2, '0') }

    private fun syncCursorKey(userId: String, organizationId: String) =
        longPreferencesKey("sync_cursor_v2_${encodeKeyPart(userId)}_${encodeKeyPart(organizationId)}")

    /** Single-read startup snapshot preventing 4 sequential DataStore emissions on cold launch. */
    val snapshot: Flow<StarXPreferencesSnapshot> = dataStore.data.map { prefs ->
        StarXPreferencesSnapshot(
            themeMode = prefs[themeModeKey] ?: "system",
            qualityTier = prefs[qualityTierKey] ?: "high",
            reducedTransparency = prefs[reducedTransparencyKey] ?: false,
            reducedMotion = prefs[reducedMotionKey] ?: false
        )
    }

    val themeMode: Flow<String> = dataStore.data.map { it[themeModeKey] ?: "system" }
    val qualityTier: Flow<String> = dataStore.data.map { it[qualityTierKey] ?: "high" }
    val reducedTransparency: Flow<Boolean> = dataStore.data.map { it[reducedTransparencyKey] ?: false }
    val reducedMotion: Flow<Boolean> = dataStore.data.map { it[reducedMotionKey] ?: false }

    suspend fun setThemeMode(mode: String) {
        dataStore.edit { it[themeModeKey] = mode }
    }

    suspend fun setQualityTier(tier: String) {
        dataStore.edit { it[qualityTierKey] = tier }
    }

    suspend fun setReducedTransparency(enabled: Boolean) {
        dataStore.edit { it[reducedTransparencyKey] = enabled }
    }

    suspend fun setReducedMotion(enabled: Boolean) {
        dataStore.edit { it[reducedMotionKey] = enabled }
    }

    fun syncCursor(userId: String, organizationId: String): Flow<Long> =
        dataStore.data.map { it[syncCursorKey(userId, organizationId)] ?: 0L }

    suspend fun setSyncCursor(userId: String, organizationId: String, cursor: Long) {
        dataStore.edit { it[syncCursorKey(userId, organizationId)] = cursor }
    }

    suspend fun clearWorkspaceCursor(userId: String, organizationId: String) {
        dataStore.edit { it.remove(syncCursorKey(userId, organizationId)) }
    }

    suspend fun clearAllCursorsOnLogout() {
        dataStore.edit { prefs ->
            val cursorKeys = prefs.asMap().keys.filter { it.name.startsWith("sync_cursor_") }
            cursorKeys.forEach { prefs.remove(it) }
        }
    }
}
