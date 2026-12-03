package com.starxflow.mobile.ui.viewmodel

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import com.starxflow.shared.core.StarXResult
import com.starxflow.shared.domain.model.Order
import com.starxflow.shared.domain.model.OrderItem
import com.starxflow.shared.domain.repository.OrdersRepository

data class OrdersUiState(
    val isLoading: Boolean = false,
    val orders: List<Order> = emptyList(),
    val filteredOrders: List<Order> = emptyList(),
    val selectedStatus: String = "All",
    val searchQuery: String = "",
    val isCreating: Boolean = false,
    val createError: String? = null,
    val error: String? = null
)

class OrdersViewModel(
    private val ordersRepository: OrdersRepository
) : ViewModel() {

    private val _uiState = MutableStateFlow(OrdersUiState(isLoading = true))
    val uiState: StateFlow<OrdersUiState> = _uiState.asStateFlow()

    init {
        loadOrders()
    }

    fun loadOrders() {
        viewModelScope.launch {
            ordersRepository.getOrders().collect { result ->
                when (result) {
                    is StarXResult.Success -> {
                        val list = result.data
                        _uiState.value = _uiState.value.copy(
                            isLoading = false,
                            orders = list,
                            filteredOrders = filterOrders(list, _uiState.value.selectedStatus, _uiState.value.searchQuery),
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
            filteredOrders = filterOrders(_uiState.value.orders, status, _uiState.value.searchQuery)
        )
    }

    fun setSearchQuery(query: String) {
        _uiState.value = _uiState.value.copy(
            searchQuery = query,
            filteredOrders = filterOrders(_uiState.value.orders, _uiState.value.selectedStatus, query)
        )
    }

    fun createOrder(
        customerName: String,
        customerPhone: String?,
        itemName: String,
        quantityRaw: String,
        priceRaw: String,
        onSuccess: () -> Unit = {}
    ) {
        val qty = quantityRaw.trim().toIntOrNull()
        val price = priceRaw.trim().toDoubleOrNull()
        if (customerName.trim().isEmpty() || itemName.trim().isEmpty()) {
            _uiState.value = _uiState.value.copy(createError = "Customer name and item description are required.")
            return
        }
        if (qty == null || qty !in 1..999) {
            _uiState.value = _uiState.value.copy(createError = "Quantity must be between 1 and 999.")
            return
        }
        if (price == null || price < 0.0) {
            _uiState.value = _uiState.value.copy(createError = "Enter a valid unit price.")
            return
        }

        _uiState.value = _uiState.value.copy(isCreating = true, createError = null)
        viewModelScope.launch {
            val items = listOf(OrderItem(name = itemName.trim(), quantity = qty, price = price))
            when (val res = ordersRepository.createOrder(customerName, customerPhone, null, items)) {
                is StarXResult.Success -> {
                    val nextList = listOf(res.data) + _uiState.value.orders.filterNot { it.id == res.data.id }
                    _uiState.value = _uiState.value.copy(
                        isCreating = false,
                        createError = null,
                        orders = nextList,
                        filteredOrders = filterOrders(nextList, _uiState.value.selectedStatus, _uiState.value.searchQuery)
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

    fun updateOrderStatus(orderId: String, status: String) {
        viewModelScope.launch {
            when (val res = ordersRepository.updateOrderStatus(orderId, status)) {
                is StarXResult.Success -> {
                    val updated = _uiState.value.orders.map { if (it.id == orderId) res.data else it }
                    _uiState.value = _uiState.value.copy(
                        orders = updated,
                        filteredOrders = filterOrders(updated, _uiState.value.selectedStatus, _uiState.value.searchQuery),
                        error = null
                    )
                }
                is StarXResult.Error -> {
                    val updated = if (res.queuedOffline) {
                        _uiState.value.orders.map { if (it.id == orderId) it.copy(status = status) else it }
                    } else _uiState.value.orders
                    _uiState.value = _uiState.value.copy(
                        orders = updated,
                        filteredOrders = filterOrders(updated, _uiState.value.selectedStatus, _uiState.value.searchQuery),
                        error = res.message
                    )
                }
                StarXResult.Loading -> Unit
            }
        }
    }

    fun clearCreateError() {
        _uiState.value = _uiState.value.copy(createError = null)
    }

    private fun filterOrders(list: List<Order>, status: String, query: String): List<Order> {
        return list.filter { order ->
            val matchesStatus = status == "All" || order.status.equals(status, ignoreCase = true)
            val matchesQuery = query.isBlank() ||
                order.customerName.contains(query, ignoreCase = true) ||
                order.orderNumber.contains(query, ignoreCase = true)
            matchesStatus && matchesQuery
        }
    }
}
