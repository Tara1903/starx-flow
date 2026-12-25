package com.starxflow.shared.data.network

import com.starxflow.shared.auth.MobileSessionStore
import com.starxflow.shared.core.EnvironmentConfig
import com.starxflow.shared.core.StarXResult
import io.ktor.client.HttpClient
import io.ktor.client.call.body
import io.ktor.client.engine.HttpClientEngine
import io.ktor.client.plugins.HttpTimeout
import io.ktor.client.plugins.contentnegotiation.ContentNegotiation
import io.ktor.client.request.delete
import io.ktor.client.request.get
import io.ktor.client.request.header
import io.ktor.client.request.parameter
import io.ktor.client.request.patch
import io.ktor.client.request.post
import io.ktor.client.request.setBody
import io.ktor.http.ContentType
import io.ktor.http.contentType
import io.ktor.http.isSuccess
import io.ktor.serialization.kotlinx.json.json
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

/* ── Real Backend Contract DTOs (M13, M15, M16, M18, M20, M21) ── */

@Serializable
data class AutopilotObjectiveDto(
    val id: String,
    val name: String? = null,
    @SerialName("natural_goal") val naturalGoal: String? = null,
    @SerialName("metric_key") val metricKey: String? = null,
    @SerialName("target_value") val targetValue: Double? = null,
    val unit: String? = null,
    @SerialName("autonomy_level") val autonomyLevel: Int = 2,
    val status: String = "active"
)

@Serializable
data class AutopilotObjectivesEnvelope(
    val ok: Boolean = false,
    val data: AutopilotObjectivesData? = null,
    val error: String? = null
)

@Serializable
data class AutopilotObjectivesData(
    val objectives: List<AutopilotObjectiveDto> = emptyList(),
    val unavailable: Boolean = false
)

@Serializable
data class AutopilotApprovalDto(
    val id: String,
    val title: String? = null,
    val status: String = "pending",
    @SerialName("risk_class") val riskClass: String = "medium",
    @SerialName("created_at") val createdAt: String? = null
)

@Serializable
data class AutopilotApprovalsEnvelope(
    val ok: Boolean = false,
    val approvals: List<AutopilotApprovalDto> = emptyList()
)

@Serializable
data class KnowledgeDocumentDto(
    val id: String,
    val title: String,
    @SerialName("document_type") val documentType: String = "faq",
    @SerialName("chunks_count") val chunksCount: Int = 0,
    val status: String = "indexed",
    @SerialName("source_status") val sourceStatus: String = "active",
    @SerialName("publication_audience") val publicationAudience: String = "customer",
    @SerialName("updated_at") val updatedAt: String? = null
)

@Serializable
data class KnowledgeDocumentsResponse(
    val documents: List<KnowledgeDocumentDto> = emptyList(),
    val canManagePublication: Boolean = false
)

@Serializable
data class SxieOverviewResponse(
    val ok: Boolean = true,
    val conflictsCount: Int = 0,
    val openInsightsCount: Int = 0,
    val pendingApprovalsCount: Int = 0,
    val learningProposalsCount: Int = 0,
    val unavailableSources: List<String> = emptyList()
)

@Serializable
data class ConnectGrantDto(
    val id: String,
    @SerialName("client_id") val clientId: String,
    @SerialName("approved_scopes") val approvedScopes: List<String> = emptyList(),
    @SerialName("revoked_at") val revokedAt: String? = null,
    @SerialName("last_used_at") val lastUsedAt: String? = null,
    @SerialName("created_at") val createdAt: String? = null
)

@Serializable
data class ConnectGrantsEnvelope(
    val ok: Boolean = true,
    val grants: List<ConnectGrantDto> = emptyList()
)

@Serializable
data class BillingCheckoutRequest(
    val planId: String,
    val billingCycle: String = "monthly",
    val selectedPlatform: String? = null
)

@Serializable
data class BillingUrlResponse(
    val checkoutUrl: String? = null,
    val url: String? = null,
    val error: String? = null
)

@Serializable
data class BillingInvoiceDto(
    val id: String,
    val amount: Double = 0.0,
    val currency: String = "EUR",
    val status: String = "paid",
    @SerialName("created_at") val createdAt: String? = null
)

@Serializable
data class BillingInvoicesResponse(
    val invoices: List<BillingInvoiceDto> = emptyList()
)

@Serializable
data class TeamMemberDto(
    val id: String,
    val email: String? = null,
    @SerialName("full_name") val fullName: String? = null,
    val role: String = "member",
    val status: String = "active"
)

@Serializable
data class TeamListResponse(
    val success: Boolean = false,
    val members: List<TeamMemberDto> = emptyList()
)

@Serializable
data class GlobalSearchItemDto(
    val id: String,
    val type: String,
    val title: String,
    val subtitle: String = "",
    val badge: String? = null,
    val path: String = ""
)

@Serializable
data class GlobalSearchResponse(
    val success: Boolean = false,
    val query: String = "",
    val results: List<GlobalSearchItemDto> = emptyList()
)

/**
 * Typed client for StarX Flow Phase 7 Business OS verticals (M13–M21).
 * Reuses first-party Bearer JWT + `X-Organization-ID` + optional `X-Device-ID` revocation header.
 * Billing checkout returns a Creem system-browser URL ONLY — never embedded WebViews, never Polar.
 */
class StarXVerticalsApiClient(
    private val sessions: MobileSessionStore,
    private val baseUrl: String = EnvironmentConfig.current.apiBaseUrl,
    private val deviceIdProvider: () -> String? = { null },
    engine: HttpClientEngine? = null
) {
    private val json = Json { ignoreUnknownKeys = true; encodeDefaults = true }
    private val httpClient = (engine?.let { HttpClient(it) } ?: HttpClient()).config {
        install(ContentNegotiation) { json(json) }
        install(HttpTimeout) { requestTimeoutMillis = 12_000; connectTimeoutMillis = 6_000 }
    }

    private fun authHeaders(): Pair<String, String>? {
        val active = sessions.current() ?: return null
        return active.credentials.accessToken to active.scope.organizationId
    }

    suspend fun getAutopilotObjectives(): StarXResult<List<AutopilotObjectiveDto>> = runAuthedGet(
        path = "/api/autopilot/objectives",
        errorLabel = "Could not load Autopilot objectives."
    ) { body ->
        body.body<AutopilotObjectivesEnvelope>().data?.objectives.orEmpty()
    }

    suspend fun getAutopilotApprovals(): StarXResult<List<AutopilotApprovalDto>> = runAuthedGet(
        path = "/api/autopilot/approvals",
        errorLabel = "Could not load Autopilot approvals."
    ) { body ->
        body.body<AutopilotApprovalsEnvelope>().approvals
    }

    suspend fun getKnowledgeDocuments(): StarXResult<KnowledgeDocumentsResponse> = runAuthedGet(
        path = "/api/knowledge",
        errorLabel = "Could not load Knowledge Base documents."
    ) { body ->
        body.body<KnowledgeDocumentsResponse>()
    }

    suspend fun getSxieOverview(): StarXResult<SxieOverviewResponse> = runAuthedGet(
        path = "/api/sxie/overview",
        errorLabel = "Could not load Intelligence Engine overview."
    ) { body ->
        body.body<SxieOverviewResponse>()
    }

    suspend fun getConnectGrants(): StarXResult<List<ConnectGrantDto>> = runAuthedGet(
        path = "/api/connect/grants",
        errorLabel = "Could not load StarX Connect OAuth grants."
    ) { body ->
        body.body<ConnectGrantsEnvelope>().grants
    }

    suspend fun getTeamMembers(): StarXResult<List<TeamMemberDto>> = runAuthedGet(
        path = "/api/team",
        errorLabel = "Could not load team members."
    ) { body ->
        body.body<TeamListResponse>().members
    }

    suspend fun getInvoices(): StarXResult<List<BillingInvoiceDto>> = runAuthedGet(
        path = "/api/billing/invoices",
        errorLabel = "Could not load billing invoices."
    ) { body ->
        body.body<BillingInvoicesResponse>().invoices
    }

    suspend fun createCreemCheckoutUrl(request: BillingCheckoutRequest): StarXResult<String> {
        val (token, orgId) = authHeaders() ?: return StarXResult.Error("Sign in required.", statusCode = 401)
        return runCatching {
            val res = httpClient.post("$baseUrl/api/billing/checkout") {
                contentType(ContentType.Application.Json)
                header("Authorization", "Bearer $token")
                header("X-Organization-ID", orgId)
                deviceIdProvider()?.let { header("X-Device-ID", it) }
                setBody(request)
            }
            val body = res.body<BillingUrlResponse>()
            val url = body.checkoutUrl ?: body.url
            if (res.status.isSuccess() && !url.isNullOrBlank() && url.startsWith("https://")) {
                StarXResult.Success(url)
            } else {
                StarXResult.Error(body.error ?: "Could not open Creem checkout.", statusCode = res.status.value)
            }
        }.getOrElse { StarXResult.Error("Network error opening checkout.", it) }
    }

    suspend fun createBillingPortalUrl(): StarXResult<String> {
        val (token, orgId) = authHeaders() ?: return StarXResult.Error("Sign in required.", statusCode = 401)
        return runCatching {
            val res = httpClient.post("$baseUrl/api/billing/portal") {
                header("Authorization", "Bearer $token")
                header("X-Organization-ID", orgId)
                deviceIdProvider()?.let { header("X-Device-ID", it) }
            }
            val body = res.body<BillingUrlResponse>()
            val url = body.url ?: body.checkoutUrl
            if (res.status.isSuccess() && !url.isNullOrBlank() && url.startsWith("https://")) {
                StarXResult.Success(url)
            } else {
                StarXResult.Error(body.error ?: "Could not open billing portal.", statusCode = res.status.value)
            }
        }.getOrElse { StarXResult.Error("Network error opening billing portal.", it) }
    }

    suspend fun searchGlobal(query: String): StarXResult<List<GlobalSearchItemDto>> {
        val q = query.trim()
        if (q.length < 2) return StarXResult.Success(emptyList())
        val (token, orgId) = authHeaders() ?: return StarXResult.Error("Sign in required.", statusCode = 401)
        return runCatching {
            val res = httpClient.get("$baseUrl/api/search") {
                parameter("q", q)
                header("Authorization", "Bearer $token")
                header("X-Organization-ID", orgId)
                deviceIdProvider()?.let { header("X-Device-ID", it) }
            }
            if (res.status.isSuccess()) StarXResult.Success(res.body<GlobalSearchResponse>().results)
            else StarXResult.Error("Global search failed.", statusCode = res.status.value)
        }.getOrElse { StarXResult.Error("Network error searching workspace.", it) }
    }

    suspend fun verifyPairingToken(pairingToken: String): StarXResult<PairingVerifyResponse> {
        if (!pairingToken.startsWith("stx_pair_")) {
            return StarXResult.Error("Invalid pairing token format.", statusCode = 401)
        }
        return runCatching {
            val res = httpClient.get("$baseUrl/api/mobile/v1/pairing/verify") {
                header("Authorization", "Bearer $pairingToken")
            }
            if (res.status.isSuccess()) {
                StarXResult.Success(res.body<PairingVerifyResponse>())
            } else {
                val errBody = runCatching { res.body<PairingVerifyResponse>() }.getOrNull()
                StarXResult.Error(errBody?.reason ?: "Pairing revoked or expired.", statusCode = res.status.value)
            }
        }.getOrElse { StarXResult.Error("Network error verifying pairing.", it) }
    }

    private suspend inline fun <T> runAuthedGet(
        path: String,
        errorLabel: String,
        parser: (io.ktor.client.statement.HttpResponse) -> T
    ): StarXResult<T> {
        val (token, orgId) = authHeaders() ?: return StarXResult.Error("Sign in required.", statusCode = 401)
        return runCatching {
            val res = httpClient.get("$baseUrl$path") {
                header("Authorization", "Bearer $token")
                header("X-Organization-ID", orgId)
                deviceIdProvider()?.let { header("X-Device-ID", it) }
            }
            if (res.status.isSuccess()) StarXResult.Success(parser(res))
            else StarXResult.Error(errorLabel, statusCode = res.status.value)
        }.getOrElse { StarXResult.Error(errorLabel, it) }
    }
}
