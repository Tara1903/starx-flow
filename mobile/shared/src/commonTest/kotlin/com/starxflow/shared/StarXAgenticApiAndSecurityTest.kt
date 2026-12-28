package com.starxflow.shared

import com.starxflow.shared.auth.ActiveSession
import com.starxflow.shared.auth.MobileSessionStore
import com.starxflow.shared.auth.SessionPersistence
import com.starxflow.shared.auth.StoredSession
import com.starxflow.shared.core.StarXResult
import com.starxflow.shared.data.network.AiActivityResponse
import com.starxflow.shared.data.network.CreateWorkflowRequest
import com.starxflow.shared.data.network.KnowledgeRetrieveResponse
import com.starxflow.shared.data.network.ResolveConflictRequest
import com.starxflow.shared.data.network.SaveAutopilotPolicyRequest
import com.starxflow.shared.data.network.StarXAgenticApiClient
import com.starxflow.shared.data.network.StudioChatRequest
import com.starxflow.shared.data.network.StudioStreamEvent
import com.starxflow.shared.data.network.WorkforceAgentDetailData
import com.starxflow.shared.data.network.WriteWorkforceMemoryRequest
import com.starxflow.shared.domain.model.User
import io.ktor.client.engine.mock.MockEngine
import io.ktor.client.engine.mock.respond
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.http.headersOf
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertIs
import kotlin.test.assertTrue

/**
 * Deterministic Stage 2.5 KMP Contract & Security Tests (MockEngine — NEVER claims live LLM execution).
 * Exercises Scenarios A–L contracts, SSE streaming, tenant switch isolation, opt-in policy gates,
 * expired approval 409 handling, and real `/api/ai/activity` trace parsing.
 */
class StarXAgenticApiAndSecurityTest {

    private class InMemoryPersistence : SessionPersistence {
        private var raw: String? = null
        override fun read(): String? = raw
        override fun write(value: String) { raw = value }
        override fun clear() { raw = null }
    }

    private fun storeFor(orgId: String, userId: String = "u1"): MobileSessionStore {
        val store = MobileSessionStore(InMemoryPersistence()) {}
        store.activate(
            StoredSession(
                accessToken = "tok-$orgId",
                refreshToken = "ref-$orgId",
                expiresAt = 2_000_000_000L,
                user = User(userId, "owner@apex-clinic.example", "Elena", "Apex", "dental", "owner", true, "growth", orgId)
            )
        )
        return store
    }

    @Test
    fun scenarioA_groundedKnowledgeRetrievalAndCitation(): Unit = runBlocking {
        val store = storeFor("org-a")
        val engine = MockEngine { req ->
            assertEquals("org-a", req.headers["X-Organization-ID"])
            respond(
                content = """{"success":true,"query":"crown deposit","matches":[{"chunkId":"ch1","documentId":"doc2","documentTitle":"Implant Pricing Guide 2027","content":"Standard crown deposit: EUR 350","score":0.89}],"sourcesCited":[{"title":"Implant Pricing Guide 2027","score":0.89}],"hasSufficientContext":true,"contextText":"[Source 1]"}""",
                status = HttpStatusCode.OK,
                headers = headersOf(HttpHeaders.ContentType, ContentType.Application.Json.toString())
            )
        }
        val client = StarXAgenticApiClient(store, baseUrl = "https://example.test", engine = engine)
        val res = client.retrieveKnowledge("crown deposit")
        assertIs<StarXResult.Success<KnowledgeRetrieveResponse>>(res)
        val data = res.data
        assertTrue(data.hasSufficientContext)
        assertEquals("Implant Pricing Guide 2027", data.sourcesCited.first().title)
        assertEquals(0.89, data.matches.first().score)
    }

    @Test
    fun scenarioD_and_L3PolicyOptInGateBlocksSilentElevation(): Unit = runBlocking {
        val store = storeFor("org-a")
        var networkHit = false
        val engine = MockEngine {
            networkHit = true
            respond("{}", HttpStatusCode.OK, headersOf(HttpHeaders.ContentType, "application/json"))
        }
        val client = StarXAgenticApiClient(store, baseUrl = "https://example.test", engine = engine)
        val res = client.saveAutopilotPolicy(
            SaveAutopilotPolicyRequest(maxAutonomyLevel = 4, explicitOptInConfirmed = false)
        )
        assertIs<StarXResult.Error>(res)
        assertEquals(400, res.statusCode)
        assertEquals(false, networkHit, "Client MUST reject L3-L5 without explicit opt-in before hitting network")
    }

    @Test
    fun scenarioE_knowledgeConflictResolutionPostsOrgScopedDecision(): Unit = runBlocking {
        val store = storeFor("org-a")
        val engine = MockEngine { req ->
            assertEquals("/api/sxie/conflicts/c-99", req.url.encodedPath)
            assertEquals("org-a", req.headers["X-Organization-ID"])
            respond("""{"success":true}""", HttpStatusCode.OK, headersOf(HttpHeaders.ContentType, "application/json"))
        }
        val client = StarXAgenticApiClient(store, baseUrl = "https://example.test", engine = engine)
        val res = client.resolveSxieConflict("c-99", ResolveConflictRequest(action = "resolved", authoritativeValue = "EUR 350"))
        assertIs<StarXResult.Success<Boolean>>(res)
        assertTrue(res.data)
    }

    @Test
    fun scenarioF_and_G_workforceConfigVersionsRunsAndEmergencyPause(): Unit = runBlocking {
        val store = storeFor("org-a")
        val paths = mutableListOf<String>()
        val engine = MockEngine { req ->
            paths += req.url.encodedPath
            when (req.url.encodedPath) {
                "/api/workforce/agents/ag1" -> respond(
                    """{"ok":true,"data":{"agent":{"id":"ag1","name":"Clara","role":"receptionist","lifecycle_state":"active","is_active":true,"autonomy_level":2},"versions":[{"id":"v2","version_number":2,"config_digest":"abc123","requires_reauth":false}]}}""",
                    HttpStatusCode.OK,
                    headersOf(HttpHeaders.ContentType, "application/json")
                )
                "/api/workforce/runs/g1" -> respond("""{"ok":true}""", HttpStatusCode.OK, headersOf(HttpHeaders.ContentType, "application/json"))
                else -> respond("""{"ok":true}""", HttpStatusCode.OK, headersOf(HttpHeaders.ContentType, "application/json"))
            }
        }
        val client = StarXAgenticApiClient(store, baseUrl = "https://example.test", engine = engine)
        val detail = client.getWorkforceAgentDetail("ag1")
        assertIs<StarXResult.Success<WorkforceAgentDetailData>>(detail)
        assertEquals(2, detail.data.versions.first().versionNumber)

        val save = client.updateWorkforceAgentConfig("ag1", buildJsonObject { put("model_preference", "gemini-flash-lite-latest") }, "Switch model")
        assertIs<StarXResult.Success<Boolean>>(save)

        val pauseRun = client.controlWorkforceRun("g1", "pause")
        assertIs<StarXResult.Success<Boolean>>(pauseRun)
        val pauseAgent = client.transitionAgentLifecycle("ag1", "pause", reason = "Emergency stop")
        assertIs<StarXResult.Success<Boolean>>(pauseAgent)
        assertTrue(paths.contains("/api/workforce/agents/ag1/lifecycle"))
    }

    @Test
    fun scenarioH_workspaceSwitchDropsStaleResponse(): Unit = runBlocking {
        val store = storeFor("org-a")
        val engine = MockEngine {
            // Simulate concurrent workspace switch mid-flight!
            store.activate(
                StoredSession(
                    accessToken = "tok-org-b",
                    refreshToken = "ref-org-b",
                    expiresAt = 2_000_000_000L,
                    user = User("u1", "owner@apex-clinic.example", "Elena", "Beta", "dental", "owner", true, "growth", "org-b")
                )
            )
            respond(
                """{"success":true,"entries":[{"id":"trace-from-org-a","summary":"SECRET_ORG_A"}],"summary":{"total":1}}""",
                HttpStatusCode.OK,
                headersOf(HttpHeaders.ContentType, "application/json")
            )
        }
        val client = StarXAgenticApiClient(store, baseUrl = "https://example.test", engine = engine)
        val res = client.getAiActivity()
        assertIs<StarXResult.Error>(res)
        assertEquals(401, res.statusCode, "Response from Org A must be rejected after switching to Org B")
    }

    @Test
    fun scenarioJ_and_SSE_streamingChatParsesDeltasAndCompletion(): Unit = runBlocking {
        val store = storeFor("org-a")
        val sse = buildString {
            append("event: delta\n")
            append("data: {\"delta\":\"Hello \"}\n\n")
            append("event: delta\n")
            append("data: {\"delta\":\"Elena.\"}\n\n")
            append("event: complete\n")
            append("data: {\"ok\":true}\n\n")
        }
        val engine = MockEngine { req ->
            assertEquals("text/event-stream", req.headers["Accept"])
            respond(sse, HttpStatusCode.OK, headersOf(HttpHeaders.ContentType, "text/event-stream"))
        }
        val client = StarXAgenticApiClient(store, baseUrl = "https://example.test", engine = engine)
        val events = mutableListOf<StudioStreamEvent>()
        val res = client.streamAutopilotChat(StudioChatRequest(message = "Status?", stream = true)) { events += it }
        assertIs<StarXResult.Success<Unit>>(res)
        assertEquals(3, events.size)
        assertEquals("Hello Elena.", events.filter { it.type == "delta" }.joinToString("") { it.textDelta })
        assertEquals("complete", events.last().type)
    }

    @Test
    fun scenarioK_realAiActivityAndFailureStates(): Unit = runBlocking {
        val store = storeFor("org-a")
        val engine = MockEngine { req ->
            when (req.url.encodedPath) {
                "/api/ai/activity" -> respond(
                    """{"success":true,"entries":[{"id":"tr-1","executionMode":"live","agentName":"Clara","provider":"nvidia","model":"nvidia/nemotron-3.5-lightning-30b-a3b","latencyMs":412,"ragChunksCount":3,"toolNamesUsed":["checkCalendarAvailability"],"requiresHandoff":false,"summary":"Verified Thu 16:00 slot"}],"summary":{"total":1,"liveCount":1}}""",
                    HttpStatusCode.OK,
                    headersOf(HttpHeaders.ContentType, "application/json")
                )
                "/api/autopilot/capabilities" -> respond(
                    """{"ok":false,"error":"Expired"}""",
                    HttpStatusCode.Conflict,
                    headersOf(HttpHeaders.ContentType, "application/json")
                )
                "/api/workforce/memory" -> respond(
                    """{"ok":true}""",
                    HttpStatusCode.Created,
                    headersOf(HttpHeaders.ContentType, "application/json")
                )
                "/api/workflows" -> respond(
                    """{"success":true}""",
                    HttpStatusCode.Created,
                    headersOf(HttpHeaders.ContentType, "application/json")
                )
                else -> respond("{}", HttpStatusCode.NotFound, headersOf(HttpHeaders.ContentType, "application/json"))
            }
        }
        val client = StarXAgenticApiClient(store, baseUrl = "https://example.test", engine = engine)
        val traces = client.getAiActivity()
        assertIs<StarXResult.Success<AiActivityResponse>>(traces)
        assertEquals("Clara", traces.data.entries.first().agentName)
        assertEquals(3, traces.data.entries.first().ragChunksCount)

        val conflict = client.getToolCapabilities()
        assertIs<StarXResult.Error>(conflict)
        assertEquals(409, conflict.statusCode)

        val mem = client.writeWorkforceMemory(WriteWorkforceMemoryRequest("ag1", memoryKey = "hours", content = "Mon-Sat 08-20"))
        assertIs<StarXResult.Success<Boolean>>(mem)

        val wf = client.createWorkflow(CreateWorkflowRequest(name = "Booking Follow-up", trigger = "booking_confirmed", action = "send_template"))
        assertIs<StarXResult.Success<Boolean>>(wf)
    }

    @Test
    fun scenarioG_streamAbortPropagatesCancellation(): Unit = runBlocking {
        val store = storeFor("org-a")
        val engine = MockEngine {
            throw CancellationException("User pressed Stop")
        }
        val client = StarXAgenticApiClient(store, baseUrl = "https://example.test", engine = engine)
        assertFailsWith<CancellationException> {
            client.streamAutopilotChat(StudioChatRequest(message = "Long task")) {}
        }
    }
}
