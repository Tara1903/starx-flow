package com.starxflow.shared.data.room

import android.content.Context
import androidx.room.Room
import androidx.sqlite.driver.bundled.BundledSQLiteDriver
import kotlinx.coroutines.Dispatchers

object AndroidRoomDatabaseFactory {
    fun build(context: Context, dbName: String = "starxflow_room.db"): StarXRoomDatabase {
        val dbFile = context.getDatabasePath(dbName)
        return Room.databaseBuilder<StarXRoomDatabase>(
            context = context.applicationContext,
            name = dbFile.absolutePath
        )
            .addMigrations(StarXRoomMigrations.MIGRATION_1_2, StarXRoomMigrations.MIGRATION_2_3)
            .setDriver(BundledSQLiteDriver())
            .setQueryCoroutineContext(Dispatchers.IO)
            .build()
    }
}
