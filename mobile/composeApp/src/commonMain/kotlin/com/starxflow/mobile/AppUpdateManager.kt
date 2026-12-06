package com.starxflow.mobile

import com.starxflow.shared.data.network.AppReleaseManifestDto

data class AppUpdateUiState(
    val installedVersionName: String = AppUpdatePlatform.currentVersionName(),
    val installedVersionCode: Int = AppUpdatePlatform.currentVersionCode(),
    val latestRelease: AppReleaseManifestDto? = null,
    val isChecking: Boolean = false,
    val isDownloading: Boolean = false,
    val bytesDownloaded: Long = 0L,
    val totalBytes: Long = 0L,
    val downloadStage: String? = null,
    val error: String? = null,
    val dismissedVersionCode: Int? = null,
    val lastCheckedEpochMs: Long? = null
) {
    val hasUpdate: Boolean
        get() = latestRelease != null &&
            latestRelease.approved &&
            latestRelease.versionCode > installedVersionCode

    val isMandatory: Boolean
        get() = hasUpdate && (
            latestRelease?.updatePolicy == "mandatory" ||
            installedVersionCode < (latestRelease?.minSupportedVersionCode ?: 0)
        )

    val shouldShowDialog: Boolean
        get() = hasUpdate && (isMandatory || dismissedVersionCode != latestRelease?.versionCode)
}

expect object AppUpdatePlatform {
    fun currentVersionName(): String
    fun currentVersionCode(): Int
    suspend fun downloadVerifyAndInstall(
        manifest: AppReleaseManifestDto,
        onProgress: (downloaded: Long, total: Long, stage: String) -> Unit
    ): Result<Unit>
}
