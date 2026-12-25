package com.starxflow.shared

import app.cash.sqldelight.driver.jdbc.sqlite.JdbcSqliteDriver
import com.starxflow.shared.auth.SecureStorage
import com.starxflow.shared.database.StarXDatabase
import com.starxflow.shared.database.StarXMigratingSchema
import java.nio.file.Files
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

class DatabaseIsolationAndVaultTest {
    @Test
    fun dashboardMetricsAndMutationsIsolateByCompositeUserAndOrganization() {
        val driver = JdbcSqliteDriver(JdbcSqliteDriver.IN_MEMORY)
        StarXMigratingSchema.create(driver)
        val db = StarXDatabase(driver)
        val q = db.starXDatabaseQueries

        // Same user owns two workspaces — composite PK must preserve both without overwrite
        q.insertOrReplaceDashboardMetrics("u1", "org-a", 1200.0, 12, 4, 2, "t1")
        q.insertOrReplaceDashboardMetrics("u1", "org-b", 9800.0, 45, 9, 5, "t2")
        assertEquals(1200.0, q.getDashboardMetrics("u1", "org-a").executeAsOne().totalRevenue)
        assertEquals(9800.0, q.getDashboardMetrics("u1", "org-b").executeAsOne().totalRevenue)

        // Task & Order scoped updates/deletes must reject cross-org mutations
        q.insertOrReplaceTask("t-1", "u1", "org-a", null, null, null, null, "Clinic follow-up", null, "pending", "high", null, "t1", "t1")
        q.updateTaskStatus(status = "completed", id = "t-1", userId = "u1", organizationId = "org-b")
        assertEquals("pending", q.selectAllTasks("u1", "org-a").executeAsOne().status)
        q.deleteTaskById(id = "t-1", userId = "u1", organizationId = "org-b")
        assertEquals(1, q.selectAllTasks("u1", "org-a").executeAsList().size)

        // Legitimate same-scope update & delete succeed
        q.updateTaskStatus(status = "completed", id = "t-1", userId = "u1", organizationId = "org-a")
        assertEquals("completed", q.selectAllTasks("u1", "org-a").executeAsOne().status)
        q.deleteTaskById(id = "t-1", userId = "u1", organizationId = "org-a")
        assertEquals(0, q.selectAllTasks("u1", "org-a").executeAsList().size)

        // Logout purge wipes all local rows & outbox
        q.clearOfflineCache()
        assertNull(q.getDashboardMetrics("u1", "org-a").executeAsOneOrNull())
        assertNull(q.getDashboardMetrics("u1", "org-b").executeAsOneOrNull())
    }

    @Test
    fun desktopVaultEncryptsValuesAtRestWithAesGcm() {
        val tempDir = Files.createTempDirectory("starx-vault-test")
        try {
            val secretToken = "eyJhbGciOiJIUzI1NiJ9.synthetic_fixture_token"
            val vault1 = SecureStorage(tempDir)
            vault1.putString("starx_access_token", secretToken)

            val rawOnDisk = Files.readString(tempDir.resolve("vault.enc"), Charsets.UTF_8)
            assertTrue(!rawOnDisk.contains("synthetic_fixture_token"), "Vault file must NEVER store plaintext tokens")

            // Reload from fresh instance using persisted key + ciphertext
            val vault2 = SecureStorage(tempDir)
            assertEquals(secretToken, vault2.getString("starx_access_token"))

            vault2.clearAll()
            assertNull(SecureStorage(tempDir).getString("starx_access_token"))
            assertNotNull(tempDir.resolve("vault.key"))
        } finally {
            tempDir.toFile().deleteRecursively()
        }
    }
}
