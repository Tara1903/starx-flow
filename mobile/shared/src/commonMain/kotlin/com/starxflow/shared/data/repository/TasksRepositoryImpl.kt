package com.starxflow.shared.data.repository

import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.flow
import com.starxflow.shared.auth.MobileSessionStore
import com.starxflow.shared.core.StarXResult
import com.starxflow.shared.data.network.CreateTaskRequest
import com.starxflow.shared.data.network.StarXApiClient
import com.starxflow.shared.data.network.TaskDto
import com.starxflow.shared.data.sync.OfflineSyncManager
import com.starxflow.shared.database.StarXDatabase
import com.starxflow.shared.domain.model.TaskItem
import com.starxflow.shared.domain.repository.TasksRepository

class TasksRepositoryImpl(
    private val apiClient: StarXApiClient,
    private val sessions: MobileSessionStore,
    private val database: StarXDatabase,
    private val offlineSyncManager: OfflineSyncManager? = null
) : TasksRepository {

    override fun getTasks(): Flow<StarXResult<List<TaskItem>>> = flow {
        emit(StarXResult.Loading)
        val scope = sessions.current()?.scope
        if (scope != null) {
            val cached = database.starXDatabaseQueries
                .selectAllTasks(userId = scope.userId, organizationId = scope.organizationId)
                .executeAsList()
                .map { row ->
                    TaskItem(
                        id = row.id,
                        userId = row.userId,
                        organizationId = row.organizationId,
                        assigneeId = row.assigneeId,
                        leadId = row.leadId,
                        dealId = row.dealId,
                        customerName = row.customerName,
                        title = row.title,
                        description = row.description,
                        status = row.status,
                        priority = row.priority,
                        dueDate = row.dueDate,
                        createdAt = row.createdAt,
                        updatedAt = row.updatedAt
                    )
                }
            if (cached.isNotEmpty() && sessions.current()?.scope === scope) {
                emit(StarXResult.Success(cached))
            }
        }
        when (val result = refreshTasks()) {
            is StarXResult.Success -> emit(result)
            is StarXResult.Error -> emit(result)
            StarXResult.Loading -> Unit
        }
    }

    override suspend fun refreshTasks(): StarXResult<List<TaskItem>> {
        val scope = sessions.current()?.scope
            ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        return when (val result = apiClient.getTasks()) {
            is StarXResult.Success -> {
                val list = result.data.map { it.toDomain() }
                val saved = sessions.inScope(scope) {
                    val queries = database.starXDatabaseQueries
                    queries.transaction {
                        queries.deleteAllTasks(userId = scope.userId, organizationId = scope.organizationId)
                        list.filter { it.organizationId == null || it.organizationId == scope.organizationId }
                            .forEach { task ->
                                queries.insertOrReplaceTask(
                                    id = task.id,
                                    userId = scope.userId,
                                    organizationId = scope.organizationId,
                                    assigneeId = task.assigneeId,
                                    leadId = task.leadId,
                                    dealId = task.dealId,
                                    customerName = task.customerName,
                                    title = task.title,
                                    description = task.description,
                                    status = task.status,
                                    priority = task.priority,
                                    dueDate = task.dueDate,
                                    createdAt = task.createdAt,
                                    updatedAt = task.updatedAt
                                )
                            }
                    }
                }
                if (saved == null) StarXResult.Error("Your active session changed.", statusCode = 401)
                else StarXResult.Success(list)
            }
            is StarXResult.Error -> result
            StarXResult.Loading -> StarXResult.Loading
        }
    }

    override suspend fun createTask(
        title: String,
        description: String?,
        priority: String,
        dueDate: String?
    ): StarXResult<TaskItem> {
        val scope = sessions.current()?.scope
            ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        val req = CreateTaskRequest(
            title = title.trim(),
            description = description?.trim()?.takeIf { it.isNotEmpty() },
            priority = priority,
            dueDate = dueDate?.trim()?.takeIf { it.isNotEmpty() }
        )
        return when (val res = apiClient.createTask(req)) {
            is StarXResult.Success -> {
                val task = res.data.toDomain()
                sessions.inScope(scope) {
                    database.starXDatabaseQueries.insertOrReplaceTask(
                        id = task.id,
                        userId = scope.userId,
                        organizationId = scope.organizationId,
                        assigneeId = task.assigneeId,
                        leadId = task.leadId,
                        dealId = task.dealId,
                        customerName = task.customerName,
                        title = task.title,
                        description = task.description,
                        status = task.status,
                        priority = task.priority,
                        dueDate = task.dueDate,
                        createdAt = task.createdAt,
                        updatedAt = task.updatedAt
                    )
                }
                StarXResult.Success(task)
            }
            is StarXResult.Error -> {
                if (offlineSyncManager?.isRetryableError(res) == true) {
                    StarXResult.Error(
                        message = "You're offline. Reconnect to create a new task.",
                        statusCode = res.statusCode
                    )
                } else {
                    res
                }
            }
            StarXResult.Loading -> StarXResult.Loading
        }
    }

    override suspend fun updateTaskStatus(taskId: String, status: String): StarXResult<TaskItem> {
        val scope = sessions.current()?.scope
            ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        return when (val res = apiClient.updateTaskStatus(taskId, status)) {
            is StarXResult.Success -> {
                val updated = res.data.toDomain()
                sessions.inScope(scope) {
                    database.starXDatabaseQueries.updateTaskStatus(
                        status = updated.status,
                        id = updated.id,
                        userId = scope.userId,
                        organizationId = scope.organizationId
                    )
                }
                StarXResult.Success(updated)
            }
            is StarXResult.Error -> {
                if (offlineSyncManager?.isRetryableError(res) == true) {
                    offlineSyncManager.enqueueTaskStatus(taskId, status, res.message)
                    return StarXResult.Error(
                        message = "Queued offline — task update pending sync",
                        statusCode = res.statusCode,
                        queuedOffline = true
                    )
                }
                res
            }
            StarXResult.Loading -> StarXResult.Loading
        }
    }

    override suspend fun deleteTask(taskId: String): StarXResult<Boolean> {
        val scope = sessions.current()?.scope
            ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        return when (val res = apiClient.deleteTask(taskId)) {
            is StarXResult.Success -> {
                sessions.inScope(scope) {
                    database.starXDatabaseQueries.deleteTaskById(
                        id = taskId,
                        userId = scope.userId,
                        organizationId = scope.organizationId
                    )
                }
                StarXResult.Success(true)
            }
            is StarXResult.Error -> {
                if (offlineSyncManager?.isRetryableError(res) == true) {
                    StarXResult.Error(
                        message = "You're offline. Reconnect to delete this task.",
                        statusCode = res.statusCode
                    )
                } else {
                    res
                }
            }
            StarXResult.Loading -> StarXResult.Loading
        }
    }

    private fun TaskDto.toDomain() = TaskItem(
        id = id,
        userId = userId,
        organizationId = organizationId,
        assigneeId = assigneeId,
        leadId = leadId,
        dealId = dealId,
        customerName = customerName,
        title = title,
        description = description,
        status = status,
        priority = priority,
        dueDate = dueDate,
        createdAt = createdAt,
        updatedAt = updatedAt
    )
}
