package com.starxflow.mobile

import com.starxflow.shared.data.network.AppReleaseManifestDto

actual object AppUpdatePlatform {
    actual fun currentVersionName(): String = "1.0.1"
    actual fun currentVersionCode(): Int = 8
    actual suspend fun downloadVerifyAndInstall(
        manifest: AppReleaseManifestDto,
        onProgress: (downloaded: Long, total: Long, stage: String) -> Unit
    ): Result<Unit> = Result.failure(UnsupportedOperationException("In-app APK updates apply only to direct Android builds."))
}
