package com.starxflow.shared.data.preferences

import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.PreferenceDataStoreFactory
import androidx.datastore.preferences.core.Preferences
import kotlinx.cinterop.ExperimentalForeignApi
import okio.Path.Companion.toPath
import platform.Foundation.NSDocumentDirectory
import platform.Foundation.NSFileManager
import platform.Foundation.NSUserDomainMask

private const val STARX_DATASTORE_FILE = "starx_preferences.preferences_pb"

@OptIn(ExperimentalForeignApi::class)
fun createIosPreferencesDataStore(): DataStore<Preferences> =
    PreferenceDataStoreFactory.createWithPath(
        produceFile = {
            val docDir = NSFileManager.defaultManager.URLForDirectory(
                directory = NSDocumentDirectory,
                inDomain = NSUserDomainMask,
                appropriateForURL = null,
                create = true,
                error = null
            )
            requireNotNull(docDir?.path) { "Unable to resolve iOS Documents directory" }
            "${docDir.path}/$STARX_DATASTORE_FILE".toPath()
        }
    )
