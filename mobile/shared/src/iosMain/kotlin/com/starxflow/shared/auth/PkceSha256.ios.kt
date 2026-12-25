package com.starxflow.shared.auth

import kotlinx.cinterop.ExperimentalForeignApi
import kotlinx.cinterop.UByteVar
import kotlinx.cinterop.addressOf
import kotlinx.cinterop.reinterpret
import kotlinx.cinterop.usePinned
import platform.CoreCrypto.CC_SHA256
import platform.CoreCrypto.CC_SHA256_DIGEST_LENGTH

@OptIn(ExperimentalForeignApi::class)
internal actual fun platformSha256(input: ByteArray): ByteArray {
    val digest = ByteArray(CC_SHA256_DIGEST_LENGTH)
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
