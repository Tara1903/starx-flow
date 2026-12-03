package com.starxflow.shared.database

import app.cash.sqldelight.db.AfterVersion
import app.cash.sqldelight.db.QueryResult
import app.cash.sqldelight.db.SqlDriver
import app.cash.sqldelight.db.SqlSchema

private val ORG_SCOPED_TABLES = listOf(
    "CachedLead",
    "CachedConversation",
    "CachedAppointment",
    "CachedOrder",
    "CachedAgent",
    "CachedWorkflow",
    "CachedDashboardMetrics"
)

internal fun tableHasColumn(driver: SqlDriver, table: String, column: String): Boolean {
    return driver.executeQuery(
        identifier = null,
        sql = "PRAGMA table_info($table);",
        mapper = { cursor ->
            var found = false
            while (cursor.next().value) {
                if (cursor.getString(1) == column) {
                    found = true
                    break
                }
            }
            QueryResult.Value(found)
        },
        parameters = 0
    ).value
}

internal fun ensureOrganizationColumn(driver: SqlDriver) {
    for (table in ORG_SCOPED_TABLES) {
        if (!tableHasColumn(driver, table, "organizationId")) {
            driver.execute(
                identifier = null,
                sql = "ALTER TABLE $table ADD COLUMN organizationId TEXT;",
                parameters = 0
            )
        }
    }
}

val StarXSchemaAfterVersion1: AfterVersion = AfterVersion(1L) { driver ->
    ensureOrganizationColumn(driver)
}

object StarXMigratingSchema : SqlSchema<QueryResult.Value<Unit>> {
    override val version: Long
        get() = StarXDatabase.Schema.version

    override fun create(driver: SqlDriver): QueryResult.Value<Unit> =
        StarXDatabase.Schema.create(driver)

    override fun migrate(
        driver: SqlDriver,
        oldVersion: Long,
        newVersion: Long,
        vararg callbacks: AfterVersion
    ): QueryResult.Value<Unit> =
        StarXDatabase.Schema.migrate(driver, oldVersion, newVersion, StarXSchemaAfterVersion1, *callbacks)
}
