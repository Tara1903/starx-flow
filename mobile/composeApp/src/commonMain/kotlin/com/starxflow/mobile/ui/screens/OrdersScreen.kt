package com.starxflow.mobile.ui.screens

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.ShoppingBag
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.starxflow.mobile.PlatformBackHandler
import com.starxflow.mobile.ui.components.EmptyState
import com.starxflow.mobile.ui.components.GlassSurface
import com.starxflow.mobile.ui.components.GlassTier
import com.starxflow.mobile.ui.components.LoadingState
import com.starxflow.mobile.ui.components.StarXButton
import com.starxflow.mobile.ui.components.StarXCard
import com.starxflow.mobile.ui.components.StarXFilterChip
import com.starxflow.mobile.ui.components.StarXIconButton
import com.starxflow.mobile.ui.components.StarXSearchBar
import com.starxflow.mobile.ui.components.StarXTextField
import com.starxflow.mobile.ui.components.StatusIndicator
import com.starxflow.mobile.ui.theme.StarXBlack
import com.starxflow.mobile.ui.theme.StarXGreen
import com.starxflow.mobile.ui.theme.StarXStatusError
import com.starxflow.mobile.ui.theme.StarXTextMuted
import com.starxflow.mobile.ui.theme.StarXTextPrimary
import com.starxflow.mobile.ui.theme.StarXTextSecondary
import com.starxflow.mobile.ui.viewmodel.OrdersViewModel

@Composable
fun OrdersScreen(
    viewModel: OrdersViewModel,
    modifier: Modifier = Modifier
) {
    val state by viewModel.uiState.collectAsState()
    var showCreateOrder by remember { mutableStateOf(false) }
    var expandedOrderId by remember { mutableStateOf<String?>(null) }

    var customerName by remember { mutableStateOf("") }
    var customerPhone by remember { mutableStateOf("") }
    var itemName by remember { mutableStateOf("") }
    var qtyText by remember { mutableStateOf("1") }
    var priceText by remember { mutableStateOf("") }

    PlatformBackHandler(enabled = showCreateOrder) {
        showCreateOrder = false
        viewModel.clearCreateError()
    }

    val statuses = listOf("All", "pending", "processing", "completed", "cancelled")

    Column(
        modifier = modifier
            .fillMaxSize()
            .background(StarXBlack)
            .imePadding()
            .padding(horizontal = 20.dp)
    ) {
        Spacer(modifier = Modifier.height(14.dp))

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = "Orders & Fulfillment",
                    color = StarXTextPrimary,
                    fontSize = 22.sp,
                    fontWeight = FontWeight.Bold
                )
                Text(
                    text = "${state.orders.size} orders in workspace",
                    color = StarXTextMuted,
                    fontSize = 12.sp
                )
            }
            StarXButton(
                text = "New Order",
                onClick = { showCreateOrder = !showCreateOrder },
                leadingIcon = Icons.Default.Add
            )
        }

        AnimatedVisibility(
            visible = showCreateOrder,
            enter = fadeIn(),
            exit = fadeOut()
        ) {
            GlassSurface(
                tier = GlassTier.FOCAL,
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 12.dp)
            ) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = "Create Workspace Order",
                            color = StarXTextPrimary,
                            fontSize = 16.sp,
                            fontWeight = FontWeight.Bold
                        )
                        StarXIconButton(
                            icon = Icons.Default.Close,
                            onClick = {
                                showCreateOrder = false
                                viewModel.clearCreateError()
                            }
                        )
                    }

                    StarXTextField(value = customerName, onValueChange = { customerName = it }, placeholder = "Customer full name")
                    StarXTextField(value = customerPhone, onValueChange = { customerPhone = it }, placeholder = "Customer phone (optional)")
                    StarXTextField(value = itemName, onValueChange = { itemName = it }, placeholder = "Product or service item")
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        StarXTextField(
                            value = qtyText,
                            onValueChange = { qtyText = it },
                            placeholder = "Qty",
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                            modifier = Modifier.weight(1f)
                        )
                        StarXTextField(
                            value = priceText,
                            onValueChange = { priceText = it },
                            placeholder = "Unit price (EUR)",
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                            modifier = Modifier.weight(2f)
                        )
                    }

                    state.createError?.let { err ->
                        Text(text = err, color = StarXStatusError, fontSize = 12.sp)
                    }

                    StarXButton(
                        text = if (state.isCreating) "Saving Order…" else "Create Order",
                        onClick = {
                            viewModel.createOrder(customerName, customerPhone, itemName, qtyText, priceText) {
                                showCreateOrder = false
                                customerName = ""
                                customerPhone = ""
                                itemName = ""
                                qtyText = "1"
                                priceText = ""
                            }
                        },
                        isLoading = state.isCreating,
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            }
        }

        Spacer(modifier = Modifier.height(12.dp))

        StarXSearchBar(
            value = state.searchQuery,
            onValueChange = { viewModel.setSearchQuery(it) },
            placeholder = "Search order number or customer...",
            leadingIcon = Icons.Default.Search,
            modifier = Modifier.fillMaxWidth()
        )

        Spacer(modifier = Modifier.height(10.dp))

        LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            items(statuses) { status ->
                val count = if (status == "All") null else {
                    val c = state.orders.count { it.status.equals(status, ignoreCase = true) }
                    if (c > 0) c else null
                }
                StarXFilterChip(
                    label = status.replaceFirstChar { it.uppercase() },
                    isSelected = state.selectedStatus == status,
                    onClick = { viewModel.setStatusFilter(status) },
                    badgeCount = count
                )
            }
        }

        state.error?.let { err ->
            Spacer(modifier = Modifier.height(8.dp))
            Text(text = err, color = StarXStatusError, fontSize = 12.sp)
        }

        Spacer(modifier = Modifier.height(12.dp))

        if (state.isLoading && state.orders.isEmpty()) {
            LoadingState(message = "Loading workspace orders...")
        } else if (state.filteredOrders.isEmpty()) {
            EmptyState(
                title = "No Orders Found",
                description = "Create a customer order or switch the active fulfillment filter.",
                icon = Icons.Default.ShoppingBag,
                actionButtonText = "New Order",
                onActionClick = { showCreateOrder = true }
            )
        } else {
            LazyColumn(verticalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxSize()) {
                items(state.filteredOrders, key = { it.id }) { order ->
                    val expanded = expandedOrderId == order.id
                    StarXCard(
                        tier = GlassTier.SUBTLE,
                        onClick = { expandedOrderId = if (expanded) null else order.id }
                    ) {
                        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = "${order.orderNumber} • ${order.customerName}",
                                        color = StarXTextPrimary,
                                        fontSize = 14.sp,
                                        fontWeight = FontWeight.SemiBold
                                    )
                                    val summary = order.items.joinToString(", ") { "${it.quantity}× ${it.name}" }
                                        .ifBlank { "${order.items.size} items" }
                                    Text(
                                        text = summary,
                                        color = StarXTextSecondary,
                                        fontSize = 12.sp
                                    )
                                    Text(
                                        text = "${order.currency} ${order.totalAmount} • ${order.paymentStatus}",
                                        color = StarXGreen,
                                        fontSize = 11.sp,
                                        fontWeight = FontWeight.SemiBold
                                    )
                                }
                                StatusIndicator(order.status)
                            }

                            if (expanded) {
                                LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    listOf("pending", "processing", "completed", "cancelled").forEach { nextStatus ->
                                        item {
                                            StarXFilterChip(
                                                label = nextStatus.replaceFirstChar { it.uppercase() },
                                                isSelected = order.status.equals(nextStatus, ignoreCase = true),
                                                onClick = {
                                                    if (!order.status.equals(nextStatus, ignoreCase = true)) {
                                                        viewModel.updateOrderStatus(order.id, nextStatus)
                                                    }
                                                }
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
                item { Spacer(modifier = Modifier.height(96.dp)) }
            }
        }
    }
}
