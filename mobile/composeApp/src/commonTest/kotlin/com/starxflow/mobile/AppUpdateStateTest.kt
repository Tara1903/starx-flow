package com.starxflow.mobile

import com.starxflow.shared.data.network.AppReleaseManifestDto
import kotlin.test.Test
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class AppUpdateStateTest {
    private fun sampleManifest(
        versionCode: Int = 10,
        approved: Boolean = true,
        updatePolicy: String = "optional",
        minSupportedVersionCode: Int = 6
    ) = AppReleaseManifestDto(
        applicationId = "com.starxflow.mobile",
        versionName = "1.0.2",
        versionCode = versionCode,
        channel = "production",
        publishedAt = "2026-12-06T16:00:00Z",
        bytes = 4_350_000L,
        sha256 = "0".repeat(64),
        filename = "StarX-Flow-1.0.2.apk",
        downloadUrl = "https://starx-flow.runs-on.dev/api/downloads/android",
        minAndroid = "8.0",
        minAndroidSdk = 26,
        minSupportedVersionCode = minSupportedVersionCode,
        updatePolicy = updatePolicy,
        approvalStatus = if (approved) "approved" else "withdrawn",
        approved = approved,
        releaseNotes = listOf("Fixture release note")
    )

    @Test
    fun ignoresUnapprovedOrNonNewerReleases() {
        val sameVersion = AppUpdateUiState(
            installedVersionName = "1.0.1",
            installedVersionCode = 9,
            latestRelease = sampleManifest(versionCode = 9, approved = true)
        )
        assertFalse(sameVersion.hasUpdate)
        assertFalse(sameVersion.shouldShowDialog)

        val withdrawn = AppUpdateUiState(
            installedVersionName = "1.0.1",
            installedVersionCode = 9,
            latestRelease = sampleManifest(versionCode = 10, approved = false)
        )
        assertFalse(withdrawn.hasUpdate)
        assertFalse(withdrawn.shouldShowDialog)
    }

    @Test
    fun enforcesDismissBehaviorForOptionalVsMandatoryUpdates() {
        val optionalDismissed = AppUpdateUiState(
            installedVersionName = "1.0.1",
            installedVersionCode = 9,
            latestRelease = sampleManifest(versionCode = 10, updatePolicy = "optional", minSupportedVersionCode = 8),
            dismissedVersionCode = 10
        )
        assertTrue(optionalDismissed.hasUpdate)
        assertFalse(optionalDismissed.isMandatory)
        assertFalse(optionalDismissed.shouldShowDialog)

        val mandatoryByPolicy = optionalDismissed.copy(
            latestRelease = sampleManifest(versionCode = 10, updatePolicy = "mandatory")
        )
        assertTrue(mandatoryByPolicy.isMandatory)
        assertTrue(mandatoryByPolicy.shouldShowDialog)

        val mandatoryByMinBuild = optionalDismissed.copy(
            latestRelease = sampleManifest(versionCode = 10, updatePolicy = "optional", minSupportedVersionCode = 10)
        )
        assertTrue(mandatoryByMinBuild.isMandatory)
        assertTrue(mandatoryByMinBuild.shouldShowDialog)
    }
}
