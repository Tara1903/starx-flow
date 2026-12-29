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
import kotlinx.coroutines.CancellationException
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement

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
data class AutopilotApprovalsData(
    val approvals: List<AutopilotApprovalDto> = emptyList(),
    val unavailable: Boolean = false
)

@Serializable
data class AutopilotApprovalsEnvelope(
    val ok: Boolean = false,
    val data: AutopilotApprovalsData? = null,
    val approvals: List<AutopilotApprovalDto> = emptyList(),
    val error: String? = null
)

@Serializable
data class ClassCStepUpReceiptDto(
    val payloadB64: String,
    val signatureHex: String
)

@Serializable
data class AutopilotApprovalDecisionRequest(
    val approvalId: String,
    val decision: String,
    val note: String? = null,
    val stepUpReceipt: ClassCStepUpReceiptDto? = null
)

@Serializable
data class AutopilotStepUpRequest(
    val action: String,
    val approvalId: String,
    val code: String? = null
)

@Serializable
data class AutopilotStepUpResponse(
    val ok: Boolean = false,
    val code: String? = null,
    val error: String? = null,
    val challengeSent: Boolean = false,
    val otpLength: Int? = null,
    val retryAfterSeconds: Int? = null,
    val method: String? = null,
    val expiresAt: String? = null,
    val stepUpReceipt: ClassCStepUpReceiptDto? = null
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
    val success: Boolean = true,
    val status: String = "ok",
    val openConflicts: List<JsonElement> = emptyList(),
    val insights: List<JsonElement> = emptyList(),
    val learningProposals: List<JsonElement> = emptyList(),
    val pendingApprovals: List<JsonElement> = emptyList(),
    @SerialName("conflictsCount") private val legacyConflictsCount: Int? = null,
    @SerialName("openInsightsCount") private val legacyOpenInsightsCount: Int? = null,
    @SerialName("pendingApprovalsCount") private val legacyPendingApprovalsCount: Int? = null,
    @SerialName("learningProposalsCount") private val legacyLearningProposalsCount: Int? = null,
    val unavailableSources: List<String> = emptyList()
) {
    val conflictsCount: Int get() = legacyConflictsCount ?: openConflicts.size
    val openInsightsCount: Int get() = legacyOpenInsightsCount ?: insights.size
    val pendingApprovalsCount: Int get() = legacyPendingApprovalsCount ?: pendingApprovals.size
    val learningProposalsCount: Int get() = legacyLearningProposalsCount ?: learningProposals.size

    companion object {
        fun fromCounts(
            ok: Boolean = true,
            conflictsCount: Int = 0,
            openInsightsCount: Int = 0,
            pendingApprovalsCount: Int = 0,
            learningProposalsCount: Int = 0,
            unavailableSources: List<String> = emptyList()
        ) = SxieOverviewResponse(
            ok = ok,
            success = ok,
            legacyConflictsCount = conflictsCount,
            legacyOpenInsightsCount = openInsightsCount,
            legacyPendingApprovalsCount = pendingApprovalsCount,
            legacyLearningProposalsCount = learningProposalsCount,
            unavailableSources = unavailableSources
        )
    }
}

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
data class ConnectGrantsData(
    val grants: List<ConnectGrantDto> = emptyList()
)

@Serializable
data class ConnectGrantsEnvelope(
    val ok: Boolean = true,
    val data: ConnectGrantsData? = null,
    val grants: List<ConnectGrantDto> = emptyList()
)

@Serializable
data class RevokeConnectGrantRequest(
    val grantId: String,
    val reason: String? = null
)

@Serializable
data class CreateAutopilotObjectiveRequest(
    val name: String,
    val naturalGoal: String? = null,
    val targetValue: Double? = null,
    val unit: String? = null,
    val autonomyLevel: Int = 2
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
    private val tokenProvider: StarXTokenProvider? = null,
    engine: HttpClientEngine? = null
) {
    private val json = Json { ignoreUnknownKeys = true; encodeDefaults = true }
    private val httpClient = (engine?.let { HttpClient(it) } ?: HttpClient()).config {
        install(ContentNegotiation) { json(json) }
        install(HttpTimeout) { requestTimeoutMillis = 12_000; connectTimeoutMillis = 6_000 }
    }

    private suspend fun acquireAuth(): StarXAuthContext? {
        if (tokenProvider != null) return tokenProvider.acquireAuthContext()
        val active = sessions.current() ?: return null
        val deviceId = deviceIdProvider()?.takeIf { it.length in 8..128 }
        return StarXAuthContext(active.credentials.accessToken, active.scope, deviceId)
    }

    private fun isScopeActive(auth: StarXAuthContext): Boolean =
        tokenProvider?.isScopeActive(auth.scope) ?: (sessions.current()?.scope === auth.scope)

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
        val env = body.body<AutopilotApprovalsEnvelope>()
        env.data?.approvals ?: env.approvals
    }

    suspend fun requestStepUpChallenge(approvalId: String): StarXResult<AutopilotStepUpResponse> {
        val auth = acquireAuth() ?: return StarXResult.Error("Sign in required.", statusCode = 401)
        return try {
            val res = httpClient.post("$baseUrl/api/autopilot/step-up") {
                contentType(ContentType.Application.Json)
                header("Authorization", "Bearer ${auth.accessToken}")
                header("X-Organization-ID", auth.scope.organizationId)
                auth.deviceId?.let { header("X-Device-ID", it) }
                setBody(AutopilotStepUpRequest(action = "send_challenge", approvalId = approvalId))
            }
            if (!isScopeActive(auth)) return StarXResult.Error("Your active workspace changed.", statusCode = 401)
            val env = runCatching { res.body<AutopilotStepUpResponse>() }.getOrNull()
            if (res.status.isSuccess() && env?.ok == true) StarXResult.Success(env)
            else StarXResult.Error(env?.error ?: "Could not send verification code (${res.status.value}).", statusCode = res.status.value)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            StarXResult.Error("Network error requesting verification code.", e)
        }
    }

    suspend fun verifyStepUpOtp(approvalId: String, code: String): StarXResult<AutopilotStepUpResponse> {
        val cleaned = code.filter { it.isLetterOrDigit() }.uppercase()
        if (cleaned.length != 8) {
            return StarXResult.Error("Enter the exact 8-character verification code.", statusCode = 400)
        }
        val auth = acquireAuth() ?: return StarXResult.Error("Sign in required.", statusCode = 401)
        return try {
            val res = httpClient.post("$baseUrl/api/autopilot/step-up") {
                contentType(ContentType.Application.Json)
                header("Authorization", "Bearer ${auth.accessToken}")
                header("X-Organization-ID", auth.scope.organizationId)
                auth.deviceId?.let { header("X-Device-ID", it) }
                setBody(AutopilotStepUpRequest(action = "verify_and_issue", approvalId = approvalId, code = cleaned))
            }
            if (!isScopeActive(auth)) return StarXResult.Error("Your active workspace changed.", statusCode = 401)
            val env = runCatching { res.body<AutopilotStepUpResponse>() }.getOrNull()
            if (res.status.isSuccess() && env?.ok == true && env.stepUpReceipt != null) StarXResult.Success(env)
            else StarXResult.Error(env?.error ?: "Verification code rejected (${res.status.value}).", statusCode = res.status.value)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            StarXResult.Error("Network error verifying step-up code.", e)
        }
    }

    suspend fun decideAutopilotApproval(
        approvalId: String,
        decision: String,
        note: String? = null,
        stepUpReceipt: ClassCStepUpReceiptDto? = null
    ): StarXResult<Unit> {
        val auth = acquireAuth() ?: return StarXResult.Error("Sign in required.", statusCode = 401)
        return try {
            val res = httpClient.post("$baseUrl/api/autopilot/approvals") {
                contentType(ContentType.Application.Json)
                header("Authorization", "Bearer ${auth.accessToken}")
                header("X-Organization-ID", auth.scope.organizationId)
                auth.deviceId?.let { header("X-Device-ID", it) }
                setBody(AutopilotApprovalDecisionRequest(approvalId = approvalId, decision = decision, note = note, stepUpReceipt = stepUpReceipt))
            }
            if (!isScopeActive(auth)) return StarXResult.Error("Your active workspace changed.", statusCode = 401)
            if (res.status.isSuccess()) StarXResult.Success(Unit)
            else StarXResult.Error(
                if (res.status.value == 428) "STEP_UP_REQUIRED" else "Could not submit approval decision (${res.status.value}).",
                statusCode = res.status.value
            )
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            StarXResult.Error("Network error submitting approval decision.", e)
        }
    }

    suspend fun createAutopilotObjective(req: CreateAutopilotObjectiveRequest): StarXResult<Unit> {
        val auth = acquireAuth() ?: return StarXResult.Error("Sign in required.", statusCode = 401)
        return try {
            val res = httpClient.post("$baseUrl/api/autopilot/objectives") {
                contentType(ContentType.Application.Json)
                header("Authorization", "Bearer ${auth.accessToken}")
                header("X-Organization-ID", auth.scope.organizationId)
                auth.deviceId?.let { header("X-Device-ID", it) }
                setBody(req)
            }
            if (!isScopeActive(auth)) return StarXResult.Error("Your active workspace changed.", statusCode = 401)
            if (res.status.isSuccess()) StarXResult.Success(Unit)
            else StarXResult.Error("Could not create objective (${res.status.value}).", statusCode = res.status.value)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            StarXResult.Error("Network error creating objective.", e)
        }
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
        val env = body.body<ConnectGrantsEnvelope>()
        env.data?.grants ?: env.grants
    }

    suspend fun revokeConnectGrant(grantId: String, reason: String? = null): StarXResult<Unit> {
        val auth = acquireAuth() ?: return StarXResult.Error("Sign in required.", statusCode = 401)
        return try {
            val res = httpClient.delete("$baseUrl/api/connect/grants") {
                contentType(ContentType.Application.Json)
                header("Authorization", "Bearer ${auth.accessToken}")
                header("X-Organization-ID", auth.scope.organizationId)
                auth.deviceId?.let { header("X-Device-ID", it) }
                setBody(RevokeConnectGrantRequest(grantId = grantId, reason = reason))
            }
            if (!isScopeActive(auth)) return StarXResult.Error("Your active workspace changed.", statusCode = 401)
            if (res.status.isSuccess()) StarXResult.Success(Unit)
            else StarXResult.Error("Could not revoke OAuth grant (${res.status.value}).", statusCode = res.status.value)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            StarXResult.Error("Network error revoking OAuth grant.", e)
        }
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
        val auth = acquireAuth() ?: return StarXResult.Error("Sign in required.", statusCode = 401)
        return try {
            val res = httpClient.post("$baseUrl/api/billing/checkout") {
                contentType(ContentType.Application.Json)
                header("Authorization", "Bearer ${auth.accessToken}")
                header("X-Organization-ID", auth.scope.organizationId)
                auth.deviceId?.let { header("X-Device-ID", it) }
                setBody(request)
            }
            if (!isScopeActive(auth)) return StarXResult.Error("Your active workspace changed.", statusCode = 401)
            val body = res.body<BillingUrlResponse>()
            val url = body.checkoutUrl ?: body.url
            if (res.status.isSuccess() && !url.isNullOrBlank() && isAllowedStarXExternalUrl(url)) {
                StarXResult.Success(url)
            } else {
                StarXResult.Error(body.error ?: "Could not open Creem checkout.", statusCode = res.status.value)
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            StarXResult.Error("Network error opening checkout.", e)
        }
    }

    suspend fun createBillingPortalUrl(): StarXResult<String> {
        val auth = acquireAuth() ?: return StarXResult.Error("Sign in required.", statusCode = 401)
        return try {
            val res = httpClient.post("$baseUrl/api/billing/portal") {
                header("Authorization", "Bearer ${auth.accessToken}")
                header("X-Organization-ID", auth.scope.organizationId)
                auth.deviceId?.let { header("X-Device-ID", it) }
            }
            if (!isScopeActive(auth)) return StarXResult.Error("Your active workspace changed.", statusCode = 401)
            val body = res.body<BillingUrlResponse>()
            val url = body.url ?: body.checkoutUrl
            if (res.status.isSuccess() && !url.isNullOrBlank() && isAllowedStarXExternalUrl(url)) {
                StarXResult.Success(url)
            } else {
                StarXResult.Error(body.error ?: "Could not open billing portal.", statusCode = res.status.value)
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            StarXResult.Error("Network error opening billing portal.", e)
        }
    }

    suspend fun searchGlobal(query: String): StarXResult<List<GlobalSearchItemDto>> {
        val q = query.trim()
        if (q.length < 2) return StarXResult.Success(emptyList())
        val auth = acquireAuth() ?: return StarXResult.Error("Sign in required.", statusCode = 401)
        return try {
            val res = httpClient.get("$baseUrl/api/search") {
                parameter("q", q)
                header("Authorization", "Bearer ${auth.accessToken}")
                header("X-Organization-ID", auth.scope.organizationId)
                auth.deviceId?.let { header("X-Device-ID", it) }
            }
            if (!isScopeActive(auth)) return StarXResult.Error("Your active workspace changed.", statusCode = 401)
            if (res.status.isSuccess()) StarXResult.Success(res.body<GlobalSearchResponse>().results)
            else StarXResult.Error("Global search failed.", statusCode = res.status.value)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            StarXResult.Error("Network error searching workspace.", e)
        }
    }

    suspend fun verifyPairingToken(pairingToken: String): StarXResult<PairingVerifyResponse> {
        if (!pairingToken.startsWith("stx_pair_")) {
            return StarXResult.Error("Invalid pairing token format.", statusCode = 401)
        }
        return try {
            val res = httpClient.get("$baseUrl/api/mobile/v1/pairing/verify") {
                header("Authorization", "Bearer $pairingToken")
            }
            if (res.status.isSuccess()) {
                StarXResult.Success(res.body<PairingVerifyResponse>())
            } else {
                val errBody = runCatching { res.body<PairingVerifyResponse>() }.getOrNull()
                StarXResult.Error(errBody?.reason ?: "Pairing revoked or expired.", statusCode = res.status.value)
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            StarXResult.Error("Network error verifying pairing.", e)
        }
    }

    private suspend inline fun <T> runAuthedGet(
        path: String,
        errorLabel: String,
        parser: (io.ktor.client.statement.HttpResponse) -> T
    ): StarXResult<T> {
        val auth = acquireAuth() ?: return StarXResult.Error("Sign in required.", statusCode = 401)
        return try {
            val res = httpClient.get("$baseUrl$path") {
                header("Authorization", "Bearer ${auth.accessToken}")
                header("X-Organization-ID", auth.scope.organizationId)
                auth.deviceId?.let { header("X-Device-ID", it) }
            }
            if (!isScopeActive(auth)) return StarXResult.Error("Your active workspace changed.", statusCode = 401)
            if (res.status.isSuccess()) StarXResult.Success(parser(res))
            else StarXResult.Error(errorLabel, statusCode = res.status.value)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            StarXResult.Error(errorLabel, e)
        }
    }
}
