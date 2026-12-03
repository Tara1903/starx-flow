package com.starxflow.shared.domain.repository

import kotlinx.coroutines.flow.Flow
import com.starxflow.shared.core.StarXResult
import com.starxflow.shared.domain.model.Agent
import com.starxflow.shared.domain.model.FleetAnalytics
import com.starxflow.shared.domain.model.FleetJobItem

interface AgentRepository {
    fun getAgents(): Flow<StarXResult<List<Agent>>>
    suspend fun refreshAgents(): StarXResult<List<Agent>>
    suspend fun toggleAgent(agentId: String, isActive: Boolean): StarXResult<Boolean>
    suspend fun getFleetAnalytics(): FleetAnalytics?
    suspend fun executeAgent(agentId: String, message: String): StarXResult<FleetJobItem>
    suspend fun getAgentJobs(): StarXResult<List<FleetJobItem>>
}
