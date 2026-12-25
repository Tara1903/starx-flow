package com.starxflow.shared.data.room

import androidx.room.Room
import androidx.sqlite.driver.bundled.BundledSQLiteDriver
import java.nio.file.Files
import java.nio.file.Path
import java.nio.file.Paths
import java.nio.file.StandardCopyOption
import java.nio.file.attribute.PosixFilePermissions
import kotlinx.coroutines.Dispatchers

object DesktopRoomDatabaseFactory {
    fun build(dbPath: Path = defaultPath()): StarXRoomDatabase {
        val parent = dbPath.parent
        if (parent != null && !Files.exists(parent)) {
            Files.createDirectories(parent)
            runCatching { Files.setPosixFilePermissions(parent, PosixFilePermissions.fromString("rwx------")) }
        }
        return Room.databaseBuilder<StarXRoomDatabase>(name = dbPath.toAbsolutePath().toString())
            .addMigrations(StarXRoomMigrations.MIGRATION_1_2)
            .setDriver(BundledSQLiteDriver())
            .setQueryCoroutineContext(Dispatchers.IO)
            .build()
    }

    /**
     * Corruption recovery helper: quarantines unreadable DB file instead of silently deleting it,
     * then constructs a fresh Room KMP database ready for server resync.
     */
    fun quarantineCorruptAndRecreate(dbPath: Path, timestamp: Long = System.currentTimeMillis()): StarXRoomDatabase {
        if (Files.exists(dbPath)) {
            val backup = dbPath.resolveSibling("${dbPath.fileName}.corrupt.$timestamp")
            Files.move(dbPath, backup, StandardCopyOption.REPLACE_EXISTING)
        }
        return build(dbPath)
    }

    fun defaultPath(): Path {
        val os = System.getProperty("os.name").lowercase()
        val base = when {
            os.contains("win") -> System.getenv("LOCALAPPDATA")?.let { Paths.get(it) }
                ?: Paths.get(System.getProperty("user.home"), "AppData", "Local")
            os.contains("mac") -> Paths.get(System.getProperty("user.home"), "Library", "Application Support")
            else -> System.getenv("XDG_DATA_HOME")?.let { Paths.get(it) }
                ?: Paths.get(System.getProperty("user.home"), ".local", "share")
        }
        return base.resolve("StarXFlow").resolve("starxflow_room.db")
    }
}
