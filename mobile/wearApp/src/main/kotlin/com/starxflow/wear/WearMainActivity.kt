package com.starxflow.wear

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.OutlinedButton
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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.starxflow.designsystem.tokens.StarXDarkColors
import com.starxflow.shared.auth.MobileSessionStore
import com.starxflow.shared.auth.SecureStorage
import com.starxflow.shared.core.EnvironmentConfig
import com.starxflow.shared.core.StarXResult
import com.starxflow.shared.data.network.PairingInitRequest
import com.starxflow.shared.data.network.StarXApiClient
import com.starxflow.shared.data.network.StarXVerticalsApiClient
import java.util.UUID
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle

class WearMainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val secureStorage = SecureStorage(applicationContext)
        val sessions = MobileSessionStore.createWithSecureStorage(secureStorage) {}
        val apiClient = StarXApiClient(sessions = sessions)
        val verticalsClient = StarXVerticalsApiClient(sessions = sessions)

        setContent {
            StarXWearCompanionScreen(
                secureStorage = secureStorage,
                apiClient = apiClient,
                verticalsClient = verticalsClient
            )
        }
    }
}

/**
 * Companion-only Wear OS surface (D-706).
 * Uses real `/api/mobile/v1/pairing` (`watch_companion` scope) + `/api/mobile/v1/pairing/verify`.
 * Enforces high/critical risk handoff to paired phone — never approves sensitive operations on watch.
 */
@Composable
fun StarXWearCompanionScreen(
    secureStorage: SecureStorage,
    apiClient: StarXApiClient,
    verticalsClient: StarXVerticalsApiClient
) {
    val scope = rememberCoroutineScope()
    val lifecycleOwner = LocalLifecycleOwner.current
    val deviceId = remember {
        secureStorage.getString("wear_device_id") ?: "wear-${UUID.randomUUID()}".also {
            secureStorage.putString("wear_device_id", it)
        }
    }
    var pairingToken by remember { mutableStateOf(secureStorage.getString("wear_pairing_token")) }
    var userCode by remember { mutableStateOf<String?>(null) }
    var status by remember { mutableStateOf(if (pairingToken != null) "Paired • Checking status…" else "Unpaired • Watch Companion") }
    var kpiSummary by remember { mutableStateOf("Pair via phone Settings → Devices") }
    var pairingJob by remember { mutableStateOf<Job?>(null) }

    LaunchedEffect(pairingToken, lifecycleOwner) {
        val tok = pairingToken ?: return@LaunchedEffect
        lifecycleOwner.repeatOnLifecycle(Lifecycle.State.STARTED) {
            while (true) {
                when (val r = withContext(Dispatchers.IO) { verticalsClient.verifyPairingToken(tok) }) {
                    is StarXResult.Success -> {
                        val m = r.data.displayMetrics
                        status = "Paired • Read-Only Sync"
                        kpiSummary = if (m != null) "${m.openTasks} tasks • ${m.upcomingBookings} bookings" else "Connected"
                    }
                    is StarXResult.Error -> {
                        if (r.statusCode in setOf(401, 403)) {
                            secureStorage.remove("wear_pairing_token")
                            pairingToken = null
                            status = "Pairing revoked • Re-pair"
                            break
                        } else {
                            status = "Offline • Retry later"
                        }
                    }
                    StarXResult.Loading -> Unit
                }
                delay(60_000L)
            }
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(StarXDarkColors.canvas)
            .padding(horizontal = 18.dp, vertical = 14.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center
    ) {
        Text("StarX Watch", color = StarXDarkColors.accentOnSurface, fontSize = 14.sp, fontWeight = FontWeight.Bold)
        Spacer(Modifier.height(4.dp))
        Text(status, color = StarXDarkColors.textPrimary, fontSize = 11.sp, textAlign = TextAlign.Center)
        Text(userCode ?: kpiSummary, color = StarXDarkColors.textSecondary, fontSize = 10.sp, textAlign = TextAlign.Center)
        Spacer(Modifier.height(8.dp))

        if (pairingToken == null) {
            Button(
                onClick = {
                    pairingJob?.cancel()
                    pairingJob = scope.launch {
                        status = "Requesting code…"
                        userCode = null
                        when (val init = withContext(Dispatchers.IO) {
                            apiClient.initPairing(
                                PairingInitRequest(
                                    deviceId = deviceId,
                                    deviceLabel = "Wear OS Watch",
                                    platform = "wear_os",
                                    pairingScope = "watch_companion"
                                )
                            )
                        }) {
                            is StarXResult.Success -> {
                                val code = init.data.userCode ?: return@launch
                                val devCode = init.data.deviceCode ?: return@launch
                                userCode = "Code: $code"
                                status = "Approve on phone"
                                repeat(18) {
                                    delay((init.data.intervalSeconds.coerceAtLeast(5)) * 1000L)
                                    when (val ex = withContext(Dispatchers.IO) { apiClient.exchangePairing(devCode) }) {
                                        is StarXResult.Success -> {
                                            if (!ex.data.pairingToken.isNullOrBlank()) {
                                                val tok = ex.data.pairingToken!!
                                                secureStorage.putString("wear_pairing_token", tok)
                                                pairingToken = tok
                                                userCode = null
                                                return@launch
                                            }
                                        }
                                        is StarXResult.Error -> {
                                            if (ex.statusCode in setOf(404, 409)) {
                                                userCode = null
                                                status = "Code expired or revoked • Retry"
                                                return@launch
                                            }
                                        }
                                        StarXResult.Loading -> Unit
                                    }
                                }
                                userCode = null
                                status = "Code expired • Retry"
                            }
                            is StarXResult.Error -> {
                                userCode = null
                                status = "Offline • ${EnvironmentConfig.current.environment.key}"
                            }
                            StarXResult.Loading -> Unit
                        }
                    }
                },
                shape = RoundedCornerShape(999.dp),
                colors = ButtonDefaults.buttonColors(containerColor = StarXDarkColors.accent),
                modifier = Modifier.fillMaxWidth()
            ) {
                Text("Pair Watch", fontSize = 11.sp, color = StarXDarkColors.onAccent)
            }
        } else {
            OutlinedButton(
                onClick = {
                    status = "Open on Phone for high-risk approvals"
                },
                shape = RoundedCornerShape(999.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Text("Open on Phone", fontSize = 10.sp, color = StarXDarkColors.textPrimary)
            }
        }
    }
}
