package com.starxflow.shared

import androidx.room.Room
import androidx.sqlite.driver.bundled.BundledSQLiteDriver
import app.cash.sqldelight.driver.jdbc.sqlite.JdbcSqliteDriver
import com.starxflow.shared.data.room.DesktopRoomDatabaseFactory
import com.starxflow.shared.data.room.LegacySqlDelightToRoomMigrator
import com.starxflow.shared.data.room.RoomConflictEntity
import com.starxflow.shared.data.room.RoomDashboardMetricsEntity
import com.starxflow.shared.data.room.RoomOutboxMutationEntity
import com.starxflow.shared.data.room.RoomOutboxPolicy
import com.starxflow.shared.data.room.RoomSyncCursorEntity
import com.starxflow.shared.data.room.StarXRoomDatabase
import com.starxflow.shared.data.room.clearAllOnLogout
import com.starxflow.shared.data.room.purgeWorkspace
import com.starxflow.shared.database.StarXDatabase
import com.starxflow.shared.database.StarXMigratingSchema
import java.nio.file.Files
import kotlinx.coroutines.test.runTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

class RoomKmpPersistenceTest {
    @Test
    fun roomKmpEnforcesWorkspaceIsolationOutboxBackoffConflictsAndPurge() = runTest {
        val tempDir = Files.createTempDirectory("starx-room-kmp-test")
        val dbPath = tempDir.resolve("starx_room_test.db")
        val db = DesktopRoomDatabaseFactory.build(dbPath)
        try {
            val dao = db.starXDao()

            // Composite (userId, organizationId) isolation
            dao.upsertMetrics(RoomDashboardMetricsEntity("u1", "org-a", 1200.0, "EUR", 10, 3, 2, 12.5, 100L))
            dao.upsertMetrics(RoomDashboardMetricsEntity("u1", "org-b", 9800.0, "USD", 50, 9, 4, 24.0, 200L))
            assertEquals(1200.0, dao.getMetrics("u1", "org-a")?.totalRevenue)
            assertEquals(9800.0, dao.getMetrics("u1", "org-b")?.totalRevenue)

            // Sync cursor isolation
            dao.upsertSyncCursor(RoomSyncCursorEntity("u1", "org-a", 42L, 100L))
            assertEquals(42L, dao.getSyncCursor("u1", "org-a"))
            assertNull(dao.getSyncCursor("u1", "org-b"))

            // Outbox allowlist policy strictly matches server `/sync` contract (`task`, `lead`, `insight`, `conflict`)
            assertTrue(RoomOutboxPolicy.isQueueable("task"))
            assertFalse(RoomOutboxPolicy.isQueueable("inbox_draft"))
            assertFalse(RoomOutboxPolicy.isQueueable("billing"))
            assertFalse(RoomOutboxPolicy.isQueueable("creem"))
            assertFalse(RoomOutboxPolicy.isQueueable("gdpr_delete"))
            assertFalse(RoomOutboxPolicy.isQueueable("high_risk_approval"))

            // Idempotency & cross-user isolation (v3 composite PK/UNIQUE on userId, organizationId, id/idempotencyKey)
            val mut = RoomOutboxMutationEntity(
                id = "m-1", idempotencyKey = "idem-1", userId = "u1", organizationId = "org-a",
                entityType = "task", entityId = "t-1", operation = "upsert",
                payloadJson = """{"status":"completed"}""", expectedVersion = 1L,
                state = "sending", attempts = 1, nextRetryAtEpochMs = 0L,
                lastError = null, createdAtEpochMs = 1L, updatedAtEpochMs = 1L
            )
            assertTrue(dao.insertOutboxIfAbsent(mut) > 0L)
            assertEquals(-1L, dao.insertOutboxIfAbsent(mut)) // duplicate within same workspace ignored!
            assertTrue(dao.insertOutboxIfAbsent(mut.copy(userId = "u2", organizationId = "org-b")) > 0L) // cross-tenant allowed!
            assertEquals(1, dao.recoverStuckSendingMutations("u1", "org-a", nowEpochMs = 5000L, staleBeforeEpochMs = 5000L))
            assertEquals(1, dao.listDueOutbox("u1", "org-a", nowEpochMs = 5000L).size)
            assertEquals(2_000L, RoomOutboxPolicy.nextBackoffMs(1))
            assertEquals(120_000L, RoomOutboxPolicy.nextBackoffMs(9))

            // Conflict persistence & resolution
            dao.upsertConflict(RoomConflictEntity("c-1", "u1", "org-a", "m-1", "task", "t-1", "{}", "{\"v\":2}", "pending", 10L))
            assertEquals(1, dao.listPendingConflicts("u1", "org-a").size)
            dao.resolveConflict("u1", "org-a", "c-1", "accept_server")
            assertEquals(0, dao.listPendingConflicts("u1", "org-a").size)

            // Workspace purge removes org-a ONLY, preserves org-b intact!
            dao.purgeWorkspace("u1", "org-a")
            assertNull(dao.getMetrics("u1", "org-a"))
            assertEquals(9800.0, dao.getMetrics("u1", "org-b")?.totalRevenue)

            // Logout purge clears everything
            dao.clearAllOnLogout()
            assertNull(dao.getMetrics("u1", "org-b"))
        } finally {
            db.close()
            tempDir.toFile().deleteRecursively()
        }
    }

    @Test
    fun migratesRealisticLegacySqlDelightFixtureIntoRoomKmpAndRecoversFromCorruption() = runTest {
        val tempDir = Files.createTempDirectory("starx-legacy-to-room")
        try {
            val legacyDriver = JdbcSqliteDriver(JdbcSqliteDriver.IN_MEMORY)
            StarXMigratingSchema.create(legacyDriver)
            val legacyDb = StarXDatabase(legacyDriver)
            val q = legacyDb.starXDatabaseQueries
            q.insertOrReplaceLead("l-1", "u1", "org-a", "Clinic Alpha", "+1555", "a@clinic.invalid", "qualified", "whatsapp", 88, "vip", "Note", "2026-12-25T10:00:00Z", "2026-12-25T09:00:00Z")
            q.insertOrReplaceConversation("cv-1", "u1", "org-a", "l-1", "Clinic Alpha", "+1555", null, "WhatsApp", "active", "ai", null, 2, null, "Hello", "2026-12-25T10:00:00Z")
            q.insertOrReplaceMessage("msg-1", "cv-1", "inbound", "user", "Need appointment", "delivered", 0, "2026-12-25T10:00:00Z")
            q.insertOrReplaceTask("tk-1", "u1", "org-a", null, "l-1", null, null, "Confirm slot", null, "pending", "high", null, "2026-12-25T09:00:00Z", "2026-12-25T10:00:00Z")
            q.insertOrReplaceDashboardMetrics("u1", "org-a", 4250.5, 14, 5, 3, "2026-12-25T10:00:00Z")
            q.upsertPendingMutation("mut-1", "idem-leg-1", "u1", "org-a", "task", "tk-1", """{"status":"completed"}""", "SYNCING", 1, null, 100L, 100L)
            q.upsertPendingMutation("mut-2", "idem-leg-2", "u1", "org-a", "billing", "b-1", """{"action":"upgrade"}""", "PENDING", 0, null, 101L, 101L)

            val roomPath = tempDir.resolve("migrated.db")
            val roomDb = DesktopRoomDatabaseFactory.build(roomPath)
            val summary = LegacySqlDelightToRoomMigrator(legacyDb, roomDb.starXDao()).importWorkspace("u1", "org-a")
            assertEquals(1, summary.leads)
            assertEquals(1, summary.conversations)
            assertEquals(1, summary.messages)
            assertEquals(1, summary.tasks)
            assertEquals(2, summary.outbox)
            assertEquals(1, summary.metrics)
            val outboxById = roomDb.starXDao().listOutbox("u1", "org-a").associateBy { it.id }
            assertEquals("queued", outboxById["mut-1"]?.state) // SYNCING -> queued recovery!
            assertEquals("rejected", outboxById["mut-2"]?.state) // Forbidden billing rejected (H7)!
            assertEquals(0, roomDb.starXDao().getLeads("u1", "org-b").size)
            roomDb.close()

            // Automatic corruption recovery via openWithRecovery quarantines corrupt file & recreates fresh readable DB
            val corruptPath = tempDir.resolve("corrupt.db")
            Files.writeString(corruptPath, "CORRUPT_HEADER_BYTES", Charsets.UTF_8)
            val fresh = DesktopRoomDatabaseFactory.openWithRecovery(corruptPath)
            val backups = tempDir.toFile().listFiles()?.filter { it.name.startsWith("corrupt.db.corrupt.") }.orEmpty()
            assertTrue(backups.isNotEmpty(), "openWithRecovery must quarantine corrupt database")
            fresh.starXDao().upsertMetrics(RoomDashboardMetricsEntity("u1", "org-a", 10.0, "EUR", 1, 0, 0, 0.0, 1L))
            assertEquals(10.0, fresh.starXDao().getMetrics("u1", "org-a")?.totalRevenue)
            fresh.close()
        } finally {
            tempDir.toFile().deleteRecursively()
        }
    }
}
