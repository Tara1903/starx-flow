package com.starxflow.shared.data.realtime

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlin.math.min

enum class RealtimeConnectionState {
    DISCONNECTED,
    CONNECTING,
    CONNECTED,
    BACKOFF,
    PAUSED
}

data class RealtimeSyncSignal(
    val organizationId: String,
    val cursorSeq: Long,
    val entityHint: String? = null
)

/**
 * Progressive reconnect backoff & workspace-scoped gap detection controller (M08).
 * Caps retry intervals at 60s and triggers sync backfill whenever server sequence advances past local cursor.
 */
class RealtimeSignalController {
    private val backoffScheduleMs = longArrayOf(1_000L, 2_000L, 4_000L, 8_000L, 15_000L, 30_000L, 60_000L)

    private val _state = MutableStateFlow(RealtimeConnectionState.DISCONNECTED)
    val state = _state.asStateFlow()

    private var activeOrganizationId: String? = null
    private var lastAppliedCursorSeq: Long = 0L
    private var consecutiveFailures: Int = 0

    fun bindWorkspace(organizationId: String, initialCursorSeq: Long = 0L) {
        if (activeOrganizationId != organizationId) {
            activeOrganizationId = organizationId
            lastAppliedCursorSeq = initialCursorSeq
            consecutiveFailures = 0
            _state.value = RealtimeConnectionState.DISCONNECTED
        }
    }

    fun onConnected() {
        consecutiveFailures = 0
        _state.value = RealtimeConnectionState.CONNECTED
    }

    fun onDisconnected(): Long {
        val idx = min(consecutiveFailures, backoffScheduleMs.lastIndex)
        consecutiveFailures += 1
        _state.value = RealtimeConnectionState.BACKOFF
        return backoffScheduleMs[idx]
    }

    fun pause() {
        _state.value = RealtimeConnectionState.PAUSED
    }

    /**
     * Returns true when a server signal carries a newer sequence than our local workspace cursor
     * (i.e., caller must run `/api/mobile/v1/sync` gap backfill). Drops cross-workspace signals silently.
     */
    fun shouldBackfill(signal: RealtimeSyncSignal): Boolean {
        val bound = activeOrganizationId ?: return false
        if (signal.organizationId != bound) return false
        return signal.cursorSeq > lastAppliedCursorSeq
    }

    fun markCursorSynced(organizationId: String, cursorSeq: Long) {
        if (organizationId == activeOrganizationId && cursorSeq > lastAppliedCursorSeq) {
            lastAppliedCursorSeq = cursorSeq
        }
    }

    fun reset() {
        activeOrganizationId = null
        lastAppliedCursorSeq = 0L
        consecutiveFailures = 0
        _state.value = RealtimeConnectionState.DISCONNECTED
    }
}
