package com.starxflow.shared.data.preferences

import android.content.Context
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.PreferenceDataStoreFactory
import androidx.datastore.preferences.core.Preferences
import okio.Path.Companion.toPath

private const val STARX_DATASTORE_FILE = "starx_preferences.preferences_pb"

fun createAndroidPreferencesDataStore(context: Context): DataStore<Preferences> =
    PreferenceDataStoreFactory.createWithPath(
        produceFile = {
            context.applicationContext.filesDir.resolve(STARX_DATASTORE_FILE).absolutePath.toPath()
        }
    )
