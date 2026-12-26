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
}
