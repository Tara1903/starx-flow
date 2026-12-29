package com.starxflow.shared.data.repository

import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.flow
import com.starxflow.shared.auth.MobileSessionStore
import com.starxflow.shared.core.StarXResult
import com.starxflow.shared.database.StarXDatabase
import com.starxflow.shared.data.network.StarXApiClient
import com.starxflow.shared.data.sync.OfflineSyncManager
import com.starxflow.shared.domain.model.Conversation
import com.starxflow.shared.domain.model.Message
import com.starxflow.shared.domain.model.SuggestReplyResult
import com.starxflow.shared.domain.repository.InboxRepository

class InboxRepositoryImpl(
    private val apiClient: StarXApiClient,
    private val sessions: MobileSessionStore,
    private val database: StarXDatabase,
    private val offlineSyncManager: OfflineSyncManager? = null
) : InboxRepository {

    override fun getConversations(
        channel: String?,
        status: String?,
        search: String?
    ): Flow<StarXResult<List<Conversation>>> = flow {
        emit(StarXResult.Loading)

        val sessionScope = sessions.current()?.scope
        if (sessionScope == null) {
            emit(StarXResult.Error("Not authenticated", statusCode = 401))
            return@flow
        }
        val userId = sessionScope.userId
        run {
            val cached = database.starXDatabaseQueries
                .selectAllConversations(userId = userId, organizationId = sessionScope.organizationId)
                .executeAsList()
                .map { row ->
                Conversation(
                    id = row.id,
                    userId = row.userId,
                    organizationId = row.organizationId,
                    leadId = row.leadId,
                    customerName = row.customerName,
                    customerPhone = row.customerPhone,
                    customerEmail = row.customerEmail,
                    channel = row.channel,
                    status = row.status,
                    controlMode = row.controlMode,
                    handoffReason = row.handoffReason,
                    unreadCount = row.unreadCount.toInt(),
                    assignedTo = row.assignedTo,
                    lastMessage = row.lastMessage,
                    lastMessageAt = row.lastMessageAt
                )
            }
            if (cached.isNotEmpty() && channel == null && status == null && search == null && sessions.current()?.scope === sessionScope) {
                emit(StarXResult.Success(cached))
            }
        }

        when (val result = apiClient.getConversations(channel, status, search)) {
            is StarXResult.Success -> {
                val list = result.data.map { dto ->
                    Conversation(
                        id = dto.id,
                        userId = dto.userId,
                        organizationId = dto.organizationId,
                        leadId = dto.leadId,
                        customerName = dto.customerName,
                        customerPhone = dto.customerPhone,
                        customerEmail = dto.customerEmail,
                        channel = dto.channel,
                        status = dto.status,
                        controlMode = dto.controlMode,
                        handoffReason = dto.handoffReason,
                        unreadCount = dto.unreadCount,
                        assignedTo = dto.assignedTo,
                        lastMessage = dto.lastMessage,
                        lastMessageAt = dto.lastMessageAt
                    )
                }

                // Cache in SQLDelight scoped to active user + workspace
                val saved = sessions.inScope(sessionScope) {
                    if (channel == null && status == null && search == null) {
                        database.starXDatabaseQueries.deleteAllConversations(
                            userId = sessionScope.userId,
                            organizationId = sessionScope.organizationId
                        )
                    }
                    list.filter { it.organizationId == null || it.organizationId == sessionScope.organizationId }
                        .forEach { convo ->
                            database.starXDatabaseQueries.insertOrReplaceConversation(
                                id = convo.id,
                                userId = sessionScope.userId,
                                organizationId = sessionScope.organizationId,
                            leadId = convo.leadId,
                            customerName = convo.customerName,
                            customerPhone = convo.customerPhone,
                            customerEmail = convo.customerEmail,
                            channel = convo.channel,
                            status = convo.status,
                            controlMode = convo.controlMode,
                            handoffReason = convo.handoffReason,
                            unreadCount = convo.unreadCount.toLong(),
                            assignedTo = convo.assignedTo,
                            lastMessage = convo.lastMessage,
                            lastMessageAt = convo.lastMessageAt
                        )
                    }
                }

                if (saved != null) emit(StarXResult.Success(list))
                else emit(StarXResult.Error("Your active session changed.", statusCode = 401))
            }
            is StarXResult.Error -> emit(StarXResult.Error(result.message, result.throwable, result.statusCode))
            StarXResult.Loading -> Unit
        }
    }

    override fun getMessages(conversationId: String): Flow<StarXResult<List<Message>>> = flow {
        emit(StarXResult.Loading)

        // 1. Emit cached messages first
        val scope = sessions.current()?.scope
        if (scope == null) {
            emit(StarXResult.Error("Not authenticated", statusCode = 401))
            return@flow
        }
        val cached = database.starXDatabaseQueries.selectMessagesForConversation(conversationId, scope.organizationId, scope.userId).executeAsList().map { row ->
            Message(
                id = row.id,
                conversationId = row.conversationId,
                direction = row.direction,
                role = row.role,
                content = row.content,
                status = row.status,
                isInternal = row.isInternal != 0L,
                createdAt = row.createdAt
            )
        }
        if (cached.isNotEmpty() && sessions.current()?.scope === scope) {
            emit(StarXResult.Success(cached))
        }

        // 2. Fetch fresh from network
        when (val result = apiClient.getMessages(conversationId)) {
            is StarXResult.Success -> {
                val list = result.data.map { dto ->
                    Message(
                        id = dto.id,
                        conversationId = dto.conversationId,
                        direction = dto.direction,
                        role = dto.role,
                        content = dto.content,
                        status = dto.status,
                        isInternal = dto.isInternal,
                        createdAt = dto.createdAt
                    )
                }

                // Cache messages
                val saved = sessions.inScope(scope) {
                    database.starXDatabaseQueries.deleteMessagesForConversation(conversationId)
                    list.forEach { msg ->
                        database.starXDatabaseQueries.insertOrReplaceMessage(
                            id = msg.id,
                            conversationId = msg.conversationId,
                            direction = msg.direction,
                            role = msg.role,
                            content = msg.content,
                            status = msg.status,
                            isInternal = if (msg.isInternal) 1L else 0L,
                            createdAt = msg.createdAt
                        )
                    }
                }

                if (saved != null) emit(StarXResult.Success(list))
                else emit(StarXResult.Error("Your active session changed.", statusCode = 401))
            }
            is StarXResult.Error -> emit(StarXResult.Error(result.message, result.throwable, result.statusCode))
            StarXResult.Loading -> Unit
        }
    }

    override suspend fun sendMessage(
        conversationId: String,
        content: String,
        role: String,
        isInternal: Boolean
    ): StarXResult<Boolean> {
        val result = apiClient.postMessage(conversationId, content, role, isInternal)
        return when (result) {
            is StarXResult.Success -> {
                if (!result.data.success) StarXResult.Error("Message was not saved")
                else if (!isInternal && result.data.deliveredToCustomer != true)
                    StarXResult.Error("Message saved in the transcript, but customer delivery is unconfirmed. Check before retrying.")
                else StarXResult.Success(true)
            }
            is StarXResult.Error -> StarXResult.Error(result.message, result.throwable, result.statusCode)
            StarXResult.Loading -> StarXResult.Loading
        }
    }

    override suspend fun updateControlMode(
        conversationId: String,
        controlMode: String,
        handoffReason: String?
    ): StarXResult<Boolean> {
        val scope = sessions.current()?.scope ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        val result = apiClient.updateConversation(conversationId, controlMode = controlMode, handoffReason = handoffReason)
        if (result is StarXResult.Success && result.data) {
            val saved = sessions.inScope(scope) {
                database.starXDatabaseQueries.updateConversationMode(
                    controlMode = controlMode,
                    handoffReason = handoffReason,
                    id = conversationId,
                    userId = scope.userId,
                    organizationId = scope.organizationId
                )
            }
            if (saved == null) return StarXResult.Error("Your active session changed.", statusCode = 401)
        } else if (result is StarXResult.Error && offlineSyncManager?.isRetryableError(result) == true) {
            offlineSyncManager.enqueueConversationMode(conversationId, controlMode, handoffReason, result.message)
            return StarXResult.Error(
                message = "Queued offline — handoff update pending sync",
                statusCode = result.statusCode,
                queuedOffline = true
            )
        }
        return result
    }

    override suspend fun suggestReply(conversationId: String, hint: String?): StarXResult<SuggestReplyResult> =
        apiClient.suggestReply(conversationId = conversationId, hint = hint)
}
