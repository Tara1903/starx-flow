package com.starxflow.shared.data.repository

import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.flow
import com.starxflow.shared.auth.MobileSessionStore
import com.starxflow.shared.core.StarXResult
import com.starxflow.shared.database.StarXDatabase
import com.starxflow.shared.data.network.StarXApiClient
import com.starxflow.shared.data.sync.OfflineSyncManager
import com.starxflow.shared.domain.model.Agent
import com.starxflow.shared.domain.repository.AgentRepository

class AgentRepositoryImpl(
    private val apiClient: StarXApiClient,
    private val sessions: MobileSessionStore,
    private val database: StarXDatabase,
    private val offlineSyncManager: OfflineSyncManager? = null
) : AgentRepository {

    override fun getAgents(): Flow<StarXResult<List<Agent>>> = flow {
        emit(StarXResult.Loading)

        val scope = sessions.current()?.scope
        if (scope != null) {
            val cached = database.starXDatabaseQueries
                .selectAllAgents(userId = scope.userId, organizationId = scope.organizationId)
                .executeAsList()
                .map { row ->
                    Agent(
                        id = row.id,
                        userId = row.userId,
                        name = row.name,
                        role = row.role,
                        description = row.description,
                        isActive = row.isActive != 0L,
                        systemPrompt = row.systemPrompt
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
                val list = result.data.map { dto ->
                    Agent(
                        id = dto.id,
                        userId = dto.userId,
                        name = dto.name,
                        role = dto.role,
                        description = dto.description,
                        isActive = dto.isActive,
                        systemPrompt = dto.systemPrompt,
                        permissions = dto.permissions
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
                                permissionsJson = ""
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

    override suspend fun toggleAgent(agentId: String, isActive: Boolean): StarXResult<Boolean> {
        val scope = sessions.current()?.scope
            ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        val result = apiClient.updateAgent(agentId, isActive)
        if (result is StarXResult.Success && result.data) {
            val saved = sessions.inScope(scope) {
                database.starXDatabaseQueries.updateAgentStatus(if (isActive) 1L else 0L, agentId)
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
