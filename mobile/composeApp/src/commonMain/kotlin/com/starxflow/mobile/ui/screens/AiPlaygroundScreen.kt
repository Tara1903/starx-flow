package com.starxflow.mobile.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.starxflow.mobile.ui.components.GlassTier
import com.starxflow.mobile.ui.components.StarXButton
import com.starxflow.mobile.ui.components.StarXCard
import com.starxflow.mobile.ui.components.StarXFilterChip
import com.starxflow.mobile.ui.theme.StarXGreen
import com.starxflow.mobile.ui.theme.StarXStatusError
import com.starxflow.mobile.ui.theme.StarXStatusWarning
import com.starxflow.mobile.ui.theme.StarXTextSecondary
import com.starxflow.shared.core.StarXResult
import com.starxflow.shared.data.network.AgentPreviewResponse
import com.starxflow.shared.domain.model.IndustryRegistry
import kotlinx.coroutines.launch

@Composable
fun AiPlaygroundScreen(
    workspaceId: String,
    businessType: String = "General Business",
    previewAgentReply: suspend (String) -> StarXResult<AgentPreviewResponse>,
    modifier: Modifier = Modifier
) {
    val scope = rememberCoroutineScope()
    val resolvedIndustry = remember(businessType) { IndustryRegistry.resolveIndustry(businessType) }
    val industryLabel = resolvedIndustry?.label ?: businessType.ifBlank { "General Business" }
    val suggestedPrompts = remember(resolvedIndustry) {
        resolvedIndustry?.suggestedQuestions?.takeIf { it.isNotEmpty() }
            ?: listOf(
                "What services do you offer?",
                "What are your opening hours?",
                "How do I book an appointment?"
            )
    }
    var prompt by remember(workspaceId) { mutableStateOf("") }
    var preview by remember(workspaceId) { mutableStateOf<AgentPreviewResponse?>(null) }
    var error by remember(workspaceId) { mutableStateOf<String?>(null) }
    var running by remember(workspaceId) { mutableStateOf(false) }

    Column(
        modifier = modifier.fillMaxSize().imePadding().verticalScroll(rememberScrollState())
            .padding(start = 20.dp, end = 20.dp, top = 16.dp, bottom = 96.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Text("AI Playground", style = MaterialTheme.typography.headlineSmall)
        Text("Industry Intelligence active: $industryLabel", color = StarXGreen, style = MaterialTheme.typography.labelLarge)
        Text("Preview an industry-aware receptionist reply in this workspace. This simulation sends no customer messages and runs no tools.", color = StarXTextSecondary)
        suggestedPrompts.take(3).forEach { suggestion ->
            StarXFilterChip(
                label = suggestion,
                isSelected = prompt == suggestion,
                onClick = { prompt = suggestion }
            )
        }
        OutlinedTextField(
            value = prompt,
            onValueChange = { if (it.length <= 4000) prompt = it },
            label = { Text("Customer prompt") },
            placeholder = { Text("Enter a sample customer question") },
            minLines = 3,
            maxLines = 7,
            modifier = Modifier.fillMaxWidth()
        )
        StarXButton(
            text = "Generate preview",
            enabled = prompt.isNotBlank() && !running,
            isLoading = running,
            onClick = {
                val request = prompt
                running = true
                preview = null
                error = null
                scope.launch {
                    try {
                        when (val result = previewAgentReply(request)) {
                            is StarXResult.Success -> preview = result.data
                            is StarXResult.Error -> error = result.message
                            StarXResult.Loading -> Unit
                        }
                    } finally {
                        running = false
                    }
                }
            },
            modifier = Modifier.fillMaxWidth()
        )
        error?.let { Text(it, color = StarXStatusError) }
        preview?.let { result ->
            StarXCard(tier = GlassTier.PREMIUM) {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Simulated reply", style = MaterialTheme.typography.titleMedium)
                    when (result.providerMode) {
                        "rule_fallback" -> Text("Rule-based fallback", color = StarXStatusWarning)
                        "live_model" -> result.provider?.let { Text(it, color = StarXTextSecondary) }
                    }
                    Text(result.reply)
                    if (result.requiresHumanHandoff) {
                        Text(result.handoffReason ?: "The simulation recommends human follow-up.", color = StarXStatusWarning)
                    }
                }
            }
        }
    }
}
