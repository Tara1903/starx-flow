package com.starxflow.shared.data.preferences

import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.PreferenceDataStoreFactory
import androidx.datastore.preferences.core.Preferences
import java.io.File
import okio.Path.Companion.toPath

private const val STARX_DATASTORE_FILE = "starx_preferences.preferences_pb"

fun createDesktopPreferencesDataStore(baseDir: File? = null): DataStore<Preferences> {
    val dir = baseDir ?: File(System.getProperty("user.home"), ".starxflow")
    dir.mkdirs()
    val file = File(dir, STARX_DATASTORE_FILE)
    return PreferenceDataStoreFactory.createWithPath(
        produceFile = { file.absolutePath.toPath() }
    )
}
