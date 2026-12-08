package com.starxflow.mobile.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Business
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.KeyboardArrowDown
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import com.starxflow.mobile.ui.theme.LocalStarXColors
import com.starxflow.mobile.ui.theme.StarXGreen
import com.starxflow.mobile.ui.theme.StarXStatusError
import com.starxflow.shared.core.StarXResult
import com.starxflow.shared.domain.model.IndustryPresetModel
import com.starxflow.shared.domain.model.IndustryRegistry
import com.starxflow.shared.domain.model.WorkspaceCustomIndustry
import kotlinx.coroutines.launch

@Composable
fun IndustryPickerField(
    selectedValue: String,
    selectedIndustryId: String? = null,
    customIndustries: List<WorkspaceCustomIndustry> = emptyList(),
    onSelect: (businessType: String, industryId: String, customIndustryId: String?) -> Unit,
    onCreateCustomIndustry: (suspend (name: String, parentCategoryId: String, description: String) -> StarXResult<WorkspaceCustomIndustry>)? = null,
    label: String = "Industry",
    modifier: Modifier = Modifier
) {
    val palette = LocalStarXColors.current
    val scope = rememberCoroutineScope()
    var pickerOpen by remember { mutableStateOf(false) }
    var customDialogOpen by remember { mutableStateOf(false) }
    var query by remember { mutableStateOf("") }
    var activeCategoryId by remember { mutableStateOf<String?>(null) }

    val resolvedPreset = remember(selectedIndustryId, selectedValue) {
        IndustryRegistry.resolveIndustry(selectedIndustryId) ?: IndustryRegistry.resolveIndustry(selectedValue)
    }
    val matchedCustom = remember(selectedIndustryId, selectedValue, customIndustries) {
        customIndustries.firstOrNull {
            it.id == selectedIndustryId?.removePrefix("custom:") ||
                it.name.equals(selectedValue, ignoreCase = true)
        }
    }
    val displayLabel = when {
        matchedCustom != null -> matchedCustom.name
        resolvedPreset != null -> resolvedPreset.label
        selectedValue.isNotBlank() -> selectedValue
        else -> "Select industry..."
    }
    val categoryBadge = when {
        matchedCustom != null -> "Custom · ${IndustryRegistry.categoryFor(matchedCustom.parentCategoryId)?.label ?: "Other"}"
        resolvedPreset != null -> IndustryRegistry.categoryFor(resolvedPreset.categoryId)?.label
        else -> null
    }

    Column(modifier = modifier.fillMaxWidth()) {
        Text(
            text = label,
            color = palette.textSecondary,
            fontSize = 12.sp,
            fontWeight = FontWeight.Medium,
            modifier = Modifier.padding(bottom = 6.dp)
        )
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(12.dp))
                .background(palette.recessedSurface)
                .border(1.dp, palette.border, RoundedCornerShape(12.dp))
                .clickable { pickerOpen = true }
                .padding(horizontal = 12.dp, vertical = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier.weight(1f)
            ) {
                Icon(Icons.Default.Business, contentDescription = null, tint = StarXGreen)
                Column {
                    Text(displayLabel, color = palette.textPrimary, fontSize = 14.sp, fontWeight = FontWeight.Medium)
                    if (!categoryBadge.isNullOrBlank()) {
                        Text(categoryBadge, color = palette.textSecondary, fontSize = 11.sp)
                    }
                }
            }
            Icon(Icons.Default.KeyboardArrowDown, contentDescription = "Choose industry", tint = palette.textSecondary)
        }
    }

    if (pickerOpen) {
        val searchHits = remember(query, activeCategoryId) {
            if (query.isNotBlank()) {
                IndustryRegistry.search(query, categoryId = null, limit = 60)
            } else {
                IndustryRegistry.search("", categoryId = activeCategoryId, limit = 200)
            }
        }
        val filteredCustom = remember(query, customIndustries) {
            if (query.isBlank()) customIndustries
            else customIndustries.filter { it.name.contains(query, ignoreCase = true) || it.description.contains(query, ignoreCase = true) }
        }

        Dialog(onDismissRequest = { pickerOpen = false }) {
            Surface(
                shape = RoundedCornerShape(20.dp),
                color = palette.cardSurface,
                modifier = Modifier.fillMaxWidth().heightIn(max = 560.dp)
            ) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text("Select business industry", color = palette.textPrimary, fontSize = 16.sp, fontWeight = FontWeight.Bold)
                        IconButton(onClick = { pickerOpen = false }) {
                            Icon(Icons.Default.Close, contentDescription = "Close", tint = palette.textSecondary)
                        }
                    }

                    OutlinedTextField(
                        value = query,
                        onValueChange = { query = it },
                        placeholder = { Text("Search dentist, garage, tuition, detailing...", fontSize = 12.sp) },
                        leadingIcon = { Icon(Icons.Default.Search, contentDescription = null) },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )

                    if (query.isBlank()) {
                        Row(
                            modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            StarXFilterChip(
                                label = "All (${IndustryRegistry.categories.size})",
                                isSelected = activeCategoryId == null,
                                onClick = { activeCategoryId = null }
                            )
                            IndustryRegistry.categories.forEach { cat ->
                                StarXFilterChip(
                                    label = cat.label,
                                    isSelected = activeCategoryId == cat.id,
                                    onClick = { activeCategoryId = cat.id }
                                )
                            }
                        }
                    }

                    LazyColumn(
                        modifier = Modifier.weight(1f, fill = false).heightIn(max = 320.dp),
                        verticalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        if (filteredCustom.isNotEmpty()) {
                            item {
                                Text(
                                    "Your Custom Business Types",
                                    color = StarXGreen,
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    modifier = Modifier.padding(vertical = 4.dp)
                                )
                            }
                            items(filteredCustom, key = { "c-${it.id}" }) { custom ->
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clip(RoundedCornerShape(10.dp))
                                        .clickable {
                                            onSelect(custom.name, "custom:${custom.id}", custom.id)
                                            pickerOpen = false
                                            query = ""
                                        }
                                        .padding(horizontal = 10.dp, vertical = 8.dp),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(custom.name, color = palette.textPrimary, fontSize = 13.sp, fontWeight = FontWeight.Medium)
                                        Text(
                                            "Custom · ${IndustryRegistry.categoryFor(custom.parentCategoryId)?.label ?: "Other"}",
                                            color = palette.textSecondary,
                                            fontSize = 11.sp
                                        )
                                    }
                                    if (matchedCustom?.id == custom.id) {
                                        Icon(Icons.Default.Check, contentDescription = null, tint = StarXGreen)
                                    }
                                }
                            }
                        }

                        items(searchHits, key = { it.id }) { preset: IndustryPresetModel ->
                            val catLabel = IndustryRegistry.categoryFor(preset.categoryId)?.label.orEmpty()
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(10.dp))
                                    .clickable {
                                        onSelect(preset.label, preset.id, null)
                                        pickerOpen = false
                                        query = ""
                                    }
                                    .padding(horizontal = 10.dp, vertical = 8.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(preset.label, color = palette.textPrimary, fontSize = 13.sp, fontWeight = FontWeight.Medium)
                                    Text(catLabel, color = palette.textSecondary, fontSize = 11.sp)
                                }
                                if (resolvedPreset?.id == preset.id) {
                                    Icon(Icons.Default.Check, contentDescription = null, tint = StarXGreen)
                                }
                            }
                        }
                    }

                    OutlinedButton(
                        onClick = { customDialogOpen = true },
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Icon(Icons.Default.Add, contentDescription = null, tint = StarXGreen)
                        Spacer(modifier = Modifier.padding(4.dp))
                        Text("Can't find your business? Add your own business type.", fontSize = 12.sp)
                    }
                }
            }
        }
    }

    if (customDialogOpen) {
        var customName by remember { mutableStateOf(query.trim()) }
        var customDesc by remember { mutableStateOf("") }
        var parentCatId by remember { mutableStateOf(activeCategoryId ?: "other") }
        var saving by remember { mutableStateOf(false) }
        var customError by remember { mutableStateOf<String?>(null) }

        AlertDialog(
            onDismissRequest = { if (!saving) customDialogOpen = false },
            title = { Text("Add your own business type", fontSize = 16.sp, fontWeight = FontWeight.Bold) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = customName,
                        onValueChange = { customName = it },
                        label = { Text("Business type name *") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                    Text("Parent category:", color = palette.textSecondary, fontSize = 11.sp)
                    Row(
                        modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        IndustryRegistry.categories.forEach { cat ->
                            StarXFilterChip(
                                label = cat.label,
                                isSelected = parentCatId == cat.id,
                                onClick = { parentCatId = cat.id }
                            )
                        }
                    }
                    OutlinedTextField(
                        value = customDesc,
                        onValueChange = { customDesc = it },
                        label = { Text("Brief description (optional)") },
                        maxLines = 3,
                        modifier = Modifier.fillMaxWidth()
                    )
                    customError?.let {
                        Text(it, color = StarXStatusError, fontSize = 12.sp)
                    }
                }
            },
            confirmButton = {
                TextButton(
                    enabled = !saving && customName.trim().length >= 2,
                    onClick = {
                        val trimmed = customName.trim()
                        if (onCreateCustomIndustry == null) {
                            onSelect(trimmed, "custom-industry", null)
                            customDialogOpen = false
                            pickerOpen = false
                            query = ""
                            return@TextButton
                        }
                        saving = true
                        customError = null
                        scope.launch {
                            when (val res = onCreateCustomIndustry(trimmed, parentCatId, customDesc.trim())) {
                                is StarXResult.Success -> {
                                    onSelect(res.data.name, "custom:${res.data.id}", res.data.id)
                                    customDialogOpen = false
                                    pickerOpen = false
                                    query = ""
                                }
                                is StarXResult.Error -> {
                                    customError = res.message
                                }
                                StarXResult.Loading -> Unit
                            }
                            saving = false
                        }
                    }
                ) {
                    Text(if (saving) "Saving..." else "Save & Select", color = StarXGreen)
                }
            },
            dismissButton = {
                TextButton(enabled = !saving, onClick = { customDialogOpen = false }) {
                    Text("Cancel")
                }
            }
        )
    }
}
