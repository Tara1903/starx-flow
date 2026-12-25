package com.starxflow.shared.data.repository

import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.flow
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import com.starxflow.shared.auth.MobileSessionStore
import com.starxflow.shared.core.StarXResult
import com.starxflow.shared.data.network.CreateOrderRequest
import com.starxflow.shared.data.network.OrderDto
import com.starxflow.shared.data.network.StarXApiClient
import com.starxflow.shared.data.sync.OfflineSyncManager
import com.starxflow.shared.database.StarXDatabase
import com.starxflow.shared.domain.model.Order
import com.starxflow.shared.domain.model.OrderItem
import com.starxflow.shared.domain.repository.OrdersRepository

class OrdersRepositoryImpl(
    private val apiClient: StarXApiClient,
    private val sessions: MobileSessionStore,
    private val database: StarXDatabase,
    private val offlineSyncManager: OfflineSyncManager? = null
) : OrdersRepository {
    private val json = Json { ignoreUnknownKeys = true }

    override fun getOrders(): Flow<StarXResult<List<Order>>> = flow {
        emit(StarXResult.Loading)
        val scope = sessions.current()?.scope
        if (scope != null) {
            val cached = database.starXDatabaseQueries
                .selectAllOrders(userId = scope.userId, organizationId = scope.organizationId)
                .executeAsList()
                .map { row ->
                    val parsedItems = runCatching {
                        json.decodeFromString<List<OrderItem>>(row.itemsJson)
                    }.getOrDefault(emptyList())
                    Order(
                        id = row.id,
                        userId = row.userId,
                        organizationId = row.organizationId,
                        orderNumber = row.orderNumber,
                        customerName = row.customerName,
                        customerPhone = row.customerPhone,
                        customerEmail = row.customerEmail,
                        status = row.status,
                        paymentStatus = row.paymentStatus,
                        totalAmount = row.totalAmount,
                        currency = row.currency,
                        items = parsedItems,
                        createdAt = row.createdAt
                    )
                }
            if (cached.isNotEmpty() && sessions.current()?.scope === scope) {
                emit(StarXResult.Success(cached))
            }
        }
        when (val result = refreshOrders()) {
            is StarXResult.Success -> emit(result)
            is StarXResult.Error -> emit(result)
            StarXResult.Loading -> Unit
        }
    }

    override suspend fun refreshOrders(): StarXResult<List<Order>> {
        val scope = sessions.current()?.scope
            ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        return when (val result = apiClient.getOrders()) {
            is StarXResult.Success -> {
                val list = result.data.map { it.toDomain() }
                val saved = sessions.inScope(scope) {
                    val queries = database.starXDatabaseQueries
                    queries.transaction {
                        queries.deleteAllOrders(userId = scope.userId, organizationId = scope.organizationId)
                        list.filter { it.organizationId == null || it.organizationId == scope.organizationId }
                            .forEach { order ->
                                queries.insertOrReplaceOrder(
                                    id = order.id,
                                    userId = scope.userId,
                                    organizationId = scope.organizationId,
                                    orderNumber = order.orderNumber,
                                    customerName = order.customerName,
                                    customerPhone = order.customerPhone,
                                    customerEmail = order.customerEmail,
                                    status = order.status,
                                    paymentStatus = order.paymentStatus,
                                    totalAmount = order.totalAmount,
                                    currency = order.currency,
                                    itemsJson = json.encodeToString(order.items),
                                    createdAt = order.createdAt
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

    override suspend fun createOrder(
        customerName: String,
        customerPhone: String?,
        customerEmail: String?,
        items: List<OrderItem>
    ): StarXResult<Order> {
        val scope = sessions.current()?.scope
            ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        val req = CreateOrderRequest(
            customerName = customerName.trim(),
            customerPhone = customerPhone?.trim()?.takeIf { it.isNotEmpty() },
            customerEmail = customerEmail?.trim()?.takeIf { it.isNotEmpty() },
            items = items
        )
        return when (val res = apiClient.createOrder(req)) {
            is StarXResult.Success -> {
                val order = res.data.toDomain()
                sessions.inScope(scope) {
                    database.starXDatabaseQueries.insertOrReplaceOrder(
                        id = order.id,
                        userId = scope.userId,
                        organizationId = scope.organizationId,
                        orderNumber = order.orderNumber,
                        customerName = order.customerName,
                        customerPhone = order.customerPhone,
                        customerEmail = order.customerEmail,
                        status = order.status,
                        paymentStatus = order.paymentStatus,
                        totalAmount = order.totalAmount,
                        currency = order.currency,
                        itemsJson = json.encodeToString(order.items),
                        createdAt = order.createdAt
                    )
                }
                StarXResult.Success(order)
            }
            is StarXResult.Error -> res
            StarXResult.Loading -> StarXResult.Loading
        }
    }

    override suspend fun updateOrderStatus(orderId: String, status: String): StarXResult<Order> {
        val scope = sessions.current()?.scope
            ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        return when (val res = apiClient.patchOrderStatus(orderId, status)) {
            is StarXResult.Success -> {
                val updated = res.data.toDomain()
                sessions.inScope(scope) {
                    database.starXDatabaseQueries.updateOrderStatus(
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
                    offlineSyncManager.enqueueOrderStatus(orderId, status, res.message)
                    return StarXResult.Error(
                        message = "Queued offline — order status pending sync",
                        statusCode = res.statusCode,
                        queuedOffline = true
                    )
                }
                res
            }
            StarXResult.Loading -> StarXResult.Loading
        }
    }

    private fun OrderDto.toDomain() = Order(
        id = id,
        userId = userId,
        organizationId = organizationId,
        orderNumber = orderNumber,
        customerName = customerName,
        customerPhone = customerPhone,
        customerEmail = customerEmail,
        status = status,
        paymentStatus = paymentStatus,
        totalAmount = totalAmount,
        currency = currency,
        items = items,
        createdAt = createdAt
    )
}
