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
            .addMigrations(StarXRoomMigrations.MIGRATION_1_2, StarXRoomMigrations.MIGRATION_2_3)
            .setDriver(BundledSQLiteDriver())
            .setQueryCoroutineContext(Dispatchers.IO)
            .build()
    }

    /**
     * Opens the database and probes readability BEFORE handing the file to Room (avoids Windows
     * file-lock retention when SQLite rejects corrupt headers). Automatically quarantines corrupt
     * DB + `-wal`/`-shm` sidecars and recreates a clean database on failure.
     */
    suspend fun openWithRecovery(dbPath: Path = defaultPath()): StarXRoomDatabase {
        if (Files.exists(dbPath) && Files.size(dbPath) > 0L) {
            val looksValid = isReadableSqliteFile(dbPath)
            if (!looksValid) {
                return quarantineCorruptAndRecreate(dbPath)
            }
        }
        val candidate = build(dbPath)
        return try {
            candidate.starXDao().getSyncCursor("__probe__", "__probe__")
            candidate
        } catch (_: Exception) {
            runCatching { candidate.close() }
            quarantineCorruptAndRecreate(dbPath)
        }
    }

    private fun isReadableSqliteFile(dbPath: Path): Boolean {
        val headerOk = runCatching {
            val expected = "SQLite format 3\u0000".encodeToByteArray()
            val buf = ByteArray(16)
            Files.newInputStream(dbPath).use { stream ->
                var read = 0
                while (read < 16) {
                    val n = stream.read(buf, read, 16 - read)
                    if (n <= 0) return@runCatching false
                    read += n
                }
            }
            buf.contentEquals(expected)
        }.getOrDefault(false)
        if (!headerOk) return false

        val conn = runCatching { BundledSQLiteDriver().open(dbPath.toAbsolutePath().toString()) }.getOrNull()
            ?: return false
        return try {
            val stmt = conn.prepare("PRAGMA quick_check(1)")
            try {
                stmt.step() && stmt.getText(0).equals("ok", ignoreCase = true)
            } finally {
                stmt.close()
            }
        } catch (_: Exception) {
            false
        } finally {
            runCatching { conn.close() }
        }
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
