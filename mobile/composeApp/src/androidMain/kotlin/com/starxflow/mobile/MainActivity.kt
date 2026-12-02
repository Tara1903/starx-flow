package com.starxflow.mobile

import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import org.koin.android.ext.koin.androidContext
import org.koin.core.context.GlobalContext
import org.koin.core.context.startKoin
import org.koin.dsl.module
import com.starxflow.shared.auth.SecureStorage
import com.starxflow.shared.database.DriverFactory
import com.starxflow.shared.di.sharedModule

class MainActivity : ComponentActivity() {
    private var initialRouteTab by mutableStateOf<String?>(null)
    private var initialRouteWorkspace by mutableStateOf<String?>(null)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        AndroidNotificationBridge.ensureNotificationChannel(this)
        initialRouteTab = AndroidNotificationBridge.extractSafeRouteTab(intent)
        initialRouteWorkspace = intent.getStringExtra(AndroidNotificationBridge.EXTRA_WORKSPACE_ID)

        if (GlobalContext.getOrNull() == null) {
            startKoin {
                androidContext(this@MainActivity)
                modules(
                    sharedModule,
                    module {
                        single { DriverFactory(this@MainActivity) }
                        single { SecureStorage(this@MainActivity) }
                    }
                )
            }
        }

        setContent {
            App(initialRouteTab = initialRouteTab, initialRouteWorkspace = initialRouteWorkspace)
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        initialRouteTab = AndroidNotificationBridge.extractSafeRouteTab(intent)
        initialRouteWorkspace = intent.getStringExtra(AndroidNotificationBridge.EXTRA_WORKSPACE_ID)
    }
}
