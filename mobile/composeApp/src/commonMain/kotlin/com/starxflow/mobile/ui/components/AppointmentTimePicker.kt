package com.starxflow.mobile.ui.components

import androidx.compose.foundation.layout.Column
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TimeInput
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.material3.rememberTimePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import kotlinx.datetime.Instant
import kotlinx.datetime.LocalDate
import kotlinx.datetime.LocalDateTime
import kotlinx.datetime.LocalTime
import kotlinx.datetime.TimeZone
import kotlinx.datetime.atStartOfDayIn
import kotlinx.datetime.toInstant
import kotlinx.datetime.toLocalDateTime

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AppointmentTimePicker(
    label: String,
    value: Instant,
    zone: TimeZone,
    onValueChange: (Instant) -> Unit,
    modifier: Modifier = Modifier
) {
    val local = value.toLocalDateTime(zone)
    var choosingDate by remember { mutableStateOf(false) }
    var chosenDate by remember { mutableStateOf<LocalDate?>(null) }

    StarXButton(
        text = "$label · ${local.date} ${local.time.toString().take(5)}",
        onClick = { choosingDate = true },
        modifier = modifier,
        isSecondary = true
    )

    if (choosingDate) {
        val datePicker = rememberDatePickerState(
            initialSelectedDateMillis = local.date.atStartOfDayIn(TimeZone.UTC).toEpochMilliseconds()
        )
        DatePickerDialog(
            onDismissRequest = { choosingDate = false },
            confirmButton = {
                TextButton(onClick = {
                    chosenDate = datePicker.selectedDateMillis?.let {
                        Instant.fromEpochMilliseconds(it).toLocalDateTime(TimeZone.UTC).date
                    }
                    choosingDate = false
                }, enabled = datePicker.selectedDateMillis != null) { Text("Choose time") }
            },
            dismissButton = { TextButton(onClick = { choosingDate = false }) { Text("Cancel") } }
        ) { DatePicker(state = datePicker) }
    }

    chosenDate?.let { date ->
        val time = rememberTimePickerState(local.hour, local.minute, is24Hour = true)
        val selected = LocalDateTime(date, LocalTime(time.hour, time.minute))
        val instant = selected.toInstant(zone)
        val isValid = instant.toLocalDateTime(zone) == selected
        AlertDialog(
            onDismissRequest = { chosenDate = null },
            title = { Text("$label time") },
            text = {
                Column {
                    TimeInput(state = time)
                    if (!isValid) Text("Choose a time outside the daylight saving clock change.")
                }
            },
            confirmButton = {
                TextButton(onClick = {
                    onValueChange(instant)
                    chosenDate = null
                }, enabled = isValid) { Text("Set time") }
            },
            dismissButton = { TextButton(onClick = { chosenDate = null }) { Text("Cancel") } }
        )
    }
}
