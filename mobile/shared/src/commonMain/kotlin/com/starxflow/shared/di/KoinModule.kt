package com.starxflow.shared.di

import com.starxflow.shared.auth.MobileSessionStore
import com.starxflow.shared.auth.SecureSessionPersistence
import com.starxflow.shared.auth.SecureStorage
import org.koin.dsl.module
import com.starxflow.shared.data.preferences.StarXPreferencesStore
import com.starxflow.shared.data.room.StarXRoomDatabase
import com.starxflow.shared.data.room.clearAllOnLogout
import kotlinx.coroutines.runBlocking
import com.starxflow.shared.database.DriverFactory
import com.starxflow.shared.database.StarXDatabase
import com.starxflow.shared.data.network.StarXAgenticApiClient
import com.starxflow.shared.data.network.StarXApiClient
import com.starxflow.shared.data.network.StarXVerticalsApiClient
import com.starxflow.shared.data.network.createSharedHttpClientEngine
import io.ktor.client.engine.HttpClientEngine
import com.starxflow.shared.data.notifications.MobileNotificationController
import com.starxflow.shared.data.repository.AgentRepositoryImpl
import com.starxflow.shared.data.repository.AuthRepositoryImpl
import com.starxflow.shared.data.repository.CalendarRepositoryImpl
import com.starxflow.shared.data.repository.CrmRepositoryImpl
import com.starxflow.shared.data.repository.DashboardRepositoryImpl
import com.starxflow.shared.data.repository.InboxRepositoryImpl
import com.starxflow.shared.data.repository.OrdersRepositoryImpl
import com.starxflow.shared.data.repository.TasksRepositoryImpl
import com.starxflow.shared.data.repository.WorkflowRepositoryImpl
import com.starxflow.shared.data.sync.ApiMutationDispatcher
import com.starxflow.shared.data.sync.MutationDispatcher
import com.starxflow.shared.data.sync.MutationQueueStorage
import com.starxflow.shared.data.sync.OfflineSyncManager
import com.starxflow.shared.data.sync.SqlDelightMutationQueueStorage
import com.starxflow.shared.domain.repository.AgentRepository
import com.starxflow.shared.domain.repository.AuthRepository
import com.starxflow.shared.domain.repository.CalendarRepository
import com.starxflow.shared.domain.repository.CrmRepository
import com.starxflow.shared.domain.repository.DashboardRepository
import com.starxflow.shared.domain.repository.InboxRepository
import com.starxflow.shared.domain.repository.OrdersRepository
import com.starxflow.shared.domain.repository.TasksRepository
import com.starxflow.shared.domain.repository.WorkflowRepository
import com.starxflow.shared.security.AppCheckTokenProvider
import com.starxflow.shared.security.NoOpAppCheckTokenProvider
import com.starxflow.shared.telemetry.DefaultRemoteConfigProvider
import com.starxflow.shared.telemetry.NoOpStarXTelemetry
import com.starxflow.shared.telemetry.RemoteConfigProvider
import com.starxflow.shared.telemetry.StarXTelemetry

val sharedModule = module {
    single<StarXDatabase> {
        val driverFactory: DriverFactory = get()
        StarXDatabase(driverFactory.createDriver())
    }

    single {
        val database: StarXDatabase = get()
        MobileSessionStore(SecureSessionPersistence(get())) {
            database.starXDatabaseQueries.clearOfflineCache()
            val room = getOrNull<StarXRoomDatabase>()
            val prefs = getOrNull<StarXPreferencesStore>()
            if (room != null || prefs != null) {
                runBlocking {
                    runCatching { room?.starXDao()?.clearAllOnLogout() }
                    runCatching { prefs?.clearAllCursorsOnLogout() }
                }
            }
        }
    }

    single<AppCheckTokenProvider> { NoOpAppCheckTokenProvider }
    single<StarXTelemetry> { NoOpStarXTelemetry() }
    single<RemoteConfigProvider> { DefaultRemoteConfigProvider() }

    // Single shared OkHttp/Darwin HTTP/2 pool across all 3 typed API clients
    single<HttpClientEngine> { createSharedHttpClientEngine() }

    single {
        val storage: SecureStorage = get()
        StarXApiClient(
            sessions = get(),
            engine = get(),
            appCheckProvider = getOrNull() ?: NoOpAppCheckTokenProvider,
            telemetry = getOrNull() ?: NoOpStarXTelemetry(),
            deviceIdProvider = { storage.getString("native_device_id") }
        )
    }

    single {
        val apiClient: StarXApiClient = get()
        val storage: SecureStorage = get()
        StarXVerticalsApiClient(
            sessions = get(),
            deviceIdProvider = { storage.getString("native_device_id") },
            tokenProvider = apiClient.tokenProvider,
            engine = get()
        )
    }

    single {
        val apiClient: StarXApiClient = get()
        val storage: SecureStorage = get()
        StarXAgenticApiClient(
            sessions = get(),
            deviceIdProvider = { storage.getString("native_device_id") },
            tokenProvider = apiClient.tokenProvider,
            engine = get()
        )
    }

    single<MutationQueueStorage> { SqlDelightMutationQueueStorage(database = get()) }
    single<MutationDispatcher> { ApiMutationDispatcher(apiClient = get(), database = get()) }
    single { OfflineSyncManager(storage = get(), sessions = get(), dispatcher = get()) }
    single { MobileNotificationController(apiClient = get(), sessions = get(), secureStorage = get()) }

    single<AuthRepository> {
        AuthRepositoryImpl(
            apiClient = get(),
            sessions = get(),
            secureStorage = get(),
            offlineSyncManager = get()
        )
    }

    single<DashboardRepository> {
        DashboardRepositoryImpl(
            apiClient = get(),
            sessions = get(),
            database = get()
        )
    }

    single<InboxRepository> {
        InboxRepositoryImpl(
            apiClient = get(),
            sessions = get(),
            database = get(),
            offlineSyncManager = get()
        )
    }

    single<CrmRepository> {
        CrmRepositoryImpl(
            apiClient = get(),
            sessions = get(),
            database = get(),
            offlineSyncManager = get()
        )
    }

    single<CalendarRepository> {
        CalendarRepositoryImpl(
            apiClient = get(),
            sessions = get(),
            database = get(),
            offlineSyncManager = get()
        )
    }

    single<AgentRepository> {
        AgentRepositoryImpl(
            apiClient = get(),
            sessions = get(),
            database = get(),
            offlineSyncManager = get()
        )
    }

    single<WorkflowRepository> {
        WorkflowRepositoryImpl(
            apiClient = get(),
            sessions = get(),
            database = get(),
            offlineSyncManager = get()
        )
    }

    single<OrdersRepository> {
        OrdersRepositoryImpl(
            apiClient = get(),
            sessions = get(),
            database = get(),
            offlineSyncManager = get()
        )
    }

    single<TasksRepository> {
        TasksRepositoryImpl(
            apiClient = get(),
            sessions = get(),
            database = get(),
            offlineSyncManager = get()
        )
    }
}
