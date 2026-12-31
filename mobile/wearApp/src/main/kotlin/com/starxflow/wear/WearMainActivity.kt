package com.starxflow.wear

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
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
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import com.google.firebase.FirebaseApp
import com.google.firebase.crashlytics.FirebaseCrashlytics
import com.google.firebase.messaging.FirebaseMessaging
import com.starxflow.designsystem.components.StarXBrandMark
import com.starxflow.designsystem.components.StarXIntelligenceCore
import com.starxflow.designsystem.theme.StarXLiquidTheme
import com.starxflow.designsystem.theme.StarXLiquidThemeMode
import com.starxflow.designsystem.tokens.StarXDarkColors
import com.starxflow.designsystem.tokens.StarXIntelligenceState
import com.starxflow.designsystem.tokens.StarXOrbIdentity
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

class WearMainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val secureStorage = SecureStorage(applicationContext)
        runCatching {
            if (FirebaseApp.getApps(applicationContext).isEmpty()) {
                FirebaseApp.initializeApp(applicationContext)
            }
            if (FirebaseApp.getApps(applicationContext).isNotEmpty()) {
                runCatching {
                    FirebaseCrashlytics.getInstance().setCustomKey("kmp_target", "wear_os")
                    FirebaseCrashlytics.getInstance().setCustomKey("app_version", BuildConfig.VERSION_NAME)
                }
                FirebaseMessaging.getInstance().token.addOnCompleteListener { task ->
                    if (task.isSuccessful) {
                        val tok = task.result
                        if (!tok.isNullOrBlank()) {
                            runCatching { secureStorage.putString(WearFirebaseMessagingService.KEY_WEAR_FCM_TOKEN, tok) }
                        }
                    }
                }
            }
        }
        WearFirebaseMessagingService.ensureChannel(applicationContext)
        val sessions = MobileSessionStore.createWithSecureStorage(secureStorage) {}
        val apiClient = StarXApiClient(sessions = sessions)
        val verticalsClient = StarXVerticalsApiClient(sessions = sessions)
        val previewFixture = BuildConfig.DEBUG && intent?.getBooleanExtra("starx_preview_fixture", false) == true

        setContent {
            StarXLiquidTheme(themeMode = StarXLiquidThemeMode.OLED) {
                StarXWearCompanionScreen(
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
 * StarX Liquid vNext — Glanceable Circular/Square Safe-Area Wear OS Companion.
 *
 * - Strictly 1 focal metric + max 2 compact centered stacked actions (fixes concept HTML clipping & 3-action rule!).
 * - Scrollable vertically for smaller round watches so zero buttons ever clip past bezel corners.
 * - Uses real `/api/mobile/v1/pairing` (`watch_companion` scope); high-risk approvals hand off to phone.
 */
@Composable
fun StarXWearCompanionScreen(
    secureStorage: SecureStorage,
    apiClient: StarXApiClient,
    verticalsClient: StarXVerticalsApiClient,
    previewFixture: Boolean = false
) {
    val scope = rememberCoroutineScope()
    val lifecycleOwner = LocalLifecycleOwner.current
    val isRound = LocalConfiguration.current.isScreenRound
    val hPad = if (isRound) 26.dp else 14.dp
    val vPad = if (isRound) 24.dp else 12.dp

    val deviceId = remember {
        secureStorage.getString("wear_device_id") ?: "wear-${UUID.randomUUID()}".also {
            secureStorage.putString("wear_device_id", it)
        }
    }
    var pairingToken by remember { mutableStateOf(secureStorage.getString("wear_pairing_token")) }
    var userCode by remember { mutableStateOf<String?>(null) }
    var primaryValue by remember { mutableStateOf(if (previewFixture) "2" else "—") }
    var primaryLabel by remember { mutableStateOf(if (previewFixture) "approvals · 3 tasks" else if (pairingToken != null) "Open tasks" else "Pair watch") }
    var status by remember { mutableStateOf(if (previewFixture) "Fixture Preview · Safe Handoff" else if (pairingToken != null) "Syncing…" else "Ready to pair") }
    var pairingJob by remember { mutableStateOf<Job?>(null) }

    LaunchedEffect(pairingToken, lifecycleOwner) {
        val tok = pairingToken ?: return@LaunchedEffect
        lifecycleOwner.repeatOnLifecycle(Lifecycle.State.STARTED) {
            while (true) {
                when (val r = withContext(Dispatchers.IO) { verticalsClient.verifyPairingToken(tok) }) {
                    is StarXResult.Success -> {
                        val m = r.data.displayMetrics
                        primaryValue = m?.openTasks?.toString() ?: "0"
                        primaryLabel = if (m != null) "tasks · ${m.upcomingBookings} bookings" else "Connected"
                        status = "Synced · Read-Only"
                    }
                    is StarXResult.Error -> {
                        if (r.statusCode in setOf(401, 403)) {
                            secureStorage.remove("wear_pairing_token")
                            pairingToken = null
                            primaryValue = "—"
                            primaryLabel = "Pair watch"
                            status = "Revoked"
                            break
                        } else {
                            status = "Offline"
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
            .verticalScroll(rememberScrollState())
            .padding(horizontal = hPad, vertical = vPad),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center
    ) {
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
            StarXBrandMark(Modifier.size(14.dp))
            Text("StarX", color = StarXDarkColors.textSecondary, fontSize = 11.sp, fontWeight = FontWeight.Medium)
        }
        Spacer(Modifier.height(4.dp))
        StarXIntelligenceCore(
            size = 28.dp,
            form = StarXOrbIdentity.PRISM,
            state = if (previewFixture || pairingToken != null) StarXIntelligenceState.AWAITING_APPROVAL else StarXIntelligenceState.IDLE
        )
        Spacer(Modifier.height(4.dp))

        // ONE focal metric (or pairing code)
        Text(
            text = userCode ?: primaryValue,
            color = StarXDarkColors.textPrimary,
            fontSize = if (userCode != null) 20.sp else 34.sp,
            fontWeight = FontWeight.SemiBold,
            style = TextStyle(fontFeatureSettings = "tnum"),
            textAlign = TextAlign.Center
        )
        Text(
            text = if (userCode != null) "Approve on phone" else "$primaryLabel · $status",
            color = StarXDarkColors.textMuted,
            fontSize = 10.sp,
            textAlign = TextAlign.Center
        )
        Spacer(Modifier.height(10.dp))

        // Max 2 compact centered actions (never destructive approval on watch!)
        if (pairingToken == null && !previewFixture) {
            Button(
                onClick = {
                    pairingJob?.cancel()
                    pairingJob = scope.launch {
                        status = "Requesting…"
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
                                userCode = code
                                status = "Enter on phone"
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
                                                status = "Expired"
                                                return@launch
                                            }
                                        }
                                        StarXResult.Loading -> Unit
                                    }
                                }
                                userCode = null
                                status = "Expired"
                            }
                            is StarXResult.Error -> {
                                userCode = null
                                status = "Offline · ${EnvironmentConfig.current.environment.key}"
                            }
                            StarXResult.Loading -> Unit
                        }
                    }
                },
                shape = RoundedCornerShape(999.dp),
                colors = ButtonDefaults.buttonColors(containerColor = StarXDarkColors.accent, contentColor = StarXDarkColors.onAccent),
                modifier = Modifier.fillMaxWidth(0.90f)
            ) {
                Text("Pair Watch", fontSize = 11.sp, fontWeight = FontWeight.SemiBold)
            }
        } else {
            Button(
                onClick = { status = "Review on phone" },
                shape = RoundedCornerShape(999.dp),
                colors = ButtonDefaults.buttonColors(containerColor = StarXDarkColors.accent, contentColor = StarXDarkColors.onAccent),
                modifier = Modifier.fillMaxWidth(0.90f)
            ) {
                Text("Review on phone", fontSize = 11.sp, fontWeight = FontWeight.SemiBold)
            }
            Spacer(Modifier.height(6.dp))
            OutlinedButton(
                onClick = { status = "Synced · Read-Only" },
                shape = RoundedCornerShape(999.dp),
                modifier = Modifier.fillMaxWidth(0.90f)
            ) {
                Text("Refresh", fontSize = 10.sp, color = StarXDarkColors.textPrimary)
            }
        }
    }
}
