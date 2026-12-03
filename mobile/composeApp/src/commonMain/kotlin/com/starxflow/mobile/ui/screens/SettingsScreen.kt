package com.starxflow.mobile.ui.screens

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
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Business
import androidx.compose.material.icons.filled.Download
import androidx.compose.material.icons.filled.ExitToApp
import androidx.compose.material.icons.filled.Notifications
import androidx.compose.material.icons.filled.Palette
import androidx.compose.material.icons.filled.Shield
import androidx.compose.material.icons.filled.SwapHoriz
import androidx.compose.material.icons.filled.Sync
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import com.starxflow.mobile.ui.components.GlassTier
import com.starxflow.mobile.ui.components.StarXButton
import com.starxflow.mobile.ui.components.StarXCard
import com.starxflow.mobile.ui.components.StarXFilterChip
import com.starxflow.mobile.ui.components.StarXTextField
import com.starxflow.mobile.ui.theme.StarXBlack
import com.starxflow.mobile.ui.theme.StarXGreen
import com.starxflow.mobile.ui.theme.StarXStatusError
import com.starxflow.mobile.ui.theme.StarXTextMuted
import com.starxflow.mobile.ui.theme.StarXTextPrimary
import com.starxflow.mobile.ui.theme.StarXTextSecondary
import com.starxflow.mobile.ui.theme.StarXThemeMode
import com.starxflow.mobile.ui.viewmodel.SettingsViewModel
import com.starxflow.shared.core.Constants
import com.starxflow.shared.domain.model.User

@Composable
fun SettingsScreen(
    user: User?,
    viewModel: SettingsViewModel,
    themeMode: StarXThemeMode,
    onChangeThemeMode: (StarXThemeMode) -> Unit,
    telemetryConsent: Boolean,
    onChangeTelemetryConsent: (Boolean) -> Unit,
    onOpenNotificationsCenter: () -> Unit,
    onOpenWorkspacePicker: () -> Unit,
    onLogout: () -> Unit,
    modifier: Modifier = Modifier
) {
    val state by viewModel.uiState.collectAsState()
    val profile = state.profile?.takeIf { it.organizationId == user?.organizationId }
    LifecycleEventEffect(Lifecycle.Event.ON_RESUME) {
        viewModel.loadAll()
    }

    var nameInput by remember(profile?.userId, profile?.organizationId) {
        mutableStateOf(profile?.name ?: user?.name.orEmpty())
    }
    var businessNameInput by remember(profile?.organizationId) {
        mutableStateOf(profile?.businessName ?: user?.businessName.orEmpty())
    }
    var businessTypeInput by remember(profile?.organizationId) {
        mutableStateOf(profile?.businessType ?: user?.businessType.orEmpty())
    }
    var autonomyMode by remember(profile?.organizationId) {
        mutableStateOf(profile?.autonomyMode ?: "human")
    }
    var leadEnrichment by remember(profile?.organizationId) {
        mutableStateOf(profile?.leadEnrichment ?: true)
    }
    var selfTuning by remember(profile?.organizationId) {
        mutableStateOf(profile?.selfTuning ?: true)
    }
    var googleReviewUrl by remember(profile?.organizationId) {
        mutableStateOf(profile?.googleReviewUrl.orEmpty())
    }
    var widgetGreeting by remember(profile?.organizationId) {
        mutableStateOf(profile?.widgetGreeting.orEmpty())
    }

    LaunchedEffect(profile) {
        if (profile != null) {
            nameInput = profile.name
            businessNameInput = profile.businessName
            businessTypeInput = profile.businessType
            autonomyMode = profile.autonomyMode
            leadEnrichment = profile.leadEnrichment
            selfTuning = profile.selfTuning
            googleReviewUrl = profile.googleReviewUrl
            widgetGreeting = profile.widgetGreeting
        }
    }

    Column(
        modifier = modifier
            .fillMaxSize()
            .background(StarXBlack)
            .verticalScroll(rememberScrollState())
            .imePadding()
            .padding(horizontal = 20.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        Spacer(modifier = Modifier.height(8.dp))

        Text(
            text = "Account & Workspace",
            color = StarXTextPrimary,
            fontSize = 22.sp,
            fontWeight = FontWeight.Bold
        )
        Text(
            text = "Manage organization identity, AI behavior, appearance, and privacy",
            color = StarXTextMuted,
            fontSize = 12.sp
        )

        state.statusMessage?.let { msg ->
            Text(text = msg, color = StarXGreen, fontSize = 12.sp, fontWeight = FontWeight.Medium)
        }
        state.error?.let { err ->
            Text(text = err, color = StarXStatusError, fontSize = 12.sp)
        }

        // Workspace Switcher Card
        StarXCard(tier = GlassTier.PREMIUM) {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = user?.businessName ?: "Active Workspace",
                            color = StarXTextPrimary,
                            fontSize = 15.sp,
                            fontWeight = FontWeight.Bold
                        )
                        Text(
                            text = "${user?.email.orEmpty()} • Role: ${user?.role?.uppercase() ?: "OWNER"}",
                            color = StarXTextSecondary,
                            fontSize = 11.sp
                        )
                    }
                    profile?.plan?.let { plan ->
                        val planName = plan.replaceFirstChar { it.uppercase() }
                        Text(
                            text = "$planName plan",
                            color = StarXTextSecondary,
                            fontSize = 12.sp
                        )
                    }
                }

                StarXButton(
                    text = if (state.workspaces.size > 1) "Switch Workspace (${state.workspaces.size})" else "Workspaces (${state.workspaces.size.coerceAtLeast(1)})",
                    onClick = onOpenWorkspacePicker,
                    isSecondary = true,
                    leadingIcon = Icons.Default.SwapHoriz,
                    modifier = Modifier.fillMaxWidth()
                )
            }
        }

        // Appearance Theme Card
        StarXCard(tier = GlassTier.SUBTLE) {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    androidx.compose.material3.Icon(Icons.Default.Palette, contentDescription = null, tint = StarXGreen)
                    Text("Appearance (Emerald Glass)", color = StarXTextPrimary, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
                }
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    val modes = listOf(
                        StarXThemeMode.SYSTEM to "System",
                        StarXThemeMode.DARK to "Dark",
                        StarXThemeMode.LIGHT to "Light"
                    )
                    modes.forEach { (mode, label) ->
                        StarXFilterChip(
                            label = label,
                            isSelected = themeMode == mode,
                            onClick = { onChangeThemeMode(mode) },
                            modifier = Modifier.weight(1f)
                        )
                    }
                }
            }
        }

        // Business Profile & AI Autonomy Card
        StarXCard(tier = GlassTier.SUBTLE) {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    androidx.compose.material3.Icon(Icons.Default.Business, contentDescription = null, tint = StarXGreen)
                    Text("Organization Profile & AI Autonomy", color = StarXTextPrimary, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
                }

                StarXTextField(value = nameInput, onValueChange = { nameInput = it }, placeholder = "Your name", label = "Staff Name")
                StarXTextField(value = businessNameInput, onValueChange = { businessNameInput = it }, placeholder = "Business name", label = "Business Name")
                StarXTextField(value = businessTypeInput, onValueChange = { businessTypeInput = it }, placeholder = "Clinic, Agency, Commerce...", label = "Industry")

                Text("AI Reply Autonomy", color = StarXTextSecondary, fontSize = 12.sp, fontWeight = FontWeight.Medium)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    StarXFilterChip(
                        label = "Human Co-Pilot",
                        isSelected = autonomyMode == "human",
                        onClick = { autonomyMode = "human" },
                        modifier = Modifier.weight(1f)
                    )
                    StarXFilterChip(
                        label = "Autonomous Max",
                        isSelected = autonomyMode == "max",
                        onClick = { autonomyMode = "max" },
                        modifier = Modifier.weight(1f)
                    )
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("Automatic Lead Enrichment", color = StarXTextSecondary, fontSize = 12.sp)
                    Switch(checked = leadEnrichment, onCheckedChange = { leadEnrichment = it })
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("Adaptive Prompt Self-Tuning", color = StarXTextSecondary, fontSize = 12.sp)
                    Switch(checked = selfTuning, onCheckedChange = { selfTuning = it })
                }

                StarXTextField(
                    value = widgetGreeting,
                    onValueChange = { widgetGreeting = it },
                    placeholder = "Hi! How can we help today?",
                    label = "Web Chat Greeting"
                )
                StarXTextField(
                    value = googleReviewUrl,
                    onValueChange = { googleReviewUrl = it },
                    placeholder = "https://g.page/r/...",
                    label = "Google Review URL"
                )

                StarXButton(
                    text = if (state.isSaving) "Saving Settings…" else "Save Profile & AI Settings",
                    onClick = {
                        viewModel.saveProfile(
                            name = nameInput,
                            businessName = businessNameInput,
                            businessType = businessTypeInput,
                            autonomyMode = autonomyMode,
                            leadEnrichment = leadEnrichment,
                            selfTuning = selfTuning,
                            googleReviewUrl = googleReviewUrl,
                            widgetGreeting = widgetGreeting
                        )
                    },
                    isLoading = state.isSaving,
                    modifier = Modifier.fillMaxWidth()
                )
            }
        }

        // Meta Product Catalog (Read-Only AI Knowledge Source)
        StarXCard(tier = GlassTier.SUBTLE) {
            val catState = state.catalogStatus
            val selectedCats = catState?.catalogs?.filter { it.isSelected }.orEmpty()
            val errorCat = selectedCats.firstOrNull { !it.lastSyncError.isNullOrBlank() || it.syncStatus == "error" }
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("Meta Product Catalog", color = StarXTextPrimary, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
                    Text(
                        text = when {
                            errorCat != null -> "Sync Error"
                            catState?.connected == true && selectedCats.isNotEmpty() -> "Synced · ${catState.activeProductCount} items"
                            catState?.connected == true -> "Connected"
                            else -> "Not Connected"
                        },
                        color = if (errorCat != null) StarXStatusError else if (selectedCats.isNotEmpty()) StarXGreen else StarXTextMuted,
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Medium
                    )
                }
                Text(
                    text = when {
                        errorCat != null -> "Error on ${errorCat.name}: ${errorCat.lastSyncError.orEmpty()}"
                        selectedCats.isNotEmpty() -> "Active: ${selectedCats.joinToString { it.name }}"
                        catState?.connected == true -> "${catState.catalogs.size} catalog(s) discovered. Select one on the web dashboard to enable sync."
                        else -> "Connect a Meta Commerce Catalog on web settings for read-only AI product pricing, stock, and links."
                    },
                    color = if (errorCat != null) StarXStatusError else StarXTextMuted,
                    fontSize = 11.sp,
                    lineHeight = 16.sp
                )
                if (catState?.connected == true && selectedCats.isNotEmpty()) {
                    StarXButton(
                        text = if (state.isSyncingCatalog) "Syncing Catalog…" else "Sync Catalog Now",
                        onClick = { viewModel.syncCatalogNow() },
                        isLoading = state.isSyncingCatalog,
                        isSecondary = true,
                        leadingIcon = Icons.Default.Sync,
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            }
        }

        // Privacy, Notifications & GDPR Portability
        StarXCard(tier = GlassTier.SUBTLE) {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    androidx.compose.material3.Icon(Icons.Default.Shield, contentDescription = null, tint = StarXGreen)
                    Text("Privacy, Telemetry & GDPR Rights", color = StarXTextPrimary, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text("Diagnostics & Analytics", color = StarXTextPrimary, fontSize = 12.sp)
                        Text("Consent-controlled Crashlytics & zero-PII metrics", color = StarXTextMuted, fontSize = 10.sp)
                    }
                    Switch(checked = telemetryConsent, onCheckedChange = onChangeTelemetryConsent)
                }

                StarXButton(
                    text = "Push Notification Preferences",
                    onClick = onOpenNotificationsCenter,
                    isSecondary = true,
                    leadingIcon = Icons.Default.Notifications,
                    modifier = Modifier.fillMaxWidth()
                )

                StarXButton(
                    text = if (state.isExportingGdpr) "Generating GDPR Snapshot…" else "Export Workspace Data (GDPR Art. 20)",
                    onClick = { viewModel.requestGdprExport() },
                    isLoading = state.isExportingGdpr,
                    isSecondary = true,
                    leadingIcon = Icons.Default.Download,
                    modifier = Modifier.fillMaxWidth()
                )

                state.gdprSummary?.let { export ->
                    Text(
                        text = "Exported ${export.exportedAt.take(19)}: " +
                            "${export.leadsCount} leads, ${export.conversationsCount} conversations, " +
                            "${export.appointmentsCount} appointments, ${export.tasksCount} tasks, ${export.ordersCount} orders.",
                        color = StarXGreen,
                        fontSize = 11.sp,
                        lineHeight = 16.sp
                    )
                }
            }
        }

        // Support & Sign Out
        StarXCard(tier = GlassTier.SUBTLE) {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text("Support & Account Access", color = StarXTextPrimary, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
                Text(
                    text = "Passwordless OTP recovery & account assistance: ${Constants.SUPPORT_EMAIL}",
                    color = StarXTextMuted,
                    fontSize = 11.sp
                )
                StarXButton(
                    text = "Sign Out & Revoke Push Token",
                    onClick = onLogout,
                    isSecondary = true,
                    leadingIcon = Icons.Default.ExitToApp,
                    modifier = Modifier.fillMaxWidth()
                )
            }
        }

        Spacer(modifier = Modifier.height(96.dp))
    }
}
