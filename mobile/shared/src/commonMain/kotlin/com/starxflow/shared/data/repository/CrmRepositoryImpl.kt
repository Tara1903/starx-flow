package com.starxflow.shared.data.repository

import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.flow
import com.starxflow.shared.auth.MobileSessionStore
import com.starxflow.shared.core.StarXResult
import com.starxflow.shared.database.StarXDatabase
import com.starxflow.shared.data.network.CreateLeadRequest
import com.starxflow.shared.data.network.StarXApiClient
import com.starxflow.shared.data.sync.OfflineSyncManager
import com.starxflow.shared.domain.model.Lead
import com.starxflow.shared.domain.repository.CrmRepository

class CrmRepositoryImpl(
    private val apiClient: StarXApiClient,
    private val sessions: MobileSessionStore,
    private val database: StarXDatabase,
    private val offlineSyncManager: OfflineSyncManager? = null
) : CrmRepository {

    override fun getLeads(): Flow<StarXResult<List<Lead>>> = flow {
        emit(StarXResult.Loading)

        val scope = sessions.current()?.scope
        if (scope != null) {
            val cached = database.starXDatabaseQueries
                .selectAllLeads(userId = scope.userId, organizationId = scope.organizationId)
                .executeAsList()
                .map { row ->
                    Lead(
                        id = row.id,
                        userId = row.userId,
                        organizationId = row.organizationId,
                        name = row.name,
                        phone = row.phone,
                        email = row.email,
                        status = row.status,
                        source = row.source,
                        score = row.score.toInt(),
                        tags = if (row.tags.isBlank()) emptyList() else row.tags.split(","),
                        notes = row.notes,
                        lastContactAt = row.lastContactAt,
                        createdAt = row.createdAt
                    )
                }
            if (cached.isNotEmpty() && sessions.current()?.scope === scope) {
                emit(StarXResult.Success(cached))
            }
        }

        when (val result = refreshLeads()) {
            is StarXResult.Success -> emit(result)
            is StarXResult.Error -> emit(result)
            StarXResult.Loading -> Unit
        }
    }

    override suspend fun refreshLeads(): StarXResult<List<Lead>> {
        val scope = sessions.current()?.scope
            ?: return StarXResult.Error("Not authenticated", statusCode = 401)

        return when (val result = apiClient.getLeads()) {
            is StarXResult.Success -> {
                val list = result.data.map { dto ->
                    Lead(
                        id = dto.id,
                        userId = dto.userId,
                        organizationId = dto.organizationId,
                        name = dto.name,
                        phone = dto.phone,
                        email = dto.email,
                        status = dto.status,
                        source = dto.source,
                        score = dto.score,
                        tags = dto.tags,
                        notes = dto.notes,
                        lastContactAt = dto.lastContactAt,
                        createdAt = dto.createdAt
                    )
                }

                val saved = sessions.inScope(scope) {
                    val queries = database.starXDatabaseQueries
                    queries.transaction {
                        queries.deleteAllLeads(userId = scope.userId, organizationId = scope.organizationId)
                        list.filter { it.organizationId == null || it.organizationId == scope.organizationId }
                            .forEach { lead ->
                                queries.insertOrReplaceLead(
                                    id = lead.id,
                                    userId = scope.userId,
                                    organizationId = scope.organizationId,
                                    name = lead.name,
                                    phone = lead.phone,
                                    email = lead.email,
                                    status = lead.status,
                                    source = lead.source,
                                    score = lead.score.toLong(),
                                    tags = lead.tags.joinToString(","),
                                    notes = lead.notes,
                                    lastContactAt = lead.lastContactAt,
                                    createdAt = lead.createdAt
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

    override suspend fun updateLeadStatus(leadId: String, status: String): StarXResult<Boolean> {
        val result = apiClient.updateLeadStatus(leadId, status)
        if (result is StarXResult.Error && offlineSyncManager?.isRetryableError(result) == true) {
            offlineSyncManager.enqueueLeadStatus(leadId, status, result.message)
            return StarXResult.Error(
                message = "Queued offline — awaiting server confirmation",
                statusCode = result.statusCode,
                queuedOffline = true
            )
        }
        return result
    }

    override suspend fun createLead(
        name: String,
        phone: String?,
        email: String?,
        status: String,
        notes: String?
    ): StarXResult<Lead> {
        val scope = sessions.current()?.scope
            ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        val req = CreateLeadRequest(
            name = name.trim(),
            phone = phone?.trim()?.takeIf { it.isNotEmpty() },
            email = email?.trim()?.takeIf { it.isNotEmpty() },
            status = status,
            source = "manual",
            notes = notes?.trim()?.takeIf { it.isNotEmpty() }
        )
        return when (val res = apiClient.createLead(req)) {
            is StarXResult.Success -> {
                val dto = res.data
                val lead = Lead(
                    id = dto.id,
                    userId = dto.userId,
                    organizationId = dto.organizationId ?: scope.organizationId,
                    name = dto.name,
                    phone = dto.phone,
                    email = dto.email,
                    status = dto.status,
                    source = dto.source,
                    score = dto.score,
                    tags = dto.tags,
                    notes = dto.notes,
                    lastContactAt = dto.lastContactAt,
                    createdAt = dto.createdAt
                )
                sessions.inScope(scope) {
                    database.starXDatabaseQueries.insertOrReplaceLead(
                        id = lead.id,
                        userId = scope.userId,
                        organizationId = scope.organizationId,
                        name = lead.name,
                        phone = lead.phone,
                        email = lead.email,
                        status = lead.status,
                        source = lead.source,
                        score = lead.score.toLong(),
                        tags = lead.tags.joinToString(","),
                        notes = lead.notes,
                        lastContactAt = lead.lastContactAt,
                        createdAt = lead.createdAt
                    )
                }
                StarXResult.Success(lead)
            }
            is StarXResult.Error -> res
            StarXResult.Loading -> StarXResult.Loading
        }
    }
}
