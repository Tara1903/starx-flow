package com.starxflow.mobile.ui.screens

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.DeleteOutline
import androidx.compose.material.icons.filled.RadioButtonUnchecked
import androidx.compose.material.icons.filled.TaskAlt
import androidx.compose.material3.Icon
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
import androidx.compose.ui.text.style.TextDecoration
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
import com.starxflow.mobile.ui.components.StarXTextField
import com.starxflow.mobile.ui.components.StatusIndicator
import com.starxflow.mobile.ui.theme.StarXBlack
import com.starxflow.mobile.ui.theme.StarXGreen
import com.starxflow.mobile.ui.theme.StarXStatusError
import com.starxflow.mobile.ui.theme.StarXTextMuted
import com.starxflow.mobile.ui.theme.StarXTextPrimary
import com.starxflow.mobile.ui.theme.StarXTextSecondary
import com.starxflow.mobile.ui.viewmodel.TasksViewModel

@Composable
fun TasksScreen(
    viewModel: TasksViewModel,
    modifier: Modifier = Modifier
) {
    val state by viewModel.uiState.collectAsState()
    var showCreateTask by remember { mutableStateOf(false) }

    var titleInput by remember { mutableStateOf("") }
    var descriptionInput by remember { mutableStateOf("") }
    var priorityInput by remember { mutableStateOf("medium") }

    PlatformBackHandler(enabled = showCreateTask) {
        showCreateTask = false
        viewModel.clearCreateError()
    }

    val statuses = listOf("All", "todo", "in_progress", "completed")
    val priorities = listOf("low", "medium", "high", "urgent")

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
                    text = "Operations Tasks",
                    color = StarXTextPrimary,
                    fontSize = 22.sp,
                    fontWeight = FontWeight.Bold
                )
                Text(
                    text = "${state.tasks.count { it.status != "completed" }} open • ${state.tasks.count { it.status == "completed" }} done",
                    color = StarXTextMuted,
                    fontSize = 12.sp
                )
            }
            StarXButton(
                text = "Add Task",
                onClick = { showCreateTask = !showCreateTask },
                leadingIcon = Icons.Default.Add
            )
        }

        AnimatedVisibility(
            visible = showCreateTask,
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
                            text = "Create Staff Task",
                            color = StarXTextPrimary,
                            fontSize = 16.sp,
                            fontWeight = FontWeight.Bold
                        )
                        StarXIconButton(
                            icon = Icons.Default.Close,
                            onClick = {
                                showCreateTask = false
                                viewModel.clearCreateError()
                            }
                        )
                    }

                    StarXTextField(value = titleInput, onValueChange = { titleInput = it }, placeholder = "Task title (e.g. Follow up VIP booking)")
                    StarXTextField(value = descriptionInput, onValueChange = { descriptionInput = it }, placeholder = "Notes or instructions (optional)")

                    Text("Priority", color = StarXTextSecondary, fontSize = 12.sp, fontWeight = FontWeight.Medium)
                    LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        items(priorities) { p ->
                            StarXFilterChip(
                                label = p.replaceFirstChar { it.uppercase() },
                                isSelected = priorityInput == p,
                                onClick = { priorityInput = p }
                            )
                        }
                    }

                    state.createError?.let { err ->
                        Text(text = err, color = StarXStatusError, fontSize = 12.sp)
                    }

                    StarXButton(
                        text = if (state.isCreating) "Saving Task…" else "Save Task",
                        onClick = {
                            viewModel.createTask(titleInput, descriptionInput, priorityInput) {
                                showCreateTask = false
                                titleInput = ""
                                descriptionInput = ""
                                priorityInput = "medium"
                            }
                        },
                        isLoading = state.isCreating,
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            }
        }

        Spacer(modifier = Modifier.height(12.dp))

        LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            items(statuses) { status ->
                val count = if (status == "All") null else {
                    val c = state.tasks.count { it.status.equals(status, ignoreCase = true) }
                    if (c > 0) c else null
                }
                val label = when (status) {
                    "todo" -> "To Do"
                    "in_progress" -> "In Progress"
                    "completed" -> "Completed"
                    else -> "All"
                }
                StarXFilterChip(
                    label = label,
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

        if (state.isLoading && state.tasks.isEmpty()) {
            LoadingState(message = "Loading workspace tasks...")
        } else if (state.filteredTasks.isEmpty()) {
            EmptyState(
                title = "No Tasks in View",
                description = "Create an action item for your team or switch status filter.",
                icon = Icons.Default.TaskAlt,
                actionButtonText = "Add Task",
                onActionClick = { showCreateTask = true }
            )
        } else {
            LazyColumn(verticalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxSize()) {
                items(state.filteredTasks, key = { it.id }) { task ->
                    val isDone = task.status == "completed"
                    StarXCard(tier = GlassTier.SUBTLE) {
                        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    modifier = Modifier
                                        .weight(1f)
                                        .clickable {
                                            val next = if (isDone) "todo" else "completed"
                                            viewModel.updateTaskStatus(task.id, next)
                                        }
                                ) {
                                    Icon(
                                        imageVector = if (isDone) Icons.Default.CheckCircle else Icons.Default.RadioButtonUnchecked,
                                        contentDescription = if (isDone) "Mark incomplete" else "Mark completed",
                                        tint = if (isDone) StarXGreen else StarXTextMuted,
                                        modifier = Modifier.size(22.dp)
                                    )
                                    Spacer(modifier = Modifier.size(10.dp))
                                    Column {
                                        Text(
                                            text = task.title,
                                            color = StarXTextPrimary,
                                            fontSize = 14.sp,
                                            fontWeight = FontWeight.SemiBold,
                                            textDecoration = if (isDone) TextDecoration.LineThrough else TextDecoration.None
                                        )
                                        if (!task.description.isNullOrBlank()) {
                                            Text(
                                                text = task.description.orEmpty(),
                                                color = StarXTextSecondary,
                                                fontSize = 12.sp
                                            )
                                        }
                                        val subtitle = buildString {
                                            append("Priority: ${task.priority.uppercase()}")
                                            if (!task.customerName.isNullOrBlank()) append(" • ${task.customerName}")
                                        }
                                        Text(
                                            text = subtitle,
                                            color = StarXTextMuted,
                                            fontSize = 11.sp
                                        )
                                    }
                                }

                                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                    StatusIndicator(task.status)
                                    Icon(
                                        imageVector = Icons.Default.DeleteOutline,
                                        contentDescription = "Delete task",
                                        tint = StarXTextMuted,
                                        modifier = Modifier
                                            .size(20.dp)
                                            .clickable { viewModel.deleteTask(task.id) }
                                    )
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
