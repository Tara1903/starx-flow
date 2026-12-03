package com.starxflow.shared.domain.repository

import kotlinx.coroutines.flow.Flow
import com.starxflow.shared.core.StarXResult
import com.starxflow.shared.domain.model.Order
import com.starxflow.shared.domain.model.OrderItem

interface OrdersRepository {
    fun getOrders(): Flow<StarXResult<List<Order>>>
    suspend fun refreshOrders(): StarXResult<List<Order>>
    suspend fun createOrder(
        customerName: String,
        customerPhone: String?,
        customerEmail: String?,
        items: List<OrderItem>
    ): StarXResult<Order>
    suspend fun updateOrderStatus(orderId: String, status: String): StarXResult<Order>
}
