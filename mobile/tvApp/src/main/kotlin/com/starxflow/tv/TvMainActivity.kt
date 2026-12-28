package com.starxflow.tv

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.focusable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import com.starxflow.designsystem.components.StarXBrandMark
import com.starxflow.designsystem.components.StarXHealthGauge
import com.starxflow.designsystem.components.StarXNativeAreaChart
import com.starxflow.designsystem.theme.StarXLiquidTheme
import com.starxflow.designsystem.theme.StarXLiquidThemeMode
import com.starxflow.designsystem.tokens.StarXDarkColors
import com.starxflow.designsystem.tokens.StarXMotionParams
import com.starxflow.designsystem.tokens.StarXSpacing
import com.starxflow.designsystem.motion.StarXMotion
import com.starxflow.shared.auth.MobileSessionStore
import com.starxflow.shared.auth.SecureStorage
import com.starxflow.shared.core.StarXResult
import com.starxflow.shared.data.network.PairingInitRequest
import com.starxflow.shared.data.network.StarXApiClient
import com.starxflow.shared.data.network.StarXVerticalsApiClient
import com.starxflow.shared.data.network.TvDisplayMetricsDto
import java.util.UUID
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

class TvMainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val secureStorage = SecureStorage(applicationContext)
        val sessions = MobileSessionStore.createWithSecureStorage(secureStorage) {}
        val apiClient = StarXApiClient(sessions = sessions)
        val verticalsClient = StarXVerticalsApiClient(sessions = sessions)
        val previewFixture = BuildConfig.DEBUG && intent?.getBooleanExtra("starx_preview_fixture", false) == true

        setContent {
            StarXLiquidTheme(themeMode = StarXLiquidThemeMode.OLED) {
                StarXTvDashboardScreen(
                    secureStorage = secureStorage,
                    apiClient = apiClient,
                    verticalsClient = verticalsClient,
                    previewFixture = previewFixture
                )
            }
        }
    }
}

/**
 * StarX Liquid vNext — 10-Foot Read-Only Android TV Mission Control.
 *
 * - Monitoring & presentation ONLY: zero editing, zero financials mutation, zero `...` menus!
 * - `56dp` safe overscan margins, `44sp` heading / `22–28sp` readable secondary text.
 * - Unstretched native Compose `Canvas` chart (kills HTML concept's smeared SVG!).
 * - D-pad focus ring + scale cap `<= 1.03x`.
 * - Periodic ±4dp pixel-shift burn-in mitigation while displaying.
 * - Real `/api/mobile/v1/pairing` (`tv_display_readonly`, zero stored PII pre-pair).
 */
@Composable
fun StarXTvDashboardScreen(
    secureStorage: SecureStorage,
    apiClient: StarXApiClient,
    verticalsClient: StarXVerticalsApiClient,
    previewFixture: Boolean = false
) {
    val scope = rememberCoroutineScope()
    val lifecycleOwner = LocalLifecycleOwner.current
    val deviceId = remember {
        secureStorage.getString("tv_device_id") ?: "tv-${UUID.randomUUID()}".also {
            secureStorage.putString("tv_device_id", it)
        }
    }
    var pairingToken by remember { mutableStateOf(secureStorage.getString("tv_pairing_token")) }
    var activeUserCode by remember { mutableStateOf<String?>(null) }
    var metrics by remember {
        mutableStateOf<TvDisplayMetricsDto?>(
            if (previewFixture) TvDisplayMetricsDto(totalLeads = 142, upcomingBookings = 28, openTasks = 3, activeWorkflows = 2)
            else null
        )
    }
    var statusLabel by remember { mutableStateOf(if (previewFixture) "Fixture Preview · Read-Only" else if (pairingToken != null) "Paired · Live Telemetry" else "Awaiting Pairing") }
    var pairingHint by remember { mutableStateOf("Approve display code on Phone or Desktop → Settings → Devices") }
    var pairingJob by remember { mutableStateOf<Job?>(null) }

    // Burn-in mitigation (±4dp subtle pixel drift every 2 minutes)
    var burnInStep by remember { mutableIntStateOf(0) }
    LaunchedEffect(Unit) {
        while (true) {
            delay(120_000L)
            burnInStep = (burnInStep + 1) % 4
        }
    }
    val shiftX = when (burnInStep) { 1 -> 3.dp; 2 -> -3.dp; 3 -> 2.dp; else -> 0.dp }
    val shiftY = when (burnInStep) { 1 -> 2.dp; 2 -> -2.dp; 3 -> 3.dp; else -> 0.dp }

    LaunchedEffect(pairingToken, lifecycleOwner) {
        val tok = pairingToken ?: return@LaunchedEffect
        lifecycleOwner.repeatOnLifecycle(Lifecycle.State.STARTED) {
            while (true) {
                when (val r = withContext(Dispatchers.IO) { verticalsClient.verifyPairingToken(tok) }) {
                    is StarXResult.Success -> {
                        metrics = r.data.displayMetrics
                        statusLabel = "Connected · Read-Only"
                    }
                    is StarXResult.Error -> {
                        if (r.statusCode in setOf(401, 403)) {
                            secureStorage.remove("tv_pairing_token")
                            pairingToken = null
                            metrics = null
                            statusLabel = "Revoked · Re-pair"
                            break
                        }
                        statusLabel = "Reconnecting…"
                    }
                    StarXResult.Loading -> Unit
                }
                delay(30_000L)
            }
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(StarXDarkColors.canvas)
            .offset(x = shiftX, y = shiftY)
            .padding(horizontal = StarXSpacing.tvGutter, vertical = 40.dp),
        verticalArrangement = Arrangement.SpaceBetween
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Row(horizontalArrangement = Arrangement.spacedBy(16.dp), verticalAlignment = Alignment.CenterVertically) {
                StarXBrandMark(Modifier.size(40.dp))
                Column {
                    Text("StarX Mission Control", color = StarXDarkColors.textPrimary, fontSize = 40.sp, fontWeight = FontWeight.SemiBold)
                    Text("Read-only aggregate display · Zero customer PII", color = StarXDarkColors.textSecondary, fontSize = 20.sp)
                }
            }
            Box(
                modifier = Modifier
                    .clip(RoundedCornerShape(18.dp))
                    .background(StarXDarkColors.elevatedSurface)
                    .border(1.5.dp, StarXDarkColors.accent.copy(alpha = 0.45f), RoundedCornerShape(18.dp))
                    .padding(horizontal = 24.dp, vertical = 14.dp)
            ) {
                Text(
                    activeUserCode?.let { "CODE: $it" } ?: statusLabel,
                    color = StarXDarkColors.accentOnSurface,
                    fontSize = 22.sp,
                    fontWeight = FontWeight.Bold,
                    style = TextStyle(fontFeatureSettings = "tnum")
                )
            }
        }

        // Four non-duplicated aggregate KPIs + Health Gauge (zero editing/overflow menus!)
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(24.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(
                modifier = Modifier.clip(RoundedCornerShape(22.dp)).background(StarXDarkColors.contentSurface).border(1.dp, StarXDarkColors.hairline, RoundedCornerShape(22.dp)).padding(20.dp),
                contentAlignment = Alignment.Center
            ) { StarXHealthGauge(score = if (metrics != null) 88 else 0, size = 112.dp, statusLabel = "HEALTH") }
            TvMetricTile("Total Leads", metrics?.totalLeads?.toString() ?: "—", "Aggregate CRM", Modifier.weight(1f))
            TvMetricTile("Bookings", metrics?.upcomingBookings?.toString() ?: "—", "Confirmed & scheduled", Modifier.weight(1f))
            TvMetricTile("Open Tasks", metrics?.openTasks?.toString() ?: "—", "Team backlog", Modifier.weight(1f))
            TvMetricTile("Automations", metrics?.activeWorkflows?.toString() ?: "—", "Active workflows", Modifier.weight(1f))
        }
        // AI Workforce Live Strip (read-only aggregate status)
        Row(
            modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(StarXDarkColors.elevatedSurface).border(1.dp, StarXDarkColors.hairline, RoundedCornerShape(16.dp)).padding(horizontal = 24.dp, vertical = 14.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                if (previewFixture) "AI Workforce:  Clara Active  ·  Atlas Waiting  ·  Nova Paused"
                else "AI Workforce:  Connect display to monitor live agent states",
                color = StarXDarkColors.textPrimary,
                fontSize = 18.sp,
                fontWeight = FontWeight.Medium
            )
            Text(
                if (previewFixture) "2 alerts awaiting phone/desktop review" else "Read-only · Zero PII",
                color = StarXDarkColors.textSecondary,
                fontSize = 16.sp
            )
        }

        // Unstretched native Canvas chart slot (shown when paired; honest idle state before pair!)
        if (metrics != null) {
            val base = (metrics!!.totalLeads.coerceAtLeast(10)).toDouble()
            val liveSeries = listOf(
                "Leads" to base,
                "Bookings" to metrics!!.upcomingBookings.toDouble(),
                "Tasks" to metrics!!.openTasks.toDouble(),
                "Flows" to metrics!!.activeWorkflows.toDouble()
            )
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(22.dp))
                    .background(StarXDarkColors.contentSurface)
                    .border(1.dp, StarXDarkColors.hairline, RoundedCornerShape(22.dp))
                    .padding(horizontal = 28.dp, vertical = 20.dp)
            ) {
                StarXNativeAreaChart(
                    primarySeries = liveSeries,
                    primaryLegend = "Workspace activity snapshot",
                    height = 170.dp,
                    readOnly = true,
                    axisFontSizeSp = 18f
                )
            }
        }

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(pairingHint, color = StarXDarkColors.textSecondary, fontSize = 18.sp)
            Button(
                onClick = {
                    pairingJob?.cancel()
                    pairingJob = scope.launch {
                        activeUserCode = null
                        pairingHint = "Requesting single-use pairing code…"
                        when (val init = withContext(Dispatchers.IO) {
                            apiClient.initPairing(
                                PairingInitRequest(
                                    deviceId = deviceId,
                                    deviceLabel = "Android TV Display",
                                    platform = "android_tv",
                                    pairingScope = "tv_display_readonly"
                                )
                            )
                        }) {
                            is StarXResult.Success -> {
                                activeUserCode = init.data.userCode
                                val devCode = init.data.deviceCode ?: return@launch
                                pairingHint = "Approve code ${init.data.userCode} on Phone or Desktop → Settings → Devices"
                                repeat(24) {
                                    delay((init.data.intervalSeconds.coerceAtLeast(5)) * 1000L)
                                    when (val ex = withContext(Dispatchers.IO) { apiClient.exchangePairing(devCode) }) {
                                        is StarXResult.Success -> {
                                            if (!ex.data.pairingToken.isNullOrBlank()) {
                                                val tok = ex.data.pairingToken!!
                                                secureStorage.putString("tv_pairing_token", tok)
                                                pairingToken = tok
                                                activeUserCode = null
                                                pairingHint = "Paired successfully · Polling every 30s (read-only)"
                                                return@launch
                                            }
                                        }
                                        is StarXResult.Error -> {
                                            if (ex.statusCode in setOf(404, 409)) {
                                                activeUserCode = null
                                                pairingHint = "Pairing code expired or revoked. Generate a fresh code."
                                                return@launch
                                            }
                                        }
                                        StarXResult.Loading -> Unit
                                    }
                                }
                                activeUserCode = null
                                pairingHint = "Code expired. Generate a fresh code."
                            }
                            is StarXResult.Error -> {
                                activeUserCode = null
                                pairingHint = "Could not reach StarX Flow backend: ${init.message}"
                            }
                            StarXResult.Loading -> Unit
                        }
                    }
                },
                colors = ButtonDefaults.buttonColors(containerColor = StarXDarkColors.accent, contentColor = StarXDarkColors.onAccent)
            ) {
                Text(if (pairingToken == null) "Generate Pairing Code" else "Re-pair Display", fontSize = 18.sp, fontWeight = FontWeight.SemiBold)
            }
        }
    }
}

@Composable
private fun TvMetricTile(label: String, value: String, subtitle: String, modifier: Modifier = Modifier) {
    var focused by remember { mutableStateOf(false) }
    val scale by animateFloatAsState(
        targetValue = if (focused) StarXMotion.TV_FOCUS_SCALE_CAP else 1f,
        animationSpec = tween(120),
        label = "tvFocus"
    )
    Column(
        modifier = modifier
            .graphicsLayer { scaleX = scale; scaleY = scale }
            .clip(RoundedCornerShape(22.dp))
            .background(StarXDarkColors.contentSurface)
            .border(
                width = if (focused) 3.dp else 1.dp,
                color = if (focused) StarXDarkColors.glassFocusRing else StarXDarkColors.hairline,
                shape = RoundedCornerShape(22.dp)
            )
            .onFocusChanged { focused = it.isFocused }
            .focusable()
            .padding(28.dp)
    ) {
        Text(label, color = StarXDarkColors.textSecondary, fontSize = 20.sp, fontWeight = FontWeight.Medium)
        Spacer(Modifier.height(10.dp))
        Text(value, color = StarXDarkColors.textPrimary, fontSize = 48.sp, fontWeight = FontWeight.SemiBold, style = TextStyle(fontFeatureSettings = "tnum"))
        Text(subtitle, color = StarXDarkColors.textMuted, fontSize = 16.sp)
    }
}
