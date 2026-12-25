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
import com.starxflow.shared.database.DriverFactory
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
                        single { SecureStorage(processContext) }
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

        setContent {
            App(
                initialRouteTab = initialRouteTab,
                initialRouteWorkspace = initialRouteWorkspace,
                initialRouteEntityId = initialRouteEntityId,
                initialRouteEventType = initialRouteEventType,
                appVersionCode = BuildConfig.VERSION_CODE.toLong(),
                networkEvents = networkEvents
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
        initialRouteTab = AndroidNotificationBridge.extractSafeRouteTab(intent)
        initialRouteWorkspace = intent?.getStringExtra(AndroidNotificationBridge.EXTRA_WORKSPACE_ID)
        initialRouteEntityId = AndroidNotificationBridge.extractSafeEntityId(intent)
        initialRouteEventType = intent?.getStringExtra(AndroidNotificationBridge.EXTRA_EVENT_TYPE)
    }
}
