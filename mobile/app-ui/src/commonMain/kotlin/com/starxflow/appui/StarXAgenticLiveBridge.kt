package com.starxflow.appui

import com.starxflow.shared.core.StarXResult
import com.starxflow.shared.data.network.CreateAppointmentRequest
import com.starxflow.shared.data.network.CreateWorkflowRequest
import com.starxflow.shared.data.network.ResolveConflictRequest
import com.starxflow.shared.data.network.SaveAutopilotPolicyRequest
import com.starxflow.shared.data.network.StarXAgenticApiClient
import com.starxflow.shared.data.network.StarXApiClient
import com.starxflow.shared.data.network.StudioChatRequest
import com.starxflow.shared.data.network.WriteWorkforceMemoryRequest
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

/**
 * Shared live action bridge connecting `StarXShellActions` callbacks to `StarXAgenticApiClient`
 * and `StarXApiClient` on both Desktop and Android live authenticated hosts.
 *
 * Ensures consistent workspace-scoped refreshes, honest error messages, explicit SSE cancellation,
 * and automatic stream teardown on workspace switch or sign-out (zero silent mock fallbacks).
 */
class StarXAgenticLiveBridge(
    private val agenticClient: StarXAgenticApiClient,
    private val apiClient: StarXApiClient,
    private val scope: CoroutineScope,
    private val getSnapshot: () -> StarXWorkspaceSnapshot,
    private val updateSnapshot: ((StarXWorkspaceSnapshot) -> StarXWorkspaceSnapshot) -> Unit,
    private val onAfterMutationRefresh: (StarXDestination) -> Unit
) {
    private var studioStreamJob: Job? = null

    fun cancelActiveStream() {
        studioStreamJob?.cancel()
        studioStreamJob = null
        updateSnapshot { it.copy(sandboxBusy = false) }
    }

    fun refreshStage25(destination: StarXDestination? = null) {
        scope.launch {
            when (destination) {
                StarXDestination.WORKFORCE -> refreshWorkforceExtras()
                StarXDestination.AUTOPILOT -> refreshAutopilotExtras()
                StarXDestination.PLAYGROUND -> refreshStudioExtras()
                StarXDestination.KNOWLEDGE -> refreshKnowledgeExtras()
                StarXDestination.SXIE -> refreshAiActivity("all")
                StarXDestination.CALENDAR -> refreshCalendarExtras()
                StarXDestination.DASHBOARD -> refreshOnboardingChecklist()
                null -> coroutineScope {
                    // Fan out independent refresh calls concurrently instead of 7 sequential RTTs
                    launch { refreshWorkforceExtras() }
                    launch { refreshAutopilotExtras() }
                    launch { refreshStudioExtras() }
                    launch { refreshKnowledgeExtras() }
                    launch { refreshAiActivity("all") }
                    launch { refreshCalendarExtras() }
                    launch { refreshOnboardingChecklist() }
                }
                else -> Unit
            }
        }
    }

    private suspend fun refreshWorkforceExtras() = coroutineScope {
        val runsDeferred = async(Dispatchers.IO) { agenticClient.getWorkforceRuns() }
        val memsDeferred = async(Dispatchers.IO) { agenticClient.getWorkforceMemories() }
        val agentsList = (getSnapshot().agents as? com.starxflow.designsystem.components.StarXViewState.Populated)?.data.orEmpty()
        // Parallel bounded agent detail fetch (replaces sequential 5x N+1 loop)
        val versionPairs = agentsList.take(5).map { agent ->
            async(Dispatchers.IO) {
                val detail = agenticClient.getWorkforceAgentDetail(agent.id)
                if (detail is StarXResult.Success) agent.id to detail.data.versions else null
            }
        }.awaitAll().filterNotNull()
        val runs = runsDeferred.await()
        val mems = memsDeferred.await()
        val versionsMap = versionPairs.toMap()
        updateSnapshot { snap ->
            snap.copy(
                workforceRuns = if (runs is StarXResult.Success) runs.data.graphs else snap.workforceRuns,
                workforceRunNodes = if (runs is StarXResult.Success) runs.data.nodes else snap.workforceRunNodes,
                workforceMemories = if (mems is StarXResult.Success) mems.data else snap.workforceMemories,
                agentVersions = if (versionsMap.isNotEmpty()) versionsMap else snap.agentVersions
            )
        }
    }

    private suspend fun refreshAutopilotExtras() = coroutineScope {
        val polDeferred = async(Dispatchers.IO) { agenticClient.getAutopilotPolicies() }
        val capsDeferred = async(Dispatchers.IO) { agenticClient.getToolCapabilities() }
        val pol = polDeferred.await()
        val caps = capsDeferred.await()
        updateSnapshot { snap ->
            snap.copy(
                autopilotPolicy = if (pol is StarXResult.Success) pol.data.policies.firstOrNull() else snap.autopilotPolicy,
                toolCapabilities = if (caps is StarXResult.Success) caps.data else snap.toolCapabilities
            )
        }
    }

    private suspend fun refreshStudioExtras() {
        val convs = withContext(Dispatchers.IO) { agenticClient.getStudioConversations() }
        if (convs is StarXResult.Success) {
            updateSnapshot { it.copy(studioConversations = convs.data) }
        }
    }

    private suspend fun refreshKnowledgeExtras() {
        val conflicts = withContext(Dispatchers.IO) { agenticClient.getSxieConflicts("open") }
        if (conflicts is StarXResult.Success) {
            updateSnapshot { it.copy(sxieConflicts = conflicts.data) }
        }
    }

    private suspend fun refreshAiActivity(mode: String) {
        val act = withContext(Dispatchers.IO) { agenticClient.getAiActivity(mode = mode) }
        if (act is StarXResult.Success) {
            updateSnapshot { it.copy(aiActivityEntries = act.data.entries) }
        }
    }

    private suspend fun refreshCalendarExtras() {
        val cal = withContext(Dispatchers.IO) { agenticClient.getCalendarIntegrations() }
        if (cal is StarXResult.Success) {
            updateSnapshot { it.copy(calendarConnections = cal.data.calendars) }
        }
    }

    private suspend fun refreshOnboardingChecklist() {
        val ck = withContext(Dispatchers.IO) { agenticClient.getOnboardingChecklist() }
        if (ck is StarXResult.Success) {
            updateSnapshot { it.copy(onboardingChecklist = ck.data) }
        }
    }

    fun onUpdateAgentConfig(
        agentId: String,
        model: String,
        autonomyLevel: Int,
        maxSteps: Int,
        requireApproval: Boolean,
        systemPrompt: String
    ) {
        scope.launch {
            val updates = buildJsonObject {
                put("model_preference", model.trim())
                put("autonomy_level", autonomyLevel.coerceIn(1, 5))
                put("max_steps", maxSteps.coerceIn(1, 20))
                put("require_human_approval", requireApproval)
                put("system_prompt", systemPrompt)
            }
            when (val r = withContext(Dispatchers.IO) {
                agenticClient.updateWorkforceAgentConfig(agentId, updates, changeNote = "Updated from native StarX Flow")
            }) {
                is StarXResult.Success -> {
                    updateSnapshot { it.copy(lastActionFeedback = "Agent configuration saved.") }
                    onAfterMutationRefresh(StarXDestination.WORKFORCE)
                }
                is StarXResult.Error -> updateSnapshot { it.copy(lastActionFeedback = r.message) }
                StarXResult.Loading -> Unit
            }
        }
    }

    fun onTransitionAgentLifecycle(agentId: String, action: String, versionId: String?, reason: String?) {
        scope.launch {
            when (val r = withContext(Dispatchers.IO) {
                agenticClient.transitionAgentLifecycle(agentId, action, versionId, reason)
            }) {
                is StarXResult.Success -> {
                    updateSnapshot { it.copy(lastActionFeedback = "Agent lifecycle '$action' applied.") }
                    onAfterMutationRefresh(StarXDestination.WORKFORCE)
                }
                is StarXResult.Error -> updateSnapshot { it.copy(lastActionFeedback = r.message) }
                StarXResult.Loading -> Unit
            }
        }
    }

    fun onControlWorkforceRun(graphId: String, action: String) {
        scope.launch {
            when (val r = withContext(Dispatchers.IO) { agenticClient.controlWorkforceRun(graphId, action) }) {
                is StarXResult.Success -> {
                    updateSnapshot { it.copy(lastActionFeedback = "Run '$action' accepted.") }
                    refreshWorkforceExtras()
                }
                is StarXResult.Error -> updateSnapshot { it.copy(lastActionFeedback = r.message) }
                StarXResult.Loading -> Unit
            }
        }
    }

    fun onWriteWorkforceMemory(agentId: String, memoryKey: String, content: String, tier: String) {
        scope.launch {
            val req = WriteWorkforceMemoryRequest(
                agentId = agentId,
                tier = tier,
                memoryKey = memoryKey.trim(),
                content = content.trim()
            )
            when (val r = withContext(Dispatchers.IO) { agenticClient.writeWorkforceMemory(req) }) {
                is StarXResult.Success -> {
                    updateSnapshot { it.copy(lastActionFeedback = "Memory '$memoryKey' saved.") }
                    refreshWorkforceExtras()
                }
                is StarXResult.Error -> updateSnapshot { it.copy(lastActionFeedback = r.message) }
                StarXResult.Loading -> Unit
            }
        }
    }

    fun onDeleteWorkforceMemory(memoryId: String) {
        scope.launch {
            when (val r = withContext(Dispatchers.IO) { agenticClient.deleteWorkforceMemory(memoryId) }) {
                is StarXResult.Success -> {
                    updateSnapshot { it.copy(lastActionFeedback = "Memory entry deleted.") }
                    refreshWorkforceExtras()
                }
                is StarXResult.Error -> updateSnapshot { it.copy(lastActionFeedback = r.message) }
                StarXResult.Loading -> Unit
            }
        }
    }

    fun onSaveAutopilotPolicy(
        maxAutonomyLevel: Int,
        emergencyPaused: Boolean,
        financialLimitCents: Long?,
        retryLimit: Int,
        explicitOptInConfirmed: Boolean
    ) {
        scope.launch {
            val current = getSnapshot().autopilotPolicy
            val req = SaveAutopilotPolicyRequest(
                maxAutonomyLevel = maxAutonomyLevel,
                emergencyPaused = emergencyPaused,
                financialLimitCents = financialLimitCents,
                budgetCreditsMonthly = current?.budgetCreditsMonthly,
                prohibitedCapabilities = current?.prohibitedCapabilities.orEmpty(),
                retryLimit = retryLimit.coerceIn(0, 5),
                explicitOptInConfirmed = explicitOptInConfirmed
            )
            when (val r = withContext(Dispatchers.IO) { agenticClient.saveAutopilotPolicy(req) }) {
                is StarXResult.Success -> {
                    updateSnapshot { it.copy(lastActionFeedback = "Autonomy policy saved (Level $maxAutonomyLevel).") }
                    refreshAutopilotExtras()
                }
                is StarXResult.Error -> updateSnapshot { it.copy(lastActionFeedback = r.message) }
                StarXResult.Loading -> Unit
            }
        }
    }

    fun onRunStudioChat(prompt: String, mode: String, agentId: String?, conversationId: String?) {
        val clean = prompt.trim()
        if (clean.isEmpty()) return
        studioStreamJob?.cancel()
        if (mode == "simulation") {
            studioStreamJob = scope.launch {
                updateSnapshot { it.copy(sandboxBusy = true, studioMode = mode, studioStreamingText = "") }
                when (val r = withContext(Dispatchers.IO) { apiClient.previewAgentReply(clean) }) {
                    is StarXResult.Success -> updateSnapshot {
                        it.copy(sandboxBusy = false, sandboxReply = r.data.reply, studioStreamingText = r.data.reply)
                    }
                    is StarXResult.Error -> updateSnapshot {
                        it.copy(sandboxBusy = false, lastActionFeedback = r.message)
                    }
                    StarXResult.Loading -> Unit
                }
            }
            return
        }
        studioStreamJob = scope.launch {
            updateSnapshot {
                it.copy(
                    sandboxBusy = true,
                    studioMode = mode,
                    studioActiveConversationId = conversationId ?: it.studioActiveConversationId,
                    studioStreamingText = ""
                )
            }
            try {
                val res = withContext(Dispatchers.IO) {
                    agenticClient.streamAutopilotChat(
                        StudioChatRequest(
                            message = clean,
                            conversationId = conversationId ?: getSnapshot().studioActiveConversationId,
                            currentRoute = "native/$mode",
                            stream = true
                        )
                    ) { event ->
                        when (event.type) {
                            "delta" -> if (event.textDelta.isNotEmpty()) {
                                updateSnapshot { s -> s.copy(studioStreamingText = s.studioStreamingText + event.textDelta) }
                            }
                            "error" -> updateSnapshot { s -> s.copy(lastActionFeedback = event.rawPayload.ifBlank { "Streaming error." }) }
                        }
                    }
                }
                if (res is StarXResult.Error) {
                    updateSnapshot { it.copy(lastActionFeedback = res.message) }
                } else {
                    updateSnapshot { it.copy(sandboxReply = it.studioStreamingText) }
                    refreshStudioExtras()
                }
            } catch (_: CancellationException) {
                updateSnapshot { it.copy(lastActionFeedback = "Stream cancelled.") }
            } finally {
                updateSnapshot { it.copy(sandboxBusy = false) }
            }
        }
    }

    fun onSelectStudioConversation(conversationId: String) {
        scope.launch {
            when (val r = withContext(Dispatchers.IO) { agenticClient.getStudioConversation(conversationId) }) {
                is StarXResult.Success -> {
                    val lastAssistant = r.data.messages.lastOrNull { it.role == "assistant" }?.content
                    updateSnapshot {
                        it.copy(
                            studioActiveConversationId = conversationId,
                            sandboxReply = lastAssistant ?: it.sandboxReply,
                            studioStreamingText = lastAssistant.orEmpty()
                        )
                    }
                }
                is StarXResult.Error -> updateSnapshot { it.copy(lastActionFeedback = r.message) }
                StarXResult.Loading -> Unit
            }
        }
    }

    fun onArchiveStudioConversation(conversationId: String) {
        scope.launch {
            when (val r = withContext(Dispatchers.IO) { agenticClient.archiveStudioConversation(conversationId) }) {
                is StarXResult.Success -> {
                    updateSnapshot {
                        it.copy(
                            studioActiveConversationId = if (it.studioActiveConversationId == conversationId) null else it.studioActiveConversationId,
                            lastActionFeedback = "Conversation archived."
                        )
                    }
                    refreshStudioExtras()
                }
                is StarXResult.Error -> updateSnapshot { it.copy(lastActionFeedback = r.message) }
                StarXResult.Loading -> Unit
            }
        }
    }

    fun onRetrieveKnowledge(query: String) {
        scope.launch {
            when (val r = withContext(Dispatchers.IO) { agenticClient.retrieveKnowledge(query) }) {
                is StarXResult.Success -> updateSnapshot {
                    it.copy(retrievalResult = r.data, studioCitations = r.data.sourcesCited)
                }
                is StarXResult.Error -> updateSnapshot { it.copy(lastActionFeedback = r.message) }
                StarXResult.Loading -> Unit
            }
        }
    }

    fun onResolveSxieConflict(conflictId: String, action: String, authoritativeValue: String?) {
        scope.launch {
            val req = ResolveConflictRequest(action = action, authoritativeValue = authoritativeValue)
            when (val r = withContext(Dispatchers.IO) { agenticClient.resolveSxieConflict(conflictId, req) }) {
                is StarXResult.Success -> {
                    updateSnapshot { it.copy(lastActionFeedback = "Conflict marked '$action'.") }
                    refreshKnowledgeExtras()
                }
                is StarXResult.Error -> updateSnapshot { it.copy(lastActionFeedback = r.message) }
                StarXResult.Loading -> Unit
            }
        }
    }

    fun onRefreshAiActivity(mode: String) {
        scope.launch { refreshAiActivity(mode) }
    }

    fun onSuggestInboxReply(conversationId: String) {
        scope.launch {
            val hint = getSnapshot().selectedConversationMessages.lastOrNull()?.content.orEmpty().take(500)
            val prompt = if (hint.isNotBlank()) "Draft a concise, grounded customer reply for: $hint"
            else "Draft a polite follow-up message for conversation $conversationId."
            when (val r = withContext(Dispatchers.IO) { apiClient.previewAgentReply(prompt) }) {
                is StarXResult.Success -> updateSnapshot {
                    it.copy(suggestedReplyDraft = r.data.reply, lastActionFeedback = "AI draft inserted for human review.")
                }
                is StarXResult.Error -> updateSnapshot { it.copy(lastActionFeedback = r.message) }
                StarXResult.Loading -> Unit
            }
        }
    }

    fun onCreateAppointment(customerName: String, serviceName: String, startTime: String, endTime: String) {
        scope.launch {
            val req = CreateAppointmentRequest(
                customerName = customerName.trim(),
                serviceName = serviceName.trim(),
                startTime = startTime.trim(),
                endTime = endTime.trim()
            )
            when (val r = withContext(Dispatchers.IO) { apiClient.createAppointment(req) }) {
                is StarXResult.Success -> {
                    updateSnapshot { it.copy(lastActionFeedback = "Appointment created for ${customerName.trim()}.") }
                    onAfterMutationRefresh(StarXDestination.CALENDAR)
                }
                is StarXResult.Error -> updateSnapshot { it.copy(lastActionFeedback = r.message) }
                StarXResult.Loading -> Unit
            }
        }
    }

    fun onCreateWorkflow(name: String, trigger: String, action: String, channel: String) {
        scope.launch {
            val req = CreateWorkflowRequest(
                name = name.trim(),
                trigger = trigger.trim(),
                action = action.trim(),
                channel = channel.trim(),
                isActive = false
            )
            when (val r = withContext(Dispatchers.IO) { agenticClient.createWorkflow(req) }) {
                is StarXResult.Success -> {
                    updateSnapshot { it.copy(lastActionFeedback = "Workflow '${name.trim()}' created (paused draft).") }
                    onAfterMutationRefresh(StarXDestination.AUTOMATION)
                }
                is StarXResult.Error -> updateSnapshot { it.copy(lastActionFeedback = r.message) }
                StarXResult.Loading -> Unit
            }
        }
    }

    fun onUpdateOnboardingStep(action: String, stepId: String?) {
        scope.launch {
            when (val r = withContext(Dispatchers.IO) { agenticClient.updateOnboardingChecklist(action, stepId) }) {
                is StarXResult.Success -> updateSnapshot {
                    it.copy(onboardingChecklist = r.data, lastActionFeedback = "Onboarding updated.")
                }
                is StarXResult.Error -> updateSnapshot { it.copy(lastActionFeedback = r.message) }
                StarXResult.Loading -> Unit
            }
        }
    }
}
