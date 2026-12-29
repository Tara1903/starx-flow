package com.starxflow.shared.data.sync

import com.starxflow.shared.auth.MobileSessionStore
import com.starxflow.shared.core.StarXResult
import com.starxflow.shared.data.network.CreateAppointmentRequest
import com.starxflow.shared.data.network.StarXApiClient
import com.starxflow.shared.database.StarXDatabase
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.datetime.Clock
import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json

enum class MutationStatus {
    PENDING,
    SYNCING,
    FAILED,
    REJECTED,
    SYNCED
}

object MutationEntityTypes {
    const val LEAD_STATUS = "lead_status"
    const val AGENT_TOGGLE = "agent_toggle"
    const val WORKFLOW_TOGGLE = "workflow_toggle"
    const val CONVERSATION_MODE = "conversation_mode"
    const val APPOINTMENT_CREATE = "appointment_create"
    const val APPOINTMENT_STATUS = "appointment_status"
    const val ORDER_STATUS = "order_status"
    const val TASK_STATUS = "task_status"
}

@Serializable
data class QueuedMutation(
    val id: String,
    val idempotencyKey: String,
    val userId: String,
    val organizationId: String,
    val entityType: String,
    val entityId: String,
    val payloadJson: String,
    val status: String,
    val attempts: Int = 0,
    val lastError: String? = null,
    val createdAt: Long = 0L,
    val updatedAt: Long = 0L
)

data class OfflineSyncStatus(
    val pendingCount: Int = 0,
    val failedCount: Int = 0,
    val rejectedCount: Int = 0,
    val isSyncing: Boolean = false,
    val lastSyncedAtEpoch: Long? = null,
    val items: List<QueuedMutation> = emptyList()
)

data class SyncPassSummary(
    val syncedCount: Int = 0,
    val failedCount: Int = 0,
    val rejectedCount: Int = 0,
    val skippedDueToSession: Boolean = false
)

@Serializable
data class LeadStatusMutationPayload(val status: String)

@Serializable
data class ActiveToggleMutationPayload(val isActive: Boolean)

@Serializable
data class ConversationModeMutationPayload(val controlMode: String, val handoffReason: String? = null)

interface MutationQueueStorage {
    fun listForScope(userId: String, organizationId: String): List<QueuedMutation>
    fun listSyncableForScope(userId: String, organizationId: String): List<QueuedMutation>
    fun upsert(mutation: QueuedMutation)
    fun updateState(id: String, status: String, attempts: Int, lastError: String?, updatedAt: Long)
    fun delete(id: String)
    fun clearAll()
}

class SqlDelightMutationQueueStorage(private val database: StarXDatabase) : MutationQueueStorage {
    override fun listForScope(userId: String, organizationId: String): List<QueuedMutation> =
        database.starXDatabaseQueries
            .selectPendingMutationsForScope(userId = userId, organizationId = organizationId)
            .executeAsList()
            .map { row ->
                QueuedMutation(
                    id = row.id,
                    idempotencyKey = row.idempotencyKey,
                    userId = row.userId,
                    organizationId = row.organizationId,
                    entityType = row.entityType,
                    entityId = row.entityId,
                    payloadJson = row.payloadJson,
                    status = row.status,
                    attempts = row.attempts.toInt(),
                    lastError = row.lastError,
                    createdAt = row.createdAt,
                    updatedAt = row.updatedAt
                )
            }

    override fun listSyncableForScope(userId: String, organizationId: String): List<QueuedMutation> =
        database.starXDatabaseQueries
            .selectSyncableMutationsForScope(userId = userId, organizationId = organizationId)
            .executeAsList()
            .map { row ->
                QueuedMutation(
                    id = row.id,
                    idempotencyKey = row.idempotencyKey,
                    userId = row.userId,
                    organizationId = row.organizationId,
                    entityType = row.entityType,
                    entityId = row.entityId,
                    payloadJson = row.payloadJson,
                    status = row.status,
                    attempts = row.attempts.toInt(),
                    lastError = row.lastError,
                    createdAt = row.createdAt,
                    updatedAt = row.updatedAt
                )
            }

    override fun upsert(mutation: QueuedMutation) {
        database.starXDatabaseQueries.upsertPendingMutation(
            id = mutation.id,
            idempotencyKey = mutation.idempotencyKey,
            userId = mutation.userId,
            organizationId = mutation.organizationId,
            entityType = mutation.entityType,
            entityId = mutation.entityId,
            payloadJson = mutation.payloadJson,
            status = mutation.status,
            attempts = mutation.attempts.toLong(),
            lastError = mutation.lastError,
            createdAt = mutation.createdAt,
            updatedAt = mutation.updatedAt
        )
    }

    override fun updateState(id: String, status: String, attempts: Int, lastError: String?, updatedAt: Long) {
        database.starXDatabaseQueries.updateMutationState(
            status = status,
            attempts = attempts.toLong(),
            lastError = lastError,
            updatedAt = updatedAt,
            id = id
        )
    }

    override fun delete(id: String) {
        database.starXDatabaseQueries.deleteMutationById(id)
    }

    override fun clearAll() {
        database.starXDatabaseQueries.clearOfflineCache()
    }
}

fun interface MutationDispatcher {
    suspend fun dispatch(mutation: QueuedMutation): StarXResult<Boolean>
}

class ApiMutationDispatcher(
    private val apiClient: StarXApiClient,
    private val database: StarXDatabase? = null
) : MutationDispatcher {
    private val json = Json { ignoreUnknownKeys = true }

    override suspend fun dispatch(mutation: QueuedMutation): StarXResult<Boolean> {
        return when (mutation.entityType) {
            MutationEntityTypes.LEAD_STATUS -> {
                val payload = json.decodeFromString<LeadStatusMutationPayload>(mutation.payloadJson)
                apiClient.updateLeadStatus(mutation.entityId, payload.status)
            }
            MutationEntityTypes.AGENT_TOGGLE -> {
                val payload = json.decodeFromString<ActiveToggleMutationPayload>(mutation.payloadJson)
                val res = apiClient.updateAgent(mutation.entityId, payload.isActive)
                if (res is StarXResult.Success && res.data && database != null) {
                    database.starXDatabaseQueries.updateAgentStatus(
                        isActive = if (payload.isActive) 1L else 0L,
                        id = mutation.entityId,
                        userId = mutation.userId,
                        organizationId = mutation.organizationId
                    )
                }
                res
            }
            MutationEntityTypes.WORKFLOW_TOGGLE -> {
                val payload = json.decodeFromString<ActiveToggleMutationPayload>(mutation.payloadJson)
                val res = apiClient.updateWorkflow(mutation.entityId, payload.isActive)
                if (res is StarXResult.Success && res.data && database != null) {
                    database.starXDatabaseQueries.updateWorkflowStatus(
                        isActive = if (payload.isActive) 1L else 0L,
                        id = mutation.entityId,
                        userId = mutation.userId,
                        organizationId = mutation.organizationId
                    )
                }
                res
            }
            MutationEntityTypes.CONVERSATION_MODE -> {
                val payload = json.decodeFromString<ConversationModeMutationPayload>(mutation.payloadJson)
                val res = apiClient.updateConversation(
                    conversationId = mutation.entityId,
                    controlMode = payload.controlMode,
                    handoffReason = payload.handoffReason
                )
                if (res is StarXResult.Success && res.data && database != null) {
                    database.starXDatabaseQueries.updateConversationMode(
                        controlMode = payload.controlMode,
                        handoffReason = payload.handoffReason,
                        id = mutation.entityId,
                        userId = mutation.userId,
                        organizationId = mutation.organizationId
                    )
                }
                res
            }
            MutationEntityTypes.APPOINTMENT_CREATE -> {
                val request = json.decodeFromString<CreateAppointmentRequest>(mutation.payloadJson)
                when (val res = apiClient.createAppointment(request)) {
                    is StarXResult.Success -> {
                        val dto = res.data
                        database?.starXDatabaseQueries?.insertOrReplaceAppointment(
                            id = dto.id,
                            userId = mutation.userId,
                            organizationId = dto.organizationId,
                            leadId = dto.leadId,
                            customerName = dto.customerName,
                            customerPhone = dto.customerPhone,
                            customerEmail = dto.customerEmail,
                            serviceName = dto.serviceName,
                            startTime = dto.startTime,
                            endTime = dto.endTime,
                            timezone = dto.timezone,
                            status = dto.status,
                            notes = dto.notes
                        )
                        StarXResult.Success(true)
                    }
                    is StarXResult.Error -> res
                    StarXResult.Loading -> StarXResult.Loading
                }
            }
            MutationEntityTypes.APPOINTMENT_STATUS -> {
                val payload = json.decodeFromString<LeadStatusMutationPayload>(mutation.payloadJson)
                when (val res = apiClient.updateAppointmentStatus(mutation.entityId, payload.status)) {
                    is StarXResult.Success -> {
                        val dto = res.data
                        database?.starXDatabaseQueries?.insertOrReplaceAppointment(
                            id = dto.id,
                            userId = mutation.userId,
                            organizationId = dto.organizationId,
                            leadId = dto.leadId,
                            customerName = dto.customerName,
                            customerPhone = dto.customerPhone,
                            customerEmail = dto.customerEmail,
                            serviceName = dto.serviceName,
                            startTime = dto.startTime,
                            endTime = dto.endTime,
                            timezone = dto.timezone,
                            status = dto.status,
                            notes = dto.notes
                        )
                        StarXResult.Success(true)
                    }
                    is StarXResult.Error -> res
                    StarXResult.Loading -> StarXResult.Loading
                }
            }
            MutationEntityTypes.ORDER_STATUS -> {
                val payload = json.decodeFromString<LeadStatusMutationPayload>(mutation.payloadJson)
                when (val res = apiClient.patchOrderStatus(mutation.entityId, payload.status)) {
                    is StarXResult.Success -> {
                        database?.starXDatabaseQueries?.updateOrderStatus(
                            status = res.data.status,
                            id = mutation.entityId,
                            userId = mutation.userId,
                            organizationId = mutation.organizationId
                        )
                        StarXResult.Success(true)
                    }
                    is StarXResult.Error -> res
                    StarXResult.Loading -> StarXResult.Loading
                }
            }
            MutationEntityTypes.TASK_STATUS -> {
                val payload = json.decodeFromString<LeadStatusMutationPayload>(mutation.payloadJson)
                when (val res = apiClient.updateTaskStatus(mutation.entityId, payload.status)) {
                    is StarXResult.Success -> {
                        database?.starXDatabaseQueries?.updateTaskStatus(
                            status = res.data.status,
                            id = mutation.entityId,
                            userId = mutation.userId,
                            organizationId = mutation.organizationId
                        )
                        StarXResult.Success(true)
                    }
                    is StarXResult.Error -> res
                    StarXResult.Loading -> StarXResult.Loading
                }
            }
            else -> StarXResult.Error("Unsupported offline mutation type: ${mutation.entityType}", statusCode = 400)
        }
    }
}

class OfflineSyncManager internal constructor(
    private val storage: MutationQueueStorage,
    private val sessions: MobileSessionStore,
    private val dispatcher: MutationDispatcher,
    private val nowEpochSeconds: () -> Long = { Clock.System.now().epochSeconds }
) {
    private val json = Json { encodeDefaults = true; ignoreUnknownKeys = true }
    private val syncMutex = Mutex()
    private val _status = MutableStateFlow(OfflineSyncStatus())
    val status = _status.asStateFlow()

    fun isRetryableError(error: StarXResult.Error): Boolean {
        val code = error.statusCode
        return code == null || code >= 500 || code == 408 || code == 429
    }

    fun isNonRetryableRejection(error: StarXResult.Error): Boolean {
        val code = error.statusCode ?: return false
        return code in 400..499 && code != 408 && code != 429
    }

    suspend fun enqueueLeadStatus(leadId: String, status: String, reason: String? = null): QueuedMutation? {
        val payload = json.encodeToString(LeadStatusMutationPayload(status))
        return enqueue(MutationEntityTypes.LEAD_STATUS, leadId, payload, reason)
    }

    suspend fun enqueueAgentToggle(agentId: String, isActive: Boolean, reason: String? = null): QueuedMutation? {
        val payload = json.encodeToString(ActiveToggleMutationPayload(isActive))
        return enqueue(MutationEntityTypes.AGENT_TOGGLE, agentId, payload, reason)
    }

    suspend fun enqueueWorkflowToggle(workflowId: String, isActive: Boolean, reason: String? = null): QueuedMutation? {
        val payload = json.encodeToString(ActiveToggleMutationPayload(isActive))
        return enqueue(MutationEntityTypes.WORKFLOW_TOGGLE, workflowId, payload, reason)
    }

    suspend fun enqueueConversationMode(
        conversationId: String,
        controlMode: String,
        handoffReason: String? = null,
        reason: String? = null
    ): QueuedMutation? {
        val payload = json.encodeToString(ConversationModeMutationPayload(controlMode, handoffReason))
        return enqueue(MutationEntityTypes.CONVERSATION_MODE, conversationId, payload, reason)
    }

    suspend fun enqueueAppointmentCreate(
        tempId: String,
        request: CreateAppointmentRequest,
        reason: String? = null
    ): QueuedMutation? {
        val payload = json.encodeToString(request)
        return enqueue(MutationEntityTypes.APPOINTMENT_CREATE, tempId, payload, reason)
    }

    suspend fun enqueueAppointmentStatus(appointmentId: String, status: String, reason: String? = null): QueuedMutation? {
        val payload = json.encodeToString(LeadStatusMutationPayload(status))
        return enqueue(MutationEntityTypes.APPOINTMENT_STATUS, appointmentId, payload, reason)
    }

    suspend fun enqueueOrderStatus(orderId: String, status: String, reason: String? = null): QueuedMutation? {
        val payload = json.encodeToString(LeadStatusMutationPayload(status))
        return enqueue(MutationEntityTypes.ORDER_STATUS, orderId, payload, reason)
    }

    suspend fun enqueueTaskStatus(taskId: String, status: String, reason: String? = null): QueuedMutation? {
        val payload = json.encodeToString(LeadStatusMutationPayload(status))
        return enqueue(MutationEntityTypes.TASK_STATUS, taskId, payload, reason)
    }

    suspend fun enqueue(
        entityType: String,
        entityId: String,
        payloadJson: String,
        reason: String? = null
    ): QueuedMutation? {
        val scope = sessions.current()?.scope ?: return null
        val now = nowEpochSeconds()
        val idempotencyKey = "${scope.organizationId}:$entityType:$entityId:${payloadJson.hashCode()}"
        val item = QueuedMutation(
            id = "mut_${idempotencyKey.hashCode().toUInt()}",
            idempotencyKey = idempotencyKey,
            userId = scope.userId,
            organizationId = scope.organizationId,
            entityType = entityType,
            entityId = entityId,
            payloadJson = payloadJson,
            status = MutationStatus.PENDING.name,
            attempts = 0,
            lastError = reason,
            createdAt = now,
            updatedAt = now
        )
        val saved = sessions.inScope(scope) {
            storage.upsert(item)
            refreshStatusLocked(scope.userId, scope.organizationId)
            item
        }
        return saved
    }

    suspend fun syncPending(automatic: Boolean = false): SyncPassSummary = syncMutex.withLock {
        val scope = sessions.current()?.scope ?: run {
            _status.value = OfflineSyncStatus()
            return SyncPassSummary(skippedDueToSession = true)
        }

        val queue = sessions.inScope(scope) {
            storage.listSyncableForScope(scope.userId, scope.organizationId).filter {
                !automatic || it.entityType != MutationEntityTypes.APPOINTMENT_CREATE
            }
        } ?: return SyncPassSummary(skippedDueToSession = true)

        if (queue.isEmpty()) {
            refreshStatus()
            return SyncPassSummary()
        }

        _status.value = _status.value.copy(isSyncing = true)
        var synced = 0
        var failed = 0
        var rejected = 0

        try {
            for (item in queue) {
                val interruptedBooking = item.entityType == MutationEntityTypes.APPOINTMENT_CREATE &&
                    item.status == MutationStatus.SYNCING.name
                val prepared = sessions.inScope(scope) {
                    storage.updateState(
                        item.id,
                        if (interruptedBooking) MutationStatus.REJECTED.name else MutationStatus.SYNCING.name,
                        item.attempts,
                        if (interruptedBooking) {
                            "Booking confirmation was interrupted. Check the calendar before creating another booking."
                        } else item.lastError,
                        nowEpochSeconds()
                    )
                }
                if (prepared == null) return SyncPassSummary(synced, failed, rejected, skippedDueToSession = true)
                if (interruptedBooking) {
                    rejected++
                    continue
                }

                val result = dispatcher.dispatch(item)
                val recorded = sessions.inScope(scope) {
                    if (result is StarXResult.Success && result.data) {
                        storage.delete(item.id)
                        synced++
                    } else {
                        val error = result as? StarXResult.Error
                        val isRejected = result is StarXResult.Success || error?.let(::isNonRetryableRejection) == true
                        storage.updateState(
                            id = item.id,
                            status = if (isRejected) MutationStatus.REJECTED.name else MutationStatus.FAILED.name,
                            attempts = item.attempts + 1,
                            lastError = error?.message ?: "Server did not confirm mutation.",
                            updatedAt = nowEpochSeconds()
                        )
                        if (isRejected) rejected++ else failed++
                    }
                }
                if (recorded == null) return SyncPassSummary(synced, failed, rejected, skippedDueToSession = true)
            }
        } finally {
            val lastSynced = if (synced > 0) nowEpochSeconds() else _status.value.lastSyncedAtEpoch
            refreshStatus(lastSyncedAtEpochOverride = lastSynced)
        }
        return SyncPassSummary(syncedCount = synced, failedCount = failed, rejectedCount = rejected)
    }

    suspend fun discardMutation(mutationId: String) {
        val scope = sessions.current()?.scope ?: return
        sessions.inScope(scope) {
            storage.delete(mutationId)
            refreshStatusLocked(scope.userId, scope.organizationId)
        }
    }

    fun refreshStatus(lastSyncedAtEpochOverride: Long? = _status.value.lastSyncedAtEpoch) {
        val scope = sessions.current()?.scope
        if (scope == null) {
            _status.value = OfflineSyncStatus()
            return
        }
        refreshStatusLocked(scope.userId, scope.organizationId, lastSyncedAtEpochOverride)
    }

    fun clearOnSessionReset() {
        _status.value = OfflineSyncStatus()
    }

    private fun refreshStatusLocked(
        userId: String,
        organizationId: String,
        lastSyncedAtEpochOverride: Long? = _status.value.lastSyncedAtEpoch
    ) {
        val items = storage.listForScope(userId, organizationId)
        _status.value = OfflineSyncStatus(
            pendingCount = items.count { it.status == MutationStatus.PENDING.name || it.status == MutationStatus.SYNCING.name },
            failedCount = items.count { it.status == MutationStatus.FAILED.name },
            rejectedCount = items.count { it.status == MutationStatus.REJECTED.name },
            isSyncing = false,
            lastSyncedAtEpoch = lastSyncedAtEpochOverride,
            items = items
        )
    }
}
