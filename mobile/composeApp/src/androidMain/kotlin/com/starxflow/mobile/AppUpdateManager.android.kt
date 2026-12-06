package com.starxflow.mobile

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
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest

actual object AppUpdatePlatform {
    private var appContext: Context? = null

    fun init(context: Context) {
        appContext = context.applicationContext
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
        updatesDir.listFiles()?.forEach { old -> if (old.name != "StarX-Flow-update.apk") old.delete() }
        val apkFile = File(updatesDir, "StarX-Flow-update.apk")
        if (apkFile.exists()) apkFile.delete()

        val minFreeBytes = (manifest.bytes.coerceAtLeast(5_000_000L)) + 10_000_000L
        if (updatesDir.usableSpace < minFreeBytes) {
            return@withContext Result.failure(IllegalStateException("Insufficient storage space to download update"))
        }

        onProgress(0L, manifest.bytes, "Downloading...")
        val digest = MessageDigest.getInstance("SHA-256")
        var totalRead = 0L

        val conn = (URL(manifest.downloadUrl).openConnection() as HttpURLConnection).apply {
            instanceFollowRedirects = true
            connectTimeout = 15_000
            readTimeout = 30_000
        }
        try {
            conn.connect()
            val code = conn.responseCode
            if (code !in 200..299) {
                return@withContext Result.failure(IllegalStateException("Download failed (HTTP $code)"))
            }
            val expectedTotal = conn.contentLengthLong.takeIf { it > 0 } ?: manifest.bytes
            conn.inputStream.use { input ->
                FileOutputStream(apkFile).use { output ->
                    val buf = ByteArray(16_384)
                    while (true) {
                        val read = input.read(buf)
                        if (read == -1) break
                        output.write(buf, 0, read)
                        digest.update(buf, 0, read)
                        totalRead += read
                        onProgress(totalRead, expectedTotal, "Downloading...")
                    }
                    output.flush()
                }
            }
        } finally {
            conn.disconnect()
        }

        onProgress(totalRead, totalRead, "Verifying SHA-256 checksum...")
        val actualSha = digest.digest().joinToString("") { "%02x".format(it) }
        if (!actualSha.equals(manifest.sha256.trim(), ignoreCase = true)) {
            apkFile.delete()
            return@withContext Result.failure(SecurityException("Downloaded APK checksum mismatch"))
        }

        onProgress(totalRead, totalRead, "Verifying signature & package identity...")
        val pm = ctx.packageManager
        val archiveInfo = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            pm.getPackageArchiveInfo(
                apkFile.absolutePath,
                PackageManager.PackageInfoFlags.of(PackageManager.GET_SIGNING_CERTIFICATES.toLong())
            )
        } else {
            @Suppress("DEPRECATION")
            pm.getPackageArchiveInfo(apkFile.absolutePath, PackageManager.GET_SIGNATURES)
        }
        if (archiveInfo == null || archiveInfo.packageName != ctx.packageName) {
            apkFile.delete()
            return@withContext Result.failure(SecurityException("Package identity mismatch"))
        }
        val archiveVersionCode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            archiveInfo.longVersionCode.toInt()
        } else {
            @Suppress("DEPRECATION")
            archiveInfo.versionCode
        }
        if (archiveVersionCode <= currentVersionCode()) {
            apkFile.delete()
            return@withContext Result.failure(SecurityException("Downgrade or duplicate version rejected"))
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
            apkFile.delete()
            return@withContext Result.failure(SecurityException("APK signing certificate mismatch"))
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !pm.canRequestPackageInstalls()) {
            val permIntent = Intent(
                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:${ctx.packageName}")
            ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            ctx.startActivity(permIntent)
            return@withContext Result.failure(
                IllegalStateException("Allow 'Install unknown apps' for StarX Flow in Android Settings, then tap Download & Update again.")
            )
        }

        onProgress(totalRead, totalRead, "Launching Android installer...")
        val contentUri = FileProvider.getUriForFile(ctx, "${ctx.packageName}.fileprovider", apkFile)
        val installIntent = Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(contentUri, "application/vnd.android.package-archive")
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        ctx.startActivity(installIntent)
        Result.success(Unit)
    }
}
