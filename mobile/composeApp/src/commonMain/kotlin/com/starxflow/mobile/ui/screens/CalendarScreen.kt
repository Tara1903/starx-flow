package com.starxflow.mobile.ui.screens

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.CalendarToday
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Schedule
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
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.starxflow.mobile.PlatformBackHandler
import com.starxflow.mobile.ui.components.AppointmentTimePicker
import com.starxflow.mobile.ui.components.EmptyState
import com.starxflow.mobile.ui.components.GlassSurface
import com.starxflow.mobile.ui.components.GlassTier
import com.starxflow.mobile.ui.components.StarXAvatar
import com.starxflow.mobile.ui.components.StarXButton
import com.starxflow.mobile.ui.components.StarXCard
import com.starxflow.mobile.ui.components.StarXFilterChip
import com.starxflow.mobile.ui.components.StarXIconButton
import com.starxflow.mobile.ui.components.StarXTextField
import com.starxflow.mobile.ui.components.StatusIndicator
import com.starxflow.mobile.ui.theme.StarXBlack
import com.starxflow.mobile.ui.theme.StarXBorder
import com.starxflow.mobile.ui.theme.StarXBorderEmerald
import com.starxflow.mobile.ui.theme.StarXDarkSurface
import com.starxflow.mobile.ui.theme.StarXElevatedSurface
import com.starxflow.mobile.ui.theme.StarXFreshGreen
import com.starxflow.mobile.ui.theme.StarXGreen
import com.starxflow.mobile.ui.theme.StarXStatusActive
import com.starxflow.mobile.ui.theme.StarXStatusError
import com.starxflow.mobile.ui.theme.StarXStatusInfo
import com.starxflow.mobile.ui.theme.StarXStatusWarning
import com.starxflow.mobile.ui.theme.StarXTextMuted
import com.starxflow.mobile.ui.theme.StarXTextPrimary
import com.starxflow.mobile.ui.theme.StarXTextSecondary
import com.starxflow.mobile.ui.viewmodel.CalendarViewModel
import androidx.compose.runtime.LaunchedEffect
import kotlinx.datetime.Clock
import kotlinx.datetime.Instant
import kotlinx.datetime.TimeZone
import kotlinx.datetime.toLocalDateTime
import kotlin.time.Duration.Companion.hours

private fun appointmentLocalTime(value: String, zone: TimeZone) =
    runCatching { Instant.parse(value).toLocalDateTime(zone) }.getOrNull()

@Composable
fun CalendarScreen(
    viewModel: CalendarViewModel,
    modifier: Modifier = Modifier
) {
    val state by viewModel.uiState.collectAsState()
    var showBookingDialog by remember { mutableStateOf(false) }
    var expandedAppointmentId by remember { mutableStateOf<String?>(null) }
    var localValidationError by remember { mutableStateOf<String?>(null) }

    val now = Clock.System.now()
    val deviceZone = TimeZone.currentSystemDefault()
    fun defaultSlot(offsetHours: Long): Pair<Instant, Instant> {
        val start = now + offsetHours.hours
        val end = start + 1.hours
        return start to end
    }

    var customerNameInput by remember { mutableStateOf("") }
    var serviceNameInput by remember { mutableStateOf("") }
    var startTimeInput by remember { mutableStateOf(defaultSlot(1).first) }
    var endTimeInput by remember { mutableStateOf(defaultSlot(1).second) }

    PlatformBackHandler(enabled = showBookingDialog) {
        showBookingDialog = false
        viewModel.clearBookingError()
        localValidationError = null
    }

    val days = listOf("Today", "Tomorrow", "Next 7 Days", "Days 8–14")
    var selectedDayFilter by remember { mutableStateOf("Today") }

    var submitting by remember { mutableStateOf(false) }
    LaunchedEffect(state.isCreatingBooking, state.bookingError) {
        if (submitting && !state.isCreatingBooking) {
            submitting = false
            if (state.bookingError == null) {
                showBookingDialog = false
                customerNameInput = ""
                serviceNameInput = ""
            }
        }
    }
    val today = now.toLocalDateTime(deviceZone).date.toEpochDays()
    val displayedAppointments = state.appointments.filter { appointment ->
        val day = appointmentLocalTime(appointment.startTime, deviceZone)?.date?.toEpochDays()
        day != null && when (selectedDayFilter) {
            "Today" -> day == today
            "Tomorrow" -> day == today + 1
            "Next 7 Days" -> day in today until today + 7
            else -> day in today + 7 until today + 14
        }
    }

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
            Column {
                Text(
                    text = "Calendar & Bookings",
                    color = StarXTextPrimary,
                    fontSize = 22.sp,
                    fontWeight = FontWeight.Bold
                )
                Text(
                    text = "Schedule shown in ${deviceZone.id}",
                    color = StarXTextMuted,
                    fontSize = 12.sp
                )
            }

            StarXButton(
                text = "New Slot",
                onClick = { showBookingDialog = true },
                leadingIcon = Icons.Default.Add
            )
        }

        Spacer(modifier = Modifier.height(14.dp))

        // Agenda Timeframe Filter Chips
        LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            items(days) { day ->
                StarXFilterChip(
                    label = day,
                    isSelected = selectedDayFilter == day,
                    onClick = { selectedDayFilter = day }
                )
            }
        }

        Spacer(modifier = Modifier.height(14.dp))

        // Create Booking Bottom Sheet / Dialog
        AnimatedVisibility(
            visible = showBookingDialog,
            enter = fadeIn(),
            exit = fadeOut()
        ) {
            GlassSurface(
                tier = GlassTier.FOCAL,
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(bottom = 16.dp)
            ) {
                Column(
                    modifier = Modifier
                        .padding(16.dp)
                        .verticalScroll(rememberScrollState())
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = "Schedule Appointment",
                            color = StarXTextPrimary,
                            fontSize = 16.sp,
                            fontWeight = FontWeight.Bold
                        )
                        StarXIconButton(
                            icon = Icons.Default.Close,
                            onClick = { showBookingDialog = false }
                        )
                    }

                    Spacer(modifier = Modifier.height(10.dp))

                    LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        val presets = listOf(
                            "+1h (60m)" to 1L,
                            "+3h (60m)" to 3L,
                            "Tomorrow" to 24L,
                            "Next Week" to 168L
                        )
                        items(presets) { (label, offset) ->
                            StarXFilterChip(
                                label = label,
                                isSelected = false,
                                onClick = {
                                    val (s, e) = defaultSlot(offset)
                                    startTimeInput = s
                                    endTimeInput = e
                                    localValidationError = null
                                }
                            )
                        }
                    }

                    Spacer(modifier = Modifier.height(12.dp))

                    StarXTextField(
                        value = customerNameInput,
                        onValueChange = { customerNameInput = it },
                        placeholder = "Customer name (e.g. John Doe)",
                        modifier = Modifier.fillMaxWidth()
                    )

                    Spacer(modifier = Modifier.height(8.dp))

                    StarXTextField(
                        value = serviceNameInput,
                        onValueChange = { serviceNameInput = it },
                        placeholder = "Service / Consultation type",
                        modifier = Modifier.fillMaxWidth()
                    )

                    Spacer(modifier = Modifier.height(8.dp))

                    Text("Appointment times shown in ${deviceZone.id}", color = StarXTextSecondary, fontSize = 12.sp)
                    Spacer(modifier = Modifier.height(8.dp))
                    AppointmentTimePicker(
                        label = "Starts",
                        value = startTimeInput,
                        zone = deviceZone,
                        onValueChange = {
                            startTimeInput = it
                            if (endTimeInput <= it) endTimeInput = it + 1.hours
                            localValidationError = null
                        },
                        modifier = Modifier.fillMaxWidth()
                    )

                    Spacer(modifier = Modifier.height(8.dp))
                    AppointmentTimePicker(
                        label = "Ends",
                        value = endTimeInput,
                        zone = deviceZone,
                        onValueChange = {
                            endTimeInput = it
                            localValidationError = null
                        },
                        modifier = Modifier.fillMaxWidth()
                    )
                    Spacer(modifier = Modifier.height(14.dp))

                    (localValidationError ?: state.bookingError)?.let { error ->
                        Text(text = error, color = StarXStatusError, fontSize = 12.sp)
                        Spacer(modifier = Modifier.height(8.dp))
                    }
                    StarXButton(
                        text = if (submitting) "Saving appointment…" else "Save appointment",
                        onClick = {
                            if (customerNameInput.isBlank() || serviceNameInput.isBlank()) {
                                localValidationError = "Customer and service names are required."
                                return@StarXButton
                            }
                            if (endTimeInput <= startTimeInput) {
                                localValidationError = "Choose an end time after the start time."
                                return@StarXButton
                            }
                            localValidationError = null
                            if (!submitting) {
                                submitting = true
                                viewModel.createBooking(
                                    customerName = customerNameInput,
                                    customerPhone = null,
                                    serviceName = serviceNameInput,
                                    startTime = startTimeInput.toString(),
                                    endTime = endTimeInput.toString()
                                )
                            }
                        },
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            }
        }

        if (state.error != null) {
            Text(text = state.error.orEmpty(), color = StarXStatusError, fontSize = 12.sp)
        }
        if (displayedAppointments.isEmpty() && state.error == null && !state.isLoading) {
            EmptyState(
                title = "No Bookings Scheduled",
                description = "No saved appointments in this date range.",
                icon = Icons.Default.CalendarToday,
                actionButtonText = "Schedule Appointment",
                onActionClick = { showBookingDialog = true }
            )
        } else {
            LazyColumn(
                verticalArrangement = Arrangement.spacedBy(10.dp),
                modifier = Modifier.fillMaxSize()
            ) {
                items(displayedAppointments) { appt ->
                    val isExpanded = expandedAppointmentId == appt.id
                    val canUpdate = appt.status in setOf("scheduled", "confirmed")
                    StarXCard(
                        tier = GlassTier.SUBTLE,
                        onClick = {
                            expandedAppointmentId = if (isExpanded) null else appt.id
                        }
                    ) {
                        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    modifier = Modifier.weight(1f)
                                ) {
                                    Box(
                                        modifier = Modifier
                                            .size(42.dp)
                                            .clip(RoundedCornerShape(10.dp))
                                            .background(StarXGreen.copy(alpha = 0.12f))
                                            .border(1.dp, StarXBorderEmerald, RoundedCornerShape(10.dp)),
                                        contentAlignment = Alignment.Center
                                    ) {
                                        Icon(
                                            imageVector = Icons.Default.Schedule,
                                            contentDescription = null,
                                            tint = StarXGreen,
                                            modifier = Modifier.size(20.dp)
                                        )
                                    }

                                    Spacer(modifier = Modifier.width(12.dp))

                                    Column {
                                        Text(
                                            text = appt.customerName,
                                            color = StarXTextPrimary,
                                            fontSize = 14.sp,
                                            fontWeight = FontWeight.SemiBold
                                        )
                                        Spacer(modifier = Modifier.height(2.dp))
                                        Text(
                                            text = appt.serviceName,
                                            color = StarXTextSecondary,
                                            fontSize = 12.sp
                                        )
                                        Spacer(modifier = Modifier.height(2.dp))
                                        Text(
                                            text = appointmentLocalTime(appt.startTime, deviceZone)?.let {
                                                "${it.date} ${it.time.toString().take(5)}"
                                            } ?: "Appointment time unavailable",
                                            color = StarXGreen,
                                            fontSize = 11.sp,
                                            fontWeight = FontWeight.Medium
                                        )
                                    }
                                }

                                StatusIndicator(appt.status)
                            }

                            if (isExpanded && canUpdate) {
                                LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    if (appt.status == "scheduled") {
                                        item {
                                            StarXFilterChip(
                                                label = "Confirm",
                                                isSelected = true,
                                                onClick = { viewModel.updateAppointmentStatus(appt.id, "confirmed") }
                                            )
                                        }
                                    }
                                    item {
                                        StarXFilterChip(
                                            label = "Complete",
                                            isSelected = false,
                                            onClick = { viewModel.updateAppointmentStatus(appt.id, "completed") }
                                        )
                                    }
                                    item {
                                        StarXFilterChip(
                                            label = "Cancel",
                                            isSelected = false,
                                            onClick = { viewModel.updateAppointmentStatus(appt.id, "cancelled") }
                                        )
                                    }
                                }
                            }
                        }
                    }
                }

                item {
                    Spacer(modifier = Modifier.height(96.dp))
                }
            }
        }
    }
}
