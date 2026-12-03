package com.starxflow.mobile.ui.viewmodel

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import com.starxflow.shared.core.StarXResult
import com.starxflow.shared.domain.model.Agent
import com.starxflow.shared.domain.model.FleetAnalytics
import com.starxflow.shared.domain.model.FleetJobItem
import com.starxflow.shared.domain.repository.AgentRepository

data class AgentUiState(
    val isLoading: Boolean = false,
    val agents: List<Agent> = emptyList(),
    val selectedAgent: Agent? = null,
    val analytics: FleetAnalytics? = null,
    val jobs: List<FleetJobItem> = emptyList(),
    val isDispatchingJob: Boolean = false,
    val jobStatusMessage: String? = null,
    val error: String? = null
)

class AgentViewModel(
    private val agentRepository: AgentRepository
) : ViewModel() {

    private val _uiState = MutableStateFlow(AgentUiState(isLoading = true))
    val uiState: StateFlow<AgentUiState> = _uiState.asStateFlow()

    init {
        loadAgents()
        loadJobs()
    }

    fun loadAgents() {
        viewModelScope.launch {
            agentRepository.getAgents().collect { result ->
                when (result) {
                    is StarXResult.Success -> {
                        val analytics = agentRepository.getFleetAnalytics()
                        _uiState.value = _uiState.value.copy(
                            isLoading = false,
                            agents = result.data,
                            analytics = analytics ?: _uiState.value.analytics,
                            error = null
                        )
                    }
                    is StarXResult.Error -> {
                        _uiState.value = _uiState.value.copy(
                            isLoading = false,
                            error = result.message
                        )
                    }
                    StarXResult.Loading -> {
                        _uiState.value = _uiState.value.copy(isLoading = true)
                    }
                }
            }
        }
    }

    fun loadJobs() {
        viewModelScope.launch {
            when (val res = agentRepository.getAgentJobs()) {
                is StarXResult.Success -> {
                    _uiState.value = _uiState.value.copy(jobs = res.data)
                }
                else -> Unit
            }
        }
    }

    fun selectAgent(agent: Agent?) {
        _uiState.value = _uiState.value.copy(selectedAgent = agent, jobStatusMessage = null)
    }

    fun toggleAgent(agentId: String, isActive: Boolean) {
        viewModelScope.launch {
            val result = agentRepository.toggleAgent(agentId, isActive)
            if (result is StarXResult.Success) {
                val updatedList = _uiState.value.agents.map {
                    if (it.id == agentId) it.copy(isActive = isActive) else it
                }
                _uiState.value = _uiState.value.copy(
                    agents = updatedList,
                    error = null,
                    selectedAgent = if (_uiState.value.selectedAgent?.id == agentId) {
                        _uiState.value.selectedAgent?.copy(isActive = isActive)
                    } else _uiState.value.selectedAgent
                )
            } else if (result is StarXResult.Error) {
                _uiState.value = _uiState.value.copy(error = result.message)
            }
        }
    }

    fun executeAgentTask(agentId: String, message: String) {
        if (_uiState.value.isDispatchingJob) return
        _uiState.value = _uiState.value.copy(isDispatchingJob = true, jobStatusMessage = null, error = null)
        viewModelScope.launch {
            when (val res = agentRepository.executeAgent(agentId, message)) {
                is StarXResult.Success -> {
                    _uiState.value = _uiState.value.copy(
                        isDispatchingJob = false,
                        jobStatusMessage = "Queued job (${res.data.status}) • ID ${res.data.id.take(8)}",
                        jobs = listOf(res.data) + _uiState.value.jobs
                    )
                }
                is StarXResult.Error -> {
                    _uiState.value = _uiState.value.copy(
                        isDispatchingJob = false,
                        error = res.message
                    )
                }
                StarXResult.Loading -> Unit
            }
        }
    }
}
