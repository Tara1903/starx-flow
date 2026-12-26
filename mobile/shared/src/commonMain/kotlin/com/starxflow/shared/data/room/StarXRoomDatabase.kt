package com.starxflow.shared.data.room

import androidx.room.ConstructedBy
import androidx.room.Dao
import androidx.room.Database
import androidx.room.Entity
import androidx.room.Index
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.PrimaryKey
import androidx.room.Query
import androidx.room.RoomDatabase
import androidx.room.RoomDatabaseConstructor
import androidx.room.Transaction
import androidx.room.migration.Migration
import androidx.sqlite.SQLiteConnection
import androidx.sqlite.execSQL
import kotlinx.coroutines.flow.Flow

/**
 * Approved Room KMP persistence layer (D-703).
 * Every entity strictly partitions rows by non-null `(userId, organizationId)` (`""` for personal workspace).
 * Zero secrets/tokens are ever persisted here (tokens live strictly in OS Keystore/DPAPI/SecretService/Keychain).
 */
@Entity(
    tableName = "room_leads",
    primaryKeys = ["userId", "organizationId", "id"],
    indices = [Index(value = ["userId", "organizationId", "updatedAt"])]
)
data class RoomLeadEntity(
    val id: String,
    val userId: String,
    val organizationId: String,
    val name: String,
    val phone: String?,
    val email: String?,
    val status: String,
    val source: String,
    val score: Int,
    val tags: String,
    val notes: String?,
    val updatedAt: String
) {
    val createdAt: String get() = updatedAt
}

@Entity(
    tableName = "room_conversations",
    primaryKeys = ["userId", "organizationId", "id"],
    indices = [Index(value = ["userId", "organizationId", "lastMessageAt"])]
)
data class RoomConversationEntity(
    val id: String,
    val userId: String,
    val organizationId: String,
    val leadId: String?,
    val customerName: String,
    val channel: String,
    val status: String,
    val controlMode: String,
    val handoffReason: String?,
    val unreadCount: Int,
    val lastMessage: String?,
    val lastMessageAt: String
)

@Entity(
    tableName = "room_messages",
    primaryKeys = ["userId", "organizationId", "id"],
    indices = [Index(value = ["userId", "organizationId", "conversationId", "createdAt"])]
)
data class RoomMessageEntity(
    val id: String,
    val userId: String,
    val organizationId: String,
    val conversationId: String,
    val direction: String,
    val role: String,
    val content: String,
    val status: String,
    val isInternal: Boolean,
    val isDraft: Boolean = false,
    val createdAt: String
)

@Entity(
    tableName = "room_appointments",
    primaryKeys = ["userId", "organizationId", "id"],
    indices = [Index(value = ["userId", "organizationId", "startTime"])]
)
data class RoomAppointmentEntity(
    val id: String,
    val userId: String,
    val organizationId: String,
    val customerName: String,
    val serviceName: String,
    val startTime: String,
    val endTime: String,
    val timezone: String,
    val status: String,
    val notes: String?
)

@Entity(
    tableName = "room_orders",
    primaryKeys = ["userId", "organizationId", "id"]
)
data class RoomOrderEntity(
    val id: String,
    val userId: String,
    val organizationId: String,
    val orderNumber: String,
    val customerName: String,
    val status: String,
    val paymentStatus: String,
    val totalAmount: Double,
    val currency: String,
    val createdAt: String
)

@Entity(
    tableName = "room_tasks",
    primaryKeys = ["userId", "organizationId", "id"]
)
data class RoomTaskEntity(
    val id: String,
    val userId: String,
    val organizationId: String,
    val title: String,
    val description: String?,
    val status: String,
    val priority: String,
    val dueDate: String?,
    val updatedAt: String
)

@Entity(
    tableName = "room_agents",
    primaryKeys = ["userId", "organizationId", "id"]
)
data class RoomAgentEntity(
    val id: String,
    val userId: String,
    val organizationId: String,
    val name: String,
    val role: String,
    val lifecycleState: String,
    val isActive: Boolean
)

@Entity(
    tableName = "room_workflows",
    primaryKeys = ["userId", "organizationId", "id"]
)
data class RoomWorkflowEntity(
    val id: String,
    val userId: String,
    val organizationId: String,
    val name: String,
    val channel: String,
    val isActive: Boolean,
    val executionsCount: Int
)

@Entity(
    tableName = "room_dashboard_metrics",
    primaryKeys = ["userId", "organizationId"]
)
data class RoomDashboardMetricsEntity(
    val userId: String,
    val organizationId: String,
    val totalRevenue: Double,
    val revenueCurrency: String?,
    val activeLeadsCount: Int,
    val upcomingBookingsCount: Int,
    val activeAgentsCount: Int,
    val conversionRate: Double,
    val syncedAtEpochMs: Long
)

@Entity(
    tableName = "room_sync_cursors",
    primaryKeys = ["userId", "organizationId"]
)
data class RoomSyncCursorEntity(
    val userId: String,
    val organizationId: String,
    val cursorSeq: Long,
    val lastSyncedAtEpochMs: Long
)

@Entity(
    tableName = "room_outbox_mutations",
    primaryKeys = ["userId", "organizationId", "id"],
    indices = [
        Index(value = ["userId", "organizationId", "idempotencyKey"], unique = true),
        Index(value = ["userId", "organizationId", "state", "nextRetryAtEpochMs"])
    ]
)
data class RoomOutboxMutationEntity(
    val id: String,
    val idempotencyKey: String,
    val userId: String,
    val organizationId: String,
    val entityType: String,
    val entityId: String,
    val operation: String,
    val payloadJson: String,
    val expectedVersion: Long?,
    /** State machine: queued | sending | sent | failed | conflicted | rejected */
    val state: String,
    val attempts: Int,
    val nextRetryAtEpochMs: Long,
    val lastError: String?,
    val createdAtEpochMs: Long,
    val updatedAtEpochMs: Long
)

@Entity(
    tableName = "room_conflicts",
    primaryKeys = ["userId", "organizationId", "id"]
)
data class RoomConflictEntity(
    val id: String,
    val userId: String,
    val organizationId: String,
    val mutationId: String,
    val entityType: String,
    val entityId: String,
    val localPayloadJson: String,
    val serverPayloadJson: String,
    val resolution: String, // pending | keep_local | accept_server
    val createdAtEpochMs: Long
)

@Dao
interface StarXRoomDao {
    // Dashboard Metrics
    @Query("SELECT * FROM room_dashboard_metrics WHERE userId = :userId AND organizationId = :organizationId")
    fun observeMetrics(userId: String, organizationId: String): Flow<RoomDashboardMetricsEntity?>

    @Query("SELECT * FROM room_dashboard_metrics WHERE userId = :userId AND organizationId = :organizationId")
    suspend fun getMetrics(userId: String, organizationId: String): RoomDashboardMetricsEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertMetrics(entity: RoomDashboardMetricsEntity)

    // Leads
    @Query("SELECT * FROM room_leads WHERE userId = :userId AND organizationId = :organizationId ORDER BY updatedAt DESC")
    suspend fun getLeads(userId: String, organizationId: String): List<RoomLeadEntity>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertLeads(items: List<RoomLeadEntity>)

    @Query("DELETE FROM room_leads WHERE userId = :userId AND organizationId = :organizationId AND id = :id")
    suspend fun deleteLead(userId: String, organizationId: String, id: String): Int

    // Conversations & Messages (including local-only drafts!)
    @Query("SELECT * FROM room_conversations WHERE userId = :userId AND organizationId = :organizationId ORDER BY lastMessageAt DESC")
    suspend fun getConversations(userId: String, organizationId: String): List<RoomConversationEntity>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertConversations(items: List<RoomConversationEntity>)

    @Query("SELECT * FROM room_messages WHERE userId = :userId AND organizationId = :organizationId AND conversationId = :conversationId ORDER BY createdAt ASC")
    suspend fun getMessages(userId: String, organizationId: String, conversationId: String): List<RoomMessageEntity>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertMessage(item: RoomMessageEntity)

    @Query("SELECT * FROM room_messages WHERE userId = :userId AND organizationId = :organizationId AND isDraft = 1 ORDER BY createdAt ASC")
    suspend fun getDraftMessages(userId: String, organizationId: String): List<RoomMessageEntity>

    // Tasks
    @Query("SELECT * FROM room_tasks WHERE userId = :userId AND organizationId = :organizationId ORDER BY updatedAt DESC")
    suspend fun getTasks(userId: String, organizationId: String): List<RoomTaskEntity>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertTasks(items: List<RoomTaskEntity>)

    @Query("UPDATE room_tasks SET status = :status, updatedAt = :updatedAt WHERE userId = :userId AND organizationId = :organizationId AND id = :id")
    suspend fun updateTaskStatus(userId: String, organizationId: String, id: String, status: String, updatedAt: String): Int

    @Query("DELETE FROM room_tasks WHERE userId = :userId AND organizationId = :organizationId AND id = :id")
    suspend fun deleteTask(userId: String, organizationId: String, id: String): Int

    // Orders, Appointments, Agents, Workflows
    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertOrders(items: List<RoomOrderEntity>)

    @Query("SELECT * FROM room_orders WHERE userId = :userId AND organizationId = :organizationId ORDER BY createdAt DESC")
    suspend fun getOrders(userId: String, organizationId: String): List<RoomOrderEntity>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertAppointments(items: List<RoomAppointmentEntity>)

    @Query("SELECT * FROM room_appointments WHERE userId = :userId AND organizationId = :organizationId ORDER BY startTime ASC")
    suspend fun getAppointments(userId: String, organizationId: String): List<RoomAppointmentEntity>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertAgents(items: List<RoomAgentEntity>)

    @Query("SELECT * FROM room_agents WHERE userId = :userId AND organizationId = :organizationId")
    suspend fun getAgents(userId: String, organizationId: String): List<RoomAgentEntity>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertWorkflows(items: List<RoomWorkflowEntity>)

    @Query("SELECT * FROM room_workflows WHERE userId = :userId AND organizationId = :organizationId")
    suspend fun getWorkflows(userId: String, organizationId: String): List<RoomWorkflowEntity>

    // Sync Cursors
    @Query("SELECT cursorSeq FROM room_sync_cursors WHERE userId = :userId AND organizationId = :organizationId")
    suspend fun getSyncCursor(userId: String, organizationId: String): Long?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertSyncCursor(entity: RoomSyncCursorEntity)

    // Durable Outbox State Machine
    @Insert(onConflict = OnConflictStrategy.IGNORE)
    suspend fun insertOutboxIfAbsent(item: RoomOutboxMutationEntity): Long

    @Query("SELECT * FROM room_outbox_mutations WHERE userId = :userId AND organizationId = :organizationId ORDER BY createdAtEpochMs ASC")
    suspend fun listOutbox(userId: String, organizationId: String): List<RoomOutboxMutationEntity>

    @Query("SELECT * FROM room_outbox_mutations WHERE userId = :userId AND organizationId = :organizationId AND state IN ('queued','failed') AND nextRetryAtEpochMs <= :nowEpochMs AND attempts < 5 ORDER BY createdAtEpochMs ASC")
    suspend fun listDueOutbox(userId: String, organizationId: String, nowEpochMs: Long): List<RoomOutboxMutationEntity>

    @Query("DELETE FROM room_outbox_mutations WHERE userId = :userId AND organizationId = :organizationId AND state IN ('sent','rejected') AND updatedAtEpochMs < :cutoffEpochMs")
    suspend fun pruneCompletedOutbox(userId: String, organizationId: String, cutoffEpochMs: Long): Int

    @Query("UPDATE room_outbox_mutations SET state = 'queued', updatedAtEpochMs = :nowEpochMs WHERE userId = :userId AND organizationId = :organizationId AND state = 'sending' AND updatedAtEpochMs < :staleBeforeEpochMs")
    suspend fun recoverStuckSendingMutations(userId: String, organizationId: String, nowEpochMs: Long, staleBeforeEpochMs: Long = nowEpochMs - 120_000L): Int

    @Query("UPDATE room_outbox_mutations SET state = :state, attempts = :attempts, nextRetryAtEpochMs = :nextRetryAtEpochMs, lastError = :lastError, updatedAtEpochMs = :updatedAtEpochMs WHERE userId = :userId AND organizationId = :organizationId AND id = :id")
    suspend fun updateOutboxState(
        userId: String,
        organizationId: String,
        id: String,
        state: String,
        attempts: Int,
        nextRetryAtEpochMs: Long,
        lastError: String?,
        updatedAtEpochMs: Long
    ): Int

    // Conflicts
    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertConflict(conflict: RoomConflictEntity)

    @Query("SELECT * FROM room_conflicts WHERE userId = :userId AND organizationId = :organizationId AND resolution = 'pending' ORDER BY createdAtEpochMs DESC")
    suspend fun listPendingConflicts(userId: String, organizationId: String): List<RoomConflictEntity>

    @Query("UPDATE room_conflicts SET resolution = :resolution WHERE userId = :userId AND organizationId = :organizationId AND id = :id")
    suspend fun resolveConflict(userId: String, organizationId: String, id: String, resolution: String): Int

    // Workspace-scoped purge (workspace switch / revocation)
    @Query("DELETE FROM room_leads WHERE userId = :userId AND organizationId = :organizationId")
    suspend fun purgeLeads(userId: String, organizationId: String)

    @Query("DELETE FROM room_conversations WHERE userId = :userId AND organizationId = :organizationId")
    suspend fun purgeConversations(userId: String, organizationId: String)

    @Query("DELETE FROM room_messages WHERE userId = :userId AND organizationId = :organizationId")
    suspend fun purgeMessages(userId: String, organizationId: String)

    @Query("DELETE FROM room_tasks WHERE userId = :userId AND organizationId = :organizationId")
    suspend fun purgeTasks(userId: String, organizationId: String)

    @Query("DELETE FROM room_orders WHERE userId = :userId AND organizationId = :organizationId")
    suspend fun purgeOrders(userId: String, organizationId: String)

    @Query("DELETE FROM room_appointments WHERE userId = :userId AND organizationId = :organizationId")
    suspend fun purgeAppointments(userId: String, organizationId: String)

    @Query("DELETE FROM room_agents WHERE userId = :userId AND organizationId = :organizationId")
    suspend fun purgeAgents(userId: String, organizationId: String)

    @Query("DELETE FROM room_workflows WHERE userId = :userId AND organizationId = :organizationId")
    suspend fun purgeWorkflows(userId: String, organizationId: String)

    @Query("DELETE FROM room_dashboard_metrics WHERE userId = :userId AND organizationId = :organizationId")
    suspend fun purgeMetrics(userId: String, organizationId: String)

    @Query("DELETE FROM room_sync_cursors WHERE userId = :userId AND organizationId = :organizationId")
    suspend fun purgeCursors(userId: String, organizationId: String)

    @Query("DELETE FROM room_outbox_mutations WHERE userId = :userId AND organizationId = :organizationId")
    suspend fun purgeOutbox(userId: String, organizationId: String)

    @Query("DELETE FROM room_conflicts WHERE userId = :userId AND organizationId = :organizationId")
    suspend fun purgeConflicts(userId: String, organizationId: String)

    // Complete logout purge
    @Query("DELETE FROM room_leads")
    suspend fun clearAllLeads()
    @Query("DELETE FROM room_conversations")
    suspend fun clearAllConversations()
    @Query("DELETE FROM room_messages")
    suspend fun clearAllMessages()
    @Query("DELETE FROM room_tasks")
    suspend fun clearAllTasks()
    @Query("DELETE FROM room_orders")
    suspend fun clearAllOrders()
    @Query("DELETE FROM room_appointments")
    suspend fun clearAllAppointments()
    @Query("DELETE FROM room_agents")
    suspend fun clearAllAgents()
    @Query("DELETE FROM room_workflows")
    suspend fun clearAllWorkflows()
    @Query("DELETE FROM room_dashboard_metrics")
    suspend fun clearAllMetrics()
    @Query("DELETE FROM room_sync_cursors")
    suspend fun clearAllCursors()
    @Query("DELETE FROM room_outbox_mutations")
    suspend fun clearAllOutbox()
    @Query("DELETE FROM room_conflicts")
    suspend fun clearAllConflicts()

    @Transaction
    suspend fun purgeWorkspaceAtomic(userId: String, organizationId: String) {
        purgeMessages(userId, organizationId)
        purgeConversations(userId, organizationId)
        purgeLeads(userId, organizationId)
        purgeTasks(userId, organizationId)
        purgeOrders(userId, organizationId)
        purgeAppointments(userId, organizationId)
        purgeAgents(userId, organizationId)
        purgeWorkflows(userId, organizationId)
        purgeMetrics(userId, organizationId)
        purgeCursors(userId, organizationId)
        purgeOutbox(userId, organizationId)
        purgeConflicts(userId, organizationId)
    }

    @Transaction
    suspend fun clearAllOnLogoutAtomic() {
        clearAllMessages()
        clearAllConversations()
        clearAllLeads()
        clearAllTasks()
        clearAllOrders()
        clearAllAppointments()
        clearAllAgents()
        clearAllWorkflows()
        clearAllMetrics()
        clearAllCursors()
        clearAllOutbox()
        clearAllConflicts()
    }
}

suspend fun StarXRoomDao.purgeWorkspace(userId: String, organizationId: String) =
    purgeWorkspaceAtomic(userId, organizationId)

suspend fun StarXRoomDao.clearAllOnLogout() =
    clearAllOnLogoutAtomic()

@Database(
    entities = [
        RoomLeadEntity::class,
        RoomConversationEntity::class,
        RoomMessageEntity::class,
        RoomAppointmentEntity::class,
        RoomOrderEntity::class,
        RoomTaskEntity::class,
        RoomAgentEntity::class,
        RoomWorkflowEntity::class,
        RoomDashboardMetricsEntity::class,
        RoomSyncCursorEntity::class,
        RoomOutboxMutationEntity::class,
        RoomConflictEntity::class
    ],
    version = 3,
    exportSchema = true
)
@ConstructedBy(StarXRoomDatabaseConstructor::class)
abstract class StarXRoomDatabase : RoomDatabase() {
    abstract fun starXDao(): StarXRoomDao
}

@Suppress("NO_ACTUAL_FOR_EXPECT")
expect object StarXRoomDatabaseConstructor : RoomDatabaseConstructor<StarXRoomDatabase> {
    override fun initialize(): StarXRoomDatabase
}

object StarXRoomMigrations {
    val MIGRATION_1_2: Migration = object : Migration(1, 2) {
        override fun migrate(connection: SQLiteConnection) {
            connection.execSQL("ALTER TABLE room_messages ADD COLUMN isDraft INTEGER NOT NULL DEFAULT 0")
            connection.execSQL(
                "CREATE INDEX IF NOT EXISTS index_room_outbox_mutations_userId_organizationId_state_nextRetryAtEpochMs " +
                    "ON room_outbox_mutations (userId, organizationId, state, nextRetryAtEpochMs)"
            )
        }
    }

    val MIGRATION_2_3: Migration = object : Migration(2, 3) {
        override fun migrate(connection: SQLiteConnection) {
            connection.execSQL(
                """
                CREATE TABLE IF NOT EXISTS `room_outbox_mutations_v3` (
                    `id` TEXT NOT NULL,
                    `idempotencyKey` TEXT NOT NULL,
                    `userId` TEXT NOT NULL,
                    `organizationId` TEXT NOT NULL,
                    `entityType` TEXT NOT NULL,
                    `entityId` TEXT NOT NULL,
                    `operation` TEXT NOT NULL,
                    `payloadJson` TEXT NOT NULL,
                    `expectedVersion` INTEGER,
                    `state` TEXT NOT NULL,
                    `attempts` INTEGER NOT NULL,
                    `nextRetryAtEpochMs` INTEGER NOT NULL,
                    `lastError` TEXT,
                    `createdAtEpochMs` INTEGER NOT NULL,
                    `updatedAtEpochMs` INTEGER NOT NULL,
                    PRIMARY KEY(`userId`, `organizationId`, `id`)
                )
                """.trimIndent()
            )
            connection.execSQL(
                """
                INSERT OR IGNORE INTO `room_outbox_mutations_v3`
                    (`id`, `idempotencyKey`, `userId`, `organizationId`, `entityType`, `entityId`, `operation`, `payloadJson`, `expectedVersion`, `state`, `attempts`, `nextRetryAtEpochMs`, `lastError`, `createdAtEpochMs`, `updatedAtEpochMs`)
                SELECT
                    `id`, `idempotencyKey`, `userId`, `organizationId`, `entityType`, `entityId`, `operation`, `payloadJson`, `expectedVersion`, `state`, `attempts`, `nextRetryAtEpochMs`, `lastError`, `createdAtEpochMs`, `updatedAtEpochMs`
                FROM `room_outbox_mutations`
                """.trimIndent()
            )
            connection.execSQL("DROP TABLE `room_outbox_mutations`")
            connection.execSQL("ALTER TABLE `room_outbox_mutations_v3` RENAME TO `room_outbox_mutations`")
            connection.execSQL(
                "CREATE UNIQUE INDEX IF NOT EXISTS `index_room_outbox_mutations_userId_organizationId_idempotencyKey` " +
                    "ON `room_outbox_mutations` (`userId`, `organizationId`, `idempotencyKey`)"
            )
            connection.execSQL(
                "CREATE INDEX IF NOT EXISTS `index_room_outbox_mutations_userId_organizationId_state_nextRetryAtEpochMs` " +
                    "ON `room_outbox_mutations` (`userId`, `organizationId`, `state`, `nextRetryAtEpochMs`)"
            )
        }
    }
}
