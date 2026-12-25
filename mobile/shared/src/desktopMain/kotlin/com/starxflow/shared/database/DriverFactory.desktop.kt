package com.starxflow.shared.database

import app.cash.sqldelight.db.QueryResult
import app.cash.sqldelight.db.SqlDriver
import app.cash.sqldelight.driver.jdbc.sqlite.JdbcSqliteDriver
import java.nio.file.Files
import java.nio.file.Path
import java.nio.file.Paths
import java.nio.file.attribute.PosixFilePermissions

actual class DriverFactory(
    private val databasePath: Path = defaultDatabasePath()
) {
    actual fun createDriver(): SqlDriver {
        val parent = databasePath.parent
        if (parent != null && !Files.exists(parent)) {
            Files.createDirectories(parent)
            runCatching { Files.setPosixFilePermissions(parent, PosixFilePermissions.fromString("rwx------")) }
        }
        val existed = Files.exists(databasePath)
        val driver = JdbcSqliteDriver("jdbc:sqlite:${databasePath.toAbsolutePath()}")
        if (!existed) {
            StarXMigratingSchema.create(driver)
            driver.execute(null, "PRAGMA user_version = ${StarXMigratingSchema.version};", 0)
            runCatching { Files.setPosixFilePermissions(databasePath, PosixFilePermissions.fromString("rw-------")) }
        } else {
            val currentVersion = driver.executeQuery(
                identifier = null,
                sql = "PRAGMA user_version;",
                mapper = { cursor ->
                    QueryResult.Value(if (cursor.next().value) (cursor.getLong(0) ?: 0L) else 0L)
                },
                parameters = 0
            ).value
            if (currentVersion < StarXMigratingSchema.version) {
                StarXMigratingSchema.migrate(driver, currentVersion, StarXMigratingSchema.version)
                driver.execute(null, "PRAGMA user_version = ${StarXMigratingSchema.version};", 0)
            }
        }
        return driver
    }

    companion object {
        fun defaultDatabasePath(): Path {
            val os = System.getProperty("os.name").lowercase()
            val base = when {
                os.contains("win") -> System.getenv("LOCALAPPDATA")?.let { Paths.get(it) }
                    ?: Paths.get(System.getProperty("user.home"), "AppData", "Local")
                os.contains("mac") -> Paths.get(System.getProperty("user.home"), "Library", "Application Support")
                else -> System.getenv("XDG_DATA_HOME")?.let { Paths.get(it) }
                    ?: Paths.get(System.getProperty("user.home"), ".local", "share")
            }
            return base.resolve("StarXFlow").resolve("starxflow.db")
        }
    }
}
