package com.starxflow.shared.core

/**
 * Validates StarX Flow's authoritative 8-character unambiguous alphanumeric OTP format.
 * Matches server src/lib/auth/otpService.ts (excludes 0, O, 1, I, L; 31^8 space).
 */
object OtpValidator {
    private val allowedChars = Constants.OTP_CHARSET.toSet()

    fun normalize(raw: String): String =
        raw.filter { it in '0'..'9' || it in 'A'..'Z' || it in 'a'..'z' }.uppercase()

    fun isValid(raw: String): Boolean {
        val normalized = normalize(raw)
        return normalized.length == Constants.OTP_LENGTH && normalized.all { it in allowedChars }
    }

    fun rejectionReason(raw: String): String? {
        val normalized = normalize(raw)
        if (normalized.length != Constants.OTP_LENGTH) {
            return "Enter the exact 8-character verification code."
        }
        val badChar = normalized.firstOrNull { it !in allowedChars }
        if (badChar != null) {
            return "Character '$badChar' is not used in StarX verification codes."
        }
        return null
    }

    fun formatGrouped(raw: String): String {
        val clean = normalize(raw).take(Constants.OTP_LENGTH)
        return if (clean.length > 4) "${clean.take(4)}-${clean.drop(4)}" else clean
    }
}
