package com.starxflow.shared.domain.repository

import kotlinx.coroutines.flow.Flow
import com.starxflow.shared.core.StarXResult
import com.starxflow.shared.domain.model.TaskItem

interface TasksRepository {
    fun getTasks(): Flow<StarXResult<List<TaskItem>>>
    suspend fun refreshTasks(): StarXResult<List<TaskItem>>
    suspend fun createTask(
        title: String,
        description: String?,
        priority: String = "medium",
        dueDate: String? = null
    ): StarXResult<TaskItem>
    suspend fun updateTaskStatus(taskId: String, status: String): StarXResult<TaskItem>
    suspend fun deleteTask(taskId: String): StarXResult<Boolean>
}
