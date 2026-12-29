package com.starxflow.shared.auth

import com.sun.net.httpserver.HttpServer
import java.io.Closeable
import java.net.InetAddress
import java.net.InetSocketAddress
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.withTimeoutOrNull

/**
 * Single-use loopback HTTP callback receiver for Desktop PKCE S256 system-browser sign-in.
 * Binds strictly to `127.0.0.1` ephemeral port `0` (RFC 8252 §7.3), never exposes external interfaces,
 * never echoes secrets, and closes immediately after one callback or timeout.
 */
class DesktopPkceLoopbackListener(
    private val callbackPath: String = "/auth/callback"
) : Closeable {
    private val server: HttpServer = HttpServer.create(
        InetSocketAddress(InetAddress.getByName("127.0.0.1"), 0),
        0
    )
    private val executor = Executors.newSingleThreadExecutor { r ->
        Thread(r, "starx-pkce-loopback").apply { isDaemon = true }
    }
    private val received = CompletableDeferred<String>()
    private val closed = AtomicBoolean(false)

    val redirectUri: String
        get() = "http://127.0.0.1:${server.address.port}$callbackPath"

    init {
        server.executor = executor
        server.createContext(callbackPath) { exchange ->
            if (!exchange.requestMethod.equals("GET", ignoreCase = true) ||
                exchange.requestURI.path != callbackPath
            ) {
                exchange.responseHeaders.add("Cache-Control", "no-store")
                exchange.sendResponseHeaders(404, -1)
                exchange.close()
                return@createContext
            }
            val rawQuery = exchange.requestURI.rawQuery.orEmpty()
            val hasOAuthSignal = rawQuery.split('&').any { pair ->
                val key = pair.substringBefore('=')
                key == "state" || key == "error"
            }
            val fullUri = if (rawQuery.isNotEmpty()) "$redirectUri?$rawQuery" else redirectUri
            val html = """
                <!doctype html><html lang="en"><head><meta charset="utf-8"><title>StarX Flow</title>
                <style>body{font-family:system-ui,sans-serif;background:#09090b;color:#f4f4f5;display:flex;align-items:center;justify-content:center;height:100vh;margin:0}
                .card{border:1px solid #27272a;background:#111113;padding:28px 36px;border-radius:16px;text-align:center}
                h1{font-size:18px;margin:0 0 8px;color:#34d399}p{font-size:14px;color:#a1a1aa;margin:0}</style></head>
                <body><div class="card"><h1>Return to StarX Flow</h1><p>Sign-in callback received. You may safely close this browser tab.</p></div></body></html>
            """.trimIndent().encodeToByteArray()
            exchange.responseHeaders.add("Content-Type", "text/html; charset=utf-8")
            exchange.responseHeaders.add("Cache-Control", "no-store")
            exchange.responseHeaders.add("X-Content-Type-Options", "nosniff")
            exchange.responseHeaders.add("X-Frame-Options", "DENY")
            exchange.responseHeaders.add("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'")
            exchange.sendResponseHeaders(200, html.size.toLong())
            exchange.responseBody.use { it.write(html) }
            if (hasOAuthSignal) {
                received.complete(fullUri)
            }
        }
        server.start()
    }

    suspend fun awaitCallbackUri(timeoutMs: Long = 180_000L): String? = try {
        withTimeoutOrNull(timeoutMs) { received.await() }
    } finally {
        close()
    }

    override fun close() {
        if (closed.compareAndSet(false, true)) {
            runCatching { server.stop(0) }
            runCatching { executor.shutdownNow() }
        }
    }
}
