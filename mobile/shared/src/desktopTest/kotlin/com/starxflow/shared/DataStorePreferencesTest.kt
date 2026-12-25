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
        } finally {
            dir.deleteRecursively()
        }
    }
}
