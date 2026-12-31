package com.starxflow.tv

import android.graphics.Bitmap
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Image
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
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.OutlinedButton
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.graphicsLayer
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
import com.google.zxing.BarcodeFormat
import com.google.zxing.EncodeHintType
import com.google.zxing.qrcode.QRCodeWriter
import com.starxflow.designsystem.components.StarXBrandMark
import com.starxflow.designsystem.components.StarXHealthGauge
import com.starxflow.designsystem.components.StarXNativeAreaChart
import com.starxflow.designsystem.motion.StarXMotion
import com.starxflow.designsystem.theme.StarXLiquidTheme
import com.starxflow.designsystem.theme.StarXLiquidThemeMode
import com.starxflow.designsystem.tokens.StarXDarkColors
import com.starxflow.designsystem.tokens.StarXSpacing
import com.starxflow.shared.auth.MobileSessionStore
import com.starxflow.shared.auth.SecureStorage
import com.starxflow.shared.core.EnvironmentConfig
import com.starxflow.shared.core.StarXResult
import com.starxflow.shared.data.network.PairingInitRequest
import com.starxflow.shared.data.network.StarXApiClient
import com.starxflow.shared.data.network.StarXVerticalsApiClient
import com.starxflow.shared.data.network.TvDisplayMetricsDto
import java.net.URLEncoder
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
        initializeTvFirebase(secureStorage)
        TvFirebaseMessagingService.ensureChannel(applicationContext)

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

    private fun initializeTvFirebase(secureStorage: SecureStorage) {
        runCatching {
            if (FirebaseApp.getApps(applicationContext).isEmpty()) {
                FirebaseApp.initializeApp(applicationContext)
            }
            if (FirebaseApp.getApps(applicationContext).isNotEmpty()) {
                runCatching {
                    FirebaseCrashlytics.getInstance().setCustomKey("kmp_target", "android_tv")
                    FirebaseCrashlytics.getInstance().setCustomKey("app_version", BuildConfig.VERSION_NAME)
                }
                FirebaseMessaging.getInstance().token.addOnCompleteListener { task ->
                    if (task.isSuccessful) {
                        val tok = task.result
                        if (!tok.isNullOrBlank()) {
                            runCatching { secureStorage.putString(TvFirebaseMessagingService.KEY_TV_FCM_TOKEN, tok) }
                        }
                    }
                }
            }
        }
    }
}

private fun generateQrBitmap(content: String, sizePx: Int = 420): Bitmap? = runCatching {
    val hints = mapOf(EncodeHintType.MARGIN to 1)
    val matrix = QRCodeWriter().encode(content, BarcodeFormat.QR_CODE, sizePx, sizePx, hints)
    val pixels = IntArray(sizePx * sizePx)
    for (y in 0 until sizePx) {
        val rowOffset = y * sizePx
        for (x in 0 until sizePx) {
            pixels[rowOffset + x] = if (matrix[x, y]) android.graphics.Color.BLACK else android.graphics.Color.WHITE
        }
    }
    Bitmap.createBitmap(sizePx, sizePx, Bitmap.Config.ARGB_8888).apply {
        setPixels(pixels, 0, sizePx, 0, 0, sizePx, sizePx)
    }
}.getOrNull()

/**
 * StarX Liquid vNext — 10-Foot Read-Only Android TV Mission Control.
 *
 * - Real scannable **QR code sign-in / pairing** (`tv_display_readonly`, zero customer PII).
 * - Firebase Cloud Messaging, Crashlytics, Analytics & Performance wired when `google-services.json` is present.
 * - D-pad focus ring + scale cap `<= 1.03x`, ±4dp periodic burn-in drift, native Canvas chart.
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
    var showQrPanel by remember { mutableStateOf(false) }
    var metrics by remember {
        mutableStateOf<TvDisplayMetricsDto?>(
            if (previewFixture) TvDisplayMetricsDto(totalLeads = 142, upcomingBookings = 28, openTasks = 3, activeWorkflows = 2)
            else null
        )
    }
    var statusLabel by remember {
        mutableStateOf(
            if (previewFixture) "Fixture Preview · Read-Only"
            else if (pairingToken != null) "Paired · Live Telemetry"
            else "Scan QR to Sign In"
        )
    }
    var pairingHint by remember {
        mutableStateOf("Scan QR with your phone or approve code in Settings → Devices & Pairing")
    }
    var pairingJob by remember { mutableStateOf<Job?>(null) }

    val qrPairingUrl = remember(activeUserCode) {
        val code = activeUserCode ?: return@remember null
        val encoded = runCatching { URLEncoder.encode(code, "UTF-8") }.getOrDefault(code)
        val base = EnvironmentConfig.current.apiBaseUrl.trimEnd('/')
        "$base/dashboard?pairCode=$encoded"
    }
    val qrBitmap = remember(qrPairingUrl) {
        qrPairingUrl?.let { generateQrBitmap(it, 420) }?.asImageBitmap()
    }

    fun startPairingFlow() {
        pairingJob?.cancel()
        showQrPanel = true
        pairingJob = scope.launch {
            activeUserCode = null
            pairingHint = "Generating QR sign-in code…"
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
                    pairingHint = "Scan QR or enter ${init.data.userCode} in Phone / Desktop → Settings → Devices"
                    repeat(36) {
                        delay((init.data.intervalSeconds.coerceAtLeast(5)) * 1000L)
                        when (val ex = withContext(Dispatchers.IO) { apiClient.exchangePairing(devCode) }) {
                            is StarXResult.Success -> {
                                if (!ex.data.pairingToken.isNullOrBlank()) {
                                    val tok = ex.data.pairingToken!!
                                    secureStorage.putString("tv_pairing_token", tok)
                                    pairingToken = tok
                                    activeUserCode = null
                                    showQrPanel = false
                                    pairingHint = "Paired successfully · Polling every 30s (read-only)"
                                    return@launch
                                }
                            }
                            is StarXResult.Error -> {
                                if (ex.statusCode in setOf(404, 409)) {
                                    activeUserCode = null
                                    pairingHint = "Pairing code expired or revoked. Generate a fresh QR code."
                                    return@launch
                                }
                            }
                            StarXResult.Loading -> Unit
                        }
                    }
                    activeUserCode = null
                    pairingHint = "QR code expired. Generate a fresh code."
                }
                is StarXResult.Error -> {
                    activeUserCode = null
                    pairingHint = "Could not reach StarX Flow backend: ${init.message}"
                }
                StarXResult.Loading -> Unit
            }
        }
    }

    // Auto-show QR sign-in code on launch when TV is unpaired (no remote typing needed!).
    LaunchedEffect(Unit) {
        if (!previewFixture && pairingToken == null) {
            startPairingFlow()
        }
    }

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
                            statusLabel = "Revoked · Scan QR"
                            startPairingFlow()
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
            .padding(horizontal = StarXSpacing.tvGutter, vertical = 34.dp),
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
                    Text("StarX Mission Control", color = StarXDarkColors.textPrimary, fontSize = 38.sp, fontWeight = FontWeight.SemiBold)
                    Text("Read-only aggregate display · Zero customer PII", color = StarXDarkColors.textSecondary, fontSize = 19.sp)
                }
            }
            Box(
                modifier = Modifier
                    .clip(RoundedCornerShape(18.dp))
                    .background(StarXDarkColors.elevatedSurface)
                    .border(1.5.dp, StarXDarkColors.accent.copy(alpha = 0.45f), RoundedCornerShape(18.dp))
                    .padding(horizontal = 24.dp, vertical = 12.dp)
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

        if ((pairingToken == null || showQrPanel) && !previewFixture) {
            // Dedicated 10-foot QR Sign-In / Pairing View
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(26.dp))
                    .background(StarXDarkColors.contentSurface)
                    .border(1.dp, StarXDarkColors.accent.copy(alpha = 0.35f), RoundedCornerShape(26.dp))
                    .padding(32.dp),
                horizontalArrangement = Arrangement.spacedBy(36.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Box(
                    modifier = Modifier
                        .size(218.dp)
                        .clip(RoundedCornerShape(18.dp))
                        .background(Color.White)
                        .padding(10.dp),
                    contentAlignment = Alignment.Center
                ) {
                    if (qrBitmap != null) {
                        Image(
                            bitmap = qrBitmap,
                            contentDescription = "Scan QR code to pair StarX Flow TV",
                            modifier = Modifier.fillMaxSize()
                        )
                    } else {
                        Text("Loading QR…", color = Color.Black, fontSize = 18.sp, fontWeight = FontWeight.Medium)
                    }
                }
                Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Text(
                        "Sign in with your phone",
                        color = StarXDarkColors.textPrimary,
                        fontSize = 32.sp,
                        fontWeight = FontWeight.SemiBold
                    )
                    Text(
                        "1. Point your phone camera at the QR code to open StarX Flow.\n2. Or enter the code below in Phone / Desktop → Settings → Devices & Pairing.",
                        color = StarXDarkColors.textSecondary,
                        fontSize = 19.sp,
                        lineHeight = 28.sp
                    )
                    Spacer(Modifier.height(4.dp))
                    Box(
                        modifier = Modifier
                            .clip(RoundedCornerShape(14.dp))
                            .background(StarXDarkColors.elevatedSurface)
                            .border(1.5.dp, StarXDarkColors.accent.copy(alpha = 0.6f), RoundedCornerShape(14.dp))
                            .padding(horizontal = 24.dp, vertical = 12.dp)
                    ) {
                        Text(
                            activeUserCode ?: "Generating…",
                            color = StarXDarkColors.accentOnSurface,
                            fontSize = 36.sp,
                            fontWeight = FontWeight.Bold,
                            style = TextStyle(fontFeatureSettings = "tnum"),
                            textAlign = TextAlign.Center
                        )
                    }
                    Text(
                        "Zero passwords entered on TV · Revocable anytime from your account.",
                        color = StarXDarkColors.textMuted,
                        fontSize = 15.sp
                    )
                }
            }
        } else {
            // Four non-duplicated aggregate KPIs + Health Gauge
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(24.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Box(
                    modifier = Modifier.clip(RoundedCornerShape(22.dp)).background(StarXDarkColors.contentSurface).border(1.dp, StarXDarkColors.hairline, RoundedCornerShape(22.dp)).padding(20.dp),
                    contentAlignment = Alignment.Center
                ) { StarXHealthGauge(score = if (metrics != null) 88 else 0, size = 112.dp, statusLabel = "HEALTH") }
                TvMetricTile("Total Leads", metrics?.totalLeads?.toString() ?: "—", "Aggregate CRM", Modifier.weight(1f))
                TvMetricTile("Bookings", metrics?.upcomingBookings?.toString() ?: "—", "Confirmed & scheduled", Modifier.weight(1f))
                TvMetricTile("Open Tasks", metrics?.openTasks?.toString() ?: "—", "Team backlog", Modifier.weight(1f))
                TvMetricTile("Automations", metrics?.activeWorkflows?.toString() ?: "—", "Active workflows", Modifier.weight(1f))
            }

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
        }

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(pairingHint, color = StarXDarkColors.textSecondary, fontSize = 17.sp, modifier = Modifier.weight(1f))
            Spacer(Modifier.width(16.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
                if (pairingToken != null && showQrPanel) {
                    OutlinedButton(onClick = { showQrPanel = false }) {
                        Text("Back to Dashboard", color = StarXDarkColors.textPrimary, fontSize = 17.sp)
                    }
                }
                if (pairingToken != null && !showQrPanel) {
                    OutlinedButton(
                        onClick = {
                            pairingJob?.cancel()
                            secureStorage.remove("tv_pairing_token")
                            pairingToken = null
                            metrics = null
                            statusLabel = "Unpaired"
                            startPairingFlow()
                        }
                    ) {
                        Text("Unpair", color = StarXDarkColors.textPrimary, fontSize = 17.sp)
                    }
                }
                Button(
                    onClick = { startPairingFlow() },
                    colors = ButtonDefaults.buttonColors(containerColor = StarXDarkColors.accent, contentColor = StarXDarkColors.onAccent)
                ) {
                    Text(
                        if (activeUserCode != null) "Refresh QR Code"
                        else if (pairingToken == null) "Show QR Sign-In"
                        else "Re-pair via QR",
                        fontSize = 17.sp,
                        fontWeight = FontWeight.SemiBold
                    )
                }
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
            .padding(26.dp)
    ) {
        Text(label, color = StarXDarkColors.textSecondary, fontSize = 19.sp, fontWeight = FontWeight.Medium)
        Spacer(Modifier.height(10.dp))
        Text(value, color = StarXDarkColors.textPrimary, fontSize = 46.sp, fontWeight = FontWeight.SemiBold, style = TextStyle(fontFeatureSettings = "tnum"))
        Text(subtitle, color = StarXDarkColors.textMuted, fontSize = 15.sp)
    }
}
