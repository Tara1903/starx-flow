package com.starxflow.shared

import com.starxflow.shared.data.preferences.StarXPreferencesStore
import com.starxflow.shared.data.preferences.createDesktopPreferencesDataStore
import java.io.File
import java.nio.file.Files
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.test.runTest
import kotlin.test.Test
import kotlin.test.assertEquals

class DataStorePreferencesTest {
    @Test
    fun persistsNonSecretPreferencesAndScopesSyncCursorsPerWorkspace() = runTest {
        val dir = Files.createTempDirectory("starx-datastore-test").toFile()
        try {
            val ds = createDesktopPreferencesDataStore(dir)
            val store = StarXPreferencesStore(ds)

            assertEquals("system", store.themeMode.first())
            assertEquals("high", store.qualityTier.first())
            assertEquals(false, store.reducedTransparency.first())
            assertEquals(false, store.reducedMotion.first())

            store.setThemeMode("light")
            store.setQualityTier("balanced")
            store.setReducedTransparency(true)
            store.setReducedMotion(true)
            store.setSyncCursor("user-a", "org-1", 42L)
            store.setSyncCursor("user-a", "org-2", 99L)
            store.setSyncCursor("user-b", "org-1", 7L)

            assertEquals("light", store.themeMode.first())
            assertEquals("balanced", store.qualityTier.first())
            assertEquals(true, store.reducedTransparency.first())
            assertEquals(true, store.reducedMotion.first())
            assertEquals(42L, store.syncCursor("user-a", "org-1").first())
            assertEquals(99L, store.syncCursor("user-a", "org-2").first())
            assertEquals(7L, store.syncCursor("user-b", "org-1").first())

            store.clearWorkspaceCursor("user-a", "org-1")
            assertEquals(0L, store.syncCursor("user-a", "org-1").first())
            assertEquals(99L, store.syncCursor("user-a", "org-2").first())
            assertEquals(7L, store.syncCursor("user-b", "org-1").first())

            // Delimiter collision immunity ("a_b"+"c" vs "a"+"b_c")
            store.setSyncCursor("a_b", "c", 111L)
            store.setSyncCursor("a", "b_c", 222L)
            assertEquals(111L, store.syncCursor("a_b", "c").first())
            assertEquals(222L, store.syncCursor("a", "b_c").first())

            // Logout clears all cursors while preserving non-secret UI prefs
            store.clearAllCursorsOnLogout()
            assertEquals(0L, store.syncCursor("user-a", "org-2").first())
            assertEquals(0L, store.syncCursor("a_b", "c").first())
            assertEquals(0L, store.syncCursor("a", "b_c").first())
            assertEquals("light", store.themeMode.first())
        } finally {
            dir.deleteRecursively()
        }
    }
}
