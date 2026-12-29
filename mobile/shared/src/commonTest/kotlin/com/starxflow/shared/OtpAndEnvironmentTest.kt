package com.starxflow.shared

import com.starxflow.shared.core.EnvironmentConfig
import com.starxflow.shared.core.OtpValidator
import com.starxflow.shared.core.StarXEnvConfig
import com.starxflow.shared.core.StarXEnvironment
import kotlin.test.AfterTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

class OtpAndEnvironmentTest {
    @AfterTest
    fun tearDown() {
        EnvironmentConfig.resetForTesting()
    }

    @Test
    fun acceptsEightCharUnambiguousAlphanumericOtp() {
        assertTrue(OtpValidator.isValid("A7K92M4P"))
        assertTrue(OtpValidator.isValid("a7k9-2m4p"))
        assertEquals("A7K9-2M4P", OtpValidator.formatGrouped("a7k92m4p"))
        assertNull(OtpValidator.rejectionReason("A7K9-2M4P"))
    }

    @Test
    fun rejectsAmbiguousOrWrongLengthOtp() {
        assertFalse(OtpValidator.isValid("01234567")) // 0 and 1 excluded
        assertFalse(OtpValidator.isValid("A7K9OL4P")) // O and L excluded
        assertFalse(OtpValidator.isValid("A7K9I24P")) // I excluded
        assertFalse(OtpValidator.isValid("A7K9"))
        assertNotNull(OtpValidator.rejectionReason("A7K9O24P"))
        assertNotNull(OtpValidator.rejectionReason("1234"))
    }

    @Test
    fun environmentDefaultsContainNoHardcodedSupabaseSecrets() {
        val cfg = EnvironmentConfig.current
        assertEquals(StarXEnvironment.DEV, cfg.environment)
        assertEquals("", cfg.supabaseUrl)
        assertEquals("", cfg.supabaseAnonKey)
        assertFalse(cfg.isConfigured)
        assertTrue(cfg.allowDesignLab)
    }

    @Test
    fun prodEnvironmentDisablesDesignLab() {
        EnvironmentConfig.configure(
            StarXEnvConfig(
                environment = StarXEnvironment.PROD,
                apiBaseUrl = "https://starx-flow.runs-on.dev",
                supabaseUrl = "https://example.supabase.co",
                supabaseAnonKey = "anon-fixture-key"
            )
        )
        assertTrue(EnvironmentConfig.current.isConfigured)
        assertFalse(EnvironmentConfig.current.allowDesignLab)
    }
}
