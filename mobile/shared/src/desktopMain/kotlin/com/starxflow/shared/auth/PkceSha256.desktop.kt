package com.starxflow.shared.auth

import java.security.MessageDigest
import java.security.SecureRandom

private val secureRandom = SecureRandom()

internal actual fun platformSha256(input: ByteArray): ByteArray =
    MessageDigest.getInstance("SHA-256").digest(input)

internal actual fun platformSecureRandomBytes(size: Int): ByteArray {
    require(size >= 0) { "Random byte count must be non-negative." }
    return ByteArray(size).also { secureRandom.nextBytes(it) }
}
