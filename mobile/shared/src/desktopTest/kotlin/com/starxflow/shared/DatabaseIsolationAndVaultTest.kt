package com.starxflow.shared

import app.cash.sqldelight.driver.jdbc.sqlite.JdbcSqliteDriver
import com.starxflow.shared.auth.DesktopVaultProtectionTier
import com.starxflow.shared.auth.SecureStorage
import com.starxflow.shared.database.StarXDatabase
import com.starxflow.shared.database.StarXMigratingSchema
import java.nio.file.Files
import java.security.SecureRandom
import java.util.Base64
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

class DatabaseIsolationAndVaultTest {
    @Test
    fun dashboardMetricsAndMutationsIsolateByCompositeUserAndOrganization() {
        val driver = JdbcSqliteDriver(JdbcSqliteDriver.IN_MEMORY)
        StarXMigratingSchema.create(driver)
        val db = StarXDatabase(driver)
        val q = db.starXDatabaseQueries

        q.insertOrReplaceDashboardMetrics("u1", "org-a", 1200.0, 12, 4, 2, "t1")
        q.insertOrReplaceDashboardMetrics("u1", "org-b", 9800.0, 45, 9, 5, "t2")
        assertEquals(1200.0, q.getDashboardMetrics("u1", "org-a").executeAsOne().totalRevenue)
        assertEquals(9800.0, q.getDashboardMetrics("u1", "org-b").executeAsOne().totalRevenue)

        q.insertOrReplaceTask("t-1", "u1", "org-a", null, null, null, null, "Clinic follow-up", null, "pending", "high", null, "t1", "t1")
        q.updateTaskStatus(status = "completed", id = "t-1", userId = "u1", organizationId = "org-b")
        assertEquals("pending", q.selectAllTasks("u1", "org-a").executeAsOne().status)
        q.deleteTaskById(id = "t-1", userId = "u1", organizationId = "org-b")
        assertEquals(1, q.selectAllTasks("u1", "org-a").executeAsList().size)

        q.updateTaskStatus(status = "completed", id = "t-1", userId = "u1", organizationId = "org-a")
        assertEquals("completed", q.selectAllTasks("u1", "org-a").executeAsOne().status)
        q.deleteTaskById(id = "t-1", userId = "u1", organizationId = "org-a")
        assertEquals(0, q.selectAllTasks("u1", "org-a").executeAsList().size)

        // Messages scoped by both userId and organizationId
        q.insertOrReplaceConversation("c-1", "u1", "org-a", null, "Alice", null, null, "WhatsApp", "active", "ai", null, 0, null, "Hi", "t1")
        q.insertOrReplaceMessage("m-1", "c-1", "inbound", "user", "Secret A", "delivered", 0, "t1")
        assertEquals(1, q.selectMessagesForConversation("c-1", "u1", "org-a").executeAsList().size)
        assertEquals(0, q.selectMessagesForConversation("c-1", "u1", "org-b").executeAsList().size)
        assertEquals(0, q.selectMessagesForConversation("c-1", "u2", "org-a").executeAsList().size)

        q.clearOfflineCache()
        assertNull(q.getDashboardMetrics("u1", "org-a").executeAsOneOrNull())
        assertNull(q.getDashboardMetrics("u1", "org-b").executeAsOneOrNull())
    }

    @Test
    fun desktopVaultUsesOsProtectionRefusesCorruptOverwriteAndMigratesLegacyKey() {
        val tempDir = Files.createTempDirectory("starx-dpapi-vault-test")
        try {
            val isWindows = System.getProperty("os.name").lowercase().contains("win")
            val secretToken = "eyJhbGciOiJIUzI1NiJ9.synthetic_dpapi_fixture_token"
            val vault1 = SecureStorage(tempDir)
            vault1.putString("starx_access_token", secretToken)

            val encBytes = Files.readString(tempDir.resolve("vault.enc"), Charsets.UTF_8)
            assertFalse(encBytes.contains("synthetic_dpapi_fixture_token"))

            if (isWindows) {
                assertEquals(DesktopVaultProtectionTier.WINDOWS_DPAPI_CURRENT_USER, vault1.protectionTier)
                assertTrue(Files.exists(tempDir.resolve("vault.key.dpapi")), "Windows DPAPI wrapped key file must exist")
                assertFalse(Files.exists(tempDir.resolve("vault.key")), "Plaintext vault.key must NOT exist on Windows")
            }

            // Reload from fresh instance
            val vault2 = SecureStorage(tempDir)
            assertEquals(secretToken, vault2.getString("starx_access_token"))

            // Corrupt vault.enc -> subsequent write MUST refuse blind overwrite!
            val corruptDir = Files.createTempDirectory("starx-corrupt-vault")
            try {
                Files.writeString(corruptDir.resolve("vault.enc"), "NOT_VALID_BASE64_CIPHERTEXT!!!", Charsets.UTF_8)
                val corruptVault = SecureStorage(corruptDir)
                assertNull(corruptVault.getString("any"))
                assertFailsWith<IllegalStateException> { corruptVault.putString("k", "v") }
                // Explicit clearAll recovers safely
                corruptVault.clearAll()
                corruptVault.putString("recovered", "yes")
                assertEquals("yes", SecureStorage(corruptDir).getString("recovered"))
            } finally {
                corruptDir.toFile().deleteRecursively()
            }

            // Legacy plaintext vault.key migration into DPAPI on Windows
            if (isWindows) {
                val legacyDir = Files.createTempDirectory("starx-legacy-vault")
                try {
                    val rawKey = ByteArray(32).also { SecureRandom().nextBytes(it) }
                    val rawB64 = Base64.getEncoder().encodeToString(rawKey)
                    Files.writeString(legacyDir.resolve("vault.key"), rawB64, Charsets.UTF_8)
                    val migrated = SecureStorage(legacyDir)
                    migrated.putString("tok", "migrated-value")
                    assertFalse(Files.exists(legacyDir.resolve("vault.key")), "Legacy plaintext key must be removed after DPAPI migration")
                    assertTrue(Files.exists(legacyDir.resolve("vault.key.dpapi")))
                    val wrappedContent = Files.readString(legacyDir.resolve("vault.key.dpapi"), Charsets.UTF_8)
                    assertFalse(wrappedContent.contains(rawB64), "DPAPI blob must not contain raw key")
                    assertEquals("migrated-value", SecureStorage(legacyDir).getString("tok"))
                } finally {
                    legacyDir.toFile().deleteRecursively()
                }
            }
        } finally {
            tempDir.toFile().deleteRecursively()
        }
    }
}
