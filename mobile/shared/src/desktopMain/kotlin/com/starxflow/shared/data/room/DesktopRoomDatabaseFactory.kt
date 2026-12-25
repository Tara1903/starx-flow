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
    private fun restrictDirOwnerOnly(dir: Path) {
        val os = System.getProperty("os.name").lowercase()
        if (os.contains("win")) {
            val user = System.getenv("USERNAME")?.takeIf { it.isNotBlank() } ?: return
            runCatching {
                val proc = ProcessBuilder(
                    "icacls.exe", dir.toAbsolutePath().toString(),
                    "/inheritance:r", "/grant:r", "$user:(OI)(CI)F"
                ).redirectErrorStream(true).start()
                proc.inputStream.bufferedReader(Charsets.UTF_8).readText()
                proc.waitFor(5, java.util.concurrent.TimeUnit.SECONDS)
            }
        } else {
            runCatching { Files.setPosixFilePermissions(dir, PosixFilePermissions.fromString("rwx------")) }
        }
    }

    fun build(dbPath: Path = defaultPath()): StarXRoomDatabase {
        val parent = dbPath.parent
        if (parent != null) {
            if (!Files.exists(parent)) Files.createDirectories(parent)
            restrictDirOwnerOnly(parent)
        }
        return Room.databaseBuilder<StarXRoomDatabase>(name = dbPath.toAbsolutePath().toString())
            .addMigrations(StarXRoomMigrations.MIGRATION_1_2)
            .setDriver(BundledSQLiteDriver())
            .setQueryCoroutineContext(Dispatchers.IO)
            .build()
    }

    /**
     * Corruption recovery helper: quarantines unreadable DB file AND stale `-wal`/`-shm` sidecars
     * together so SQLite cannot replay corrupt pages into the fresh database (M1).
     */
    fun quarantineCorruptAndRecreate(dbPath: Path, timestamp: Long = System.currentTimeMillis()): StarXRoomDatabase {
        listOf("", "-wal", "-shm").forEach { suffix ->
            val candidate = dbPath.resolveSibling("${dbPath.fileName}$suffix")
            if (Files.exists(candidate)) {
                val backup = candidate.resolveSibling("${candidate.fileName}.corrupt.$timestamp")
                Files.move(candidate, backup, StandardCopyOption.REPLACE_EXISTING)
            }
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
