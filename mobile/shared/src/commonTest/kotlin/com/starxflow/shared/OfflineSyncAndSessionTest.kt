package com.starxflow.shared

import com.starxflow.shared.auth.MobileSessionStore
import com.starxflow.shared.auth.SessionPersistence
import com.starxflow.shared.auth.StoredSession
import com.starxflow.shared.core.StarXResult
import com.starxflow.shared.data.sync.MutationDispatcher
import com.starxflow.shared.data.sync.MutationEntityTypes
import com.starxflow.shared.data.sync.MutationQueueStorage
import com.starxflow.shared.data.sync.MutationStatus
import com.starxflow.shared.data.sync.OfflineSyncManager
import com.starxflow.shared.data.sync.QueuedMutation
import com.starxflow.shared.domain.model.User
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNotNull
import kotlin.test.assertTrue

private class InMemorySessionPersistence : SessionPersistence {
    private var raw: String? = null
    override fun read(): String? = raw
    override fun write(value: String) {
        raw = value
    }
    override fun clear() {
        raw = null
    }
}

private class InMemoryMutationQueueStorage : MutationQueueStorage {
    val rows = linkedMapOf<String, QueuedMutation>()
    var clearCount = 0

    override fun listForScope(userId: String, organizationId: String): List<QueuedMutation> =
        rows.values.filter { it.userId == userId && it.organizationId == organizationId }
            .sortedBy { it.createdAt }

    override fun listSyncableForScope(userId: String, organizationId: String): List<QueuedMutation> =
        rows.values.filter {
            it.userId == userId &&
                it.organizationId == organizationId &&
                it.status in setOf(MutationStatus.PENDING.name, MutationStatus.FAILED.name, MutationStatus.SYNCING.name) &&
                it.attempts < 5
        }.sortedBy { it.createdAt }

    override fun upsert(mutation: QueuedMutation) {
        val existing = rows.values.find { it.idempotencyKey == mutation.idempotencyKey }
        if (existing != null && existing.id != mutation.id) {
            rows.remove(existing.id)
        }
        rows[mutation.id] = mutation
    }

    override fun updateState(id: String, status: String, attempts: Int, lastError: String?, updatedAt: Long) {
        val current = rows[id] ?: return
        rows[id] = current.copy(
            status = status,
            attempts = attempts,
            lastError = lastError,
            updatedAt = updatedAt
        )
    }

    override fun delete(id: String) {
        rows.remove(id)
    }

    override fun clearAll() {
        clearCount++
        rows.clear()
    }
}

class OfflineSyncAndSessionTest {

    private fun fakeUser(id: String, orgId: String) = User(
        id = id,
        email = "$id@starx.io",
        name = "Test Staff",
        businessName = "Test Studio",
        role = "owner",
        onboardingComplete = true,
        plan = "pro",
        organizationId = orgId
    )

    private fun fakeSession(userId: String, orgId: String) = StoredSession(
        accessToken = "tok-$userId-$orgId",
        refreshToken = "ref-$userId-$orgId",
        expiresAt = 9_999_999_999L,
        user = fakeUser(userId, orgId)
    )

    @Test
    fun offlineQueueDeduplicatesAndReconcilesServerSuccessAndConflict() = runTest {
        val persistence = InMemorySessionPersistence()
        val storage = InMemoryMutationQueueStorage()
        val sessions = MobileSessionStore(persistence) { storage.clearAll() }
        sessions.activate(fakeSession("user-1", "org-a"))

        var now = 1_700_000_000L
        var conflictLead = false
        val dispatchedIds = mutableListOf<String>()
        val dispatcher = MutationDispatcher { mutation ->
            dispatchedIds.add(mutation.entityId)
            if (mutation.entityId == "lead-conflict" && conflictLead) {
                StarXResult.Error("Concurrent workspace conflict", statusCode = 409)
            } else if (mutation.entityId == "lead-transient") {
                StarXResult.Error("Temporary server error", statusCode = 503)
            } else {
                StarXResult.Success(true)
            }
        }

        val syncManager = OfflineSyncManager(
            storage = storage,
            sessions = sessions,
            dispatcher = dispatcher,
            nowEpochSeconds = { now++ }
        )

        val first = syncManager.enqueueLeadStatus("lead-ok", "qualified", "Offline")
        val dup = syncManager.enqueueLeadStatus("lead-ok", "qualified", "Offline")
        assertNotNull(first)
        assertNotNull(dup)
        assertEquals(first.id, dup.id)

        conflictLead = true
        syncManager.enqueueLeadStatus("lead-conflict", "won", "Offline")
        syncManager.enqueueLeadStatus("lead-transient", "contacted", "Timeout")

        assertEquals(3, syncManager.status.value.pendingCount)

        val summary = syncManager.syncPending()
        assertEquals(1, summary.syncedCount)
        assertEquals(1, summary.rejectedCount)
        assertEquals(1, summary.failedCount)

        val statusAfter = syncManager.status.value
        assertEquals(0, statusAfter.pendingCount)
        assertEquals(1, statusAfter.rejectedCount)
        assertEquals(1, statusAfter.failedCount)
        assertNotNull(statusAfter.lastSyncedAtEpoch)
        assertTrue(statusAfter.items.any { it.entityId == "lead-conflict" && it.status == MutationStatus.REJECTED.name })
    }

    @Test
    fun reconnectRecoversInterruptedUpdatesWithoutReplayingBookingCreation() = runTest {
        val storage = InMemoryMutationQueueStorage()
        val sessions = MobileSessionStore(InMemorySessionPersistence()) { storage.clearAll() }
        sessions.activate(fakeSession("user-1", "org-a"))
        val dispatched = mutableListOf<String>()
        val sync = OfflineSyncManager(storage, sessions, dispatcher = {
            dispatched += it.entityId
            StarXResult.Success(true)
        })
        val lead = assertNotNull(sync.enqueueLeadStatus("lead-1", "qualified"))
        val booking = assertNotNull(sync.enqueue(
            com.starxflow.shared.data.sync.MutationEntityTypes.APPOINTMENT_CREATE, "booking-1", "{}"
        ))
        storage.updateState(lead.id, MutationStatus.SYNCING.name, 0, null, 1)
        storage.updateState(booking.id, MutationStatus.SYNCING.name, 0, null, 1)

        assertEquals(1, sync.syncPending(automatic = true).syncedCount)
        assertEquals(listOf("lead-1"), dispatched)
        assertEquals(1, sync.syncPending().rejectedCount)
        assertEquals(listOf("lead-1"), dispatched)
        assertEquals(MutationStatus.REJECTED.name, storage.rows.getValue(booking.id).status)
    }

    @Test
    fun workspaceSwitchWipesPreviousCacheAndOutbox() = runTest {
        val persistence = InMemorySessionPersistence()
        val storage = InMemoryMutationQueueStorage()
        val sessions = MobileSessionStore(persistence) { storage.clearAll() }
        sessions.activate(fakeSession("user-1", "org-a"))

        val syncManager = OfflineSyncManager(
            storage = storage,
            sessions = sessions,
            dispatcher = { StarXResult.Success(true) }
        )

        syncManager.enqueueWorkflowToggle("wf-1", true, "Offline")
        assertEquals(1, storage.rows.size)

        // Switching to a different workspace must clear prior workspace cache + outbox
        sessions.activate(fakeSession("user-1", "org-b"))
        syncManager.refreshStatus()

        assertTrue(storage.clearCount >= 1)
        assertEquals(0, storage.rows.size)
        assertEquals(0, syncManager.status.value.items.size)
    }

    @Test
    fun storedSessionSerializationRoundtripPreservesOrganizationScope() {
        val persistence = InMemorySessionPersistence()
        val session = fakeSession("u-42", "org-42")
        val encoded = Json.encodeToString(session)
        persistence.write(encoded)
        val store = MobileSessionStore(persistence) {}
        val decoded = store.readStored()
        assertNotNull(decoded)
        assertEquals("org-42", decoded.user.organizationId)
    }
}
