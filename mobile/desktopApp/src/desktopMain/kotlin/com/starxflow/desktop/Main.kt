package com.starxflow.desktop

import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.ImageComposeScene
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Window
import androidx.compose.ui.window.application
import androidx.compose.ui.window.rememberWindowState
import com.starxflow.appui.StarXAdaptiveBusinessOsShell
import com.starxflow.appui.StarXDestination
import com.starxflow.appui.StarXShellActions
import com.starxflow.appui.StarXVisualFixture
import com.starxflow.appui.StarXWorkspaceSnapshot
import com.starxflow.appui.screens.StarXAuthScreen
import com.starxflow.designsystem.components.StarXViewState
import com.starxflow.designsystem.glass.currentOpticalBackendInfo
import com.starxflow.designsystem.theme.StarXLiquidTheme
import com.starxflow.designsystem.theme.StarXLiquidThemeMode
import com.starxflow.designsystem.tokens.StarXQualityTier
import com.starxflow.shared.auth.MobileSessionStore
import com.starxflow.shared.auth.SecureStorage
import com.starxflow.shared.core.EnvironmentConfig
import com.starxflow.shared.core.StarXEnvConfig
import com.starxflow.shared.core.StarXEnvironment
import com.starxflow.shared.core.StarXResult
import com.starxflow.shared.data.network.StarXApiClient
import com.starxflow.shared.data.network.StarXVerticalsApiClient
import com.starxflow.shared.data.preferences.StarXPreferencesStore
import com.starxflow.shared.data.preferences.createDesktopPreferencesDataStore
import com.starxflow.shared.data.room.DesktopRoomDatabaseFactory
import com.starxflow.shared.data.room.clearAllOnLogout
import java.awt.Desktop
import java.io.File
import java.net.URI
import kotlin.system.exitProcess
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withContext
import org.jetbrains.skia.EncodedImageFormat
import org.jetbrains.skia.Image as SkImage

private fun openSystemBrowser(url: String) {
    if (!url.startsWith("https://")) return
    runCatching {
        if (Desktop.isDesktopSupported() && Desktop.getDesktop().isSupported(Desktop.Action.BROWSE)) {
            Desktop.getDesktop().browse(URI(url))
        }
    }
}

/**
 * Offscreen Compose Skia multi-viewport screenshot capture (Light & Dark, 390/840/1440/1920,
 * Design Lab live refraction over busy striped backdrop, Settings/Devices/Pairing Consent).
 * Explicitly tagged as CPU software raster (`ImageComposeScene`) — NEVER labeled as GPU fps!
 */
private fun captureRedesignedAppScreenshots(outDir: File) {
    outDir.mkdirs()
    val fixture = StarXVisualFixture.sampleSnapshot()
    val noopActions = object : StarXShellActions {}

    data class Shot(
        val fileName: String,
        val width: Int,
        val height: Int,
        val destination: StarXDestination,
        val theme: StarXLiquidThemeMode,
        val busyPattern: Boolean = false
    )

    val shots = listOf(
        Shot("desktop-1440x900-dark.png", 1440, 900, StarXDestination.DASHBOARD, StarXLiquidThemeMode.DARK),
        Shot("desktop-1440x900-light.png", 1440, 900, StarXDestination.DASHBOARD, StarXLiquidThemeMode.LIGHT),
        Shot("desktop-1920x1080-dark.png", 1920, 1080, StarXDestination.DASHBOARD, StarXLiquidThemeMode.DARK),
        Shot("tablet-840x900-dark.png", 840, 900, StarXDestination.INBOX, StarXLiquidThemeMode.DARK),
        Shot("phone-390x844-dark.png", 390, 844, StarXDestination.DASHBOARD, StarXLiquidThemeMode.DARK),
        Shot("phone-390x844-light.png", 390, 844, StarXDestination.DASHBOARD, StarXLiquidThemeMode.LIGHT),
        Shot("design-lab-1440x900-dark.png", 1440, 900, StarXDestination.DESIGN_LAB, StarXLiquidThemeMode.DARK, busyPattern = true),
        Shot("design-lab-1440x900-light.png", 1440, 900, StarXDestination.DESIGN_LAB, StarXLiquidThemeMode.LIGHT, busyPattern = true),
        Shot("settings-devices-1440x900-dark.png", 1440, 900, StarXDestination.SETTINGS, StarXLiquidThemeMode.DARK)
    )

    val metricsLines = mutableListOf<String>()
    for (s in shots) {
        val t0 = System.nanoTime()
        val scene = ImageComposeScene(width = s.width, height = s.height, density = Density(1f)) {
            StarXAdaptiveBusinessOsShell(
                snapshot = fixture,
                actions = noopActions,
                allowDesignLab = true,
                initialDestination = s.destination,
                initialThemeMode = s.theme,
                initialBusyPattern = s.busyPattern
            )
        }
        try {
            // Two passes allow initial onSizeChanged/onGloballyPositioned backdrop capture to settle
            scene.render(0L)
            val img: SkImage = scene.render(16_666_666L)
            val pngBytes = img.encodeToData(EncodedImageFormat.PNG)?.bytes
            if (pngBytes != null) {
                File(outDir, s.fileName).writeBytes(pngBytes)
            }
            val elapsedMs = (System.nanoTime() - t0) / 1_000_000.0
            metricsLines.add(
                """{"file":"${s.fileName}","width":${s.width},"height":${s.height},"theme":"${s.theme.name}","destination":"${s.destination.name}","cpuRasterMs":${"%.2f".format(elapsedMs)},"bytes":${pngBytes?.size ?: 0}}"""
            )
            println("Captured ${s.fileName} (${s.width}x${s.height}, ${"%.1f".format(elapsedMs)}ms CPU raster)")
        } finally {
            scene.close()
        }
    }

    val backend = currentOpticalBackendInfo()
    File(outDir, "capture-manifest.json").writeText(
        """
        {
          "renderer": "ImageComposeScene (CPU software raster for visual verification — NOT GPU fps)",
          "backend": "${backend.backendName}",
          "liveRefractionShader": ${backend.supportsLiveRefraction},
          "shots": [
            ${metricsLines.joinToString(",\n    ")}
          ]
        }
        """.trimIndent()
    )
}

/**
 * Benchmarks actual hardware Skiko Desktop window startup + live render time + memory.
 */
private fun benchmarkLiveDesktopWindow(outDir: File) {
    outDir.mkdirs()
    val startNs = System.nanoTime()
    val fixture = StarXVisualFixture.sampleSnapshot()
    val rt = Runtime.getRuntime()
    val renderTimesMs = mutableListOf<Double>()

    application {
        val state = rememberWindowState(width = 1440.dp, height = 900.dp)
        Window(
            onCloseRequest = ::exitApplication,
            title = "StarX Flow — Live Hardware Benchmark",
            state = state,
            visible = true
        ) {
            var activeDest by remember { mutableStateOf(StarXDestination.DASHBOARD) }
            var busy by remember { mutableStateOf(false) }

            LaunchedEffect(Unit) {
                val coldMs = (System.nanoTime() - startNs) / 1_000_000.0
                // Warm up first 4 frames on Dashboard (standard Business OS)
                repeat(4) { androidx.compose.runtime.withFrameNanos { } }
                val dashFrames = mutableListOf<Double>()
                var prev = System.nanoTime()
                repeat(24) {
                    androidx.compose.runtime.withFrameNanos { now ->
                        dashFrames.add((now - prev) / 1_000_000.0)
                        prev = now
                    }
                }
                // Switch to Design Lab w/ busy striped backdrop refraction stress test
                activeDest = StarXDestination.DESIGN_LAB
                busy = true
                repeat(4) { androidx.compose.runtime.withFrameNanos { } }
                prev = System.nanoTime()
                repeat(24) {
                    androidx.compose.runtime.withFrameNanos { now ->
                        renderTimesMs.add((now - prev) / 1_000_000.0)
                        prev = now
                    }
                }

                val dAvg = dashFrames.drop(2).average()
                val dP95 = dashFrames.drop(2).sorted().let { it[((it.size * 0.95).toInt()).coerceIn(0, it.lastIndex)] }
                val avgMs = renderTimesMs.drop(2).average()
                val sorted = renderTimesMs.drop(2).sorted()
                val p95Ms = sorted[((sorted.size * 0.95).toInt()).coerceIn(0, sorted.lastIndex)]
                val heapUsedMb = (rt.totalMemory() - rt.freeMemory()) / (1024.0 * 1024.0)
                val backend = currentOpticalBackendInfo()
                File(outDir, "desktop-live-gpu-metrics.json").writeText(
                    """
                    {
                      "platform": "Windows JVM Compose Desktop (live AWT/Skiko hardware window)",
                      "osName": "${System.getProperty("os.name")}",
                      "javaVersion": "${System.getProperty("java.version")}",
                      "skikoRenderApi": "${System.getProperty("skiko.renderApi") ?: "auto-hardware"}",
                      "backend": "${backend.backendName}",
                      "coldStartupToFirstFramesMs": ${"%.2f".format(coldMs)},
                      "dashboardSamples": ${dashFrames.size - 2},
                      "dashboardAvgMs": ${"%.2f".format(dAvg)},
                      "dashboardP95Ms": ${"%.2f".format(dP95)},
                      "dashboardEstimatedFps": ${if (dAvg > 0.1) (1000.0 / dAvg).toInt() else 0},
                      "designLabStressSamples": ${renderTimesMs.size - 2},
                      "designLabStressAvgMs": ${"%.2f".format(avgMs)},
                      "designLabStressP95Ms": ${"%.2f".format(p95Ms)},
                      "designLabStressEstimatedFps": ${if (avgMs > 0.1) (1000.0 / avgMs).toInt() else 0},
                      "jvmHeapUsedMb": ${"%.2f".format(heapUsedMb)},
                      "note": "Measured in live visible hardware window using withFrameNanos after caching Skia backdrop shaders & 1/4-res blur."
                    }
                    """.trimIndent()
                )
                println("Live desktop benchmark saved: dashAvg=${"%.2f".format(dAvg)}ms (${(1000/dAvg).toInt()}fps) stressAvg=${"%.2f".format(avgMs)}ms (${(1000/avgMs).toInt()}fps) heap=${"%.1f".format(heapUsedMb)}MB")
                exitApplication()
            }
            StarXAdaptiveBusinessOsShell(
                snapshot = fixture,
                actions = object : StarXShellActions {},
                allowDesignLab = true,
                initialDestination = activeDest,
                initialBusyPattern = busy
            )
        }
    }
}

fun main(args: Array<String>) {
    val env = StarXEnvironment.fromKey(System.getProperty("starx.env") ?: System.getenv("STARX_ENV"))
    EnvironmentConfig.configure(
        StarXEnvConfig(
            environment = env,
            apiBaseUrl = System.getProperty("starx.apiBaseUrl") ?: "https://starx-flow.runs-on.dev",
            supabaseUrl = System.getProperty("starx.supabaseUrl") ?: "",
            supabaseAnonKey = System.getProperty("starx.supabaseAnonKey") ?: "",
            allowDesignLab = env != StarXEnvironment.PROD
        )
    )

    val captureAppIdx = args.indexOf("--capture-app")
    if (captureAppIdx >= 0 && captureAppIdx + 1 < args.size) {
        captureRedesignedAppScreenshots(File(args[captureAppIdx + 1]))
        exitProcess(0)
    }

    val benchIdx = args.indexOf("--benchmark-window")
    if (benchIdx >= 0 && benchIdx + 1 < args.size) {
        benchmarkLiveDesktopWindow(File(args[benchIdx + 1]))
        exitProcess(0)
    }

    val secureStorage = SecureStorage()
    val roomDb = DesktopRoomDatabaseFactory.build()
    val dao = roomDb.starXDao()
    val prefs = StarXPreferencesStore(createDesktopPreferencesDataStore())
    val sessions = MobileSessionStore.createWithSecureStorage(secureStorage) {
        runBlocking { dao.clearAllOnLogout() }
    }
    val apiClient = StarXApiClient(sessions = sessions)
    val verticalsClient = StarXVerticalsApiClient(sessions = sessions)

    val savedThemeKey = runBlocking { prefs.themeMode.first() }
    val savedQualityKey = runBlocking { prefs.qualityTier.first() }
    val savedRT = runBlocking { prefs.reducedTransparency.first() }
    val savedRM = runBlocking { prefs.reducedMotion.first() }

    val initialTheme = when (savedThemeKey.lowercase()) {
        "light" -> StarXLiquidThemeMode.LIGHT
        "dark" -> StarXLiquidThemeMode.DARK
        else -> StarXLiquidThemeMode.SYSTEM
    }
    val initialQuality = StarXQualityTier.entries.firstOrNull { it.name.equals(savedQualityKey, true) } ?: StarXQualityTier.HIGH

    application {
        val state = rememberWindowState(width = 1440.dp, height = 900.dp)
        Window(
            onCloseRequest = ::exitApplication,
            title = "StarX Flow — Business Operating System",
            state = state
        ) {
            val scope = rememberCoroutineScope()
            val isSignedIn by sessions.isLoggedIn.collectAsState()
            var authStatus by remember { mutableStateOf<String?>(null) }
            var authError by remember { mutableStateOf<String?>(null) }
            var authBusy by remember { mutableStateOf(false) }

            val showShowcase = System.getProperty("starx.previewFixture") == "true" && EnvironmentConfig.current.allowDesignLab
            var snapshot by remember {
                mutableStateOf(
                    if (showShowcase) StarXVisualFixture.sampleSnapshot()
                    else StarXWorkspaceSnapshot(
                        dashboard = StarXViewState.Empty("Connect to Workspace", "Sign in to load live StarX Flow records."),
                        conversations = StarXViewState.Empty("No Conversations", "Conversations will sync after sign-in."),
                        leads = StarXViewState.Empty("No Leads", "CRM leads will sync after sign-in."),
                        appointments = StarXViewState.Empty("No Appointments", "Upcoming bookings will sync after sign-in."),
                        orders = StarXViewState.Empty("No Orders", "Orders and Creem invoices appear here."),
                        tasks = StarXViewState.Empty("No Tasks", "Tasks support allowlisted offline edits."),
                        agents = StarXViewState.Empty("No AI Employees", "Configure agents in AI Workforce."),
                        workflows = StarXViewState.Empty("No Workflows", "Active automations sync here."),
                        autopilotObjectives = StarXViewState.Empty("No Objectives", "Autopilot objectives load from /api/autopilot/objectives."),
                        sxieOverview = StarXViewState.Empty("Intelligence Pending", "Overview loads from /api/sxie/overview."),
                        knowledge = StarXViewState.Empty("No Documents", "Indexed knowledge loads from /api/knowledge."),
                        connectGrants = StarXViewState.Empty("No Connected Clients", "External MCP OAuth grants load from /api/connect/grants."),
                        teamMembers = StarXViewState.Empty("Team Pending", "Team members load from /api/team."),
                        devices = StarXViewState.Empty("Devices Pending", "Registered sessions load from /api/mobile/v1/devices.")
                    )
                )
            }

            fun refreshAll() {
                if (!sessions.isLoggedIn.value) return
                scope.launch {
                    val obj = withContext(Dispatchers.IO) { verticalsClient.getAutopilotObjectives() }
                    val ap = withContext(Dispatchers.IO) { verticalsClient.getAutopilotApprovals() }
                    val kb = withContext(Dispatchers.IO) { verticalsClient.getKnowledgeDocuments() }
                    val sx = withContext(Dispatchers.IO) { verticalsClient.getSxieOverview() }
                    val cg = withContext(Dispatchers.IO) { verticalsClient.getConnectGrants() }
                    val tm = withContext(Dispatchers.IO) { verticalsClient.getTeamMembers() }
                    val dv = withContext(Dispatchers.IO) { apiClient.listDeviceSessions() }
                    snapshot = snapshot.copy(
                        userEmail = sessions.currentUser.value?.email.orEmpty(),
                        activeOrgId = sessions.currentUser.value?.organizationId.orEmpty(),
                        autopilotObjectives = if (obj is StarXResult.Success) StarXViewState.Populated(obj.data) else StarXViewState.Error("Could not load objectives."),
                        autopilotApprovals = if (ap is StarXResult.Success) ap.data else emptyList(),
                        knowledge = if (kb is StarXResult.Success) StarXViewState.Populated(kb.data) else StarXViewState.Error("Could not load knowledge."),
                        sxieOverview = if (sx is StarXResult.Success) StarXViewState.Populated(sx.data) else StarXViewState.Error("Could not load SXIE overview."),
                        connectGrants = if (cg is StarXResult.Success) StarXViewState.Populated(cg.data) else StarXViewState.Error("Could not load Connect grants."),
                        teamMembers = if (tm is StarXResult.Success) StarXViewState.Populated(tm.data) else StarXViewState.Error("Could not load team."),
                        devices = if (dv is StarXResult.Success) StarXViewState.Populated(dv.data) else StarXViewState.Error("Could not load devices.")
                    )
                }
            }

            val actions = remember {
                object : StarXShellActions {
                    override fun onRefresh(destination: StarXDestination) = refreshAll()
                    override fun onOpenExternalBrowser(url: String) = openSystemBrowser(url)
                    override fun onOpenBillingPortal() {
                        scope.launch {
                            when (val r = withContext(Dispatchers.IO) { verticalsClient.createBillingPortalUrl() }) {
                                is StarXResult.Success -> openSystemBrowser(r.data)
                                is StarXResult.Error -> snapshot = snapshot.copy(lastActionFeedback = r.message)
                                StarXResult.Loading -> Unit
                            }
                        }
                    }
                    override fun onSearchGlobal(query: String) {
                        scope.launch {
                            val r = withContext(Dispatchers.IO) { verticalsClient.searchGlobal(query) }
                            if (r is StarXResult.Success) snapshot = snapshot.copy(searchResults = r.data)
                        }
                    }
                    override fun onApprovePairingCode(userCode: String) {
                        scope.launch {
                            when (val r = withContext(Dispatchers.IO) { apiClient.approvePairing(userCode) }) {
                                is StarXResult.Success -> snapshot = snapshot.copy(lastActionFeedback = "Pairing approved.")
                                is StarXResult.Error -> snapshot = snapshot.copy(lastActionFeedback = r.message)
                                StarXResult.Loading -> Unit
                            }
                        }
                    }
                    override fun onSignOut() {
                        scope.launch {
                            sessions.signOutSerialized()
                            snapshot = StarXWorkspaceSnapshot()
                        }
                    }
                }
            }

            if (isSignedIn || showShowcase) {
                StarXAdaptiveBusinessOsShell(
                    snapshot = snapshot,
                    actions = actions,
                    allowDesignLab = EnvironmentConfig.current.allowDesignLab,
                    initialThemeMode = initialTheme,
                    initialQualityCap = initialQuality,
                    initialReducedTransparency = savedRT,
                    initialReducedMotion = savedRM,
                    onPersistPreferences = { t, q, rt, rm ->
                        scope.launch(Dispatchers.IO) {
                            prefs.setThemeMode(t.name.lowercase())
                            prefs.setQualityTier(q.name.lowercase())
                            prefs.setReducedTransparency(rt)
                            prefs.setReducedMotion(rm)
                        }
                    }
                )
            } else {
                StarXLiquidTheme(themeMode = initialTheme) {
                    StarXAuthScreen(
                        statusMessage = authStatus,
                        errorMessage = authError,
                        busy = authBusy,
                        onSendOtp = { email ->
                            scope.launch {
                                authBusy = true; authError = null
                                when (val r = withContext(Dispatchers.IO) { apiClient.sendOtp(email) }) {
                                    is StarXResult.Success -> authStatus = "8-character verification code sent."
                                    is StarXResult.Error -> authError = r.message
                                    StarXResult.Loading -> Unit
                                }
                                authBusy = false
                            }
                        },
                        onVerifyOtp = { email, code ->
                            scope.launch {
                                authBusy = true; authError = null
                                when (val r = withContext(Dispatchers.IO) { apiClient.verifyOtp(email, code) }) {
                                    is StarXResult.Success -> {
                                        authStatus = "Verified! Complete session exchange via PKCE browser login if Supabase anon key is omitted locally."
                                    }
                                    is StarXResult.Error -> authError = r.message
                                    StarXResult.Loading -> Unit
                                }
                                authBusy = false
                            }
                        },
                        onStartBrowserPkce = {
                            openSystemBrowser("${EnvironmentConfig.current.apiBaseUrl}/login")
                        }
                    )
                }
            }
        }
    }
}
