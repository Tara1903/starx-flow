package com.starxflow.shared.core

enum class StarXEnvironment(val key: String) {
    DEV("dev"),
    STAGING("staging"),
    PROD("prod");

    companion object {
        fun fromKey(raw: String?): StarXEnvironment = when (raw?.trim()?.lowercase()) {
            "prod", "production" -> PROD
            "staging", "stage" -> STAGING
            else -> DEV
        }
    }
}

/**
 * Flavor-injected environment configuration.
 * Never hardcode Supabase URLs, anon JWTs, or backend secrets in commonMain.
 */
data class StarXEnvConfig(
    val environment: StarXEnvironment,
    val apiBaseUrl: String,
    val supabaseUrl: String,
    val supabaseAnonKey: String,
    val allowDesignLab: Boolean = environment != StarXEnvironment.PROD
) {
    val isConfigured: Boolean
        get() = apiBaseUrl.isNotBlank() &&
            supabaseUrl.isNotBlank() &&
            supabaseAnonKey.isNotBlank() &&
            (environment != StarXEnvironment.PROD || (apiBaseUrl.startsWith("https://") && supabaseUrl.startsWith("https://")))
}

object EnvironmentConfig {
    @kotlin.concurrent.Volatile
    private var overrideConfig: StarXEnvConfig? = null

    val current: StarXEnvConfig
        get() = overrideConfig ?: StarXEnvConfig(
            environment = StarXEnvironment.DEV,
            apiBaseUrl = Constants.DEFAULT_API_BASE_URL,
            supabaseUrl = "",
            supabaseAnonKey = "",
            allowDesignLab = true
        )

    fun configure(config: StarXEnvConfig) {
        overrideConfig = config
    }

    fun resetForTesting() {
        overrideConfig = null
    }
}
