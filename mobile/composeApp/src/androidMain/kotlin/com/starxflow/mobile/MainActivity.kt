package com.starxflow.mobile

import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.core.view.doOnPreDraw
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.starxflow.shared.auth.SecureStorage
import com.starxflow.shared.core.EnvironmentConfig
import com.starxflow.shared.core.StarXEnvConfig
import com.starxflow.shared.core.StarXEnvironment
import com.starxflow.shared.data.preferences.StarXPreferencesStore
import com.starxflow.shared.data.preferences.createAndroidPreferencesDataStore
import com.starxflow.shared.data.room.AndroidRoomDatabaseFactory
import com.starxflow.shared.data.room.StarXRoomDatabase
import com.starxflow.shared.database.DriverFactory
import java.util.UUID
import com.starxflow.shared.di.sharedModule
import com.starxflow.shared.security.AppCheckTokenProvider
import com.starxflow.shared.telemetry.RemoteConfigProvider
import com.starxflow.shared.telemetry.StarXTelemetry
import org.koin.android.ext.koin.androidContext
import org.koin.core.context.GlobalContext
import org.koin.core.context.startKoin
import org.koin.dsl.module

class MainActivity : ComponentActivity() {
    private var initialRouteTab by mutableStateOf<String?>(null)
    private var initialRouteWorkspace by mutableStateOf<String?>(null)
    private var initialRouteEntityId by mutableStateOf<String?>(null)
    private var initialRouteEventType by mutableStateOf<String?>(null)
    private var pendingAuthCallbackUri by mutableStateOf<String?>(null)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        EnvironmentConfig.configure(
            StarXEnvConfig(
                environment = StarXEnvironment.fromKey(BuildConfig.STARX_ENV),
                apiBaseUrl = BuildConfig.STARX_API_BASE_URL,
                supabaseUrl = BuildConfig.STARX_SUPABASE_URL,
                supabaseAnonKey = BuildConfig.STARX_SUPABASE_ANON_KEY,
                allowDesignLab = BuildConfig.DEBUG && StarXEnvironment.fromKey(BuildConfig.STARX_ENV) != StarXEnvironment.PROD
            )
        )

        AndroidNotificationBridge.ensureNotificationChannel(this)
        AppUpdatePlatform.init(applicationContext)
        handleIncomingIntent(intent)
        val processContext = applicationContext
        val networkEvents = validatedNetworkEvents(processContext)

        if (GlobalContext.getOrNull() == null) {
            startKoin {
                androidContext(processContext)
                modules(
                    sharedModule,
                    module {
                        single { DriverFactory(processContext) }
                        single {
                            SecureStorage(processContext).also { store ->
                                if (store.getString("native_device_id") == null) {
                                    store.putString("native_device_id", "and-${UUID.randomUUID()}")
                                }
                            }
                        }
                        single<StarXRoomDatabase> { AndroidRoomDatabaseFactory.build(processContext) }
                        single { StarXPreferencesStore(createAndroidPreferencesDataStore(processContext)) }
                        single<AppCheckTokenProvider> { AndroidAppCheckTokenProvider(processContext) }
                        single<StarXTelemetry> {
                            AndroidStarXTelemetry(
                                context = processContext,
                                secureStorage = get()
                            ).apply {
                                initialize(
                                    appVersion = BuildConfig.VERSION_NAME,
                                    buildType = if (BuildConfig.DEBUG) "debug" else "release"
                                )
                            }
                        }
                        single<RemoteConfigProvider> { AndroidRemoteConfigProvider(processContext) }
                    }
                )
            }
        }

        val telemetry = GlobalContext.get().get<StarXTelemetry>()
        val startupTrace = telemetry.startTrace("app_startup")
        startupTrace.putAttribute("app_version", BuildConfig.VERSION_NAME)

        val previewFixture = BuildConfig.DEBUG && intent?.getBooleanExtra("starx_preview_fixture", false) == true
        val previewBusy = previewFixture && intent?.getBooleanExtra("starx_busy_pattern", false) == true
        val previewTheme = if (previewFixture) intent?.getStringExtra("starx_theme_mode") else null
        val previewApprovalId = if (previewFixture) intent?.getStringExtra("starx_show_approval") else null
        val previewReducedMotion = previewFixture && intent?.getBooleanExtra("starx_reduced_motion", false) == true
        setContent {
            StarXAndroidLiquidApp(
                context = applicationContext,
                initialRouteTab = initialRouteTab,
                initialRouteWorkspace = initialRouteWorkspace,
                initialRouteEntityId = initialRouteEntityId,
                initialRouteEventType = initialRouteEventType,
                pendingAuthCallbackUri = pendingAuthCallbackUri,
                onAuthCallbackHandled = { pendingAuthCallbackUri = null },
                showShowcasePreview = previewFixture,
                initialBusyPattern = previewBusy,
                initialThemeOverride = previewTheme,
                initialApprovalDetailId = previewApprovalId,
                initialReducedMotionOverride = previewReducedMotion
            )
        }

        window.decorView.doOnPreDraw { startupTrace.stop() }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleIncomingIntent(intent)
    }

    private fun handleIncomingIntent(intent: Intent?) {
        val dataUri = intent?.data
        val isCustomSchemeCallback = dataUri != null &&
            dataUri.scheme.equals("starxflow", ignoreCase = true) &&
            dataUri.host.equals("auth", ignoreCase = true) &&
            dataUri.path?.trimEnd('/') == "/callback"
        val isVerifiedAppLinkCallback = dataUri != null &&
            dataUri.scheme.equals("https", ignoreCase = true) &&
            dataUri.host.equals("starx-flow.runs-on.dev", ignoreCase = true) &&
            dataUri.path?.trimEnd('/') == "/auth/native/callback"
        if (isCustomSchemeCallback || isVerifiedAppLinkCallback) {
            pendingAuthCallbackUri = dataUri!!.toString()
            intent.data = null
            return
        }
        val debugDest = if (BuildConfig.DEBUG) intent?.getStringExtra("starx_initial_dest") else null
        initialRouteTab = debugDest ?: AndroidNotificationBridge.extractSafeRouteTab(intent)
        initialRouteWorkspace = intent?.getStringExtra(AndroidNotificationBridge.EXTRA_WORKSPACE_ID)
        initialRouteEntityId = AndroidNotificationBridge.extractSafeEntityId(intent)
        initialRouteEventType = intent?.getStringExtra(AndroidNotificationBridge.EXTRA_EVENT_TYPE)
    }
}
