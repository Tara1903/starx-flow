package com.starxflow.shared.data.network

import io.ktor.client.engine.HttpClientEngine
import io.ktor.client.engine.okhttp.OkHttp
import java.util.concurrent.TimeUnit
import okhttp3.ConnectionPool

actual fun createSharedHttpClientEngine(): HttpClientEngine = OkHttp.create {
    config {
        connectionPool(ConnectionPool(6, 60, TimeUnit.SECONDS))
        retryOnConnectionFailure(true)
    }
}
