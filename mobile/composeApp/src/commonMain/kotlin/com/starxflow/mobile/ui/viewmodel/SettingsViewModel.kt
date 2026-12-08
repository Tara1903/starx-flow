package com.starxflow.mobile.ui.viewmodel

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import com.starxflow.shared.core.StarXResult
import com.starxflow.shared.data.network.CreateCustomIndustryRequest
import com.starxflow.shared.data.network.EntitlementsOverviewResponse
import com.starxflow.shared.data.network.UpdateSettingsProfileRequest
import com.starxflow.shared.domain.model.GdprExportSummary
import com.starxflow.shared.domain.model.MetaCatalogStatusSnapshot
import com.starxflow.shared.domain.model.WorkspaceCustomIndustry
import com.starxflow.shared.domain.model.WorkspaceOption
import com.starxflow.shared.domain.model.WorkspaceSettingsProfile
import com.starxflow.shared.domain.repository.AuthRepository

data class SettingsUiState(
    val isLoading: Boolean = false,
    val profile: WorkspaceSettingsProfile? = null,
    val customIndustries: List<WorkspaceCustomIndustry> = emptyList(),
    val workspaces: List<WorkspaceOption> = emptyList(),
    val isSaving: Boolean = false,
    val isSwitchingWorkspace: Boolean = false,
    val isExportingGdpr: Boolean = false,
    val isSyncingCatalog: Boolean = false,
    val catalogStatus: MetaCatalogStatusSnapshot? = null,
    val entitlements: EntitlementsOverviewResponse? = null,
    val gdprSummary: GdprExportSummary? = null,
    val statusMessage: String? = null,
    val error: String? = null
)

class SettingsViewModel(
    private val authRepository: AuthRepository
) : ViewModel() {

    private val _uiState = MutableStateFlow(SettingsUiState(isLoading = true))
    val uiState: StateFlow<SettingsUiState> = _uiState.asStateFlow()

    private var loadJob: Job? = null

    init {
        loadAll()
    }

    fun loadAll() {
        _uiState.value = _uiState.value.copy(isLoading = true, error = null)
        loadJob?.cancel()
        loadJob = viewModelScope.launch {
            val profileRes = authRepository.getSettingsProfile()
            val customIndRes = authRepository.getCustomIndustries()
            val workspacesRes = authRepository.listWorkspaces()
            val catalogRes = authRepository.getMetaCatalogStatus()
            val entRes = authRepository.getEntitlementsOverview()
            _uiState.value = _uiState.value.copy(
                isLoading = false,
                profile = (profileRes as? StarXResult.Success)?.data ?: _uiState.value.profile,
                customIndustries = (customIndRes as? StarXResult.Success)?.data ?: _uiState.value.customIndustries,
                workspaces = (workspacesRes as? StarXResult.Success)?.data ?: _uiState.value.workspaces,
                catalogStatus = (catalogRes as? StarXResult.Success)?.data ?: _uiState.value.catalogStatus,
                entitlements = (entRes as? StarXResult.Success)?.data ?: _uiState.value.entitlements,
                error = (profileRes as? StarXResult.Error)?.message
                    ?: (workspacesRes as? StarXResult.Error)?.message
            )
        }
    }

    suspend fun createCustomIndustry(
        name: String,
        parentCategoryId: String,
        description: String
    ): StarXResult<WorkspaceCustomIndustry> {
        val result = authRepository.createCustomIndustry(
            CreateCustomIndustryRequest(
                name = name,
                parentCategoryId = parentCategoryId,
                description = description,
                applyToWorkspace = true
            )
        )
        if (result is StarXResult.Success) {
            loadAll()
        }
        return result
    }

    fun saveProfile(
        name: String,
        businessName: String,
        businessType: String,
        industryId: String? = null,
        customIndustryId: String? = null,
        autonomyMode: String,
        leadEnrichment: Boolean,
        selfTuning: Boolean,
        googleReviewUrl: String,
        widgetGreeting: String
    ) {
        _uiState.value = _uiState.value.copy(isSaving = true, statusMessage = null, error = null)
        viewModelScope.launch {
            val req = UpdateSettingsProfileRequest(
                name = name.trim().takeIf { it.isNotEmpty() },
                businessName = businessName.trim().takeIf { it.isNotEmpty() },
                businessType = businessType.trim().takeIf { it.isNotEmpty() },
                industryId = industryId?.trim()?.takeIf { it.isNotEmpty() },
                customIndustryId = customIndustryId?.trim()?.takeIf { it.isNotEmpty() },
                autonomyMode = autonomyMode,
                leadEnrichment = leadEnrichment,
                selfTuning = selfTuning,
                googleReviewUrl = googleReviewUrl.trim(),
                widgetGreeting = widgetGreeting.trim().takeIf { it.isNotEmpty() }
            )
            when (val res = authRepository.updateSettingsProfile(req)) {
                is StarXResult.Success -> {
                    _uiState.value = _uiState.value.copy(
                        isSaving = false,
                        statusMessage = "Workspace profile & AI settings saved."
                    )
                    loadAll()
                }
                is StarXResult.Error -> {
                    _uiState.value = _uiState.value.copy(isSaving = false, error = res.message)
                }
                StarXResult.Loading -> Unit
            }
        }
    }

    fun switchWorkspace(workspace: WorkspaceOption, onSwitched: () -> Unit = {}) {
        _uiState.value = _uiState.value.copy(isSwitchingWorkspace = true, error = null, statusMessage = null)
        viewModelScope.launch {
            when (val res = authRepository.switchWorkspace(workspace)) {
                is StarXResult.Success -> {
                    _uiState.value = _uiState.value.copy(
                        isSwitchingWorkspace = false,
                        statusMessage = "Switched to ${workspace.name}."
                    )
                    onSwitched()
                }
                is StarXResult.Error -> {
                    _uiState.value = _uiState.value.copy(isSwitchingWorkspace = false, error = res.message)
                }
                StarXResult.Loading -> Unit
            }
        }
    }

    fun requestGdprExport() {
        _uiState.value = _uiState.value.copy(isExportingGdpr = true, error = null, statusMessage = null)
        viewModelScope.launch {
            when (val res = authRepository.exportGdprData()) {
                is StarXResult.Success -> {
                    _uiState.value = _uiState.value.copy(
                        isExportingGdpr = false,
                        gdprSummary = res.data,
                        statusMessage = "GDPR Article 20 workspace export snapshot ready."
                    )
                }
                is StarXResult.Error -> {
                    _uiState.value = _uiState.value.copy(isExportingGdpr = false, error = res.message)
                }
                StarXResult.Loading -> Unit
            }
        }
    }

    fun syncCatalogNow() {
        _uiState.value = _uiState.value.copy(isSyncingCatalog = true, error = null, statusMessage = null)
        viewModelScope.launch {
            when (val res = authRepository.syncMetaCatalog()) {
                is StarXResult.Success -> {
                    _uiState.value = _uiState.value.copy(
                        isSyncingCatalog = false,
                        statusMessage = "Synchronized ${res.data} Meta Catalog products."
                    )
                    loadAll()
                }
                is StarXResult.Error -> {
                    _uiState.value = _uiState.value.copy(isSyncingCatalog = false, error = res.message)
                }
                StarXResult.Loading -> Unit
            }
        }
    }
}
