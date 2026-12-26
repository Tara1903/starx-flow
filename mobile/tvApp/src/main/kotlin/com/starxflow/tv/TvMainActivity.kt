package com.starxflow.tv

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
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
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.starxflow.designsystem.tokens.StarXDarkColors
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
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle

class TvMainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val secureStorage = SecureStorage(applicationContext)
        val sessions = MobileSessionStore.createWithSecureStorage(secureStorage) {}
        val apiClient = StarXApiClient(sessions = sessions)
        val verticalsClient = StarXVerticalsApiClient(sessions = sessions)

        setContent {
            StarXTvDashboardScreen(
                secureStorage = secureStorage,
                apiClient = apiClient,
                verticalsClient = verticalsClient
            )
        }
    }
}

/**
 * 10-foot read-only Android TV display dashboard (D-706).
 * Uses real `/api/mobile/v1/pairing` (`tv_display_readonly`, 5-minute TTL, zero stored PII pre-pair)
 * and polls privacy-safe aggregate-only KPIs via `GET /api/mobile/v1/pairing/verify`.
 */
@Composable
fun StarXTvDashboardScreen(
    secureStorage: SecureStorage,
    apiClient: StarXApiClient,
    verticalsClient: StarXVerticalsApiClient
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
    var metrics by remember { mutableStateOf<TvDisplayMetricsDto?>(null) }
    var statusLabel by remember { mutableStateOf(if (pairingToken != null) "Paired • Live Telemetry" else "Awaiting Pairing") }
    var pairingHint by remember { mutableStateOf("Enter code in StarX Flow → Settings → Devices") }
    var pairingJob by remember { mutableStateOf<Job?>(null) }

    LaunchedEffect(pairingToken, lifecycleOwner) {
        val tok = pairingToken ?: return@LaunchedEffect
        lifecycleOwner.repeatOnLifecycle(Lifecycle.State.STARTED) {
            while (true) {
                when (val r = withContext(Dispatchers.IO) { verticalsClient.verifyPairingToken(tok) }) {
                    is StarXResult.Success -> {
                        metrics = r.data.displayMetrics
                        statusLabel = "Connected • Read-Only"
                    }
                    is StarXResult.Error -> {
                        if (r.statusCode in setOf(401, 403)) {
                            secureStorage.remove("tv_pairing_token")
                            pairingToken = null
                            metrics = null
                            statusLabel = "Revoked • Re-pair"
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
            .padding(horizontal = 48.dp, vertical = 36.dp),
        verticalArrangement = Arrangement.SpaceBetween
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column {
                Text("StarX Flow Live Display", color = StarXDarkColors.textPrimary, fontSize = 32.sp, fontWeight = FontWeight.Bold)
                Text("Read-only aggregate display • Zero customer PII • 10-foot D-pad interface", color = StarXDarkColors.textSecondary, fontSize = 15.sp)
            }
            Box(
                modifier = Modifier
                    .clip(RoundedCornerShape(16.dp))
                    .background(StarXDarkColors.elevatedSurface)
                    .border(1.dp, StarXDarkColors.accent.copy(alpha = 0.4f), RoundedCornerShape(16.dp))
                    .padding(horizontal = 20.dp, vertical = 12.dp)
            ) {
                Text(activeUserCode?.let { "CODE: $it" } ?: statusLabel, color = StarXDarkColors.accentOnSurface, fontSize = 18.sp, fontWeight = FontWeight.Bold, style = TextStyle(fontFeatureSettings = "tnum"))
            }
        }

        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(20.dp)) {
            TvMetricTile("Total Leads", metrics?.totalLeads?.toString() ?: "—", "Aggregate CRM count", Modifier.weight(1f))
            TvMetricTile("Upcoming Bookings", metrics?.upcomingBookings?.toString() ?: "—", "Confirmed & scheduled", Modifier.weight(1f))
            TvMetricTile("Open Tasks", metrics?.openTasks?.toString() ?: "—", "Workspace backlog", Modifier.weight(1f))
            TvMetricTile("Active Workflows", metrics?.activeWorkflows?.toString() ?: "—", "Live automations", Modifier.weight(1f))
        }

        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            Text(pairingHint, color = StarXDarkColors.textSecondary, fontSize = 15.sp)
            Button(
                onClick = {
                    pairingJob?.cancel()
                    pairingJob = scope.launch {
                        activeUserCode = null
                        pairingHint = "Requesting 5-minute single-use code via /api/mobile/v1/pairing…"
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
                                                pairingHint = "Paired successfully. Polling aggregate telemetry every 30s."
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
                colors = ButtonDefaults.buttonColors(containerColor = StarXDarkColors.accent)
            ) {
                Text(if (pairingToken == null) "Generate Pairing Code" else "Re-pair Display", color = StarXDarkColors.onAccent, fontSize = 16.sp)
            }
        }
    }
}

@Composable
private fun TvMetricTile(label: String, value: String, subtitle: String, modifier: Modifier = Modifier) {
    var focused by remember { mutableStateOf(false) }
    Column(
        modifier = modifier
            .clip(RoundedCornerShape(20.dp))
            .background(StarXDarkColors.contentSurface)
            .border(
                width = if (focused) 2.5.dp else 1.dp,
                color = if (focused) StarXDarkColors.glassFocusRing else StarXDarkColors.hairline,
                shape = RoundedCornerShape(20.dp)
            )
            .onFocusChanged { focused = it.isFocused }
            .focusable()
            .padding(24.dp)
    ) {
        Text(label, color = StarXDarkColors.textSecondary, fontSize = 16.sp)
        Spacer(Modifier.height(10.dp))
        Text(value, color = StarXDarkColors.textPrimary, fontSize = 44.sp, fontWeight = FontWeight.Bold, style = TextStyle(fontFeatureSettings = "tnum"))
        Text(subtitle, color = StarXDarkColors.textMuted, fontSize = 13.sp)
    }
}
