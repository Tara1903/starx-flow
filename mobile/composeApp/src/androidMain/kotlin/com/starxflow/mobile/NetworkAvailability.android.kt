package com.starxflow.mobile

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.filter
import kotlinx.coroutines.flow.map

internal fun validatedNetworkEvents(context: Context): Flow<Unit> {
    val connectivity = context.getSystemService(ConnectivityManager::class.java)
    return callbackFlow {
        fun reportAvailability() {
            val capabilities = connectivity.getNetworkCapabilities(connectivity.activeNetwork)
            trySend(capabilities?.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED) == true)
        }
        val callback = object : ConnectivityManager.NetworkCallback() {
            override fun onCapabilitiesChanged(network: Network, capabilities: NetworkCapabilities) =
                reportAvailability()

            override fun onLost(network: Network) = reportAvailability()
        }
        connectivity.registerDefaultNetworkCallback(callback)
        reportAvailability()
        awaitClose { connectivity.unregisterNetworkCallback(callback) }
    }.distinctUntilChanged().filter { it }.map { Unit }
}
