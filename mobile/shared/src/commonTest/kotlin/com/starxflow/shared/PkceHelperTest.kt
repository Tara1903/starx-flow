package com.starxflow.shared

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
}
