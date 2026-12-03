package com.starxflow.shared.data.repository

import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.flow
import com.starxflow.shared.auth.MobileSessionStore
import com.starxflow.shared.core.StarXResult
import com.starxflow.shared.database.StarXDatabase
import com.starxflow.shared.data.network.StarXApiClient
import com.starxflow.shared.data.sync.OfflineSyncManager
import com.starxflow.shared.domain.model.Appointment
import com.starxflow.shared.domain.repository.CalendarRepository

class CalendarRepositoryImpl(
    private val apiClient: StarXApiClient,
    private val sessions: MobileSessionStore,
    private val database: StarXDatabase,
    private val offlineSyncManager: OfflineSyncManager? = null
) : CalendarRepository {

    override fun getAppointments(): Flow<StarXResult<List<Appointment>>> = flow {
        emit(StarXResult.Loading)

        val scope = sessions.current()?.scope
        if (scope != null) {
            val cached = database.starXDatabaseQueries.selectAllAppointments(scope.userId, scope.organizationId).executeAsList().map { row ->
                Appointment(
                    id = row.id,
                    userId = row.userId,
                    organizationId = row.organizationId,
                    leadId = row.leadId,
                    customerName = row.customerName,
                    customerPhone = row.customerPhone,
                    customerEmail = row.customerEmail,
                    serviceName = row.serviceName,
                    startTime = row.startTime,
                    endTime = row.endTime,
                    timezone = row.timezone,
                    status = row.status,
                    notes = row.notes
                )
            }
            if (cached.isNotEmpty() && sessions.current()?.scope === scope) {
                emit(StarXResult.Success(cached))
            }
        }

        when (val result = refreshAppointments()) {
            is StarXResult.Success -> emit(result)
            is StarXResult.Error -> emit(result)
            StarXResult.Loading -> Unit
        }
    }

    override suspend fun refreshAppointments(): StarXResult<List<Appointment>> {
        val scope = sessions.current()?.scope
            ?: return StarXResult.Error("Not authenticated", statusCode = 401)

        return when (val result = apiClient.getAppointments()) {
            is StarXResult.Success -> {
                val list = result.data.map { dto ->
                    Appointment(
                        id = dto.id,
                        userId = dto.userId,
                        organizationId = dto.organizationId,
                        leadId = dto.leadId,
                        customerName = dto.customerName,
                        customerPhone = dto.customerPhone,
                        customerEmail = dto.customerEmail,
                        serviceName = dto.serviceName,
                        startTime = dto.startTime,
                        endTime = dto.endTime,
                        timezone = dto.timezone,
                        status = dto.status,
                        notes = dto.notes
                    )
                }

                val saved = sessions.inScope(scope) {
                    val queries = database.starXDatabaseQueries
                    queries.transaction {
                        queries.deleteAllAppointments(scope.userId, scope.organizationId)
                        list.filter { it.organizationId == scope.organizationId }.forEach { appointment ->
                            queries.insertOrReplaceAppointment(
                                id = appointment.id,
                                userId = scope.userId,
                                organizationId = appointment.organizationId,
                                leadId = appointment.leadId,
                                customerName = appointment.customerName,
                                customerPhone = appointment.customerPhone,
                                customerEmail = appointment.customerEmail,
                                serviceName = appointment.serviceName,
                                startTime = appointment.startTime,
                                endTime = appointment.endTime,
                                timezone = appointment.timezone,
                                status = appointment.status,
                                notes = appointment.notes
                            )
                        }
                    }
                }
                if (saved == null) StarXResult.Error("Your active session changed.", statusCode = 401)
                else StarXResult.Success(list)
            }
            is StarXResult.Error -> StarXResult.Error(result.message, result.throwable, result.statusCode)
            StarXResult.Loading -> StarXResult.Loading
        }
    }

    override suspend fun createAppointment(appointment: Appointment): StarXResult<Appointment> {
        val scope = sessions.current()?.scope
            ?: return StarXResult.Error("Not authenticated", statusCode = 401)

        val request = com.starxflow.shared.data.network.CreateAppointmentRequest(
            customerName = appointment.customerName,
            serviceName = appointment.serviceName,
            startTime = appointment.startTime,
            endTime = appointment.endTime,
            timezone = appointment.timezone,
            customerPhone = appointment.customerPhone,
            customerEmail = appointment.customerEmail,
            notes = appointment.notes,
            status = appointment.status
        )

        val dto = when (val result = apiClient.createAppointment(request)) {
            is StarXResult.Success -> result.data
            is StarXResult.Error -> {
                if (offlineSyncManager?.isRetryableError(result) == true) {
                    offlineSyncManager.enqueueAppointmentCreate(appointment.id, request, result.message)
                    return StarXResult.Error(
                        message = "Offline — appointment queued pending server confirmation",
                        statusCode = result.statusCode,
                        queuedOffline = true
                    )
                }
                return result
            }
            StarXResult.Loading -> return StarXResult.Loading
        }
        val finalAppointment = appointment.copy(
            id = dto.id, userId = dto.userId, organizationId = dto.organizationId,
            startTime = dto.startTime, endTime = dto.endTime, status = dto.status
        )

        val saved = sessions.inScope(scope) {
            // Cache locally
            database.starXDatabaseQueries.insertOrReplaceAppointment(
                id = finalAppointment.id,
                userId = scope.userId,
                organizationId = finalAppointment.organizationId,
                leadId = finalAppointment.leadId,
                customerName = finalAppointment.customerName,
                customerPhone = finalAppointment.customerPhone,
                customerEmail = finalAppointment.customerEmail,
                serviceName = finalAppointment.serviceName,
                startTime = finalAppointment.startTime,
                endTime = finalAppointment.endTime,
                timezone = finalAppointment.timezone,
                status = finalAppointment.status,
                notes = finalAppointment.notes
            )

        }
        if (saved == null) return StarXResult.Error("Your active session changed.", statusCode = 401)

        return StarXResult.Success(finalAppointment)
    }

    override suspend fun updateAppointmentStatus(appointmentId: String, status: String): StarXResult<Appointment> {
        val scope = sessions.current()?.scope
            ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        return when (val res = apiClient.updateAppointmentStatus(appointmentId, status)) {
            is StarXResult.Success -> {
                val dto = res.data
                val updated = Appointment(
                    id = dto.id,
                    userId = dto.userId,
                    organizationId = dto.organizationId,
                    leadId = dto.leadId,
                    customerName = dto.customerName,
                    customerPhone = dto.customerPhone,
                    customerEmail = dto.customerEmail,
                    serviceName = dto.serviceName,
                    startTime = dto.startTime,
                    endTime = dto.endTime,
                    timezone = dto.timezone,
                    status = dto.status,
                    notes = dto.notes
                )
                sessions.inScope(scope) {
                    database.starXDatabaseQueries.insertOrReplaceAppointment(
                        id = updated.id,
                        userId = scope.userId,
                        organizationId = updated.organizationId,
                        leadId = updated.leadId,
                        customerName = updated.customerName,
                        customerPhone = updated.customerPhone,
                        customerEmail = updated.customerEmail,
                        serviceName = updated.serviceName,
                        startTime = updated.startTime,
                        endTime = updated.endTime,
                        timezone = updated.timezone,
                        status = updated.status,
                        notes = updated.notes
                    )
                }
                StarXResult.Success(updated)
            }
            is StarXResult.Error -> {
                if (offlineSyncManager?.isRetryableError(res) == true) {
                    offlineSyncManager.enqueueAppointmentStatus(appointmentId, status, res.message)
                    return StarXResult.Error(
                        message = "Queued offline — status update pending sync",
                        statusCode = res.statusCode,
                        queuedOffline = true
                    )
                }
                res
            }
            StarXResult.Loading -> StarXResult.Loading
        }
    }
}
