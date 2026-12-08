package com.starxflow.shared.domain.repository

import kotlinx.coroutines.flow.StateFlow
import com.starxflow.shared.core.StarXResult
import com.starxflow.shared.data.network.AppReleaseManifestDto
import com.starxflow.shared.data.network.CreateCustomIndustryRequest
import com.starxflow.shared.data.network.EntitlementsOverviewResponse
import com.starxflow.shared.data.network.UpdateSettingsProfileRequest
import com.starxflow.shared.domain.model.GdprExportSummary
import com.starxflow.shared.domain.model.MetaCatalogStatusSnapshot
import com.starxflow.shared.domain.model.User
import com.starxflow.shared.domain.model.WorkspaceCustomIndustry
import com.starxflow.shared.domain.model.WorkspaceOption
import com.starxflow.shared.domain.model.WorkspaceSettingsProfile

interface AuthRepository {
    val currentUser: StateFlow<User?>
    val isLoggedIn: StateFlow<Boolean>

    suspend fun sendOtp(email: String, purpose: String = "login", metadata: Map<String, String>? = null): StarXResult<String?>
    suspend fun verifyOtp(email: String, code: String): StarXResult<User>
    suspend fun refreshSession(): Boolean
    suspend fun logout()
    fun hasSavedSession(): Boolean
    suspend fun restoreSession(): Boolean
    suspend fun listWorkspaces(): StarXResult<List<WorkspaceOption>>
    suspend fun switchWorkspace(workspace: WorkspaceOption): StarXResult<User>
    suspend fun getSettingsProfile(): StarXResult<WorkspaceSettingsProfile>
    suspend fun updateSettingsProfile(request: UpdateSettingsProfileRequest): StarXResult<Boolean>
    suspend fun getCustomIndustries(): StarXResult<List<WorkspaceCustomIndustry>>
    suspend fun createCustomIndustry(request: CreateCustomIndustryRequest): StarXResult<WorkspaceCustomIndustry>
    suspend fun exportGdprData(): StarXResult<GdprExportSummary>
    suspend fun getMetaCatalogStatus(): StarXResult<MetaCatalogStatusSnapshot>
    suspend fun syncMetaCatalog(): StarXResult<Int>
    suspend fun getEntitlementsOverview(): StarXResult<EntitlementsOverviewResponse>
    suspend fun getLatestAppRelease(): StarXResult<AppReleaseManifestDto>
}
