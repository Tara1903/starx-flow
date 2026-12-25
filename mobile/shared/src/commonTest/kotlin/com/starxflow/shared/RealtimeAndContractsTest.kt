package com.starxflow.shared

import com.starxflow.shared.data.network.MobileContractsResponse
import com.starxflow.shared.data.network.PairingExchangeResponse
import com.starxflow.shared.data.realtime.RealtimeConnectionState
import com.starxflow.shared.data.realtime.RealtimeSignalController
import com.starxflow.shared.data.realtime.RealtimeSyncSignal
import kotlinx.serialization.json.Json
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class RealtimeAndContractsTest {
    @Test
    fun progressiveBackoffCapsAt60SecondsAndResetsOnConnect() {
        val controller = RealtimeSignalController()
        controller.bindWorkspace("org-a", initialCursorSeq = 10L)

        val delays = (1..9).map { controller.onDisconnected() }
        assertEquals(listOf(1_000L, 2_000L, 4_000L, 8_000L, 15_000L, 30_000L, 60_000L, 60_000L, 60_000L), delays)
        assertEquals(RealtimeConnectionState.BACKOFF, controller.state.value)

        controller.onConnected()
        assertEquals(RealtimeConnectionState.CONNECTED, controller.state.value)
        assertEquals(1_000L, controller.onDisconnected())
    }

    @Test
    fun gapBackfillTriggersOnlyForBoundWorkspaceAndNewerSequence() {
        val controller = RealtimeSignalController()
        controller.bindWorkspace("org-a", initialCursorSeq = 10L)

        assertFalse(controller.shouldBackfill(RealtimeSyncSignal("org-b", cursorSeq = 99L)))
        assertFalse(controller.shouldBackfill(RealtimeSyncSignal("org-a", cursorSeq = 10L)))
        assertTrue(controller.shouldBackfill(RealtimeSyncSignal("org-a", cursorSeq = 12L)))

        controller.markCursorSynced("org-a", 12L)
        assertFalse(controller.shouldBackfill(RealtimeSyncSignal("org-a", cursorSeq = 12L)))
    }

    @Test
    fun contractsV11AndPairingDtosParseStrictly() {
        val json = Json { ignoreUnknownKeys = true }
        val payload = """
            {
              "apiVersion": "1.1",
              "minSupportedClientVersion": "1.0.0",
              "billing": { "merchantOfRecord": "creem", "checkoutSurface": "system_browser_only" },
              "auth": {
                "header": "Authorization: Bearer <supabase_jwt>",
                "workspaceHeader": "X-Organization-ID",
                "otp": { "length": 8, "format": "alphanumeric_unambiguous", "alphabet": "23456789ABCDEFGHJKMNPQRSTUVWXYZ", "expirySeconds": 600, "resendCooldownSeconds": 30 },
                "oauthPkce": "S256"
              },
              "supportedPlatforms": ["android_phone", "windows", "linux", "macos"]
            }
        """.trimIndent()
        val parsed = json.decodeFromString<MobileContractsResponse>(payload)
        assertEquals("creem", parsed.billing.merchantOfRecord)
        assertEquals(8, parsed.auth.otp.length)
        assertEquals(30, parsed.auth.otp.resendCooldownSeconds)

        val ex = json.decodeFromString<PairingExchangeResponse>("""{"success":false,"reason":"authorization_pending"}""")
        assertFalse(ex.success)
        assertEquals("authorization_pending", ex.reason)
    }
}
