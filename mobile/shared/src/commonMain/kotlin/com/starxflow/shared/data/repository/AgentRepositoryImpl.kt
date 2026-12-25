package com.starxflow.shared.data.repository

import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.flow
import kotlinx.datetime.Clock
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import com.starxflow.shared.auth.MobileSessionStore
import com.starxflow.shared.core.StarXResult
import com.starxflow.shared.database.StarXDatabase
import com.starxflow.shared.data.network.StarXApiClient
import com.starxflow.shared.data.sync.OfflineSyncManager
import com.starxflow.shared.domain.model.Agent
import com.starxflow.shared.domain.model.FleetAnalytics
import com.starxflow.shared.domain.model.FleetJobItem
import com.starxflow.shared.domain.repository.AgentRepository

class AgentRepositoryImpl(
    private val apiClient: StarXApiClient,
    private val sessions: MobileSessionStore,
    private val database: StarXDatabase,
    private val offlineSyncManager: OfflineSyncManager? = null
) : AgentRepository {
    private val json = Json { ignoreUnknownKeys = true }
    private var lastAnalytics: FleetAnalytics? = null

    override fun getAgents(): Flow<StarXResult<List<Agent>>> = flow {
        emit(StarXResult.Loading)

        val scope = sessions.current()?.scope
        if (scope != null) {
            val cached = database.starXDatabaseQueries
                .selectAllAgents(userId = scope.userId, organizationId = scope.organizationId)
                .executeAsList()
                .map { row ->
                    val perms = runCatching {
                        if (row.permissionsJson.isNullOrBlank()) emptyList()
                        else json.decodeFromString<List<String>>(row.permissionsJson)
                    }.getOrDefault(emptyList())
                    Agent(
                        id = row.id,
                        userId = row.userId,
                        name = row.name,
                        role = row.role,
                        description = row.description,
                        isActive = row.isActive != 0L,
                        systemPrompt = row.systemPrompt,
                        permissions = perms
                    )
                }
            if (cached.isNotEmpty() && sessions.current()?.scope === scope) {
                emit(StarXResult.Success(cached))
            }
        }

        when (val result = refreshAgents()) {
            is StarXResult.Success -> emit(result)
            is StarXResult.Error -> emit(result)
            StarXResult.Loading -> Unit
        }
    }

    override suspend fun refreshAgents(): StarXResult<List<Agent>> {
        val scope = sessions.current()?.scope
            ?: return StarXResult.Error("Not authenticated", statusCode = 401)

        return when (val result = apiClient.getAgents()) {
            is StarXResult.Success -> {
                val fleet = result.data
                lastAnalytics = fleet.analytics?.let {
                    FleetAnalytics(
                        totalAgents = it.totalAgents,
                        activeAgents = it.activeAgents,
                        totalExecutions = it.totalExecutions,
                        handoffCount = it.handoffCount,
                        failureCount = it.failureCount,
                        avgLatencyMs = it.avgLatencyMs
                    )
                }
                val list = fleet.agents.map { dto ->
                    Agent(
                        id = dto.id,
                        userId = dto.userId,
                        name = dto.name,
                        role = dto.role,
                        description = dto.description,
                        isActive = dto.isActive,
                        systemPrompt = dto.systemPrompt,
                        permissions = dto.permissions,
                        knowledgeCategories = dto.knowledgeCategories,
                        allowedHandoffRoles = dto.allowedHandoffRoles,
                        maxExecutionSteps = dto.maxExecutionSteps,
                        requireHumanApproval = dto.requireHumanApproval
                    )
                }

                val saved = sessions.inScope(scope) {
                    val queries = database.starXDatabaseQueries
                    queries.transaction {
                        queries.deleteAllAgents(userId = scope.userId, organizationId = scope.organizationId)
                        list.forEach { agent ->
                            queries.insertOrReplaceAgent(
                                id = agent.id,
                                userId = scope.userId,
                                organizationId = scope.organizationId,
                                name = agent.name,
                                role = agent.role,
                                description = agent.description,
                                isActive = if (agent.isActive) 1L else 0L,
                                systemPrompt = agent.systemPrompt,
                                permissionsJson = json.encodeToString(agent.permissions)
                            )
                        }
                    }
                }
                if (saved == null) StarXResult.Error("Your active session changed.", statusCode = 401)
                else StarXResult.Success(list)
            }
            is StarXResult.Error -> StarXResult.Error(result.message, result.throwable, result.statusCode)
            StarXResult.Loading -> StarXResult.Loading
        }
    }

    override suspend fun getFleetAnalytics(): FleetAnalytics? = lastAnalytics

    override suspend fun executeAgent(agentId: String, message: String): StarXResult<FleetJobItem> {
        val clean = message.trim()
        if (clean.isEmpty()) return StarXResult.Error("Task instruction is required.")
        val scope = sessions.current()?.scope ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        val key = "mob_${scope.organizationId.take(8)}_${agentId.take(8)}_${Clock.System.now().toEpochMilliseconds()}"
        return when (val res = apiClient.executeAgent(agentId, clean, key)) {
            is StarXResult.Success -> StarXResult.Success(
                FleetJobItem(
                    id = res.data.id,
                    targetId = agentId,
                    status = res.data.status,
                    scheduledFor = res.data.scheduledFor,
                    message = clean
                )
            )
            is StarXResult.Error -> res
            StarXResult.Loading -> StarXResult.Loading
        }
    }

    override suspend fun getAgentJobs(): StarXResult<List<FleetJobItem>> =
        when (val res = apiClient.getAgentJobs()) {
            is StarXResult.Success -> StarXResult.Success(
                res.data.map { dto ->
                    FleetJobItem(
                        id = dto.id,
                        targetId = dto.targetId,
                        status = dto.status,
                        scheduledFor = dto.scheduledFor,
                        attempts = dto.attempts,
                        maxAttempts = dto.maxAttempts,
                        lastError = dto.lastError,
                        message = dto.payload?.message.orEmpty(),
                        createdAt = dto.createdAt
                    )
                }
            )
            is StarXResult.Error -> res
            StarXResult.Loading -> StarXResult.Loading
        }

    override suspend fun toggleAgent(agentId: String, isActive: Boolean): StarXResult<Boolean> {
        val scope = sessions.current()?.scope
            ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        val result = apiClient.updateAgent(agentId, isActive)
        if (result is StarXResult.Success && result.data) {
            val saved = sessions.inScope(scope) {
                database.starXDatabaseQueries.updateAgentStatus(
                    isActive = if (isActive) 1L else 0L,
                    id = agentId,
                    userId = scope.userId,
                    organizationId = scope.organizationId
                )
            }
            if (saved == null) return StarXResult.Error("Your active session changed.", statusCode = 401)
        } else if (result is StarXResult.Error && offlineSyncManager?.isRetryableError(result) == true) {
            offlineSyncManager.enqueueAgentToggle(agentId, isActive, result.message)
            return StarXResult.Error(
                message = "Queued offline — agent toggle pending sync",
                statusCode = result.statusCode,
                queuedOffline = true
            )
        }
        return result
    }
}
