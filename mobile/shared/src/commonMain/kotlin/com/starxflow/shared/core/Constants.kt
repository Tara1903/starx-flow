package com.starxflow.shared.core

object Constants {
    // Default non-secret canonical API base URL (override per build flavor via EnvironmentConfig)
    const val DEFAULT_API_BASE_URL = "https://starx-flow.runs-on.dev"
    const val SUPPORT_EMAIL = "business.starxflow@gmail.com"

    // Storage Keys
    const val KEY_ACCESS_TOKEN = "starx_access_token"
    const val KEY_REFRESH_TOKEN = "starx_refresh_token"
    const val KEY_USER_ID = "starx_user_id"
    const val KEY_ORG_ID = "starx_org_id"
    const val KEY_USER_EMAIL = "starx_user_email"
    const val KEY_USER_NAME = "starx_user_name"
    const val KEY_BUSINESS_NAME = "starx_business_name"

    // Unambiguous 8-character alphanumeric OTP (excludes 0, O, 1, I, L — matches src/lib/auth/otpService.ts)
    const val OTP_CHARSET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"
    const val OTP_LENGTH = 8
    const val OTP_EXPIRY_SECONDS = 600
    const val OTP_RESEND_COOLDOWN_SECONDS = 30
}
