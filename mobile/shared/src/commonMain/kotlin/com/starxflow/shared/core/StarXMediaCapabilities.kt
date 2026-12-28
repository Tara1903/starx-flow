package com.starxflow.shared.core

/**
 * Honest platform capability contract for voice, transcription, and attachment ingestion.
 *
 * - Speech-to-text (STT): uses native OS APIs only where microphone permission & OS engine exist
 *   (Android SpeechRecognizer / Apple SFSpeechRecognizer / disabled on headless & TV).
 * - Text-to-speech (TTS): native OS synthesizer status surfaced honestly (no paid cloud TTS API).
 * - File / image uploads: strictly fail-closed (`attachmentsEnabled = false`) until a server-side
 *   ClamAV / cloud AV scanner is configured (`ATTACHMENT_AV_SCANNER_URL`).
 */
data class StarXMediaCapabilityStatus(
    val speechInputAvailable: Boolean,
    val speechInputLabel: String,
    val speechOutputAvailable: Boolean,
    val speechOutputLabel: String,
    val attachmentsEnabled: Boolean = false,
    val attachmentsLabel: String = "Attachments — Quarantined / scanner not configured (fail-closed)"
)

object StarXMediaCapabilities {
    fun forPlatform(platformKey: String): StarXMediaCapabilityStatus = when (platformKey.lowercase()) {
        "android_phone", "android_tablet", "android_foldable", "chromeos" -> StarXMediaCapabilityStatus(
            speechInputAvailable = false, // Requires runtime RECORD_AUDIO consent + SpeechRecognizer availability check
            speechInputLabel = "Voice STT — OS SpeechRecognizer (mic permission required)",
            speechOutputAvailable = false, // Optional local Android TTS; backend cloud TTS not enabled
            speechOutputLabel = "Voice TTS — Cloud TTS not enabled (local OS optional)"
        )
        "ios_phone", "ios_tablet" -> StarXMediaCapabilityStatus(
            speechInputAvailable = false,
            speechInputLabel = "Voice STT — Source-ready (SFSpeechRecognizer, no macOS host)",
            speechOutputAvailable = false,
            speechOutputLabel = "Voice TTS — Source-ready (AVSpeechSynthesizer, no macOS host)"
        )
        "windows", "linux", "macos" -> StarXMediaCapabilityStatus(
            speechInputAvailable = false,
            speechInputLabel = "Voice STT — Not enabled on desktop JVM (requires native OS bridge)",
            speechOutputAvailable = false,
            speechOutputLabel = "Voice TTS — Not enabled (no backend TTS engine)"
        )
        else -> StarXMediaCapabilityStatus(
            speechInputAvailable = false,
            speechInputLabel = "Voice STT — Not enabled on companion/TV target",
            speechOutputAvailable = false,
            speechOutputLabel = "Voice TTS — Not enabled"
        )
    }

    /** Client-side pre-flight allowlist matching `src/lib/security/attachmentQuarantine.ts`. */
    val allowedMimeTypes: Set<String> = setOf(
        "image/png",
        "image/jpeg",
        "application/pdf",
        "audio/wav",
        "audio/ogg",
        "text/plain"
    )
    const val MAX_ATTACHMENT_BYTES: Long = 5L * 1024L * 1024L

    fun validateAttachmentPreflight(mimeType: String, sizeBytes: Long): Pair<Boolean, String> {
        val clean = mimeType.trim().lowercase()
        if (clean !in allowedMimeTypes) return false to "MIME type '$clean' is not allowlisted."
        if (sizeBytes <= 0L) return false to "Empty attachment rejected."
        if (sizeBytes > MAX_ATTACHMENT_BYTES) return false to "Attachment exceeds 5 MiB limit."
        return false to "Uploads remain fail-closed until server AV scanner is configured."
    }
}
