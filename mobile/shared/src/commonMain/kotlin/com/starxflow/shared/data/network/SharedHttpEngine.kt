package com.starxflow.shared.data.network

import io.ktor.client.engine.HttpClientEngine

/**
 * Provides a single shared platform [HttpClientEngine] so StarXApiClient,
 * StarXVerticalsApiClient, and StarXAgenticApiClient reuse one HTTP/2 socket,
 * TLS session cache, and dispatcher thread pool instead of allocating three.
 */
expect fun createSharedHttpClientEngine(): HttpClientEngine
