package com.starxflow.shared

import com.starxflow.shared.auth.MobileSessionStore
import com.starxflow.shared.auth.SessionPersistence
import com.starxflow.shared.auth.StoredSession
import com.starxflow.shared.core.StarXResult
import com.starxflow.shared.data.network.StarXApiClient
import com.starxflow.shared.data.notifications.MobileNotificationController
import com.starxflow.shared.domain.model.User
import com.starxflow.shared.security.AppCheckTokenProvider
import com.starxflow.shared.telemetry.TelemetrySanitizer
import io.ktor.client.engine.mock.MockEngine
import io.ktor.client.engine.mock.respond
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.http.headersOf
import kotlinx.coroutines.test.runTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotNull
import kotlin.test.assertTrue

private class InMemorySessionStorePersistence : SessionPersistence {
    private var stored: String? = null
    override fun read(): String? = stored
    override fun write(value: String) {
        stored = value
    }
    override fun clear() {
        stored = null
    }
}

class FirebaseIntegrationTest {

    @Test
    fun telemetrySanitizerBlocksPiiAndDisallowedEvents() {
        assertTrue(TelemetrySanitizer.isAllowedEvent("dashboard_opened"))
        assertTrue(TelemetrySanitizer.isAllowedEvent("notification_opened"))
        assertFalse(TelemetrySanitizer.isAllowedEvent("raw_chat_transcript"))

        val clean = TelemetrySanitizer.sanitizeParams(
            mapOf(
                "email" to "patient@example.com",
                "message" to "My prescription details",
                "target_tab" to "inbox",
                "note_preview" to "Call +1 555 234 5678 regarding Alice"
            )
        )
        assertFalse(clean.containsKey("email"))
        assertFalse(clean.containsKey("message"))
        assertEquals("inbox", clean["target_tab"])
        assertTrue(clean["note_preview"]?.contains("[PHONE]") == true)

        val scrubbed = TelemetrySanitizer.scrubText("Authorization: Bearer abc.def.ghi email user@test.io")
        assertFalse(scrubbed.contains("abc.def.ghi"))
        assertFalse(scrubbed.contains("user@test.io"))

        val hashedA = TelemetrySanitizer.hashIdentifier("org-123")
        val hashedB = TelemetrySanitizer.hashIdentifier("org-123")
        assertNotNull(hashedA)
        assertEquals(hashedA, hashedB)
        assertFalse(hashedA.contains("org-123"))
    }

    @Test
    fun apiClientAttachesAppCheckHeaderAndSyncsNotificationFeed() = runTest {
        val persistence = InMemorySessionStorePersistence()
        val sessions = MobileSessionStore(persistence) {}
        sessions.activate(
            StoredSession(
                accessToken = "sb-token",
                refreshToken = "sb-refresh",
                expiresAt = 9_999_999_999L,
                user = User(
                    id = "11111111-1111-4111-8111-111111111111",
                    email = "owner@starx.io",
                    name = "Tara",
                    businessName = "StarX Clinic",
                    role = "owner",
                    organizationId = "22222222-2222-4222-8222-222222222222"
                )
            )
        )

        val seenHeaders = mutableListOf<String?>()
        var registeredTokenSeen = false
        var revokedSeen = false

        val mockEngine = MockEngine { request ->
            seenHeaders.add(request.headers["X-Firebase-AppCheck"])
            val path = request.url.encodedPath
            val jsonHeaders = headersOf(HttpHeaders.ContentType, ContentType.Application.Json.toString())
            when {
                path.endsWith("/notifications/register") && request.method.value == "POST" -> {
                    registeredTokenSeen = true
                    respond(
                        content = """{"success":true,"preferences":{"enabled":true,"previewMode":"privacy_safe","notifyInbox":true,"notifyHandoffs":true,"notifyBookings":true,"notifyLeads":true,"notifyTasks":true,"notifyOrders":true,"notifyWorkflows":true,"notifyAgents":true,"notifySecurity":true,"activeDevicesCount":1}}""",
                        status = HttpStatusCode.OK,
                        headers = jsonHeaders
                    )
                }
                path.endsWith("/notifications/register") && request.method.value == "DELETE" -> {
                    revokedSeen = true
                    respond(
                        content = """{"success":true,"revokedCount":1}""",
                        status = HttpStatusCode.OK,
                        headers = jsonHeaders
                    )
                }
                path.endsWith("/notifications/feed") && request.method.value == "GET" -> {
                    respond(
                        content = """{"success":true,"unreadCount":1,"items":[{"id":"n-1","organizationId":"22222222-2222-4222-8222-222222222222","eventType":"human_handoff","category":"inbox","channel":"WhatsApp","title":"Human handoff requested","body":"Open StarX Flow to review.","deepLinkRoute":"starxflow://inbox/conv-1","redacted":true,"createdAt":"2026-12-02T17:00:00Z"}]}""",
                        status = HttpStatusCode.OK,
                        headers = jsonHeaders
                    )
                }
                else -> respond(content = "{}", status = HttpStatusCode.OK, headers = jsonHeaders)
            }
        }

        val apiClient = StarXApiClient(
            sessions = sessions,
            baseUrl = "https://starx-flow.runs-on.dev",
            engine = mockEngine,
            appCheckProvider = object : AppCheckTokenProvider {
                override suspend fun getToken(forceRefresh: Boolean): String = "app-check-jwt-fixture"
            }
        )
        val controller = MobileNotificationController(apiClient = apiClient, sessions = sessions)

        val regResult = controller.registerDeviceToken("fcm-device-token-abc", "android", "Pixel Test")
        assertTrue(regResult is StarXResult.Success)
        assertTrue(registeredTokenSeen)

        val feedResult = controller.loadFeed()
        assertTrue(feedResult is StarXResult.Success)
        assertEquals(1, controller.feed.value.unreadCount)
        assertEquals("Human handoff requested", controller.feed.value.items.first().title)

        val revokeResult = apiClient.unregisterPushToken("fcm-device-token-abc", "android")
        assertTrue(revokeResult is StarXResult.Success)
        assertTrue(revokedSeen)
        assertTrue(seenHeaders.all { it == "app-check-jwt-fixture" })
    }
}
