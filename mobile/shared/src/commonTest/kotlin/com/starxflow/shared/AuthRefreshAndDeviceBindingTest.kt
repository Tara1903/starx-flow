package com.starxflow.shared

import com.starxflow.shared.auth.MobileSessionStore
import com.starxflow.shared.auth.SessionPersistence
import com.starxflow.shared.auth.StoredSession
import com.starxflow.shared.core.StarXResult
import com.starxflow.shared.data.network.StarXApiClient
import com.starxflow.shared.data.network.StarXVerticalsApiClient
import com.starxflow.shared.data.network.WatchApprovalIssueRequest
import com.starxflow.shared.data.network.isAllowedStarXExternalUrl
import com.starxflow.shared.domain.model.User
import io.ktor.client.engine.mock.MockEngine
import io.ktor.client.engine.mock.respond
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.http.content.TextContent
import io.ktor.http.headersOf
import java.util.concurrent.atomic.AtomicInteger
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.delay
import kotlinx.coroutines.test.runTest
import kotlinx.datetime.Clock
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

private class RefreshTestSessionPersistence : SessionPersistence {
    private var stored: String? = null
    override fun read(): String? = stored
    override fun write(value: String) { stored = value }
    override fun clear() { stored = null }
}

class AuthRefreshAndDeviceBindingTest {

    private fun expiringStore(userId: String = "u-1", orgId: String = "org-1"): MobileSessionStore {
        val store = MobileSessionStore(RefreshTestSessionPersistence()) {}
        store.activate(
            StoredSession(
                accessToken = "old-access-token",
                refreshToken = "old-refresh-token",
                expiresAt = Clock.System.now().epochSeconds + 5, // inside 30s refresh window
                user = User(
                    id = userId,
                    email = "owner@starx.invalid",
                    name = "Tara",
                    businessName = "StarX",
                    role = "owner",
                    organizationId = orgId
                )
            )
        )
        return store
    }

    @Test
    fun concurrentCallersAcrossBothClientsShareSingleFlightRefreshAndPropagateDeviceId() = runTest {
        val store = expiringStore()
        val refreshCalls = AtomicInteger(0)
        val seenDeviceIds = mutableListOf<String?>()
        var magicLinkTypeSeen: String? = null
        val jsonHeaders = headersOf(HttpHeaders.ContentType, ContentType.Application.Json.toString())

        val engine = MockEngine { request ->
            when (request.url.encodedPath) {
                "/api/auth/native/refresh" -> {
                    refreshCalls.incrementAndGet()
                    delay(40)
                    respond(
                        """{"access_token":"fresh-access","refresh_token":"fresh-refresh","expires_in":3600}""",
                        headers = jsonHeaders
                    )
                }
                "/auth/v1/verify" -> {
                    val body = (request.body as? TextContent)?.text.orEmpty()
                    magicLinkTypeSeen = body
                    respond(
                        """{"access_token":"ml-access","refresh_token":"ml-refresh","expires_in":3600}""",
                        headers = jsonHeaders
                    )
                }
                "/api/settings/profile" -> respond(
                    """{"success":true,"profile":{"userId":"u-1","organizationId":"org-1","email":"owner@starx.invalid","role":"owner","name":"Tara","businessName":"StarX","businessType":"Salon"}}""",
                    headers = jsonHeaders
                )
                "/api/mobile/v1/devices" -> {
                    synchronized(seenDeviceIds) { seenDeviceIds.add(request.headers["X-Device-ID"]) }
                    if (request.method.value == "DELETE") {
                        respond("""{"success":true,"revokedCount":1,"authSessionRevoked":false}""", headers = jsonHeaders)
                    } else {
                        respond("""{"success":true,"devices":[]}""", headers = jsonHeaders)
                    }
                }
                "/api/mobile/v1/pairing" -> {
                    synchronized(seenDeviceIds) { seenDeviceIds.add(request.headers["X-Device-ID"]) }
                    respond("""{"success":true,"deviceLabel":"TCL TV","platform":"android_tv","pairingScope":"tv_display_readonly"}""", headers = jsonHeaders)
                }
                "/api/sxie/overview" -> {
                    synchronized(seenDeviceIds) { seenDeviceIds.add(request.headers["X-Device-ID"]) }
                    respond("""{"success":true,"status":"ok","openConflicts":[{"id":"c1"}],"insights":[{"id":"i1"},{"id":"i2"}],"learningProposals":[],"pendingApprovals":[{"id":"p1"}]}""", headers = jsonHeaders)
                }
                "/api/autopilot/approvals" -> {
                    synchronized(seenDeviceIds) { seenDeviceIds.add(request.headers["X-Device-ID"]) }
                    if (request.method.value == "POST") {
                        respond("""{"ok":true,"data":{"id":"ap-1","status":"approved"}}""", headers = jsonHeaders)
                    } else {
                        respond("""{"ok":true,"data":{"approvals":[{"id":"ap-1","title":"Pause ad","status":"pending","risk_class":"medium"}]}}""", headers = jsonHeaders)
                    }
                }
                "/api/connect/grants" -> {
                    synchronized(seenDeviceIds) { seenDeviceIds.add(request.headers["X-Device-ID"]) }
                    if (request.method.value == "DELETE") {
                        respond("""{"ok":true,"data":{"revoked":true,"grantId":"g-1"}}""", headers = jsonHeaders)
                    } else {
                        respond("""{"ok":true,"data":{"grants":[{"id":"g-1","client_id":"claude-mcp","approved_scopes":["crm:read"]}]}}""", headers = jsonHeaders)
                    }
                }
                else -> respond("{}", status = HttpStatusCode.OK, headers = jsonHeaders)
            }
        }

        val apiClient = StarXApiClient(
            sessions = store,
            baseUrl = "https://fixture.invalid",
            supabaseUrl = "https://supa.invalid",
            supabaseAnonKey = "anon-fixture-key",
            engine = engine,
            deviceIdProvider = { "and-device-123456" }
        )
        val verticalsClient = StarXVerticalsApiClient(
            sessions = store,
            baseUrl = "https://fixture.invalid",
            deviceIdProvider = { "and-device-123456" },
            tokenProvider = apiClient.tokenProvider,
            engine = engine
        )

        // Fire 8 concurrent requests mixed across BOTH clients!
        val results = listOf(
            async { apiClient.listDeviceSessions() },
            async { apiClient.listDeviceSessions() },
            async { apiClient.previewPairing("AB23CD45") },
            async { apiClient.revokeDeviceSession(deviceId = "old-tv-99999") },
            async { verticalsClient.getSxieOverview() },
            async { verticalsClient.getSxieOverview() },
            async { verticalsClient.getSxieOverview() },
            async { verticalsClient.getSxieOverview() }
        ).awaitAll()

        assertTrue(results.all { it is StarXResult.Success }, "All concurrent calls should succeed after single-flight refresh")
        assertEquals(1, refreshCalls.get(), "Single-flight Mutex MUST coalesce concurrent refreshes into exactly 1 call!")
        assertTrue(seenDeviceIds.isNotEmpty() && seenDeviceIds.all { it == "and-device-123456" }, "Every call must send X-Device-ID")

        // Verify magiclink alignment with otpService.ts generateLink({ type: 'magiclink' })
        val ml = apiClient.exchangeTokenHashForSession("tok-hash-xyz")
        assertTrue(ml is StarXResult.Success)
        assertTrue(magicLinkTypeSeen.orEmpty().contains("\"type\":\"magiclink\""))

        // Verify real backend envelope decoding for SXIE, Autopilot approvals, and Connect grants
        val sxie = verticalsClient.getSxieOverview()
        assertTrue(sxie is StarXResult.Success)
        assertEquals(1, sxie.data.conflictsCount)
        assertEquals(2, sxie.data.openInsightsCount)
        assertEquals(1, sxie.data.pendingApprovalsCount)

        val approvals = verticalsClient.getAutopilotApprovals()
        assertTrue(approvals is StarXResult.Success && approvals.data.single().id == "ap-1")
        assertTrue(verticalsClient.decideAutopilotApproval("ap-1", "approve") is StarXResult.Success)

        val grants = verticalsClient.getConnectGrants()
        assertTrue(grants is StarXResult.Success && grants.data.single().id == "g-1")
        assertTrue(verticalsClient.revokeConnectGrant("g-1") is StarXResult.Success)

        // Verify H1 regression: WatchApprovalIssueRequest must NOT serialize riskClass
        val encoded = Json.encodeToString(WatchApprovalIssueRequest(deviceId = "watch-001", actionRef = "lead:1"))
        assertFalse(encoded.contains("riskClass"))
    }

    @Test
    fun deniedRefreshClearsSessionCleanly() = runTest {
        val store = expiringStore()
        val jsonHeaders = headersOf(HttpHeaders.ContentType, ContentType.Application.Json.toString())
        val engine = MockEngine { request ->
            when (request.url.encodedPath) {
                "/api/auth/native/refresh" -> respond("""{"error":"invalid_grant"}""", status = HttpStatusCode.Unauthorized, headers = jsonHeaders)
                else -> error("Unexpected request: ${request.url.encodedPath}")
            }
        }
        val apiClient = StarXApiClient(
            sessions = store,
            baseUrl = "https://fixture.invalid",
            supabaseUrl = "https://supa.invalid",
            supabaseAnonKey = "anon-fixture-key",
            engine = engine
        )
        val res = apiClient.listDeviceSessions()
        assertTrue(res is StarXResult.Error && res.statusCode == 401)
        assertNull(store.current(), "401 refresh failure MUST clear session state immediately")
    }

    @Test
    fun externalUrlAllowlistBlocksSpoofedHostsAndInsecureSchemes() {
        assertTrue(isAllowedStarXExternalUrl("https://starx-flow.runs-on.dev/login"))
        assertTrue(isAllowedStarXExternalUrl("https://checkout.creem.io/cs_test_123"))
        assertTrue(isAllowedStarXExternalUrl("https://creem.io/billing"))
        assertTrue(isAllowedStarXExternalUrl("https://proj.supabase.co/auth/v1/authorize"))

        assertFalse(isAllowedStarXExternalUrl("http://starx-flow.runs-on.dev/login"))
        assertFalse(isAllowedStarXExternalUrl("https://creem.io@evil.example/phish"))
        assertFalse(isAllowedStarXExternalUrl("https://evil-creem.io/checkout"))
        assertFalse(isAllowedStarXExternalUrl("https://evil.example\\@creem.io/"))
        assertFalse(isAllowedStarXExternalUrl("javascript:alert(1)"))
    }

    @Test
    fun httpSendInterceptorAttachesDeviceIdOnLegacyAuthenticatedEndpoints() = runTest {
        val store = expiringStore()
        store.activate(
            store.current()!!.credentials.copy(expiresAt = Clock.System.now().epochSeconds + 3600)
        )
        var seenDeviceId: String? = null
        val jsonHeaders = headersOf(HttpHeaders.ContentType, ContentType.Application.Json.toString())
        val engine = MockEngine { request ->
            seenDeviceId = request.headers["X-Device-ID"]
            respond("""{"success":true,"leads":[]}""", headers = jsonHeaders)
        }
        val apiClient = StarXApiClient(
            sessions = store,
            baseUrl = "https://fixture.invalid",
            supabaseUrl = "https://supa.invalid",
            supabaseAnonKey = "anon-fixture-key",
            engine = engine,
            deviceIdProvider = { "and-device-123456" }
        )
        apiClient.getLeads()
        assertEquals("and-device-123456", seenDeviceId)
    }

    @Test
    fun completePkceSignInExchangesCodeVerifiesProfileAndFailsClosedWhenConfigMissing() = runTest {
        val store = MobileSessionStore(RefreshTestSessionPersistence()) {}
        val jsonHeaders = headersOf(HttpHeaders.ContentType, ContentType.Application.Json.toString())

        // Missing Supabase config must fail explicitly instead of silently sending empty URL requests
        val unconfigured = StarXApiClient(
            sessions = store,
            baseUrl = "https://fixture.invalid",
            supabaseUrl = "",
            supabaseAnonKey = "",
            engine = MockEngine { error("Should never issue network call when unconfigured") }
        )
        val missingOtp = unconfigured.exchangeTokenHashForSession("hash-1")
        assertTrue(missingOtp is StarXResult.Error && missingOtp.statusCode == 500)
        val missingPkce = unconfigured.completePkceSignIn("code-1", "verifier-1")
        assertTrue(missingPkce is StarXResult.Error && missingPkce.statusCode == 500)

        // Inline user.id path
        var seenPkceBody = ""
        var seenApikey = ""
        var seenGrantType = ""
        val inlineEngine = MockEngine { request ->
            when (request.url.encodedPath) {
                "/auth/v1/token" -> {
                    seenGrantType = request.url.parameters["grant_type"].orEmpty()
                    seenApikey = request.headers["apikey"].orEmpty()
                    seenPkceBody = (request.body as? TextContent)?.text.orEmpty()
                    respond(
                        """{"access_token":"pkce-acc","refresh_token":"pkce-ref","expires_in":3600,"user":{"id":"u-pkce","email":"owner@starx.invalid"}}""",
                        headers = jsonHeaders
                    )
                }
                "/api/settings/profile" -> respond(
                    """{"success":true,"profile":{"userId":"u-pkce","organizationId":"org-pkce","email":"owner@starx.invalid","role":"owner","name":"Tara","businessName":"StarX Studio","businessType":"Salon"}}""",
                    headers = jsonHeaders
                )
                else -> error("Unexpected path: ${request.url.encodedPath}")
            }
        }
        val inlineClient = StarXApiClient(
            sessions = store,
            baseUrl = "https://fixture.invalid",
            supabaseUrl = "https://supa.invalid",
            supabaseAnonKey = "anon-fixture-key",
            engine = inlineEngine
        )
        val done = inlineClient.completePkceSignIn("auth-code-123", "code-verifier-456")
        assertTrue(done is StarXResult.Success)
        assertEquals("pkce", seenGrantType)
        assertEquals("anon-fixture-key", seenApikey)
        assertTrue(seenPkceBody.contains("\"auth_code\":\"auth-code-123\""))
        assertTrue(seenPkceBody.contains("\"code_verifier\":\"code-verifier-456\""))
        assertEquals("org-pkce", store.current()?.scope?.organizationId)

        // Fallback GET /auth/v1/user when token response omits inline user object
        val fallbackStore = MobileSessionStore(RefreshTestSessionPersistence()) {}
        val fallbackEngine = MockEngine { request ->
            when (request.url.encodedPath) {
                "/auth/v1/token" -> respond(
                    """{"access_token":"pkce-acc-2","refresh_token":"pkce-ref-2","expires_in":3600}""",
                    headers = jsonHeaders
                )
                "/auth/v1/user" -> respond("""{"id":"u-fb","email":"fb@starx.invalid"}""", headers = jsonHeaders)
                "/api/settings/profile" -> respond(
                    """{"success":true,"profile":{"userId":"u-fb","organizationId":"org-fb","email":"fb@starx.invalid","role":"owner","name":"Tara","businessName":"StarX Fallback","businessType":"Salon"}}""",
                    headers = jsonHeaders
                )
                else -> error("Unexpected path: ${request.url.encodedPath}")
            }
        }
        val fallbackClient = StarXApiClient(
            sessions = fallbackStore,
            baseUrl = "https://fixture.invalid",
            supabaseUrl = "https://supa.invalid",
            supabaseAnonKey = "anon-fixture-key",
            engine = fallbackEngine
        )
        val fbDone = fallbackClient.completePkceSignIn("auth-code-9", "verifier-9")
        assertTrue(fbDone is StarXResult.Success)
        assertEquals("u-fb", fallbackStore.current()?.scope?.userId)
    }

    @Test
    fun firstPartyAuthCodeExchangeAndRefreshWorkWithoutEmbeddedSupabaseKey() = runTest {
        val store = MobileSessionStore(RefreshTestSessionPersistence()) {}
        val jsonHeaders = headersOf(HttpHeaders.ContentType, ContentType.Application.Json.toString())
        var seenGrant = ""
        var seenVerifier = ""
        var refreshHit = false

        val engine = MockEngine { request ->
            when (request.url.encodedPath) {
                "/api/auth/native/token" -> {
                    val body = (request.body as? TextContent)?.text.orEmpty()
                    seenGrant = body
                    seenVerifier = body
                    respond(
                        """{"access_token":"fp-acc","refresh_token":"fp-ref","token_type":"bearer","expires_in":3600,"organization_id":"org-fp","provider_used":"starx","user":{"id":"u-fp","email":"fp@starx.invalid","name":"Tara","businessName":"StarX Biz","businessType":"Salon","role":"owner","onboardingComplete":true,"organizationId":"org-fp"}}""",
                        headers = jsonHeaders
                    )
                }
                "/api/auth/native/refresh" -> {
                    refreshHit = true
                    respond(
                        """{"access_token":"fp-acc-2","refresh_token":"fp-ref-2","token_type":"bearer","expires_in":3600}""",
                        headers = jsonHeaders
                    )
                }
                "/api/settings/profile" -> respond(
                    """{"success":true,"profile":{"userId":"u-fp","organizationId":"org-fp","email":"fp@starx.invalid","role":"owner","name":"Tara","businessName":"StarX Biz","businessType":"Salon"}}""",
                    headers = jsonHeaders
                )
                "/api/mobile/v1/devices" -> respond("""{"success":true,"devices":[]}""", headers = jsonHeaders)
                else -> error("Unexpected path: ${request.url.encodedPath}")
            }
        }

        // Blank Supabase URL/anon key — proves first-party brokerage needs zero embedded Supabase keys!
        val client = StarXApiClient(
            sessions = store,
            baseUrl = "https://fixture.invalid",
            supabaseUrl = "",
            supabaseAnonKey = "",
            engine = engine,
            deviceIdProvider = { "win-fp-device-001" }
        )
        val ok = client.completeFirstPartyBrowserSignIn(
            code = "sxna_valid_code_123456",
            codeVerifier = "a".repeat(48),
            clientId = "starx-windows",
            redirectUri = "http://127.0.0.1:54321/auth/callback"
        )
        assertTrue(ok is StarXResult.Success)
        assertTrue(seenGrant.contains("\"grant_type\":\"authorization_code\""))
        assertTrue(seenVerifier.contains("\"code_verifier\":\"${"a".repeat(48)}\""))
        assertEquals("org-fp", store.current()?.scope?.organizationId)

        // Force expiring window -> triggers /api/auth/native/refresh automatically
        store.activate(store.current()!!.credentials.copy(expiresAt = Clock.System.now().epochSeconds + 5))
        val devRes = client.listDeviceSessions()
        assertTrue(devRes is StarXResult.Success)
        assertTrue(refreshHit)
        assertEquals("fp-acc-2", store.current()?.credentials?.accessToken)
    }
}
