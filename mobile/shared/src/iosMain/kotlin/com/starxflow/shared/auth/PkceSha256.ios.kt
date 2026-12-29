package com.starxflow.shared.auth

import kotlinx.cinterop.ExperimentalForeignApi
import kotlinx.cinterop.UByteVar
import kotlinx.cinterop.addressOf
import kotlinx.cinterop.reinterpret
import kotlinx.cinterop.usePinned
import platform.CoreCrypto.CC_SHA256
import platform.CoreCrypto.CC_SHA256_DIGEST_LENGTH
import platform.Security.SecRandomCopyBytes
import platform.Security.errSecSuccess
import platform.Security.kSecRandomDefault

@OptIn(ExperimentalForeignApi::class)
internal actual fun platformSha256(input: ByteArray): ByteArray {
    val digest = ByteArray(CC_SHA256_DIGEST_LENGTH)
    if (input.isEmpty()) {
        digest.usePinned { outPin ->
            CC_SHA256(null, 0u, outPin.addressOf(0).reinterpret<UByteVar>())
        }
        return digest
    }
    input.usePinned { inPin ->
        digest.usePinned { outPin ->
            CC_SHA256(
                inPin.addressOf(0),
                input.size.toUInt(),
                outPin.addressOf(0).reinterpret<UByteVar>()
            )
        }
    }
    return digest
}

@OptIn(ExperimentalForeignApi::class)
internal actual fun platformSecureRandomBytes(size: Int): ByteArray {
    require(size >= 0) { "Random byte count must be non-negative." }
    if (size == 0) return ByteArray(0)
    val bytes = ByteArray(size)
    val status = bytes.usePinned { pin ->
        SecRandomCopyBytes(kSecRandomDefault, size.toULong(), pin.addressOf(0))
    }
    check(status == errSecSuccess) { "SecRandomCopyBytes failed with OSStatus=$status" }
    return bytes
}
