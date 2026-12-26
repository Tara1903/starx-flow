package com.starxflow.shared.data.room

import androidx.room.Room
import androidx.sqlite.driver.bundled.BundledSQLiteDriver
import kotlinx.cinterop.ExperimentalForeignApi
import kotlinx.coroutines.Dispatchers
import platform.Foundation.NSApplicationSupportDirectory
import platform.Foundation.NSFileManager
import platform.Foundation.NSURL
import platform.Foundation.NSURLIsExcludedFromBackupKey
import platform.Foundation.NSUserDomainMask

/**
 * Apple iOS/iPadOS Room KMP factory (M1 — source-ready; Xcode compilation deferred).
 * Uses `NSApplicationSupportDirectory` (non-user-facing) with `NSURLIsExcludedFromBackupKey = true`
 * so cached CRM/inbox PII is never uploaded to iCloud backups.
 */
object IosRoomDatabaseFactory {
    @OptIn(ExperimentalForeignApi::class)
    fun build(dbName: String = "starxflow_room.db"): StarXRoomDatabase {
        val fm = NSFileManager.defaultManager
        val appSupport = fm.URLForDirectory(
            directory = NSApplicationSupportDirectory,
            inDomain = NSUserDomainMask,
            appropriateForURL = null,
            create = true,
            error = null
        )
        val basePath = requireNotNull(appSupport?.path) { "Could not resolve iOS Application Support directory." }
        val dbDir = "$basePath/StarXFlow"
        fm.createDirectoryAtPath(dbDir, withIntermediateDirectories = true, attributes = null, error = null)
        NSURL.fileURLWithPath(dbDir).setResourceValue(true, forKey = NSURLIsExcludedFromBackupKey, error = null)
        val dbPath = "$dbDir/$dbName"
        return Room.databaseBuilder<StarXRoomDatabase>(name = dbPath)
            .addMigrations(StarXRoomMigrations.MIGRATION_1_2, StarXRoomMigrations.MIGRATION_2_3)
            .setDriver(BundledSQLiteDriver())
            .setQueryCoroutineContext(Dispatchers.Default)
            .build()
    }
}
