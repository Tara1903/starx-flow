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
import com.starxflow.shared.domain.model.OrderItem
import com.starxflow.shared.domain.model.User
import com.starxflow.shared.domain.model.WorkspaceOption
import io.ktor.client.engine.mock.MockEngine
import io.ktor.client.engine.mock.respond
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.http.content.TextContent
import io.ktor.http.headersOf
import kotlinx.coroutines.test.runTest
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
                else -> respond(content = "{}", status = HttpStatusCode.OK, headers = jsonHeaders)
            }
        }

        val apiClient = StarXApiClient(sessions = sessions, baseUrl = "https://starx-flow.runs-on.dev", engine = mockEngine)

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
}
