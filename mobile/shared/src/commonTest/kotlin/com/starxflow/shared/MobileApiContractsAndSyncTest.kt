package com.starxflow.shared

import com.starxflow.shared.auth.MobileSessionStore
import com.starxflow.shared.auth.SessionPersistence
import com.starxflow.shared.auth.StoredSession
import com.starxflow.shared.core.StarXResult
import com.starxflow.shared.data.network.CreateLeadRequest
import com.starxflow.shared.data.network.CreateOrderRequest
import com.starxflow.shared.data.network.CreateTaskRequest
import com.starxflow.shared.data.network.StarXApiClient
import com.starxflow.shared.data.network.UpdateSettingsProfileRequest
import com.starxflow.shared.data.repository.AuthRepositoryImpl
import com.starxflow.shared.database.StarXMigratingSchema
import com.starxflow.shared.domain.model.OrderItem
import com.starxflow.shared.domain.model.User
import com.starxflow.shared.domain.model.WorkspaceOption
import app.cash.sqldelight.Transacter
import app.cash.sqldelight.db.QueryResult
import app.cash.sqldelight.db.SqlCursor
import app.cash.sqldelight.db.SqlDriver
import app.cash.sqldelight.db.SqlPreparedStatement
import app.cash.sqldelight.Query
import io.ktor.client.engine.mock.MockEngine
import io.ktor.client.engine.mock.respond
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.http.content.TextContent
import io.ktor.http.headersOf
import kotlinx.coroutines.test.runTest
import kotlinx.datetime.Clock
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

private class ContractTestSessionPersistence : SessionPersistence {
    private var stored: String? = null
    override fun read(): String? = stored
    override fun write(value: String) {
        stored = value
    }
    override fun clear() {
        stored = null
    }
}

class MobileApiContractsAndSyncTest {

    private fun activeSessions(): MobileSessionStore {
        val store = MobileSessionStore(ContractTestSessionPersistence()) {}
        store.activate(
            StoredSession(
                accessToken = "test-jwt",
                refreshToken = "test-refresh",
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
        return store
    }

    @Test
    fun restoresProvisionedWorkspaceOnlyForAnUnambiguousPersonalScope() = runTest {
        val store = activeSessions()
        val initial = checkNotNull(store.current()).credentials
        val userId = initial.user.id
        val workspaceId = checkNotNull(initial.user.organizationId)
        var multipleWorkspaces = false
        var membershipRequests = 0
        val engine = MockEngine { request ->
            val json = headersOf(HttpHeaders.ContentType, ContentType.Application.Json.toString())
            val target = request.headers["x-organization-id"]
            when (request.url.encodedPath) {
                "/api/auth/native/refresh" -> respond("""{"access_token":"new-test","refresh_token":"new-refresh","expires_in":3600}""", headers = json)
                "/api/team/workspaces" -> {
                    membershipRequests++
                    assertEquals(null, target)
                    assertEquals("Bearer new-test", request.headers[HttpHeaders.Authorization])
                    val additional = if (multipleWorkspaces) """,{"id":"other","name":"Other","role":"owner"}""" else ""
                    respond("""{"userId":"$userId","workspaces":[{"id":"$workspaceId","name":"Test Studio","role":"owner"}$additional]}""", headers = json)
                }
                "/api/settings/profile" -> if (target == workspaceId && membershipRequests == 1) {
                    respond(
                        """{"success":true,"profile":{"userId":"$userId","organizationId":"$workspaceId","email":"owner@example.test","role":"owner","name":"QA Owner","businessName":"Test Studio","businessType":"Salon"}}""",
                        headers = json
                    )
                } else {
                    respond("{}", status = HttpStatusCode.Forbidden, headers = json)
                }
                else -> error("Unexpected fixture path")
            }
        }
        val api = StarXApiClient(store, baseUrl = "http://fixture.invalid", supabaseUrl = "http://fixture.invalid", supabaseAnonKey = "anon-fixture-key", engine = engine)
        val personal = initial.copy(user = initial.user.copy(organizationId = userId))
        val recovered = api.renewSession(personal)
        assertTrue(recovered is StarXResult.Success)
        assertEquals(workspaceId, recovered.data.user.organizationId)
        multipleWorkspaces = true
        val ambiguous = api.renewSession(personal)
        assertTrue(ambiguous is StarXResult.Error && ambiguous.statusCode == 403)
        val existing = api.renewSession(initial)
        assertTrue(existing is StarXResult.Error && existing.statusCode == 403)
        assertEquals(2, membershipRequests)
    }

    @Test
    fun coldRestoreRetriesTheSavedWorkspaceWithoutRotatingAValidToken() = runTest {
        val persistence = ContractTestSessionPersistence()
        val saved = checkNotNull(activeSessions().current()).credentials.copy(
            expiresAt = Clock.System.now().epochSeconds + 600
        )
        MobileSessionStore(persistence) {}.activate(saved)
        val restarted = MobileSessionStore(persistence) {}
        var available = false
        val engine = MockEngine { request ->
            assertEquals("/api/settings/profile", request.url.encodedPath)
            assertEquals(saved.user.organizationId, request.headers["x-organization-id"])
            assertEquals("Bearer ${saved.accessToken}", request.headers[HttpHeaders.Authorization])
            val json = headersOf(HttpHeaders.ContentType, ContentType.Application.Json.toString())
            if (available) {
                respond("""{"success":true,"profile":{"userId":"${saved.user.id}","organizationId":"${saved.user.organizationId}","email":"owner@example.test","role":"owner","name":"QA Owner","businessName":"Test Studio","businessType":"Salon"}}""", headers = json)
            } else {
                respond("{}", status = HttpStatusCode.ServiceUnavailable, headers = json)
            }
        }
        val api = StarXApiClient(restarted, baseUrl = "http://fixture.invalid", engine = engine)
        val auth = AuthRepositoryImpl(api, restarted)
        assertFalse(auth.restoreSession())
        assertEquals(null, restarted.current())
        assertEquals(saved, restarted.readStored())
        available = true
        assertTrue(auth.restoreSession())
        assertEquals(saved.expiresAt, restarted.current()?.credentials?.expiresAt)
        assertEquals(saved.user.organizationId, restarted.current()?.scope?.organizationId)
    }

    @Test
    fun playgroundUsesActiveWorkspaceAndDisablesTools() = runTest {
        val sessions = activeSessions()
        val engine = MockEngine { request ->
            assertEquals("/api/ai/sandbox", request.url.encodedPath)
            assertEquals("22222222-2222-4222-8222-222222222222", request.headers["x-organization-id"])
            assertEquals("Bearer test-jwt", request.headers[HttpHeaders.Authorization])
            val body = (request.body as TextContent).text
            assertTrue(body.contains("\"channel\":\"Sandbox\""))
            assertTrue(body.contains("\"enableTools\":false"))
            respond(
                content = """{"success":true,"simulationMode":true,"reply":"Fixture preview","providerMode":"rule_fallback"}""",
                status = HttpStatusCode.OK,
                headers = headersOf(HttpHeaders.ContentType, ContentType.Application.Json.toString())
            )
        }
        val api = StarXApiClient(sessions = sessions, baseUrl = "http://fixture.invalid", engine = engine)
        val preview = api.previewAgentReply("Could I book a session?")
        assertTrue(preview is StarXResult.Success)
        assertEquals("rule_fallback", preview.data.providerMode)
    }

    @Test
    fun strictBackendContractsOmitNullsAndBindWorkspaceHeader() = runTest {
        val sessions = activeSessions()
        var orderCreateBody = ""
        var orgHeaderSeen: String? = null

        val mockEngine = MockEngine { request ->
            orgHeaderSeen = request.headers["x-organization-id"]
            val path = request.url.encodedPath
            val jsonHeaders = headersOf(HttpHeaders.ContentType, ContentType.Application.Json.toString())
            when {
                path.endsWith("/api/orders") && request.method.value == "POST" -> {
                    orderCreateBody = (request.body as? TextContent)?.text.orEmpty()
                    respond(
                        content = """{"order":{"id":"ord-1","user_id":"11111111-1111-4111-8111-111111111111","organization_id":"22222222-2222-4222-8222-222222222222","order_number":"SX-1001","customer_name":"Alice","status":"pending","payment_status":"unpaid","total_amount":50.0,"currency":"EUR","items":[{"name":"HydraFacial","quantity":1,"price":50.0}]}}""",
                        status = HttpStatusCode.Created,
                        headers = jsonHeaders
                    )
                }
                path.endsWith("/api/orders") && request.method.value == "PATCH" -> {
                    respond(
                        content = """{"order":{"id":"ord-1","user_id":"11111111-1111-4111-8111-111111111111","organization_id":"22222222-2222-4222-8222-222222222222","order_number":"SX-1001","customer_name":"Alice","status":"completed","payment_status":"unpaid","total_amount":50.0,"currency":"EUR","items":[]}}""",
                        status = HttpStatusCode.OK,
                        headers = jsonHeaders
                    )
                }
                path.endsWith("/api/tasks") && request.method.value == "POST" -> {
                    respond(
                        content = """{"task":{"id":"task-1","user_id":"11111111-1111-4111-8111-111111111111","organization_id":"22222222-2222-4222-8222-222222222222","title":"Call VIP","status":"todo","priority":"high"}}""",
                        status = HttpStatusCode.Created,
                        headers = jsonHeaders
                    )
                }
                path.endsWith("/api/tasks/task-1") && request.method.value == "PATCH" -> {
                    respond(
                        content = """{"task":{"id":"task-1","user_id":"11111111-1111-4111-8111-111111111111","organization_id":"22222222-2222-4222-8222-222222222222","title":"Call VIP","status":"completed","priority":"high"}}""",
                        status = HttpStatusCode.OK,
                        headers = jsonHeaders
                    )
                }
                path.endsWith("/api/conversations/conv-1/suggest") -> {
                    respond(
                        content = """{"success":true,"draft":"Hi Alice, your slot is ready at 10:00 UTC.","provider":"gemini"}""",
                        status = HttpStatusCode.OK,
                        headers = jsonHeaders
                    )
                }
                path.endsWith("/api/crm/leads") && request.method.value == "POST" -> {
                    respond(
                        content = """{"success":true,"lead":{"id":"lead-1","user_id":"11111111-1111-4111-8111-111111111111","organization_id":"22222222-2222-4222-8222-222222222222","name":"Alice","status":"new","source":"manual","score":65,"tags":[]}}""",
                        status = HttpStatusCode.Created,
                        headers = jsonHeaders
                    )
                }
                path.endsWith("/api/appointments/apt-1") && request.method.value == "PATCH" -> {
                    respond(
                        content = """{"appointment":{"id":"apt-1","user_id":"11111111-1111-4111-8111-111111111111","organization_id":"22222222-2222-4222-8222-222222222222","customer_name":"Alice","service_name":"Facial","start_time":"2026-12-03T10:00:00Z","end_time":"2026-12-03T11:00:00Z","timezone":"UTC","status":"confirmed"}}""",
                        status = HttpStatusCode.OK,
                        headers = jsonHeaders
                    )
                }
                path.endsWith("/api/gdpr/export") -> {
                    respond(
                        content = """{"exported_at":"2026-12-03T10:00:00Z","email":"owner@starx.io","leads":[{}],"conversations":[],"appointments":[{},{},{}],"tasks":[],"orders":[{}],"workflows":[]}""",
                        status = HttpStatusCode.OK,
                        headers = jsonHeaders
                    )
                }
                path.endsWith("/api/team/workspaces") && request.method.value == "GET" -> {
                    respond(
                        content = """{"workspaces":[{"id":"22222222-2222-4222-8222-222222222222","name":"StarX Clinic","role":"owner"},{"id":"33333333-3333-4333-8333-333333333333","name":"StarX Downtown","role":"admin"}]}""",
                        status = HttpStatusCode.OK,
                        headers = jsonHeaders
                    )
                }
                path.endsWith("/api/team/workspaces") && request.method.value == "POST" -> {
                    respond(
                        content = """{"success":true,"organizationId":"33333333-3333-4333-8333-333333333333"}""",
                        status = HttpStatusCode.OK,
                        headers = jsonHeaders
                    )
                }
                path.endsWith("/api/settings/profile") && request.method.value == "GET" -> {
                    respond(
                        content = """{"success":true,"profile":{"userId":"11111111-1111-4111-8111-111111111111","organizationId":"33333333-3333-4333-8333-333333333333","role":"admin","email":"owner@starx.io","name":"Tara","businessName":"StarX Downtown","businessType":"Clinic","autonomyMode":"human","leadEnrichment":true,"selfTuning":true}}""",
                        status = HttpStatusCode.OK,
                        headers = jsonHeaders
                    )
                }
                path.endsWith("/api/settings/profile") && request.method.value == "PUT" -> {
                    respond(content = """{"success":true}""", status = HttpStatusCode.OK, headers = jsonHeaders)
                }
                path.endsWith("/api/agents") && request.method.value == "GET" -> {
                    respond(
                        content = """{"success":true,"agents":[{"id":"agent-1","userId":"11111111-1111-4111-8111-111111111111","organizationId":"22222222-2222-4222-8222-222222222222","name":"Maya Receptionist","role":"receptionist","description":"Front desk triage","isActive":true,"systemPrompt":"Greet politely","permissions":["read_crm","book_appointment"],"maxExecutionSteps":4,"requireHumanApproval":false}],"analytics":{"totalAgents":1,"activeAgents":1,"totalExecutions":5,"handoffCount":1,"failureCount":0,"avgLatencyMs":420}}""",
                        status = HttpStatusCode.OK,
                        headers = jsonHeaders
                    )
                }
                path.endsWith("/api/agents/agent-1") && request.method.value == "PATCH" -> {
                    respond(
                        content = """{"success":true,"agent":{"id":"agent-1","userId":"11111111-1111-4111-8111-111111111111","name":"Maya Receptionist","role":"receptionist","isActive":false}}""",
                        status = HttpStatusCode.OK,
                        headers = jsonHeaders
                    )
                }
                path.endsWith("/api/agents/agent-1/execute") && request.method.value == "POST" -> {
                    respond(
                        content = """{"success":true,"job":{"id":"job-1","status":"pending","scheduledFor":"2026-12-03T11:00:00Z"},"duplicate":false}""",
                        status = HttpStatusCode.Accepted,
                        headers = jsonHeaders
                    )
                }
                path.endsWith("/api/agents/jobs") && request.method.value == "GET" -> {
                    respond(
                        content = """{"jobs":[{"id":"job-1","target_id":"agent-1","status":"pending","attempts":0,"max_attempts":3,"payload":{"message":"Follow up with Alice"}}]}""",
                        status = HttpStatusCode.OK,
                        headers = jsonHeaders
                    )
                }
                else -> respond(content = "{}", status = HttpStatusCode.OK, headers = jsonHeaders)
            }
        }

        val apiClient = StarXApiClient(sessions = sessions, baseUrl = "https://starx-flow.runs-on.dev", engine = mockEngine)

        val fleetRes = apiClient.getAgents()
        assertTrue(fleetRes is StarXResult.Success)
        assertEquals("Maya Receptionist", fleetRes.data.agents.single().name)
        assertEquals(5, fleetRes.data.analytics?.totalExecutions)

        val toggledAgent = apiClient.updateAgent("agent-1", false)
        assertTrue(toggledAgent is StarXResult.Success && toggledAgent.data)

        val execJob = apiClient.executeAgent("agent-1", "Follow up with Alice", "key-12345678")
        assertTrue(execJob is StarXResult.Success && execJob.data.id == "job-1")

        val jobsRes = apiClient.getAgentJobs()
        assertTrue(jobsRes is StarXResult.Success && jobsRes.data.single().payload?.message == "Follow up with Alice")

        val orderRes = apiClient.createOrder(
            CreateOrderRequest(customerName = "Alice", customerPhone = null, customerEmail = null, items = listOf(OrderItem("HydraFacial", 1, 50.0)))
        )
        assertTrue(orderRes is StarXResult.Success)
        assertFalse(orderCreateBody.contains("customerPhone"))
        assertEquals("22222222-2222-4222-8222-222222222222", orgHeaderSeen)

        val patchedOrder = apiClient.patchOrderStatus("ord-1", "completed")
        assertTrue(patchedOrder is StarXResult.Success && patchedOrder.data.status == "completed")

        val createdTask = apiClient.createTask(CreateTaskRequest(title = "Call VIP", description = null, priority = "high"))
        assertTrue(createdTask is StarXResult.Success && createdTask.data.title == "Call VIP")

        val patchedTask = apiClient.updateTaskStatus("task-1", "completed")
        assertTrue(patchedTask is StarXResult.Success && patchedTask.data.status == "completed")

        val draft = apiClient.suggestReply("conv-1")
        assertTrue(draft is StarXResult.Success && draft.data.provider == "gemini")

        val lead = apiClient.createLead(CreateLeadRequest(name = "Alice"))
        assertTrue(lead is StarXResult.Success && lead.data.name == "Alice")

        val apt = apiClient.updateAppointmentStatus("apt-1", "confirmed")
        assertTrue(apt is StarXResult.Success && apt.data.status == "confirmed")

        val gdpr = apiClient.exportGdprData()
        assertTrue(gdpr is StarXResult.Success && gdpr.data.appointmentsCount == 3 && gdpr.data.leadsCount == 1)

        val workspaces = apiClient.listWorkspaces()
        assertTrue(workspaces is StarXResult.Success && workspaces.data.size == 2)

        val switched = apiClient.switchWorkspace(WorkspaceOption("33333333-3333-4333-8333-333333333333", "StarX Downtown", "admin"))
        assertTrue(switched is StarXResult.Success)
        assertEquals("33333333-3333-4333-8333-333333333333", sessions.currentUser.value?.organizationId)

        val updatedProf = apiClient.updateSettingsProfile(UpdateSettingsProfileRequest(autonomyMode = "max"))
        assertTrue(updatedProf is StarXResult.Success)
    }

    @Test
    fun sqlDelightSchemaMigratesLegacyV1InstallsWithoutDuplicateColumns() {
        assertEquals(3L, StarXMigratingSchema.version)

        val legacyColumns = mutableMapOf(
            "CachedLead" to mutableListOf("id", "userId", "organizationId"),
            "CachedConversation" to mutableListOf("id", "userId", "organizationId"),
            "CachedAppointment" to mutableListOf("id", "userId", "organizationId"),
            "CachedOrder" to mutableListOf("id", "userId", "organizationId"),
            "CachedAgent" to mutableListOf("id", "userId"),
            "CachedWorkflow" to mutableListOf("id", "userId"),
            "CachedDashboardMetrics" to mutableListOf("userId")
        )
        val executedSql = mutableListOf<String>()
        val recordingDriver = object : SqlDriver {
            override fun addListener(vararg queryKeys: String, listener: Query.Listener) = Unit
            override fun removeListener(vararg queryKeys: String, listener: Query.Listener) = Unit
            override fun notifyListeners(vararg queryKeys: String) = Unit
            override fun close() = Unit
            override fun currentTransaction(): Transacter.Transaction? = null
            override fun newTransaction(): QueryResult<Transacter.Transaction> =
                throw UnsupportedOperationException()

            override fun execute(
                identifier: Int?,
                sql: String,
                parameters: Int,
                binders: (SqlPreparedStatement.() -> Unit)?
            ): QueryResult<Long> {
                executedSql.add(sql.trim())
                return QueryResult.Value(0L)
            }

            override fun <R> executeQuery(
                identifier: Int?,
                sql: String,
                mapper: (SqlCursor) -> QueryResult<R>,
                parameters: Int,
                binders: (SqlPreparedStatement.() -> Unit)?
            ): QueryResult<R> {
                val tableName = sql.substringAfter("PRAGMA table_info(").substringBefore(")")
                val cols = legacyColumns[tableName] ?: emptyList()
                var idx = -1
                val cursor = object : SqlCursor {
                    override fun next(): QueryResult<Boolean> {
                        idx++
                        return QueryResult.Value(idx < cols.size)
                    }
                    override fun getString(index: Int): String? = if (index == 1) cols.getOrNull(idx) else null
                    override fun getLong(index: Int): Long? = null
                    override fun getBytes(index: Int): ByteArray? = null
                    override fun getDouble(index: Int): Double? = null
                    override fun getBoolean(index: Int): Boolean? = null
                }
                return mapper(cursor)
            }
        }

        StarXMigratingSchema.migrate(recordingDriver, 1L, 3L)

        assertTrue(executedSql.any { it.contains("CREATE TABLE IF NOT EXISTS CachedTask") })
        assertTrue(executedSql.any { it.contains("CREATE TABLE IF NOT EXISTS PendingMutation") })
        assertTrue(executedSql.any { it == "ALTER TABLE CachedAgent ADD COLUMN organizationId TEXT;" })
        assertTrue(executedSql.any { it == "ALTER TABLE CachedWorkflow ADD COLUMN organizationId TEXT;" })
        assertTrue(executedSql.any { it == "ALTER TABLE CachedDashboardMetrics ADD COLUMN organizationId TEXT;" })
        assertTrue(executedSql.any { it.contains("CREATE TABLE CachedDashboardMetrics_v2") })
        assertFalse(executedSql.any { it == "ALTER TABLE CachedLead ADD COLUMN organizationId TEXT;" })
    }
}
