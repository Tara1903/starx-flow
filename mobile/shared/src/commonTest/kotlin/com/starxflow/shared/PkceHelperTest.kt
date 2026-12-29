package com.starxflow.shared

import com.starxflow.shared.auth.PkceAuthFlowCoordinator
import com.starxflow.shared.auth.PkceCallbackResult
import com.starxflow.shared.auth.PkceHelper
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertTrue

class PkceHelperTest {
    @Test
    fun derivesRfc7636S256CodeChallengeExactly() {
        // Official RFC 7636 Appendix B test vector!
        val verifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"
        val expectedChallenge = "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM"
        assertEquals(expectedChallenge, PkceHelper.sha256CodeChallenge(verifier))
    }

    @Test
    fun enforcesHttpsAuthorizeEndpointAndS256Method() {
        val url = PkceHelper.buildAuthorizeUrl(
            authorizeEndpoint = "https://auth.starx-flow.runs-on.dev/oauth/authorize",
            clientId = "starx-native",
            redirectUri = "starxflow://auth/callback",
            scope = "openid profile email",
            state = PkceHelper.generateState(),
            codeChallenge = PkceHelper.sha256CodeChallenge(PkceHelper.generateCodeVerifier())
        )
        assertTrue(url.contains("code_challenge_method=S256"))
        assertTrue(url.contains("response_type=code"))
        assertFailsWith<IllegalArgumentException> {
            PkceHelper.buildAuthorizeUrl(
                authorizeEndpoint = "http://insecure.example/auth",
                clientId = "starx",
                redirectUri = "starxflow://cb",
                scope = "openid",
                state = "s1",
                codeChallenge = "c1"
            )
        }
    }

    @Test
    fun coordinatorValidatesStateRedirectUriExpiryAndReplay() {
        var clockMs = 1_000_000L
        val coordinator = PkceAuthFlowCoordinator(nowMs = { clockMs })
        val tx = coordinator.begin(
            authorizeEndpoint = "https://auth.starx-flow.runs-on.dev/oauth/authorize",
            clientId = "starx-desktop",
            redirectUri = "http://127.0.0.1:49152/auth/callback",
            ttlMs = 120_000L
        )

        // Wrong state rejected
        val badState = coordinator.validateAndConsumeCallback(
            "http://127.0.0.1:49152/auth/callback?code=abc&state=forged"
        )
        assertTrue(badState is PkceCallbackResult.Rejected)

        // Redirect URI mismatch rejected (even with valid state!)
        val badRedirect = coordinator.validateAndConsumeCallback(
            "https://evil.example/auth/callback?code=abc&state=${tx.state}"
        )
        assertTrue(badRedirect is PkceCallbackResult.Rejected)

        // Valid callback succeeds once
        val ok = coordinator.validateAndConsumeCallback(
            "http://127.0.0.1:49152/auth/callback?code=authcode-123&state=${tx.state}"
        )
        assertTrue(ok is PkceCallbackResult.Verified)
        assertEquals("authcode-123", ok.code)
        assertEquals(tx.codeVerifier, ok.codeVerifier)

        // Replay of exact same state rejected
        val replay = coordinator.validateAndConsumeCallback(
            "http://127.0.0.1:49152/auth/callback?code=authcode-123&state=${tx.state}"
        )
        assertTrue(replay is PkceCallbackResult.Rejected)
        assertTrue(replay.reason.contains("replay", ignoreCase = true))

        // Expired state rejected
        val tx2 = coordinator.begin(
            authorizeEndpoint = "https://auth.starx-flow.runs-on.dev/oauth/authorize",
            clientId = "starx-desktop",
            redirectUri = "http://127.0.0.1:49153/auth/callback",
            ttlMs = 60_000L
        )
        clockMs += 61_000L
        val expired = coordinator.validateAndConsumeCallback(
            "http://127.0.0.1:49153/auth/callback?code=late&state=${tx2.state}"
        )
        assertTrue(expired is PkceCallbackResult.Rejected)
        assertTrue(expired.reason.contains("expired", ignoreCase = true))

        // OAuth error parameter rejected
        val tx3 = coordinator.begin(
            authorizeEndpoint = "https://auth.starx-flow.runs-on.dev/oauth/authorize",
            clientId = "starx-desktop",
            redirectUri = "starxflow://auth/callback"
        )
        val denied = coordinator.validateAndConsumeCallback(
            "starxflow://auth/callback?error=access_denied&state=${tx3.state}"
        )
        assertTrue(denied is PkceCallbackResult.Rejected)
    }

    @Test
    fun supabaseGoTruePkceUsesStarxStatePersistsAcrossRestartAndRejectsReplay() {
        var clockMs = 5_000_000L
        val first = PkceAuthFlowCoordinator(nowMs = { clockMs })
        val tx = first.beginSupabaseOAuth(
            supabaseUrl = "https://proj.supabase.co",
            redirectUri = "starxflow://auth/callback",
            provider = "google",
            ttlMs = 120_000L
        )
        assertTrue(tx.authorizeUrl.startsWith("https://proj.supabase.co/auth/v1/authorize?"))
        assertTrue(tx.authorizeUrl.contains("provider=google"))
        assertTrue(tx.authorizeUrl.contains("code_challenge_method=S256"))
        assertTrue(tx.authorizeUrl.contains("redirect_to=starxflow%3A%2F%2Fauth%2Fcallback%3Fstarx_state%3D"))

        val serialized = first.exportPendingTx(tx.state)
        assertTrue(!serialized.isNullOrBlank())

        // Simulate Android process recreation during browser OAuth
        val restored = PkceAuthFlowCoordinator(nowMs = { clockMs })
        assertTrue(restored.restorePendingTx(serialized!!))
        val badBase = restored.validateAndConsumeCallback(
            "https://evil.example/auth/callback?starx_state=${tx.state}&code=pkce-999"
        )
        assertTrue(badBase is PkceCallbackResult.Rejected)

        val ok = restored.validateAndConsumeCallback(
            "starxflow://auth/callback?starx_state=${tx.state}&code=pkce-999"
        )
        assertTrue(ok is PkceCallbackResult.Verified)
        assertEquals("pkce-999", ok.code)
        assertEquals(tx.codeVerifier, ok.codeVerifier)

        val replay = restored.validateAndConsumeCallback(
            "starxflow://auth/callback?starx_state=${tx.state}&code=pkce-999"
        )
        assertTrue(replay is PkceCallbackResult.Rejected)
        assertTrue(replay.reason.contains("replay", ignoreCase = true))

        // Expired persisted tx cannot be restored
        clockMs += 121_000L
        val afterExpiry = PkceAuthFlowCoordinator(nowMs = { clockMs })
        assertTrue(!afterExpiry.restorePendingTx(serialized))
    }

    @Test
    fun firstPartyBrowserAuthBuildsSecureUrlSupportsCancelAndBlocksHttpInProd() {
        val coord = PkceAuthFlowCoordinator()
        val starxTx = coord.beginFirstPartyAuth(
            apiBaseUrl = "https://starx-flow.runs-on.dev",
            clientId = "starx-windows",
            redirectUri = "http://127.0.0.1:54321/auth/callback",
            provider = "starx",
            deviceId = "win-device-123456",
            deviceLabel = "Surface",
            platform = "windows",
            appVersion = "1.1.0"
        )
        assertTrue(starxTx.authorizeUrl.startsWith("https://starx-flow.runs-on.dev/auth/native?"))
        assertTrue(starxTx.authorizeUrl.contains("client_id=starx-windows"))
        assertTrue(starxTx.authorizeUrl.contains("code_challenge_method=S256"))
        assertTrue(starxTx.authorizeUrl.contains("provider=starx"))
        assertTrue(!starxTx.authorizeUrl.contains("access_token"))
        assertTrue(!starxTx.authorizeUrl.contains("refresh_token"))

        // Cancel clears pending state so late callback is rejected
        coord.cancelPending(starxTx.state)
        val afterCancel = coord.validateAndConsumeCallback(
            "http://127.0.0.1:54321/auth/callback?code=sxna_late&state=${starxTx.state}"
        )
        assertTrue(afterCancel is PkceCallbackResult.Rejected)

        // Google provider routes through same first-party /auth/native endpoint
        val googleTx = coord.beginFirstPartyAuth(
            apiBaseUrl = "https://starx-flow.runs-on.dev",
            clientId = "starx-android",
            redirectUri = "starxflow://auth/callback",
            provider = "google"
        )
        assertTrue(googleTx.authorizeUrl.contains("/auth/native?"))
        assertTrue(googleTx.authorizeUrl.contains("provider=google"))

        // Non-loopback HTTP rejected
        assertFailsWith<IllegalArgumentException> {
            coord.beginFirstPartyAuth(
                apiBaseUrl = "http://example.com",
                clientId = "starx-windows",
                redirectUri = "http://127.0.0.1:54321/auth/callback"
            )
        }

        // App Link callback returns clientId and rejects duplicate params / handles multi-byte UTF-8 safely
        val appLinkTx = coord.beginFirstPartyAuth(
            apiBaseUrl = "https://starx-flow.runs-on.dev",
            clientId = "starx-android",
            redirectUri = "https://starx-flow.runs-on.dev/auth/native/callback",
            provider = "starx"
        )
        val dupState = coord.validateAndConsumeCallback(
            "https://starx-flow.runs-on.dev/auth/native/callback?code=sxna_1&state=${appLinkTx.state}&state=evil"
        )
        assertTrue(dupState is PkceCallbackResult.Rejected)
        val utf8Ok = coord.validateAndConsumeCallback(
            "https://starx-flow.runs-on.dev/auth/native/callback?note=café&code=sxna_utf8_ok&state=${appLinkTx.state}"
        )
        assertTrue(utf8Ok is PkceCallbackResult.Verified)
        assertEquals("starx-android", utf8Ok.clientId)
        assertEquals("sxna_utf8_ok", utf8Ok.code)

        // App Link tx accepts StarX Flow's exact custom-scheme fallback handoff, returning canonical redirectUri
        val fallbackTx = coord.beginFirstPartyAuth(
            apiBaseUrl = "https://starx-flow.runs-on.dev",
            clientId = "starx-android",
            redirectUri = "https://starx-flow.runs-on.dev/auth/native/callback",
            provider = "starx"
        )
        val wrongSchemePath = coord.validateAndConsumeCallback(
            "starxflow://evil/callback?code=sxna_bad&state=${fallbackTx.state}"
        )
        assertTrue(wrongSchemePath is PkceCallbackResult.Rejected)
        val fallbackOk = coord.validateAndConsumeCallback(
            "starxflow://auth/callback?code=sxna_fallback_ok&state=${fallbackTx.state}"
        )
        assertTrue(fallbackOk is PkceCallbackResult.Verified)
        assertEquals("https://starx-flow.runs-on.dev/auth/native/callback", fallbackOk.redirectUri)
        assertEquals("starx-android", fallbackOk.clientId)
        assertEquals("sxna_fallback_ok", fallbackOk.code)

        // Desktop loopback tx must NOT accept custom-scheme fallback
        val desktopTx = coord.beginFirstPartyAuth(
            apiBaseUrl = "https://starx-flow.runs-on.dev",
            clientId = "starx-windows",
            redirectUri = "http://127.0.0.1:54322/auth/callback",
            provider = "starx"
        )
        val desktopReject = coord.validateAndConsumeCallback(
            "starxflow://auth/callback?code=sxna_wrong&state=${desktopTx.state}"
        )
        assertTrue(desktopReject is PkceCallbackResult.Rejected)
    }
}
