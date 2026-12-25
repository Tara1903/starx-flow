package com.starxflow.shared.data.room

import androidx.room.Room
import androidx.sqlite.driver.bundled.BundledSQLiteDriver
import kotlinx.cinterop.ExperimentalForeignApi
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.IO
import platform.Foundation.NSDocumentDirectory
import platform.Foundation.NSFileManager
import platform.Foundation.NSUserDomainMask

/**
 * Apple iOS/iPadOS Room KMP database builder (source-ready; Xcode compilation deferred).
 */
@OptIn(ExperimentalForeignApi::class)
object IosRoomDatabaseFactory {
    fun build(dbName: String = "starxflow_room.db"): StarXRoomDatabase {
        val docDir = NSFileManager.defaultManager.URLForDirectory(
            directory = NSDocumentDirectory,
            inDomain = NSUserDomainMask,
            appropriateForURL = null,
            create = true,
            error = null
        )?.path ?: ""
        return Room.databaseBuilder<StarXRoomDatabase>(name = "$docDir/$dbName")
            .addMigrations(StarXRoomMigrations.MIGRATION_1_2)
            .setDriver(BundledSQLiteDriver())
            .setQueryCoroutineContext(Dispatchers.IO)
            .build()
    }
}
