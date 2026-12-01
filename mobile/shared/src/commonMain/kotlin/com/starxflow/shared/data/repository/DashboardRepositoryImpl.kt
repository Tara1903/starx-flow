package com.starxflow.shared.data.repository

import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.flow
import com.starxflow.shared.auth.MobileSessionStore
import com.starxflow.shared.core.StarXResult
import com.starxflow.shared.database.StarXDatabase
import com.starxflow.shared.data.network.StarXApiClient
import com.starxflow.shared.domain.model.Conversation
import com.starxflow.shared.domain.model.DashboardSummary
import com.starxflow.shared.domain.model.TrendPoint
import com.starxflow.shared.domain.repository.DashboardRepository

class DashboardRepositoryImpl(
    private val apiClient: StarXApiClient,
    private val sessions: MobileSessionStore,
    private val database: StarXDatabase
) : DashboardRepository {

    override fun getDashboardSummary(): Flow<StarXResult<DashboardSummary>> = flow {
        emit(StarXResult.Loading)

        val scope = sessions.current()?.scope
        if (scope == null) {
            emit(StarXResult.Error("Not authenticated", statusCode = 401))
            return@flow
        }

        // 1. Emit cached dashboard metrics first for instant UI rendering
        val cached = database.starXDatabaseQueries
            .getDashboardMetrics(userId = scope.userId, organizationId = scope.organizationId)
            .executeAsOneOrNull()
        if (cached != null && sessions.current()?.scope === scope) {
            val cachedSummary = DashboardSummary(
                totalRevenue = cached.totalRevenue,
                activeLeadsCount = cached.activeLeadsCount.toInt(),
                upcomingBookingsCount = cached.upcomingBookingsCount.toInt(),
                activeAgentsCount = cached.activeAgentsCount.toInt()
            )
            emit(StarXResult.Success(cachedSummary))
        }

        // 2. Fetch fresh data from network
        when (val fresh = refreshDashboard()) {
            is StarXResult.Success -> emit(fresh)
            is StarXResult.Error -> {
                // If we had cache, don't clobber UI with error unless cache was absent
                if (cached == null) {
                    emit(fresh)
                }
            }
            StarXResult.Loading -> Unit
        }
    }

    override suspend fun refreshDashboard(): StarXResult<DashboardSummary> {
        val scope = sessions.current()?.scope
            ?: return StarXResult.Error("Not authenticated", statusCode = 401)

        return when (val result = apiClient.getDashboardSummary()) {
            is StarXResult.Success -> {
                val dto = result.data
                val summary = DashboardSummary(
                    totalRevenue = dto.totalRevenue,
                    revenueCurrency = dto.revenueCurrency,
                    activeLeadsCount = dto.activeLeadsCount,
                    upcomingBookingsCount = dto.upcomingBookingsCount,
                    activeAgentsCount = dto.activeAgentsCount,
                    conversionRate = dto.conversionRate,
                    revenueTrend = dto.revenueTrend.map { TrendPoint(it.label, it.value) },
                    leadTrend = dto.leadTrend.map { TrendPoint(it.label, it.value) },
                    channelDistribution = dto.channelDistribution.map {
                        com.starxflow.shared.domain.model.ChannelShare(it.channel, it.count, it.percentage)
                    },
                    recentConversations = dto.recentConversations.map { c ->
                        Conversation(
                            id = c.id,
                            userId = c.userId,
                            customerName = c.customerName,
                            channel = c.channel,
                            status = c.status,
                            controlMode = c.controlMode,
                            unreadCount = c.unreadCount,
                            lastMessage = c.lastMessage,
                            lastMessageAt = c.lastMessageAt
                        )
                    }
                )
                val saved = sessions.inScope(scope) {
                    database.starXDatabaseQueries.insertOrReplaceDashboardMetrics(
                        userId = scope.userId,
                        organizationId = scope.organizationId,
                        totalRevenue = summary.totalRevenue,
                        activeLeadsCount = summary.activeLeadsCount.toLong(),
                        upcomingBookingsCount = summary.upcomingBookingsCount.toLong(),
                        activeAgentsCount = summary.activeAgentsCount.toLong(),
                        updatedAt = ""
                    )
                }
                if (saved == null) StarXResult.Error("Your active session changed.", statusCode = 401)
                else StarXResult.Success(summary)
            }
            is StarXResult.Error -> result
            StarXResult.Loading -> StarXResult.Loading
        }
    }
}
