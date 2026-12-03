package com.starxflow.mobile.ui.viewmodel

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import com.starxflow.shared.core.StarXResult
import com.starxflow.shared.domain.model.User
import com.starxflow.shared.domain.repository.AuthRepository
import com.starxflow.shared.telemetry.StarXTelemetry

sealed interface AuthUiState {
    data object Initial : AuthUiState
    data object Loading : AuthUiState
    data class OtpSent(
        val email: String,
        val expiresAt: String?,
        val purpose: String = "login",
        val error: String? = null,
        val isVerifying: Boolean = false
    ) : AuthUiState
    data class Authenticated(val user: User) : AuthUiState
    data class Error(val message: String) : AuthUiState
}

class AuthViewModel(
    private val authRepository: AuthRepository,
    private val telemetry: StarXTelemetry? = null
) : ViewModel() {

    private val _uiState = MutableStateFlow<AuthUiState>(AuthUiState.Initial)
    val uiState: StateFlow<AuthUiState> = _uiState.asStateFlow()

    private val _resendSecondsLeft = MutableStateFlow(0)
    val resendSecondsLeft: StateFlow<Int> = _resendSecondsLeft.asStateFlow()

    val currentUser: StateFlow<User?> = authRepository.currentUser
    val isLoggedIn: StateFlow<Boolean> = authRepository.isLoggedIn

    private var lastSignupMetadata: Map<String, String>? = null

    init {
        checkSession()
    }

    fun checkSession() {
        viewModelScope.launch {
            val user = authRepository.currentUser.value
            if (user != null) {
                _uiState.value = AuthUiState.Authenticated(user)
            } else {
                _uiState.value = AuthUiState.Initial
            }
        }
    }

    fun sendOtp(
        email: String,
        isSignup: Boolean = false,
        ownerName: String = "",
        businessName: String = "",
        businessType: String = "General"
    ) {
        val cleanEmail = email.trim().lowercase()
        if (cleanEmail.isBlank() || !cleanEmail.contains('@') || !cleanEmail.contains('.')) {
            _uiState.value = AuthUiState.Error("Please enter a valid business email address.")
            return
        }
        if (isSignup) {
            if (ownerName.trim().length < 2) {
                _uiState.value = AuthUiState.Error("Please enter your full name to create an account.")
                return
            }
            if (businessName.trim().length < 2) {
                _uiState.value = AuthUiState.Error("Please enter your business name.")
                return
            }
        }

        val metadata = if (isSignup) {
            mapOf(
                "owner_name" to ownerName.trim(),
                "business_name" to businessName.trim(),
                "business_type" to businessType.trim().ifBlank { "General" }
            )
        } else null
        lastSignupMetadata = metadata
        val purpose = if (isSignup) "signup" else "login"

        _uiState.value = AuthUiState.Loading
        viewModelScope.launch {
            when (val result = authRepository.sendOtp(cleanEmail, purpose, metadata)) {
                is StarXResult.Success -> {
                    _uiState.value = AuthUiState.OtpSent(
                        email = cleanEmail,
                        expiresAt = result.data,
                        purpose = purpose
                    )
                    startResendCooldown()
                }
                is StarXResult.Error -> {
                    _uiState.value = AuthUiState.Error(result.message)
                }
                StarXResult.Loading -> Unit
            }
        }
    }

    fun resendOtp() {
        val sent = _uiState.value as? AuthUiState.OtpSent ?: return
        if (_resendSecondsLeft.value > 0) return
        viewModelScope.launch {
            _uiState.value = sent.copy(error = null)
            when (val res = authRepository.sendOtp(sent.email, sent.purpose, lastSignupMetadata)) {
                is StarXResult.Success -> {
                    _uiState.value = sent.copy(expiresAt = res.data, error = null)
                    startResendCooldown()
                }
                is StarXResult.Error -> {
                    _uiState.value = sent.copy(error = res.message)
                }
                StarXResult.Loading -> Unit
            }
        }
    }

    fun verifyOtp(email: String, code: String) {
        val cleanCode = code.filter { it.isLetterOrDigit() }.uppercase()
        val currentSent = _uiState.value as? AuthUiState.OtpSent

        if (cleanCode.length != 8) {
            if (currentSent != null) {
                _uiState.value = currentSent.copy(error = "Verification code must be 8 characters.")
            } else {
                _uiState.value = AuthUiState.Error("Verification code must be 8 characters.")
            }
            return
        }

        if (currentSent != null) {
            _uiState.value = currentSent.copy(isVerifying = true, error = null)
        } else {
            _uiState.value = AuthUiState.Loading
        }

        viewModelScope.launch {
            when (val result = authRepository.verifyOtp(email, cleanCode)) {
                is StarXResult.Success -> {
                    if (currentSent?.purpose == "signup") {
                        telemetry?.logEvent("onboarding_completed")
                    }
                    _uiState.value = AuthUiState.Authenticated(result.data)
                }
                is StarXResult.Error -> {
                    if (currentSent != null) {
                        _uiState.value = currentSent.copy(isVerifying = false, error = result.message)
                    } else {
                        _uiState.value = AuthUiState.Error(result.message)
                    }
                }
                StarXResult.Loading -> Unit
            }
        }
    }

    fun resetState() {
        _resendSecondsLeft.value = 0
        _uiState.value = AuthUiState.Initial
    }

    fun logout() {
        viewModelScope.launch {
            authRepository.logout()
            _uiState.value = AuthUiState.Initial
        }
    }

    private fun startResendCooldown() {
        viewModelScope.launch {
            for (sec in 30 downTo 0) {
                _resendSecondsLeft.value = sec
                if (sec > 0) delay(1000L)
            }
        }
    }
}
