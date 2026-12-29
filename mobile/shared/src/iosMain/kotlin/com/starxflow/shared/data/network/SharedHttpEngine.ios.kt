package com.starxflow.shared.data.network

import io.ktor.client.engine.HttpClientEngine
import io.ktor.client.engine.darwin.Darwin

/** Apple iOS/iPadOS source-ready shared URLSession engine adapter (unbuilt locally). */
actual fun createSharedHttpClientEngine(): HttpClientEngine = Darwin.create()
