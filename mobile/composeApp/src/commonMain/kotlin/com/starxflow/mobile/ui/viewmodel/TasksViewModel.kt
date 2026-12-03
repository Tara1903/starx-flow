package com.starxflow.mobile.ui.viewmodel

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import com.starxflow.shared.core.StarXResult
import com.starxflow.shared.domain.model.TaskItem
import com.starxflow.shared.domain.repository.TasksRepository

data class TasksUiState(
    val isLoading: Boolean = false,
    val tasks: List<TaskItem> = emptyList(),
    val filteredTasks: List<TaskItem> = emptyList(),
    val selectedStatus: String = "All",
    val isCreating: Boolean = false,
    val createError: String? = null,
    val error: String? = null
)

class TasksViewModel(
    private val tasksRepository: TasksRepository
) : ViewModel() {

    private val _uiState = MutableStateFlow(TasksUiState(isLoading = true))
    val uiState: StateFlow<TasksUiState> = _uiState.asStateFlow()

    init {
        loadTasks()
    }

    fun loadTasks() {
        viewModelScope.launch {
            tasksRepository.getTasks().collect { result ->
                when (result) {
                    is StarXResult.Success -> {
                        val list = result.data
                        _uiState.value = _uiState.value.copy(
                            isLoading = false,
                            tasks = list,
                            filteredTasks = filterTasks(list, _uiState.value.selectedStatus),
                            error = null
                        )
                    }
                    is StarXResult.Error -> {
                        _uiState.value = _uiState.value.copy(isLoading = false, error = result.message)
                    }
                    StarXResult.Loading -> {
                        _uiState.value = _uiState.value.copy(isLoading = true)
                    }
                }
            }
        }
    }

    fun setStatusFilter(status: String) {
        _uiState.value = _uiState.value.copy(
            selectedStatus = status,
            filteredTasks = filterTasks(_uiState.value.tasks, status)
        )
    }

    fun createTask(
        title: String,
        description: String?,
        priority: String,
        onSuccess: () -> Unit = {}
    ) {
        if (title.trim().isEmpty()) {
            _uiState.value = _uiState.value.copy(createError = "Task title is required.")
            return
        }
        _uiState.value = _uiState.value.copy(isCreating = true, createError = null)
        viewModelScope.launch {
            when (val res = tasksRepository.createTask(title, description, priority)) {
                is StarXResult.Success -> {
                    val updated = listOf(res.data) + _uiState.value.tasks.filterNot { it.id == res.data.id }
                    _uiState.value = _uiState.value.copy(
                        isCreating = false,
                        createError = null,
                        tasks = updated,
                        filteredTasks = filterTasks(updated, _uiState.value.selectedStatus)
                    )
                    onSuccess()
                }
                is StarXResult.Error -> {
                    _uiState.value = _uiState.value.copy(isCreating = false, createError = res.message)
                }
                StarXResult.Loading -> Unit
            }
        }
    }

    fun updateTaskStatus(taskId: String, status: String) {
        viewModelScope.launch {
            when (val res = tasksRepository.updateTaskStatus(taskId, status)) {
                is StarXResult.Success -> {
                    val updated = _uiState.value.tasks.map { if (it.id == taskId) res.data else it }
                    _uiState.value = _uiState.value.copy(
                        tasks = updated,
                        filteredTasks = filterTasks(updated, _uiState.value.selectedStatus),
                        error = null
                    )
                }
                is StarXResult.Error -> {
                    val updated = if (res.queuedOffline) {
                        _uiState.value.tasks.map { if (it.id == taskId) it.copy(status = status) else it }
                    } else _uiState.value.tasks
                    _uiState.value = _uiState.value.copy(
                        tasks = updated,
                        filteredTasks = filterTasks(updated, _uiState.value.selectedStatus),
                        error = res.message
                    )
                }
                StarXResult.Loading -> Unit
            }
        }
    }

    fun deleteTask(taskId: String) {
        viewModelScope.launch {
            when (val res = tasksRepository.deleteTask(taskId)) {
                is StarXResult.Success -> {
                    val updated = _uiState.value.tasks.filterNot { it.id == taskId }
                    _uiState.value = _uiState.value.copy(
                        tasks = updated,
                        filteredTasks = filterTasks(updated, _uiState.value.selectedStatus),
                        error = null
                    )
                }
                is StarXResult.Error -> {
                    _uiState.value = _uiState.value.copy(error = res.message)
                }
                StarXResult.Loading -> Unit
            }
        }
    }

    fun clearCreateError() {
        _uiState.value = _uiState.value.copy(createError = null)
    }

    private fun filterTasks(list: List<TaskItem>, status: String): List<TaskItem> {
        return if (status == "All") list else list.filter { it.status.equals(status, ignoreCase = true) }
    }
}
