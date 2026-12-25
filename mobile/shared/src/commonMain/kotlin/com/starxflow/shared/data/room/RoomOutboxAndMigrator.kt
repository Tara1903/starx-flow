package com.starxflow.shared.data.room

import com.starxflow.shared.database.StarXDatabase
import kotlinx.datetime.Clock

/**
 * Policy-enforcing offline outbox coordinator over Room KMP (D-703 / 07_OFFLINE_SYNC_PROTOCOL.md).
 * Strictly blocks billing, GDPR, destructive admin, and high-risk AI/Workforce approvals from offline queueing!
 */
object RoomOutboxPolicy {
    val ALLOWLISTED_ENTITY_TYPES: Set<String> = setOf(
        "task",
        "lead",
        "insight",
        "conflict"
    )

    val FORBIDDEN_OFFLINE_CATEGORIES: Set<String> = setOf(
        "billing",
        "payment",
        "checkout",
        "creem",
        "gdpr_delete",
        "team_admin",
        "high_risk_approval",
        "watch_approval",
        "appointment_create"
    )

    fun isQueueable(entityType: String): Boolean {
        val norm = entityType.trim().lowercase()
        return norm in ALLOWLISTED_ENTITY_TYPES && norm !in FORBIDDEN_OFFLINE_CATEGORIES
    }

    fun nextBackoffMs(attempts: Int): Long {
        val schedule = longArrayOf(2_000L, 5_000L, 15_000L, 45_000L, 120_000L)
        val idx = (attempts - 1).coerceIn(0, schedule.lastIndex)
        return schedule[idx]
    }
}

/**
 * One-way, idempotent importer migrating legacy SQLDelight `StarXDatabase` rows into Room KMP.
 * Preserves existing drafts, metrics, leads, tasks, orders, conversations, messages, and pending mutations
 * partitioned cleanly under non-null `(userId, organizationId)`.
 */
class LegacySqlDelightToRoomMigrator(
    private val legacy: StarXDatabase,
    private val dao: StarXRoomDao
) {
    data class ImportSummary(
        val leads: Int,
        val conversations: Int,
        val messages: Int,
        val tasks: Int,
        val orders: Int,
        val appointments: Int,
        val agents: Int,
        val workflows: Int,
        val outbox: Int,
        val metrics: Int
    )

    suspend fun importWorkspace(userId: String, organizationId: String?): ImportSummary {
        val orgKey = organizationId.orEmpty()
        val q = legacy.starXDatabaseQueries
        val nowMs = Clock.System.now().toEpochMilliseconds()

        val leads = q.selectAllLeads(userId, organizationId).executeAsList().map {
            RoomLeadEntity(
                id = it.id,
                userId = it.userId,
                organizationId = it.organizationId.orEmpty(),
                name = it.name,
                phone = it.phone,
                email = it.email,
                status = it.status,
                source = it.source,
                score = it.score.toInt(),
                tags = it.tags,
                notes = it.notes,
                updatedAt = it.lastContactAt ?: it.createdAt.orEmpty()
            )
        }
        if (leads.isNotEmpty()) dao.upsertLeads(leads)

        val convosRaw = q.selectAllConversations(userId, organizationId).executeAsList()
        val convos = convosRaw.map {
            RoomConversationEntity(
                id = it.id,
                userId = it.userId,
                organizationId = it.organizationId.orEmpty(),
                leadId = it.leadId,
                customerName = it.customerName,
                channel = it.channel,
                status = it.status,
                controlMode = it.controlMode,
                handoffReason = it.handoffReason,
                unreadCount = it.unreadCount.toInt(),
                lastMessage = it.lastMessage,
                lastMessageAt = it.lastMessageAt.orEmpty()
            )
        }
        if (convos.isNotEmpty()) dao.upsertConversations(convos)

        var msgCount = 0
        for (c in convosRaw) {
            val msgs = q.selectMessagesForConversation(c.id, userId, organizationId).executeAsList()
            for (m in msgs) {
                dao.upsertMessage(
                    RoomMessageEntity(
                        id = m.id,
                        userId = userId,
                        organizationId = orgKey,
                        conversationId = m.conversationId,
                        direction = m.direction,
                        role = m.role,
                        content = m.content,
                        status = m.status,
                        isInternal = m.isInternal != 0L,
                        isDraft = false,
                        createdAt = m.createdAt
                    )
                )
                msgCount++
            }
        }

        val tasks = q.selectAllTasks(userId, organizationId).executeAsList().map {
            RoomTaskEntity(
                id = it.id,
                userId = it.userId,
                organizationId = it.organizationId.orEmpty(),
                title = it.title,
                description = it.description,
                status = it.status,
                priority = it.priority,
                dueDate = it.dueDate,
                updatedAt = it.updatedAt ?: it.createdAt.orEmpty()
            )
        }
        if (tasks.isNotEmpty()) dao.upsertTasks(tasks)

        val orders = q.selectAllOrders(userId, organizationId).executeAsList().map {
            RoomOrderEntity(
                id = it.id,
                userId = it.userId,
                organizationId = it.organizationId.orEmpty(),
                orderNumber = it.orderNumber,
                customerName = it.customerName,
                status = it.status,
                paymentStatus = it.paymentStatus,
                totalAmount = it.totalAmount,
                currency = it.currency,
                createdAt = it.createdAt.orEmpty()
            )
        }
        if (orders.isNotEmpty()) dao.upsertOrders(orders)

        val appts = q.selectAllAppointments(userId, organizationId).executeAsList().map {
            RoomAppointmentEntity(
                id = it.id,
                userId = it.userId,
                organizationId = it.organizationId.orEmpty(),
                customerName = it.customerName,
                serviceName = it.serviceName,
                startTime = it.startTime,
                endTime = it.endTime,
                timezone = it.timezone,
                status = it.status,
                notes = it.notes
            )
        }
        if (appts.isNotEmpty()) dao.upsertAppointments(appts)

        val agents = q.selectAllAgents(userId, organizationId).executeAsList().map {
            RoomAgentEntity(
                id = it.id,
                userId = it.userId,
                organizationId = it.organizationId.orEmpty(),
                name = it.name,
                role = it.role,
                lifecycleState = if (it.isActive != 0L) "active" else "paused",
                isActive = it.isActive != 0L
            )
        }
        if (agents.isNotEmpty()) dao.upsertAgents(agents)

        val workflows = q.selectAllWorkflows(userId, organizationId).executeAsList().map {
            RoomWorkflowEntity(
                id = it.id,
                userId = it.userId,
                organizationId = it.organizationId.orEmpty(),
                name = it.name,
                channel = it.channel,
                isActive = it.isActive != 0L,
                executionsCount = it.executionsCount.toInt()
            )
        }
        if (workflows.isNotEmpty()) dao.upsertWorkflows(workflows)

        val metric = q.getDashboardMetrics(userId, orgKey).executeAsOneOrNull()
        var metricCount = 0
        if (metric != null) {
            dao.upsertMetrics(
                RoomDashboardMetricsEntity(
                    userId = metric.userId,
                    organizationId = metric.organizationId,
                    totalRevenue = metric.totalRevenue,
                    revenueCurrency = null,
                    activeLeadsCount = metric.activeLeadsCount.toInt(),
                    upcomingBookingsCount = metric.upcomingBookingsCount.toInt(),
                    activeAgentsCount = metric.activeAgentsCount.toInt(),
                    conversionRate = 0.0,
                    syncedAtEpochMs = nowMs
                )
            )
            metricCount = 1
        }

        val outboxRows = q.selectPendingMutationsForScope(userId, orgKey).executeAsList()
        var importedOutbox = 0
        for (m in outboxRows) {
            val mappedState = when {
                !RoomOutboxPolicy.isQueueable(m.entityType) -> "rejected"
                m.status.uppercase() == "SYNCED" -> "sent"
                m.status.uppercase() == "SYNCING" -> "queued" // Process-death recovery!
                m.status.uppercase() == "CONFLICTED" -> "conflicted"
                m.status.uppercase() == "FAILED" -> "failed"
                m.status.uppercase() == "REJECTED" -> "rejected"
                else -> "queued"
            }
            val inserted = dao.insertOutboxIfAbsent(
                RoomOutboxMutationEntity(
                    id = m.id,
                    idempotencyKey = m.idempotencyKey,
                    userId = m.userId,
                    organizationId = m.organizationId,
                    entityType = m.entityType,
                    entityId = m.entityId,
                    operation = "upsert",
                    payloadJson = m.payloadJson,
                    expectedVersion = null,
                    state = mappedState,
                    attempts = m.attempts.toInt(),
                    nextRetryAtEpochMs = 0L,
                    lastError = m.lastError,
                    createdAtEpochMs = m.createdAt,
                    updatedAtEpochMs = m.updatedAt
                )
            )
            if (inserted != -1L) importedOutbox++
        }

        return ImportSummary(
            leads = leads.size,
            conversations = convos.size,
            messages = msgCount,
            tasks = tasks.size,
            orders = orders.size,
            appointments = appts.size,
            agents = agents.size,
            workflows = workflows.size,
            outbox = importedOutbox,
            metrics = metricCount
        )
    }
}
