package com.starxflow.mobile

import android.app.job.JobInfo
import android.app.job.JobScheduler
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.FileProvider
import com.starxflow.shared.data.network.AppReleaseManifestDto
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest

actual object AppUpdatePlatform {
    private var appContext: Context? = null
    private const val KEY_PENDING_SHA = "pending_download_sha256"
    private const val KEY_PENDING_VC = "pending_download_vc"

    fun init(context: Context) {
        val ctx = context.applicationContext
        appContext = ctx
        scheduleBackgroundDiscovery(ctx)
    }

    private fun scheduleBackgroundDiscovery(context: Context) {
        runCatching {
            val scheduler = context.getSystemService(JobScheduler::class.java) ?: return
            if (scheduler.getPendingJob(AppUpdateCheckJobService.JOB_ID) != null) return
            val jobInfo = JobInfo.Builder(
                AppUpdateCheckJobService.JOB_ID,
                ComponentName(context, AppUpdateCheckJobService::class.java)
            )
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                .setRequiresBatteryNotLow(true)
                .setPeriodic(12L * 60L * 60L * 1000L, 2L * 60L * 60L * 1000L)
                .build()
            scheduler.schedule(jobInfo)
        }
    }

    actual fun currentVersionName(): String = BuildConfig.VERSION_NAME

    actual fun currentVersionCode(): Int = BuildConfig.VERSION_CODE

    actual suspend fun downloadVerifyAndInstall(
        manifest: AppReleaseManifestDto,
        onProgress: (downloaded: Long, total: Long, stage: String) -> Unit
    ): Result<Unit> = withContext(Dispatchers.IO) {
        val ctx = appContext ?: return@withContext Result.failure(IllegalStateException("App context unavailable"))
        if (!manifest.approved || manifest.versionCode <= currentVersionCode()) {
            return@withContext Result.failure(IllegalArgumentException("Release is not an approved upgrade"))
        }
        if (!manifest.downloadUrl.startsWith("https://")) {
            return@withContext Result.failure(SecurityException("Insecure update URL rejected"))
        }

        val updatesDir = File(ctx.filesDir, "updates").apply { mkdirs() }
        val apkFile = File(updatesDir, "StarX-Flow-update.apk")
        val partFile = File(updatesDir, "StarX-Flow-update.apk.part")
        val prefs = ctx.getSharedPreferences(AppUpdateCheckJobService.PREFS_NAME, Context.MODE_PRIVATE)

        // Reuse an already downloaded and verified APK immediately (download / install recovery)
        if (apkFile.exists()) {
            onProgress(apkFile.length(), apkFile.length(), "Verifying cached update package...")
            val cachedCheck = verifyApkIntegrity(ctx, apkFile, manifest.sha256)
            if (cachedCheck.isSuccess) {
                return@withContext launchInstaller(ctx, apkFile, apkFile.length(), onProgress)
            }
            apkFile.delete()
        }

        // Discard partial file only if target release changed or file exceeds expected length
        val prevSha = prefs.getString(KEY_PENDING_SHA, null)
        val prevVc = prefs.getInt(KEY_PENDING_VC, 0)
        if (prevSha != manifest.sha256.trim() || prevVc != manifest.versionCode ||
            (partFile.exists() && manifest.bytes > 0L && partFile.length() > manifest.bytes)
        ) {
            if (partFile.exists()) partFile.delete()
        }

        prefs.edit()
            .putString(KEY_PENDING_SHA, manifest.sha256.trim())
            .putInt(KEY_PENDING_VC, manifest.versionCode)
            .apply()

        var existingBytes = if (partFile.exists()) partFile.length() else 0L
        val neededExtraBytes = (manifest.bytes - existingBytes).coerceAtLeast(1_000_000L) + 10_000_000L
        if (updatesDir.usableSpace < neededExtraBytes) {
            return@withContext Result.failure(IllegalStateException("Insufficient storage space to download update"))
        }

        val needsDownload = manifest.bytes <= 0L || existingBytes < manifest.bytes
        if (needsDownload) {
            onProgress(
                existingBytes,
                manifest.bytes,
                if (existingBytes > 0L) "Resuming download..." else "Downloading..."
            )
            val conn = (URL(manifest.downloadUrl).openConnection() as HttpURLConnection).apply {
                instanceFollowRedirects = true
                connectTimeout = 15_000
                readTimeout = 30_000
                if (existingBytes > 0L) {
                    setRequestProperty("Range", "bytes=$existingBytes-")
                }
            }
            try {
                conn.connect()
                val code = conn.responseCode
                when {
                    code == 416 && existingBytes > 0L -> {
                        // Already downloaded full range on disk; proceed to full SHA-256 verification
                    }
                    code == HttpURLConnection.HTTP_PARTIAL && existingBytes > 0L -> {
                        val contentRangeTotal = parseContentRangeTotal(conn.getHeaderField("Content-Range"))
                        val expectedTotal = contentRangeTotal ?: manifest.bytes.takeIf { it > 0L }
                            ?: (existingBytes + conn.contentLengthLong.coerceAtLeast(0L))
                        var downloaded = existingBytes
                        conn.inputStream.use { input ->
                            FileOutputStream(partFile, true).use { output ->
                                val buf = ByteArray(16_384)
                                while (true) {
                                    val read = input.read(buf)
                                    if (read == -1) break
                                    output.write(buf, 0, read)
                                    downloaded += read
                                    onProgress(downloaded, expectedTotal, "Resuming download...")
                                }
                                output.flush()
                            }
                        }
                    }
                    code in 200..299 -> {
                        existingBytes = 0L
                        if (partFile.exists()) partFile.delete()
                        val expectedTotal = conn.contentLengthLong.takeIf { it > 0L } ?: manifest.bytes
                        var downloaded = 0L
                        conn.inputStream.use { input ->
                            FileOutputStream(partFile, false).use { output ->
                                val buf = ByteArray(16_384)
                                while (true) {
                                    val read = input.read(buf)
                                    if (read == -1) break
                                    output.write(buf, 0, read)
                                    downloaded += read
                                    onProgress(downloaded, expectedTotal, "Downloading...")
                                }
                                output.flush()
                            }
                        }
                    }
                    else -> {
                        return@withContext Result.failure(IllegalStateException("Download failed (HTTP $code)"))
                    }
                }
            } finally {
                conn.disconnect()
            }
        }

        val finalSize = partFile.length()
        onProgress(finalSize, finalSize, "Verifying SHA-256 & signature...")
        val integrity = verifyApkIntegrity(ctx, partFile, manifest.sha256)
        if (integrity.isFailure) {
            partFile.delete()
            return@withContext integrity
        }

        if (apkFile.exists()) apkFile.delete()
        if (!partFile.renameTo(apkFile)) {
            partFile.copyTo(apkFile, overwrite = true)
            partFile.delete()
        }
        prefs.edit().remove(KEY_PENDING_SHA).remove(KEY_PENDING_VC).apply()

        launchInstaller(ctx, apkFile, apkFile.length(), onProgress)
    }

    private fun parseContentRangeTotal(header: String?): Long? {
        if (header.isNullOrBlank()) return null
        val slash = header.lastIndexOf('/')
        if (slash == -1 || slash + 1 >= header.length) return null
        return header.substring(slash + 1).trim().toLongOrNull()
    }

    private fun verifyApkIntegrity(ctx: Context, file: File, expectedSha256: String): Result<Unit> {
        if (!file.exists() || file.length() <= 0L) {
            return Result.failure(IllegalStateException("Downloaded APK file is empty"))
        }
        val digest = MessageDigest.getInstance("SHA-256")
        FileInputStream(file).use { input ->
            val buf = ByteArray(16_384)
            while (true) {
                val read = input.read(buf)
                if (read == -1) break
                digest.update(buf, 0, read)
            }
        }
        val actualSha = digest.digest().joinToString("") { "%02x".format(it) }
        if (!actualSha.equals(expectedSha256.trim(), ignoreCase = true)) {
            return Result.failure(SecurityException("Downloaded APK checksum mismatch"))
        }

        val pm = ctx.packageManager
        val archiveInfo = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            pm.getPackageArchiveInfo(
                file.absolutePath,
                PackageManager.PackageInfoFlags.of(PackageManager.GET_SIGNING_CERTIFICATES.toLong())
            )
        } else {
            @Suppress("DEPRECATION")
            pm.getPackageArchiveInfo(file.absolutePath, PackageManager.GET_SIGNATURES)
        }
        if (archiveInfo == null || archiveInfo.packageName != ctx.packageName) {
            return Result.failure(SecurityException("Package identity mismatch"))
        }
        val archiveVersionCode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            archiveInfo.longVersionCode.toInt()
        } else {
            @Suppress("DEPRECATION")
            archiveInfo.versionCode
        }
        if (archiveVersionCode <= currentVersionCode()) {
            return Result.failure(SecurityException("Downgrade or duplicate version rejected"))
        }

        val installedSigners = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            pm.getPackageInfo(ctx.packageName, PackageManager.GET_SIGNING_CERTIFICATES)
                .signingInfo?.apkContentsSigners?.map { it.toCharsString() }?.toSet().orEmpty()
        } else {
            @Suppress("DEPRECATION")
            pm.getPackageInfo(ctx.packageName, PackageManager.GET_SIGNATURES)
                .signatures?.map { it.toCharsString() }?.toSet().orEmpty()
        }
        val archiveSigners = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            archiveInfo.signingInfo?.apkContentsSigners?.map { it.toCharsString() }?.toSet().orEmpty()
        } else {
            @Suppress("DEPRECATION")
            archiveInfo.signatures?.map { it.toCharsString() }?.toSet().orEmpty()
        }
        if (installedSigners.isNotEmpty() && archiveSigners.isNotEmpty() && installedSigners.intersect(archiveSigners).isEmpty()) {
            return Result.failure(SecurityException("APK signing certificate mismatch"))
        }
        return Result.success(Unit)
    }

    private fun launchInstaller(
        ctx: Context,
        apkFile: File,
        totalBytes: Long,
        onProgress: (downloaded: Long, total: Long, stage: String) -> Unit
    ): Result<Unit> {
        val pm = ctx.packageManager
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !pm.canRequestPackageInstalls()) {
            val permIntent = Intent(
                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:${ctx.packageName}")
            ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            ctx.startActivity(permIntent)
            return Result.failure(
                IllegalStateException("Allow 'Install unknown apps' for StarX Flow in Android Settings, then tap Download & Update again.")
            )
        }

        onProgress(totalBytes, totalBytes, "Launching Android installer...")
        val contentUri = FileProvider.getUriForFile(ctx, "${ctx.packageName}.fileprovider", apkFile)
        val installIntent = Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(contentUri, "application/vnd.android.package-archive")
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        ctx.startActivity(installIntent)
        return Result.success(Unit)
    }
}
