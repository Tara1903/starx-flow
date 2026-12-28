package com.starxflow.shared.data.network

import com.starxflow.shared.auth.MobileSessionStore
import com.starxflow.shared.core.EnvironmentConfig
import com.starxflow.shared.core.StarXResult
import io.ktor.client.HttpClient
import io.ktor.client.call.body
import io.ktor.client.engine.HttpClientEngine
import io.ktor.client.plugins.HttpTimeout
import io.ktor.client.plugins.contentnegotiation.ContentNegotiation
import io.ktor.client.plugins.timeout
import io.ktor.client.request.delete
import io.ktor.client.request.get
import io.ktor.client.request.header
import io.ktor.client.request.parameter
import io.ktor.client.request.patch
import io.ktor.client.request.post
import io.ktor.client.request.preparePost
import io.ktor.client.request.setBody
import io.ktor.client.statement.bodyAsChannel
import io.ktor.http.ContentType
import io.ktor.http.contentType
import io.ktor.http.isSuccess
import io.ktor.serialization.kotlinx.json.json
import io.ktor.utils.io.readUTF8Line
import kotlinx.coroutines.CancellationException
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

/* ══════════════════════════════════════════════════════════════════════════
 * STAGE 2.5 — AGENTIC AI, WORKFORCE V1, AUTOPILOT, RAG & OBSERVABILITY DTOs
 * Bound strictly to existing StarX Flow backend endpoints (zero duplicate APIs).
 * ══════════════════════════════════════════════════════════════════════════ */

/* ── AI Workforce V1 (/api/workforce) ── */

@Serializable
data class WorkforceAgentDto(
    val id: String,
    val name: String,
    val role: String = "custom",
    val description: String? = null,
    @SerialName("lifecycle_state") val lifecycleState: String = "draft",
    @SerialName("is_active") val isActive: Boolean = false,
    @SerialName("autonomy_level") val autonomyLevel: Int = 2,
    @SerialName("require_human_approval") val requireHumanApproval: Boolean = true,
    @SerialName("model_preference") val modelPreference: String? = null,
    @SerialName("system_prompt") val systemPrompt: String? = null,
    @SerialName("allowed_tools") val allowedTools: List<String> = emptyList(),
    @SerialName("knowledge_categories") val knowledgeCategories: List<String> = emptyList(),
    @SerialName("active_version_id") val activeVersionId: String? = null,
    @SerialName("active_version_number") val activeVersionNumber: Int = 1,
    @SerialName("working_schedule") val workingSchedule: String? = null
)

@Serializable
data class WorkforceAgentsEnvelope(
    val ok: Boolean = false,
    val data: WorkforceAgentsData? = null,
    val error: String? = null
)

@Serializable
data class WorkforceAgentsData(
    val agents: List<WorkforceAgentDto> = emptyList()
)

@Serializable
data class WorkforceAgentVersionDto(
    val id: String,
    @SerialName("version_number") val versionNumber: Int = 1,
    @SerialName("config_digest") val configDigest: String = "",
    @SerialName("change_note") val changeNote: String? = null,
    @SerialName("requires_reauth") val requiresReauth: Boolean = false,
    @SerialName("created_at") val createdAt: String? = null
)

@Serializable
data class WorkforceAgentDetailEnvelope(
    val ok: Boolean = false,
    val data: WorkforceAgentDetailData? = null,
    val error: String? = null
)

@Serializable
data class WorkforceAgentDetailData(
    val agent: WorkforceAgentDto? = null,
    val versions: List<WorkforceAgentVersionDto> = emptyList()
)

@Serializable
data class WorkforceLifecycleRequest(
    val action: String,
    val versionId: String? = null,
    val reason: String? = null
)

@Serializable
data class WorkforceLifecycleEnvelope(
    val ok: Boolean = false,
    val code: String? = null,
    val error: String? = null
)

@Serializable
data class WorkforceAgentPatchRequest(
    val updates: JsonObject,
    val changeNote: String? = null
)

@Serializable
data class WorkforceTaskGraphDto(
    val id: String,
    val title: String,
    val status: String = "pending",
    @SerialName("root_agent_id") val rootAgentId: String? = null,
    @SerialName("team_id") val teamId: String? = null,
    @SerialName("created_at") val createdAt: String? = null
)

@Serializable
data class WorkforceTaskNodeDto(
    val id: String,
    @SerialName("graph_id") val graphId: String,
    @SerialName("node_key") val nodeKey: String,
    val title: String,
    @SerialName("agent_id") val agentId: String,
    @SerialName("capability_id") val capabilityId: String,
    val status: String = "pending",
    @SerialName("parent_node_key") val parentNodeKey: String? = null,
    @SerialName("last_error") val lastError: String? = null
)

@Serializable
data class WorkforceRunsEnvelope(
    val ok: Boolean = false,
    val data: WorkforceRunsData? = null,
    val error: String? = null
)

@Serializable
data class WorkforceRunsData(
    val graphs: List<WorkforceTaskGraphDto> = emptyList(),
    val graph: WorkforceTaskGraphDto? = null,
    val nodes: List<WorkforceTaskNodeDto> = emptyList()
)

@Serializable
data class WorkforceRunControlRequest(
    val action: String // pause | resume | cancel | step
)

@Serializable
data class ScopedAgentMemoryDto(
    val id: String,
    @SerialName("agent_id") val agentId: String? = null,
    @SerialName("team_id") val teamId: String? = null,
    val tier: String = "operational",
    @SerialName("memory_key") val memoryKey: String = "",
    val content: String = "",
    @SerialName("source_ref") val sourceRef: String? = null,
    @SerialName("expires_at") val expiresAt: String? = null
)

@Serializable
data class WorkforceMemoryEnvelope(
    val ok: Boolean = false,
    val data: WorkforceMemoryData? = null,
    val error: String? = null
)

@Serializable
data class WorkforceMemoryData(
    val memories: List<ScopedAgentMemoryDto> = emptyList()
)

@Serializable
data class WriteWorkforceMemoryRequest(
    val agentId: String,
    val tier: String = "operational",
    val memoryKey: String,
    val content: String,
    val sourceRef: String = "native_staff_entry",
    val retentionDays: Int = 90
)

/* ── Autopilot Policies, Capabilities, Conversations & SSE Chat ── */

@Serializable
data class AutopilotPolicyDto(
    val id: String = "",
    @SerialName("scope_level") val scopeLevel: String = "organization",
    val name: String = "workspace_default_policy",
    @SerialName("max_autonomy_level") val maxAutonomyLevel: Int = 2,
    @SerialName("emergency_paused") val emergencyPaused: Boolean = false,
    @SerialName("financial_limit_cents") val financialLimitCents: Long? = null,
    @SerialName("budget_credits_monthly") val budgetCreditsMonthly: Int? = null,
    @SerialName("prohibited_capabilities") val prohibitedCapabilities: List<String> = emptyList(),
    @SerialName("retry_limit") val retryLimit: Int = 3,
    val version: Int = 1
)

@Serializable
data class EffectiveAutonomyDto(
    val effectiveMaxLevel: Int = 2,
    val allowed: Boolean = true,
    val emergencyPaused: Boolean = false,
    val reason: String? = null
)

@Serializable
data class AutopilotPoliciesEnvelope(
    val ok: Boolean = false,
    val data: AutopilotPoliciesData? = null,
    val error: String? = null
)

@Serializable
data class AutopilotPoliciesData(
    val policies: List<AutopilotPolicyDto> = emptyList(),
    val effective: EffectiveAutonomyDto? = null,
    val unavailable: Boolean = false
)

@Serializable
data class SaveAutopilotPolicyRequest(
    val maxAutonomyLevel: Int,
    val emergencyPaused: Boolean = false,
    val financialLimitCents: Long? = null,
    val budgetCreditsMonthly: Int? = null,
    val prohibitedCapabilities: List<String> = emptyList(),
    val retryLimit: Int = 3,
    val explicitOptInConfirmed: Boolean = false
)

@Serializable
data class ToolCapabilityDto(
    val id: String,
    val title: String = "",
    val description: String = "",
    val domain: String = "business",
    val riskClass: String = "class_a_read",
    val approvalPolicy: String = "none",
    val readOnly: Boolean = true,
    val version: String = "1.0"
)

@Serializable
data class AutopilotCapabilitiesEnvelope(
    val ok: Boolean = false,
    val data: AutopilotCapabilitiesData? = null,
    val error: String? = null
)

@Serializable
data class AutopilotCapabilitiesData(
    val count: Int = 0,
    val capabilities: List<ToolCapabilityDto> = emptyList()
)

@Serializable
data class StudioConversationSummaryDto(
    val id: String,
    val title: String? = null,
    @SerialName("context_route") val contextRoute: String? = null,
    val status: String = "active",
    @SerialName("last_message_at") val lastMessageAt: String? = null,
    @SerialName("created_at") val createdAt: String? = null
)

@Serializable
data class StudioCitationDto(
    val title: String = "",
    val sourceUrl: String? = null,
    val snippet: String? = null,
    val score: Double? = null
)

@Serializable
data class StudioMessageDto(
    val id: String,
    val role: String,
    val content: String,
    val provider: String? = null,
    val model: String? = null,
    @SerialName("streaming_mode") val streamingMode: String? = null,
    @SerialName("citations_json") val citationsJson: List<JsonElement> = emptyList(),
    @SerialName("cards_json") val cardsJson: List<JsonElement> = emptyList(),
    @SerialName("created_at") val createdAt: String? = null
)

@Serializable
data class StudioConversationsEnvelope(
    val ok: Boolean = false,
    val data: StudioConversationsData? = null,
    val error: String? = null
)

@Serializable
data class StudioConversationsData(
    val conversations: List<StudioConversationSummaryDto> = emptyList(),
    val conversation: StudioConversationSummaryDto? = null,
    val messages: List<StudioMessageDto> = emptyList(),
    val unavailable: Boolean = false
)

@Serializable
data class StudioChatRequest(
    val message: String,
    val conversationId: String? = null,
    val currentRoute: String? = null,
    val stream: Boolean = true
)

@Serializable
data class StudioChatCompleteEnvelope(
    val ok: Boolean = false,
    val data: JsonObject? = null,
    val error: String? = null
)

data class StudioStreamEvent(
    val type: String, // delta | complete | error
    val textDelta: String = "",
    val rawPayload: String = ""
)

/* ── Knowledge Retrieve & SXIE Conflicts ── */

@Serializable
data class KnowledgeRetrieveRequest(
    val query: String,
    val limit: Int = 5,
    val minScore: Double = 0.18
)

@Serializable
data class KnowledgeChunkMatchDto(
    val chunkId: String = "",
    val documentId: String = "",
    val documentTitle: String = "",
    val sourceUrl: String? = null,
    val content: String = "",
    val score: Double = 0.0
)

@Serializable
data class KnowledgeSourceCitedDto(
    val title: String = "",
    val sourceUrl: String? = null,
    val score: Double = 0.0
)

@Serializable
data class KnowledgeRetrieveResponse(
    val success: Boolean = false,
    val query: String = "",
    val matches: List<KnowledgeChunkMatchDto> = emptyList(),
    val sourcesCited: List<KnowledgeSourceCitedDto> = emptyList(),
    val hasSufficientContext: Boolean = false,
    val contextText: String = ""
)

@Serializable
data class KnowledgeConflictDto(
    val id: String,
    @SerialName("fact_key") val factKey: String = "",
    @SerialName("severity") val severity: String = "medium",
    val status: String = "open",
    @SerialName("primary_doc_id") val primaryDocId: String? = null,
    @SerialName("primary_value") val primaryValue: String = "",
    @SerialName("conflicting_doc_id") val conflictingDocId: String? = null,
    @SerialName("conflicting_value") val conflictingValue: String = "",
    @SerialName("detected_at") val detectedAt: String? = null
)

@Serializable
data class SxieConflictsResponse(
    val success: Boolean = false,
    val conflicts: List<KnowledgeConflictDto> = emptyList()
)

@Serializable
data class ResolveConflictRequest(
    val action: String, // under_review | resolved | dismissed | rollback
    val authoritativeDocId: String? = null,
    val authoritativeValue: String? = null,
    val notes: String? = null
)

/* ── Real AI Execution Observability (/api/ai/activity) ── */

@Serializable
data class AiActivityEntryDto(
    val id: String,
    val source: String = "trace",
    val executionMode: String = "live", // live | sandbox | simulated | proposed | failed
    val agentName: String = "AI Specialist",
    val intent: String = "general",
    val channel: String = "Web",
    val provider: String = "fallback",
    val model: String = "deterministic",
    val status: String = "completed",
    val latencyMs: Int = 0,
    val estimatedCostUsd: Double = 0.0,
    val ragChunksCount: Int = 0,
    val memoriesCount: Int = 0,
    val toolNamesUsed: List<String> = emptyList(),
    val requiresHandoff: Boolean = false,
    val summary: String = "",
    val createdAt: String = ""
)

@Serializable
data class AiActivitySummaryDto(
    val total: Int = 0,
    val liveCount: Int = 0,
    val sandboxCount: Int = 0,
    val proposedCount: Int = 0,
    val failedCount: Int = 0,
    val handoffCount: Int = 0,
    val totalEstimatedCostUsd: Double = 0.0,
    val monthlyAiRequests: Int = 0
)

@Serializable
data class AiActivityResponse(
    val success: Boolean = false,
    val entries: List<AiActivityEntryDto> = emptyList(),
    val summary: AiActivitySummaryDto = AiActivitySummaryDto()
)

/* ── Onboarding Checklist, Workflows & Calendar Providers ── */

@Serializable
data class OnboardingChecklistStepDto(
    val id: String,
    val title: String,
    val description: String = "",
    val completed: Boolean = false,
    val skipped: Boolean = false
)

@Serializable
data class OnboardingChecklistDto(
    val dismissed: Boolean = false,
    val completionPercent: Int = 0,
    val steps: List<OnboardingChecklistStepDto> = emptyList()
)

@Serializable
data class OnboardingChecklistResponse(
    val success: Boolean = false,
    val checklist: OnboardingChecklistDto? = null
)

@Serializable
data class PatchOnboardingChecklistRequest(
    val action: String, // skip_step | unskip_step | dismiss_checklist | reopen_checklist
    val stepId: String? = null
)

@Serializable
data class CalendarConnectionSummaryDto(
    val provider: String,
    val accountIdentifier: String? = null,
    val accountName: String? = null,
    val calendarName: String? = null,
    val syncEnabled: Boolean = true
)

@Serializable
data class CalendarIntegrationsResponse(
    val connected: Boolean = false,
    val calendars: List<CalendarConnectionSummaryDto> = emptyList()
)

@Serializable
data class CreateWorkflowRequest(
    val name: String,
    val description: String? = null,
    val trigger: String,
    val action: String,
    val channel: String = "WhatsApp",
    @SerialName("is_active") val isActive: Boolean = false
)

/**
 * Modular typed client for Stage 2.5 Agentic AI, Workforce V1, Autopilot streaming SSE,
 * Knowledge RAG retrieval/conflicts, real `/api/ai/activity` execution traces, and workflow completion.
 *
 * Security invariants:
 * - Enforces Bearer JWT + `X-Organization-ID` + optional `X-Device-ID` on every call.
 * - Verifies `tokenProvider.isScopeActive(auth.scope)` before returning data (prevents cross-org leak on switch).
 * - Never exposes secrets or silent mock fallbacks when server returns an error.
 */
class StarXAgenticApiClient(
    private val sessions: MobileSessionStore,
    private val baseUrl: String = EnvironmentConfig.current.apiBaseUrl,
    private val deviceIdProvider: () -> String? = { null },
    private val tokenProvider: StarXTokenProvider? = null,
    engine: HttpClientEngine? = null
) {
    private val json = Json { ignoreUnknownKeys = true; encodeDefaults = true; explicitNulls = false }
    private val httpClient = (engine?.let { HttpClient(it) } ?: HttpClient()).config {
        install(ContentNegotiation) { json(json) }
        install(HttpTimeout) { requestTimeoutMillis = 25_000; connectTimeoutMillis = 6_000 }
    }

    private suspend fun acquireAuth(): StarXAuthContext? {
        if (tokenProvider != null) return tokenProvider.acquireAuthContext()
        val active = sessions.current() ?: return null
        val deviceId = deviceIdProvider()?.takeIf { it.length in 8..128 }
        return StarXAuthContext(active.credentials.accessToken, active.scope, deviceId)
    }

    private fun isScopeActive(auth: StarXAuthContext): Boolean =
        tokenProvider?.isScopeActive(auth.scope) ?: (sessions.current()?.scope === auth.scope)

    private fun errorFor(status: Int, fallback: String): String = when (status) {
        401 -> "Sign in required."
        403 -> "Insufficient workspace permissions for this action."
        409 -> "This item changed concurrently or has expired. Refresh and try again."
        429 -> "Rate limit reached. Wait a moment and retry."
        else -> fallback
    }

    /* ── Workforce V1 ── */

    suspend fun getWorkforceAgents(): StarXResult<List<WorkforceAgentDto>> =
        authedGet("/api/workforce/agents", "Could not load AI Workforce.") {
            it.body<WorkforceAgentsEnvelope>().data?.agents.orEmpty()
        }

    suspend fun getWorkforceAgentDetail(agentId: String): StarXResult<WorkforceAgentDetailData> =
        authedGet("/api/workforce/agents/$agentId", "Could not load agent details.") {
            it.body<WorkforceAgentDetailEnvelope>().data ?: WorkforceAgentDetailData()
        }

    suspend fun updateWorkforceAgentConfig(
        agentId: String,
        updates: JsonObject,
        changeNote: String? = null
    ): StarXResult<Boolean> = authedPatch(
        "/api/workforce/agents/$agentId",
        WorkforceAgentPatchRequest(updates = updates, changeNote = changeNote),
        "Could not save agent configuration."
    ) { it.body<WorkforceLifecycleEnvelope>().ok }

    suspend fun transitionAgentLifecycle(
        agentId: String,
        action: String,
        versionId: String? = null,
        reason: String? = null
    ): StarXResult<Boolean> = authedPost(
        "/api/workforce/agents/$agentId/lifecycle",
        WorkforceLifecycleRequest(action = action, versionId = versionId, reason = reason),
        "Could not transition agent state."
    ) { it.body<WorkforceLifecycleEnvelope>().ok }

    suspend fun getWorkforceRuns(graphId: String? = null): StarXResult<WorkforceRunsData> =
        authedGet(
            if (graphId.isNullOrBlank()) "/api/workforce/runs" else "/api/workforce/runs?id=$graphId",
            "Could not load multi-agent runs."
        ) { it.body<WorkforceRunsEnvelope>().data ?: WorkforceRunsData() }

    suspend fun controlWorkforceRun(graphId: String, action: String): StarXResult<Boolean> =
        authedPost(
            "/api/workforce/runs/$graphId",
            WorkforceRunControlRequest(action = action),
            "Could not control multi-agent run."
        ) { it.body<WorkforceLifecycleEnvelope>().ok }

    suspend fun getWorkforceMemories(agentId: String? = null): StarXResult<List<ScopedAgentMemoryDto>> =
        authedGet(
            if (agentId.isNullOrBlank()) "/api/workforce/memory" else "/api/workforce/memory?agentId=$agentId",
            "Could not load scoped memories."
        ) { it.body<WorkforceMemoryEnvelope>().data?.memories.orEmpty() }

    suspend fun writeWorkforceMemory(req: WriteWorkforceMemoryRequest): StarXResult<Boolean> =
        authedPost("/api/workforce/memory", req, "Could not save memory entry.") {
            it.body<WorkforceLifecycleEnvelope>().ok
        }

    suspend fun deleteWorkforceMemory(memoryId: String): StarXResult<Boolean> =
        authedDelete("/api/workforce/memory?id=$memoryId", "Could not delete memory entry.")

    /* ── Autopilot Policies, Tool Registry & Conversations ── */

    suspend fun getAutopilotPolicies(): StarXResult<AutopilotPoliciesData> =
        authedGet("/api/autopilot/policies", "Could not load autonomy policies.") {
            it.body<AutopilotPoliciesEnvelope>().data ?: AutopilotPoliciesData()
        }

    suspend fun saveAutopilotPolicy(req: SaveAutopilotPolicyRequest): StarXResult<Boolean> {
        if (req.maxAutonomyLevel >= 3 && !req.explicitOptInConfirmed) {
            return StarXResult.Error("Explicit confirmation required for Autonomy Level 3–5.", statusCode = 400)
        }
        return authedPost("/api/autopilot/policies", req, "Could not save workspace autonomy policy.") {
            it.body<WorkforceLifecycleEnvelope>().ok
        }
    }

    suspend fun getToolCapabilities(): StarXResult<List<ToolCapabilityDto>> =
        authedGet("/api/autopilot/capabilities", "Could not load tool capability registry.") {
            it.body<AutopilotCapabilitiesEnvelope>().data?.capabilities.orEmpty()
        }

    suspend fun getStudioConversations(): StarXResult<List<StudioConversationSummaryDto>> =
        authedGet("/api/autopilot/conversations", "Could not load conversation history.") {
            it.body<StudioConversationsEnvelope>().data?.conversations.orEmpty()
        }

    suspend fun getStudioConversation(id: String): StarXResult<StudioConversationsData> =
        authedGet("/api/autopilot/conversations?id=$id", "Could not load conversation messages.") {
            it.body<StudioConversationsEnvelope>().data ?: StudioConversationsData()
        }

    suspend fun archiveStudioConversation(id: String): StarXResult<Boolean> =
        authedDelete("/api/autopilot/conversations?id=$id", "Could not archive conversation.")

    /**
     * Real SSE streaming client for `POST /api/autopilot/chat` (`stream: true`).
     * Propagates coroutine cancellation cleanly so closing/stopping drops the server stream immediately.
     */
    suspend fun streamAutopilotChat(
        request: StudioChatRequest,
        onEvent: (StudioStreamEvent) -> Unit
    ): StarXResult<Unit> {
        val auth = acquireAuth() ?: return StarXResult.Error("Sign in required.", statusCode = 401)
        return try {
            httpClient.preparePost("$baseUrl/api/autopilot/chat") {
                contentType(ContentType.Application.Json)
                header("Accept", "text/event-stream")
                header("Authorization", "Bearer ${auth.accessToken}")
                header("X-Organization-ID", auth.scope.organizationId)
                auth.deviceId?.let { header("X-Device-ID", it) }
                timeout { requestTimeoutMillis = 60_000; socketTimeoutMillis = 45_000 }
                setBody(request.copy(stream = true))
            }.execute { response ->
                if (!isScopeActive(auth)) {
                    return@execute StarXResult.Error("Your active workspace changed.", statusCode = 401)
                }
                if (!response.status.isSuccess()) {
                    return@execute StarXResult.Error(errorFor(response.status.value, "Autopilot chat failed."), statusCode = response.status.value)
                }
                val channel = response.bodyAsChannel()
                var currentEvent = "message"
                while (!channel.isClosedForRead) {
                    val rawLine = channel.readUTF8Line() ?: break
                    val line = rawLine.trim()
                    if (line.isEmpty()) continue
                    if (line.startsWith("event:")) {
                        currentEvent = line.removePrefix("event:").trim()
                        continue
                    }
                    if (line.startsWith("data:")) {
                        val payload = line.removePrefix("data:").trim()
                        if (!isScopeActive(auth)) {
                            return@execute StarXResult.Error("Your active workspace changed.", statusCode = 401)
                        }
                        val delta = if (currentEvent == "delta") {
                            runCatching {
                                val obj = json.parseToJsonElement(payload) as? JsonObject
                                obj?.get("delta")?.toString()?.trim('"') ?: payload.trim('"')
                            }.getOrDefault(payload)
                        } else ""
                        onEvent(StudioStreamEvent(type = currentEvent, textDelta = delta, rawPayload = payload))
                    }
                }
                StarXResult.Success(Unit)
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            StarXResult.Error("Streaming connection interrupted.", e)
        }
    }

    /* ── RAG Retrieval & Conflict Resolution ── */

    suspend fun retrieveKnowledge(query: String, limit: Int = 5, minScore: Double = 0.18): StarXResult<KnowledgeRetrieveResponse> {
        val clean = query.trim()
        if (clean.length < 2) return StarXResult.Error("Enter at least 2 characters to search.", statusCode = 400)
        return authedPost(
            "/api/knowledge/retrieve",
            KnowledgeRetrieveRequest(query = clean, limit = limit, minScore = minScore),
            "Could not search Knowledge Base."
        ) { it.body<KnowledgeRetrieveResponse>() }
    }

    suspend fun getSxieConflicts(status: String = "open"): StarXResult<List<KnowledgeConflictDto>> =
        authedGet("/api/sxie/conflicts?status=$status", "Could not load knowledge conflicts.") {
            it.body<SxieConflictsResponse>().conflicts
        }

    suspend fun resolveSxieConflict(conflictId: String, req: ResolveConflictRequest): StarXResult<Boolean> =
        authedPost("/api/sxie/conflicts/$conflictId", req, "Could not update knowledge conflict.") {
            it.body<SuccessFlagResponse>().success
        }

    /* ── Real AI Execution Observability (/api/ai/activity) ── */

    suspend fun getAiActivity(mode: String = "all", channel: String = "all"): StarXResult<AiActivityResponse> =
        authedGet("/api/ai/activity?mode=$mode&channel=$channel", "Could not load AI execution traces.") {
            it.body<AiActivityResponse>()
        }

    /* ── Onboarding Checklist, Workflows & Calendar Providers ── */

    suspend fun getOnboardingChecklist(): StarXResult<OnboardingChecklistDto?> =
        authedGet("/api/onboarding/checklist", "Could not load onboarding checklist.") {
            it.body<OnboardingChecklistResponse>().checklist
        }

    suspend fun updateOnboardingChecklist(action: String, stepId: String? = null): StarXResult<OnboardingChecklistDto?> =
        authedPatch(
            "/api/onboarding/checklist",
            PatchOnboardingChecklistRequest(action = action, stepId = stepId),
            "Could not update onboarding checklist."
        ) { it.body<OnboardingChecklistResponse>().checklist }

    suspend fun getCalendarIntegrations(): StarXResult<CalendarIntegrationsResponse> =
        authedGet("/api/integrations/calendar", "Could not load calendar provider status.") {
            it.body<CalendarIntegrationsResponse>()
        }

    suspend fun createWorkflow(req: CreateWorkflowRequest): StarXResult<Boolean> =
        authedPost("/api/workflows", req, "Could not create automation workflow.") {
            val obj = runCatching { it.body<JsonObject>() }.getOrNull()
            obj != null
        }

    /* ── Shared Auth Helpers ── */

    private suspend inline fun <T> authedGet(
        path: String,
        fallbackError: String,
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
            else StarXResult.Error(errorFor(res.status.value, fallbackError), statusCode = res.status.value)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            StarXResult.Error(fallbackError, e)
        }
    }

    private suspend inline fun <reified B, T> authedPost(
        path: String,
        body: B,
        fallbackError: String,
        parser: (io.ktor.client.statement.HttpResponse) -> T
    ): StarXResult<T> {
        val auth = acquireAuth() ?: return StarXResult.Error("Sign in required.", statusCode = 401)
        return try {
            val res = httpClient.post("$baseUrl$path") {
                contentType(ContentType.Application.Json)
                header("Authorization", "Bearer ${auth.accessToken}")
                header("X-Organization-ID", auth.scope.organizationId)
                auth.deviceId?.let { header("X-Device-ID", it) }
                setBody(body)
            }
            if (!isScopeActive(auth)) return StarXResult.Error("Your active workspace changed.", statusCode = 401)
            if (res.status.isSuccess()) StarXResult.Success(parser(res))
            else StarXResult.Error(errorFor(res.status.value, fallbackError), statusCode = res.status.value)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            StarXResult.Error(fallbackError, e)
        }
    }

    private suspend inline fun <reified B, T> authedPatch(
        path: String,
        body: B,
        fallbackError: String,
        parser: (io.ktor.client.statement.HttpResponse) -> T
    ): StarXResult<T> {
        val auth = acquireAuth() ?: return StarXResult.Error("Sign in required.", statusCode = 401)
        return try {
            val res = httpClient.patch("$baseUrl$path") {
                contentType(ContentType.Application.Json)
                header("Authorization", "Bearer ${auth.accessToken}")
                header("X-Organization-ID", auth.scope.organizationId)
                auth.deviceId?.let { header("X-Device-ID", it) }
                setBody(body)
            }
            if (!isScopeActive(auth)) return StarXResult.Error("Your active workspace changed.", statusCode = 401)
            if (res.status.isSuccess()) StarXResult.Success(parser(res))
            else StarXResult.Error(errorFor(res.status.value, fallbackError), statusCode = res.status.value)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            StarXResult.Error(fallbackError, e)
        }
    }

    private suspend fun authedDelete(path: String, fallbackError: String): StarXResult<Boolean> {
        val auth = acquireAuth() ?: return StarXResult.Error("Sign in required.", statusCode = 401)
        return try {
            val res = httpClient.delete("$baseUrl$path") {
                header("Authorization", "Bearer ${auth.accessToken}")
                header("X-Organization-ID", auth.scope.organizationId)
                auth.deviceId?.let { header("X-Device-ID", it) }
            }
            if (!isScopeActive(auth)) return StarXResult.Error("Your active workspace changed.", statusCode = 401)
            if (res.status.isSuccess()) StarXResult.Success(true)
            else StarXResult.Error(errorFor(res.status.value, fallbackError), statusCode = res.status.value)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            StarXResult.Error(fallbackError, e)
        }
    }
}
