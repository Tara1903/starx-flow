package com.starxflow.shared.data.repository

import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.flow
import com.starxflow.shared.auth.MobileSessionStore
import com.starxflow.shared.core.StarXResult
import com.starxflow.shared.database.StarXDatabase
import com.starxflow.shared.data.network.StarXApiClient
import com.starxflow.shared.data.sync.OfflineSyncManager
import com.starxflow.shared.domain.model.Workflow
import com.starxflow.shared.domain.repository.WorkflowRepository

class WorkflowRepositoryImpl(
    private val apiClient: StarXApiClient,
    private val sessions: MobileSessionStore,
    private val database: StarXDatabase,
    private val offlineSyncManager: OfflineSyncManager? = null
) : WorkflowRepository {

    override fun getWorkflows(): Flow<StarXResult<List<Workflow>>> = flow {
        emit(StarXResult.Loading)

        val scope = sessions.current()?.scope
        if (scope != null) {
            val cached = database.starXDatabaseQueries
                .selectAllWorkflows(userId = scope.userId, organizationId = scope.organizationId)
                .executeAsList()
                .map { row ->
                    Workflow(
                        id = row.id,
                        userId = row.userId,
                        name = row.name,
                        description = row.description,
                        trigger = row.triggerEvent,
                        action = row.actionEvent,
                        isActive = row.isActive != 0L,
                        channel = row.channel,
                        aiTone = row.aiTone,
                        executionsCount = row.executionsCount.toInt(),
                        successRate = row.successRate,
                        savedHours = row.savedHours
                    )
                }
            if (cached.isNotEmpty() && sessions.current()?.scope === scope) {
                emit(StarXResult.Success(cached))
            }
        }

        when (val result = refreshWorkflows()) {
            is StarXResult.Success -> emit(result)
            is StarXResult.Error -> emit(result)
            StarXResult.Loading -> Unit
        }
    }

    override suspend fun refreshWorkflows(): StarXResult<List<Workflow>> {
        val scope = sessions.current()?.scope
            ?: return StarXResult.Error("Not authenticated", statusCode = 401)

        return when (val result = apiClient.getWorkflows()) {
            is StarXResult.Success -> {
                val list = result.data.map { dto ->
                    Workflow(
                        id = dto.id,
                        userId = dto.userId,
                        name = dto.name,
                        description = dto.description,
                        trigger = dto.trigger,
                        action = dto.action,
                        isActive = dto.isActive,
                        channel = dto.channel,
                        aiTone = dto.aiTone,
                        executionsCount = dto.executionsCount,
                        successRate = dto.successRate,
                        savedHours = dto.savedHours
                    )
                }

                val saved = sessions.inScope(scope) {
                    val queries = database.starXDatabaseQueries
                    queries.transaction {
                        queries.deleteAllWorkflows(userId = scope.userId, organizationId = scope.organizationId)
                        list.forEach { wf ->
                            queries.insertOrReplaceWorkflow(
                                id = wf.id,
                                userId = scope.userId,
                                organizationId = scope.organizationId,
                                name = wf.name,
                                description = wf.description,
                                triggerEvent = wf.trigger,
                                actionEvent = wf.action,
                                isActive = if (wf.isActive) 1L else 0L,
                                channel = wf.channel,
                                aiTone = wf.aiTone,
                                executionsCount = wf.executionsCount.toLong(),
                                successRate = wf.successRate,
                                savedHours = wf.savedHours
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

    override suspend fun toggleWorkflow(workflowId: String, isActive: Boolean): StarXResult<Boolean> {
        val scope = sessions.current()?.scope
            ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        val result = apiClient.updateWorkflow(workflowId, isActive)
        if (result is StarXResult.Success && result.data) {
            val saved = sessions.inScope(scope) {
                database.starXDatabaseQueries.updateWorkflowStatus(
                    isActive = if (isActive) 1L else 0L,
                    id = workflowId,
                    userId = scope.userId,
                    organizationId = scope.organizationId
                )
            }
            if (saved == null) return StarXResult.Error("Your active session changed.", statusCode = 401)
        } else if (result is StarXResult.Error && offlineSyncManager?.isRetryableError(result) == true) {
            offlineSyncManager.enqueueWorkflowToggle(workflowId, isActive, result.message)
            return StarXResult.Error(
                message = "Queued offline — workflow toggle pending sync",
                statusCode = result.statusCode,
                queuedOffline = true
            )
        }
        return result
    }
}
