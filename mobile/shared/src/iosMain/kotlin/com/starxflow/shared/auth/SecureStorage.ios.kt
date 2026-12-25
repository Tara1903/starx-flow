package com.starxflow.shared.auth

import kotlinx.cinterop.ExperimentalForeignApi
import kotlinx.cinterop.alloc
import kotlinx.cinterop.memScoped
import kotlinx.cinterop.ptr
import kotlinx.cinterop.value
import platform.CoreFoundation.CFDictionaryCreateMutable
import platform.CoreFoundation.CFDictionarySetValue
import platform.CoreFoundation.CFRelease
import platform.CoreFoundation.kCFBooleanTrue
import platform.Foundation.CFBridgingRelease
import platform.Foundation.CFBridgingRetain
import platform.Foundation.NSData
import platform.Foundation.NSString
import platform.Foundation.NSUTF8StringEncoding
import platform.Foundation.create
import platform.Foundation.dataUsingEncoding
import platform.Security.SecItemAdd
import platform.Security.SecItemCopyMatching
import platform.Security.SecItemDelete
import platform.Security.errSecSuccess
import platform.Security.kSecAttrAccessible
import platform.Security.kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
import platform.Security.kSecAttrAccount
import platform.Security.kSecAttrService
import platform.Security.kSecClass
import platform.Security.kSecClassGenericPassword
import platform.Security.kSecMatchLimit
import platform.Security.kSecMatchLimitOne
import platform.Security.kSecReturnData
import platform.Security.kSecValueData

/**
 * Hardened iOS/iPadOS Keychain adapter (source-ready; macOS Xcode compile deferred).
 * Fixes legacy CFBridgingRetain leaks, checks OSStatus, and binds device-only accessibility.
 */
@OptIn(ExperimentalForeignApi::class)
actual class SecureStorage {
    private val serviceName = "com.starxflow.mobile.vault"

    private fun withQuery(
        key: String? = null,
        data: NSData? = null,
        includeReturn: Boolean = false,
        includeAccessible: Boolean = false,
        block: (platform.CoreFoundation.CFMutableDictionaryRef?) -> Unit
    ) {
        val retainedRefs = mutableListOf<kotlinx.cinterop.CPointer<*>?>()
        val query = CFDictionaryCreateMutable(null, 0, null, null)
        try {
            CFDictionarySetValue(query, kSecClass, kSecClassGenericPassword)
            val svcRef = CFBridgingRetain(serviceName as NSString)
            retainedRefs += svcRef
            CFDictionarySetValue(query, kSecAttrService, svcRef)

            if (key != null) {
                val accRef = CFBridgingRetain(key as NSString)
                retainedRefs += accRef
                CFDictionarySetValue(query, kSecAttrAccount, accRef)
            }
            if (data != null) {
                val dataRef = CFBridgingRetain(data)
                retainedRefs += dataRef
                CFDictionarySetValue(query, kSecValueData, dataRef)
            }
            if (includeAccessible) {
                CFDictionarySetValue(query, kSecAttrAccessible, kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly)
            }
            if (includeReturn) {
                CFDictionarySetValue(query, kSecReturnData, kCFBooleanTrue)
                CFDictionarySetValue(query, kSecMatchLimit, kSecMatchLimitOne)
            }
            block(query)
        } finally {
            retainedRefs.forEach { ref -> if (ref != null) CFRelease(ref) }
            if (query != null) CFRelease(query)
        }
    }

    actual fun getString(key: String): String? {
        var resultStr: String? = null
        withQuery(key = key, includeReturn = true) { query ->
            memScoped {
                val result = alloc<kotlinx.cinterop.CPointerVar<out kotlinx.cinterop.CPointed>>()
                val status = SecItemCopyMatching(query, result.ptr)
                if (status == errSecSuccess) {
                    val data = CFBridgingRelease(result.value) as? NSData
                    resultStr = data?.let { NSString.create(it, NSUTF8StringEncoding) as? String }
                }
            }
        }
        return resultStr
    }

    actual fun putString(key: String, value: String) {
        val data = (value as NSString).dataUsingEncoding(NSUTF8StringEncoding)
            ?: error("Keychain UTF-8 encoding failed")
        // Update atomically first before deleting so write errors cannot wipe an existing token (L2)
        withQuery(key = key) { matchQuery ->
            val attrs = CFDictionaryCreateMutable(null, 0, null, null)
            val dataRef = CFBridgingRetain(data)
            try {
                CFDictionarySetValue(attrs, kSecValueData, dataRef)
                val updStatus = platform.Security.SecItemUpdate(matchQuery, attrs)
                if (updStatus == platform.Security.errSecItemNotFound) {
                    withQuery(key = key, data = data, includeAccessible = true) { addQuery ->
                        val addStatus = SecItemAdd(addQuery, null)
                        check(addStatus == errSecSuccess) { "Keychain write failed (OSStatus=$addStatus)" }
                    }
                } else {
                    check(updStatus == errSecSuccess) { "Keychain update failed (OSStatus=$updStatus)" }
                }
            } finally {
                if (dataRef != null) CFRelease(dataRef)
                if (attrs != null) CFRelease(attrs)
            }
        }
    }

    actual fun remove(key: String) {
        withQuery(key = key) { query ->
            val status = SecItemDelete(query)
            check(status == errSecSuccess || status == platform.Security.errSecItemNotFound) {
                "Keychain remove failed (OSStatus=$status)"
            }
        }
    }

    actual fun clearAll() {
        withQuery { query ->
            val status = SecItemDelete(query)
            check(status == errSecSuccess || status == platform.Security.errSecItemNotFound) {
                "Keychain clear failed (OSStatus=$status)"
            }
        }
    }
}
