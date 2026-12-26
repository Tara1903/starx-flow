package com.starxflow.shared.data.network

import kotlinx.serialization.Serializable

@Serializable
data class MobileContractsResponse(
    val apiVersion: String,
    val minSupportedClientVersion: String,
    val billing: MobileBillingContractDto,
    val auth: MobileAuthContractDto,
    val supportedPlatforms: List<String> = emptyList()
)

@Serializable
data class MobileBillingContractDto(
    val merchantOfRecord: String,
    val checkoutSurface: String
)

@Serializable
data class MobileOtpContractDto(
    val length: Int,
    val format: String,
    val alphabet: String,
    val expirySeconds: Int,
    val resendCooldownSeconds: Int
)

@Serializable
data class MobileAuthContractDto(
    val header: String,
    val workspaceHeader: String,
    val otp: MobileOtpContractDto,
    val oauthPkce: String
)

@Serializable
data class NativeDeviceSessionDto(
    val id: String,
    val deviceId: String,
    val platform: String,
    val deviceLabel: String? = null,
    val appVersion: String? = null,
    val scope: String = "full_os",
    val organizationId: String? = null,
    val lastSeenAt: String? = null,
    val revokedAt: String? = null
)

@Serializable
data class NativeDeviceListResponse(
    val success: Boolean,
    val devices: List<NativeDeviceSessionDto> = emptyList()
)

@Serializable
data class RegisterDeviceRequest(
    val deviceId: String,
    val platform: String,
    val deviceLabel: String? = null,
    val appVersion: String? = null,
    val scope: String = "full_os"
)

@Serializable
data class PairingInitRequest(
    val action: String = "init",
    val deviceId: String,
    val deviceLabel: String? = null,
    val platform: String,
    val pairingScope: String
)

@Serializable
data class PairingInitResponse(
    val success: Boolean,
    val pairingId: String? = null,
    val deviceCode: String? = null,
    val userCode: String? = null,
    val pairingScope: String? = null,
    val expiresAt: String? = null,
    val intervalSeconds: Int = 5
)

@Serializable
data class PairingApproveRequest(
    val action: String = "approve",
    val userCode: String
)

@Serializable
data class PairingExchangeRequest(
    val action: String = "exchange",
    val deviceCode: String
)

@Serializable
data class PairingExchangeResponse(
    val success: Boolean,
    val pairingId: String? = null,
    val pairingScope: String? = null,
    val organizationId: String? = null,
    val deviceId: String? = null,
    val platform: String? = null,
    val pairingToken: String? = null,
    val reason: String? = null
)

@Serializable
data class PairingPreviewRequest(
    val action: String = "preview",
    val userCode: String
)

@Serializable
data class PairingPreviewResponse(
    val success: Boolean = false,
    val deviceLabel: String? = null,
    val platform: String? = null,
    val pairingScope: String? = null,
    val expiresAt: String? = null,
    val error: String? = null
)

@Serializable
data class RevokeDeviceRequest(
    val deviceId: String? = null,
    val allExceptDeviceId: String? = null,
    val revokeAuthSession: Boolean = false
)

@Serializable
data class RevokeDeviceResponse(
    val success: Boolean = false,
    val revokedCount: Int = 0,
    val authSessionRevoked: Boolean = false
)

@Serializable
data class WatchApprovalIssueRequest(
    val action: String = "issue",
    val deviceId: String,
    val actionRef: String
)

@Serializable
data class WatchApprovalIssueResponse(
    val success: Boolean,
    val approvalId: String? = null,
    val nonce: String? = null,
    val riskClass: String? = null,
    val requiresPhoneHandoff: Boolean = false,
    val expiresAt: String? = null
)

@Serializable
data class WatchApprovalDecideRequest(
    val action: String = "decide",
    val nonce: String,
    val deviceId: String,
    val decision: String,
    val note: String? = null
)

@Serializable
data class WatchApprovalDecideResponse(
    val success: Boolean,
    val approvalId: String? = null,
    val status: String? = null,
    val actionRef: String? = null,
    val riskClass: String? = null,
    val code: String? = null,
    val reason: String? = null
)

@Serializable
data class TvDisplayMetricsDto(
    val activeWorkflows: Int = 0,
    val openTasks: Int = 0,
    val upcomingBookings: Int = 0,
    val totalLeads: Int = 0
)

@Serializable
data class PairingVerifyResponse(
    val success: Boolean = false,
    val pairingId: String? = null,
    val organizationId: String? = null,
    val deviceId: String? = null,
    val platform: String? = null,
    val pairingScope: String? = null,
    val displayMetrics: TvDisplayMetricsDto? = null,
    val reason: String? = null
)
