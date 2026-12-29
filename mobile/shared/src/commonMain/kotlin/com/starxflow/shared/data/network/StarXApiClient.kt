package com.starxflow.shared.data.network

import com.starxflow.shared.auth.ActiveSession
import com.starxflow.shared.auth.MobileSessionStore
import com.starxflow.shared.auth.StoredSession
import com.starxflow.shared.core.Constants
import com.starxflow.shared.core.EnvironmentConfig
import com.starxflow.shared.core.OtpValidator
import com.starxflow.shared.core.StarXResult
import com.starxflow.shared.domain.model.User
import com.starxflow.shared.domain.model.WorkspaceCustomIndustry
import com.starxflow.shared.security.AppCheckTokenProvider
import com.starxflow.shared.security.NoOpAppCheckTokenProvider
import com.starxflow.shared.telemetry.NoOpStarXTelemetry
import com.starxflow.shared.telemetry.StarXTelemetry
import com.starxflow.shared.telemetry.traceSuspend
import io.ktor.client.HttpClient
import io.ktor.client.HttpClientConfig
import io.ktor.client.call.body
import io.ktor.client.engine.HttpClientEngine
import io.ktor.client.plugins.HttpSend
import io.ktor.client.plugins.HttpTimeout
import io.ktor.client.plugins.contentnegotiation.ContentNegotiation
import io.ktor.client.plugins.plugin
import io.ktor.client.plugins.timeout
import io.ktor.client.request.delete
import io.ktor.client.request.get
import io.ktor.client.request.header
import io.ktor.client.request.parameter
import io.ktor.client.request.patch
import io.ktor.client.request.post
import io.ktor.client.request.put
import io.ktor.client.request.setBody
import io.ktor.http.ContentType
import io.ktor.http.contentType
import io.ktor.http.isSuccess
import io.ktor.serialization.kotlinx.json.json
import kotlinx.coroutines.CancellationException
import kotlinx.datetime.Clock
import kotlinx.serialization.ExperimentalSerializationApi
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonPrimitive
import com.starxflow.shared.domain.model.GdprExportSummary
import com.starxflow.shared.domain.model.MetaCatalogItemSummary
import com.starxflow.shared.domain.model.MetaCatalogStatusSnapshot
import com.starxflow.shared.domain.model.SuggestReplyResult
import com.starxflow.shared.domain.model.WorkspaceOption
import com.starxflow.shared.domain.model.WorkspaceSettingsProfile

class StarXApiClient(
    private val sessions: MobileSessionStore,
    private val baseUrl: String = EnvironmentConfig.current.apiBaseUrl,
    private val supabaseUrl: String = EnvironmentConfig.current.supabaseUrl,
    private val supabaseAnonKey: String = EnvironmentConfig.current.supabaseAnonKey,
    engine: HttpClientEngine? = null,
    private val appCheckProvider: AppCheckTokenProvider = NoOpAppCheckTokenProvider,
    private val telemetry: StarXTelemetry = NoOpStarXTelemetry(),
    private val deviceIdProvider: () -> String? = { null }
) {
    @OptIn(ExperimentalSerializationApi::class)
    private val json = Json {
        ignoreUnknownKeys = true
        isLenient = true
        encodeDefaults = true
        explicitNulls = false
    }

    private val httpClient = (engine?.let { HttpClient(it) { configure() } } ?: HttpClient { configure() }).also { client ->
        // Attach X-Device-ID uniformly to every authenticated request so revocation checks never depend on per-method plumbing.
        client.plugin(HttpSend).intercept { request ->
            val deviceId = currentDeviceId()
            if (deviceId != null && request.headers.contains("Authorization") && !request.headers.contains("X-Device-ID")) {
                request.headers.append("X-Device-ID", deviceId)
            }
            execute(request)
        }
    }

    private fun HttpClientConfig<*>.configure() {
        install(ContentNegotiation) {
            json(json)
        }
        install(HttpTimeout) {
            requestTimeoutMillis = 8000
            connectTimeoutMillis = 6000
            socketTimeoutMillis = 6000
        }
    }

    val tokenProvider: StarXTokenProvider = StarXTokenProvider(
        sessions = sessions,
        deviceIdProvider = deviceIdProvider,
        renewer = { stored -> renewSession(stored) }
    )

    private fun currentDeviceId(): String? = tokenProvider.currentDeviceId()

    private suspend fun getAuthToken(): String? = tokenProvider.getAuthToken()

    suspend fun previewAgentReply(message: String): StarXResult<AgentPreviewResponse> {
        val prompt = message.trim()
        if (prompt.length !in 1..4000) return StarXResult.Error("Enter a prompt between 1 and 4,000 characters.")
        val scope = sessions.current()?.scope ?: return StarXResult.Error("Sign in to use AI Playground.", statusCode = 401)
        val token = getAuthToken()
        if (token == null || sessions.current()?.scope !== scope) {
            return StarXResult.Error("Your active workspace changed. Open AI Playground again.", statusCode = 401)
        }

        return try {
            val response = httpClient.post("$baseUrl/api/ai/sandbox") {
                contentType(ContentType.Application.Json)
                header("Authorization", "Bearer $token")
                header("x-organization-id", scope.organizationId)
                timeout {
                    requestTimeoutMillis = 35_000
                    socketTimeoutMillis = 35_000
                }
                setBody(AgentPreviewRequest(message = prompt))
            }
            if (sessions.current()?.scope !== scope) {
                return StarXResult.Error("Your active workspace changed.", statusCode = 401)
            }
            if (!response.status.isSuccess()) {
                val message = when (response.status.value) {
                    401, 403 -> "Your current session does not have access to AI Playground."
                    429 -> "AI Playground is rate limited. Try again later."
                    else -> "The preview could not be generated. Try again."
                }
                return StarXResult.Error(message, statusCode = response.status.value)
            }
            val preview: AgentPreviewResponse = response.body()
            if (preview.success && preview.simulationMode && preview.reply.isNotBlank()) {
                StarXResult.Success(preview)
            } else {
                StarXResult.Error("The server did not confirm a preview.")
            }
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (_: Exception) {
            StarXResult.Error("The preview could not be loaded. Check your connection and try again.")
        }
    }

    /* ─── 8-CHARACTER ALPHANUMERIC OTP AUTHENTICATION ─── */

    suspend fun sendOtp(
        email: String,
        purpose: String = "login",
        metadata: Map<String, String>? = null
    ): StarXResult<SendOtpResponse> {
        return try {
            val response = httpClient.post("$baseUrl/api/auth/otp/send") {
                contentType(ContentType.Application.Json)
                setBody(SendOtpRequest(email = email, purpose = purpose, metadata = metadata))
            }
            if (response.status.isSuccess()) {
                val body: SendOtpResponse = response.body()
                StarXResult.Success(body)
            } else {
                val errorBody: SendOtpResponse? = runCatching { response.body<SendOtpResponse>() }.getOrNull()
                val retryAfter = errorBody?.retryAfterSeconds ?: response.headers["Retry-After"]?.toIntOrNull()
                val fallback = if (response.status.value == 429 && retryAfter != null) {
                    "Please wait ${retryAfter}s before requesting another code."
                } else {
                    "Failed to send verification code"
                }
                StarXResult.Error(errorBody?.error ?: fallback, statusCode = response.status.value)
            }
        } catch (e: Exception) {
            StarXResult.Error(e.message ?: "Network failure. Please check your connection.", e)
        }
    }

    suspend fun verifyOtp(email: String, code: String): StarXResult<VerifyOtpResponse> {
        val normalized = OtpValidator.normalize(code)
        val invalidReason = OtpValidator.rejectionReason(normalized)
        if (invalidReason != null) {
            return StarXResult.Error(invalidReason, statusCode = 400)
        }
        return try {
            val response = httpClient.post("$baseUrl/api/auth/otp/verify") {
                contentType(ContentType.Application.Json)
                setBody(VerifyOtpRequest(email = email, code = normalized))
            }
            if (response.status.isSuccess()) {
                val body: VerifyOtpResponse = response.body()
                StarXResult.Success(body)
            } else {
                val errorBody: VerifyOtpResponse? = runCatching { response.body<VerifyOtpResponse>() }.getOrNull()
                StarXResult.Error(errorBody?.error ?: "Verification failed. Check the 8-character code.", statusCode = response.status.value)
            }
        } catch (e: Exception) {
            StarXResult.Error(e.message ?: "Network error during verification.", e)
        }
    }

    /* ─── PHASE 7 NATIVE CONTRACTS (v1.1) ─── */

    suspend fun getMobileContracts(): StarXResult<MobileContractsResponse> = try {
        val response = httpClient.get("$baseUrl/api/mobile/v1/contracts")
        if (response.status.isSuccess()) {
            StarXResult.Success(response.body<MobileContractsResponse>())
        } else {
            StarXResult.Error("Could not load API contract metadata.", statusCode = response.status.value)
        }
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        StarXResult.Error("Could not reach StarX Flow contracts.", e)
    }

    suspend fun listDeviceSessions(): StarXResult<List<NativeDeviceSessionDto>> {
        val auth = tokenProvider.acquireAuthContext() ?: return StarXResult.Error("Sign in required.", statusCode = 401)
        return try {
            val response = httpClient.get("$baseUrl/api/mobile/v1/devices") {
                header("Authorization", "Bearer ${auth.accessToken}")
                header("X-Organization-ID", auth.scope.organizationId)
                auth.deviceId?.let { header("X-Device-ID", it) }
            }
            if (!tokenProvider.isScopeActive(auth.scope)) return StarXResult.Error("Your active workspace changed.", statusCode = 401)
            if (response.status.isSuccess()) {
                StarXResult.Success(response.body<NativeDeviceListResponse>().devices)
            } else {
                StarXResult.Error("Could not load active devices.", statusCode = response.status.value)
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            StarXResult.Error("Network error while loading devices.", e)
        }
    }

    suspend fun registerDeviceSession(req: RegisterDeviceRequest): StarXResult<Unit> {
        val auth = tokenProvider.acquireAuthContext() ?: return StarXResult.Error("Sign in required.", statusCode = 401)
        return try {
            val response = httpClient.post("$baseUrl/api/mobile/v1/devices") {
                contentType(ContentType.Application.Json)
                header("Authorization", "Bearer ${auth.accessToken}")
                header("X-Organization-ID", auth.scope.organizationId)
                header("X-Device-ID", req.deviceId)
                setBody(req)
            }
            if (!tokenProvider.isScopeActive(auth.scope)) return StarXResult.Error("Your active workspace changed.", statusCode = 401)
            when {
                response.status.isSuccess() -> StarXResult.Success(Unit)
                response.status.value == 403 -> StarXResult.Error("This device was remotely revoked. Sign in again.", statusCode = 403)
                else -> StarXResult.Error("Could not register device session.", statusCode = response.status.value)
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            StarXResult.Error("Network error while registering device.", e)
        }
    }

    suspend fun revokeDeviceSession(
        deviceId: String? = null,
        allExceptDeviceId: String? = null,
        revokeAuthSession: Boolean = false
    ): StarXResult<RevokeDeviceResponse> {
        val auth = tokenProvider.acquireAuthContext() ?: return StarXResult.Error("Sign in required.", statusCode = 401)
        return try {
            val response = httpClient.delete("$baseUrl/api/mobile/v1/devices") {
                contentType(ContentType.Application.Json)
                header("Authorization", "Bearer ${auth.accessToken}")
                header("X-Organization-ID", auth.scope.organizationId)
                auth.deviceId?.let { header("X-Device-ID", it) }
                setBody(
                    RevokeDeviceRequest(
                        deviceId = deviceId,
                        allExceptDeviceId = allExceptDeviceId,
                        revokeAuthSession = revokeAuthSession
                    )
                )
            }
            if (!tokenProvider.isScopeActive(auth.scope)) return StarXResult.Error("Your active workspace changed.", statusCode = 401)
            if (response.status.isSuccess()) {
                StarXResult.Success(response.body<RevokeDeviceResponse>())
            } else {
                StarXResult.Error("Could not revoke device session.", statusCode = response.status.value)
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            StarXResult.Error("Network error revoking device.", e)
        }
    }

    suspend fun initPairing(req: PairingInitRequest): StarXResult<PairingInitResponse> = try {
        val response = httpClient.post("$baseUrl/api/mobile/v1/pairing") {
            contentType(ContentType.Application.Json)
            setBody(req)
        }
        if (response.status.isSuccess()) StarXResult.Success(response.body<PairingInitResponse>())
        else StarXResult.Error("Could not start pairing.", statusCode = response.status.value)
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        StarXResult.Error("Network error starting pairing.", e)
    }

    suspend fun previewPairing(userCode: String): StarXResult<PairingPreviewResponse> {
        val auth = tokenProvider.acquireAuthContext() ?: return StarXResult.Error("Sign in required.", statusCode = 401)
        val clean = OtpValidator.normalize(userCode)
        return try {
            val response = httpClient.post("$baseUrl/api/mobile/v1/pairing") {
                contentType(ContentType.Application.Json)
                header("Authorization", "Bearer ${auth.accessToken}")
                header("X-Organization-ID", auth.scope.organizationId)
                auth.deviceId?.let { header("X-Device-ID", it) }
                setBody(PairingPreviewRequest(userCode = clean))
            }
            if (!tokenProvider.isScopeActive(auth.scope)) return StarXResult.Error("Your active workspace changed.", statusCode = 401)
            if (response.status.isSuccess()) {
                StarXResult.Success(response.body<PairingPreviewResponse>())
            } else {
                val errBody = runCatching { response.body<PairingPreviewResponse>() }.getOrNull()
                StarXResult.Error(errBody?.error ?: "Pairing code not found or expired.", statusCode = response.status.value)
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            StarXResult.Error("Network error looking up pairing code.", e)
        }
    }

    suspend fun approvePairing(userCode: String): StarXResult<Unit> {
        val auth = tokenProvider.acquireAuthContext() ?: return StarXResult.Error("Sign in required.", statusCode = 401)
        val clean = OtpValidator.normalize(userCode)
        return try {
            val response = httpClient.post("$baseUrl/api/mobile/v1/pairing") {
                contentType(ContentType.Application.Json)
                header("Authorization", "Bearer ${auth.accessToken}")
                header("X-Organization-ID", auth.scope.organizationId)
                auth.deviceId?.let { header("X-Device-ID", it) }
                setBody(PairingApproveRequest(userCode = clean))
            }
            if (!tokenProvider.isScopeActive(auth.scope)) return StarXResult.Error("Your active workspace changed.", statusCode = 401)
            if (response.status.isSuccess()) StarXResult.Success(Unit)
            else StarXResult.Error("Pairing code invalid, expired, or already used.", statusCode = response.status.value)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            StarXResult.Error("Network error approving pairing.", e)
        }
    }

    suspend fun exchangePairing(deviceCode: String): StarXResult<PairingExchangeResponse> = try {
        val response = httpClient.post("$baseUrl/api/mobile/v1/pairing") {
            contentType(ContentType.Application.Json)
            setBody(PairingExchangeRequest(deviceCode = deviceCode))
        }
        if (response.status.isSuccess() || response.status.value == 202) {
            StarXResult.Success(response.body<PairingExchangeResponse>())
        } else {
            StarXResult.Error("Pairing expired or already exchanged.", statusCode = response.status.value)
        }
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        StarXResult.Error("Network error exchanging pairing code.", e)
    }

    suspend fun decideWatchApproval(req: WatchApprovalDecideRequest): StarXResult<WatchApprovalDecideResponse> {
        val auth = tokenProvider.acquireAuthContext() ?: return StarXResult.Error("Sign in required.", statusCode = 401)
        return try {
            val response = httpClient.post("$baseUrl/api/mobile/v1/watch/approvals") {
                contentType(ContentType.Application.Json)
                header("Authorization", "Bearer ${auth.accessToken}")
                header("X-Organization-ID", auth.scope.organizationId)
                header("X-Device-ID", req.deviceId)
                setBody(req)
            }
            if (!tokenProvider.isScopeActive(auth.scope)) return StarXResult.Error("Your active workspace changed.", statusCode = 401)
            val parsed: WatchApprovalDecideResponse? = runCatching { response.body<WatchApprovalDecideResponse>() }.getOrNull()
            when {
                response.status.isSuccess() && parsed != null -> StarXResult.Success(parsed)
                response.status.value == 403 -> StarXResult.Error(
                    "High-risk actions must be approved on your phone or desktop.",
                    statusCode = 403
                )
                else -> StarXResult.Error(parsed?.reason ?: "Approval could not be verified.", statusCode = response.status.value)
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            StarXResult.Error("Network error processing watch approval.", e)
        }
    }

    suspend fun exchangeTokenHashForSession(tokenHash: String): StarXResult<SupabaseTokenResponse> {
        val cleanSupa = supabaseUrl.trim().trimEnd('/')
        if (cleanSupa.isBlank() || supabaseAnonKey.isBlank()) {
            return StarXResult.Error(
                "App configuration is missing Supabase URL or anon key. Rebuild with starx.supabaseUrl and starx.supabaseAnonKey set.",
                statusCode = 500
            )
        }
        return try {
            val response = httpClient.post("$cleanSupa/auth/v1/verify") {
                contentType(ContentType.Application.Json)
                header("apikey", supabaseAnonKey)
                setBody(mapOf(
                    "token_hash" to tokenHash,
                    "type" to "magiclink"
                ))
            }
            if (response.status.isSuccess()) {
                val body: SupabaseTokenResponse = response.body()
                StarXResult.Success(body)
            } else {
                StarXResult.Error("Failed to synchronize Supabase session (${response.status.value})", statusCode = response.status.value)
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            StarXResult.Error(e.message ?: "Failed to establish secure session", e)
        }
    }

    suspend fun exchangePkceCodeForSession(
        code: String,
        codeVerifier: String
    ): StarXResult<SupabaseTokenResponse> {
        val cleanSupa = supabaseUrl.trim().trimEnd('/')
        if (cleanSupa.isBlank() || supabaseAnonKey.isBlank()) {
            return StarXResult.Error(
                "App configuration is missing Supabase URL or anon key. Rebuild with starx.supabaseUrl and starx.supabaseAnonKey set.",
                statusCode = 500
            )
        }
        if (code.isBlank() || codeVerifier.isBlank()) {
            return StarXResult.Error("Missing authorization code or PKCE verifier.", statusCode = 400)
        }
        return try {
            val response = httpClient.post("$cleanSupa/auth/v1/token?grant_type=pkce") {
                contentType(ContentType.Application.Json)
                header("apikey", supabaseAnonKey)
                setBody(mapOf(
                    "auth_code" to code,
                    "code_verifier" to codeVerifier
                ))
            }
            if (response.status.isSuccess()) {
                StarXResult.Success(response.body<SupabaseTokenResponse>())
            } else {
                StarXResult.Error(
                    "Failed to exchange browser sign-in code (${response.status.value}). Ensure your Supabase redirect URL allows this app callback.",
                    statusCode = response.status.value
                )
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            StarXResult.Error(e.message ?: "Network error exchanging browser sign-in code.", e)
        }
    }

    private suspend fun fetchSupabaseUser(accessToken: String): StarXResult<SupabaseAuthUserDto> {
        val cleanSupa = supabaseUrl.trim().trimEnd('/')
        return try {
            val response = httpClient.get("$cleanSupa/auth/v1/user") {
                header("apikey", supabaseAnonKey)
                header("Authorization", "Bearer $accessToken")
            }
            if (response.status.isSuccess()) {
                StarXResult.Success(response.body<SupabaseAuthUserDto>())
            } else {
                StarXResult.Error("Could not confirm authenticated account (${response.status.value}).", statusCode = response.status.value)
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            StarXResult.Error(e.message ?: "Network error confirming account.", e)
        }
    }

    /**
     * Exchanges a short-lived single-use first-party authorization code (`sxna_...`) + PKCE S256
     * verifier directly with `POST /api/auth/native/token`. Zero tokens appear in browser URLs
     * and zero privileged keys are embedded in native binaries.
     */
    suspend fun exchangeNativeAuthCode(
        code: String,
        codeVerifier: String,
        clientId: String,
        redirectUri: String
    ): StarXResult<NativeTokenExchangeResponse> {
        if (code.isBlank() || codeVerifier.isBlank()) {
            return StarXResult.Error("Missing authorization code or PKCE verifier.", statusCode = 400)
        }
        return try {
            val response = httpClient.post("$baseUrl/api/auth/native/token") {
                contentType(ContentType.Application.Json)
                setBody(
                    mapOf(
                        "grant_type" to "authorization_code",
                        "code" to code,
                        "client_id" to clientId,
                        "redirect_uri" to redirectUri,
                        "code_verifier" to codeVerifier
                    )
                )
            }
            val body = runCatching { response.body<NativeTokenExchangeResponse>() }.getOrNull()
            if (response.status.isSuccess() && body != null) {
                StarXResult.Success(body)
            } else if (response.status.value == 404) {
                StarXResult.Error(
                    "First-party browser sign-in (/api/auth/native/token) is not yet deployed on $baseUrl. Deploy the updated website auth routes or use the 8-character email code.",
                    statusCode = 404
                )
            } else {
                StarXResult.Error(
                    body?.errorDescription ?: body?.error ?: "Could not complete sign-in (${response.status.value}). Please retry.",
                    statusCode = response.status.value
                )
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            StarXResult.Error("Could not reach StarX Flow to finish sign-in. Check your connection and retry.", e)
        }
    }

    /**
     * Completes unified first-party browser authorization (both "Continue with StarX Flow" and
     * "Continue with Google") end-to-end: exchanges code+verifier, verifies active workspace
     * profile against `/api/settings/profile`, and stores the encrypted session under lock.
     */
    suspend fun completeFirstPartyBrowserSignIn(
        code: String,
        codeVerifier: String,
        clientId: String,
        redirectUri: String
    ): StarXResult<User> {
        val exchanged = when (val ex = exchangeNativeAuthCode(code, codeVerifier, clientId, redirectUri)) {
            is StarXResult.Success -> ex.data
            is StarXResult.Error -> return ex
            StarXResult.Loading -> return StarXResult.Loading
        }
        val uid = exchanged.user?.id?.takeIf { it.isNotBlank() }
            ?: return StarXResult.Error("Sign-in response did not include an account identifier.", statusCode = 401)
        val tokens = SupabaseTokenResponse(
            accessToken = exchanged.accessToken,
            refreshToken = exchanged.refreshToken,
            tokenType = exchanged.tokenType,
            expiresIn = exchanged.expiresIn
        )
        val verified = when (val v = verifySession(
            tokens = tokens,
            userId = uid,
            onboardingComplete = exchanged.user.onboardingComplete,
            targetOrganizationId = exchanged.organizationId ?: exchanged.user.organizationId
        )) {
            is StarXResult.Success -> v.data
            is StarXResult.Error -> return v
            StarXResult.Loading -> return StarXResult.Loading
        }
        sessions.serialized {
            sessions.activate(verified)
        }
        return StarXResult.Success(verified.user)
    }

    /**
     * Completes system-browser PKCE S256 sign-in end-to-end: exchanges the authorization `code`
     * + `codeVerifier` with Supabase GoTrue, resolves the user ID, verifies workspace membership
     * against `/api/settings/profile`, and activates the encrypted session under lock.
     */
    suspend fun completePkceSignIn(
        code: String,
        codeVerifier: String
    ): StarXResult<User> {
        val tokens = when (val ex = exchangePkceCodeForSession(code, codeVerifier)) {
            is StarXResult.Success -> ex.data
            is StarXResult.Error -> return ex
            StarXResult.Loading -> return StarXResult.Loading
        }
        val accessToken = tokens.accessToken?.takeIf { it.isNotBlank() }
            ?: return StarXResult.Error("Sign-in service returned no access token.", statusCode = 401)
        val userId = tokens.user?.id?.takeIf { it.isNotBlank() } ?: when (val u = fetchSupabaseUser(accessToken)) {
            is StarXResult.Success -> u.data.id?.takeIf { it.isNotBlank() }
                ?: return StarXResult.Error("Sign-in service returned no user identifier.", statusCode = 401)
            is StarXResult.Error -> return u
            StarXResult.Loading -> return StarXResult.Loading
        }
        val verified = when (val v = verifySession(tokens, userId, onboardingComplete = true)) {
            is StarXResult.Success -> v.data
            is StarXResult.Error -> return v
            StarXResult.Loading -> return StarXResult.Loading
        }
        sessions.serialized {
            sessions.activate(verified)
        }
        return StarXResult.Success(verified.user)
    }

    /**
     * Completes first-party OTP sign-in end-to-end: exchanges the magiclink `tokenHash`,
     * verifies workspace membership against `/api/settings/profile`, and activates the
     * encrypted session inside the serialized session store lock.
     */
    suspend fun completeOtpSignIn(
        tokenHash: String,
        userId: String,
        onboardingComplete: Boolean
    ): StarXResult<User> {
        val tokens = when (val ex = exchangeTokenHashForSession(tokenHash)) {
            is StarXResult.Success -> ex.data
            is StarXResult.Error -> return ex
            StarXResult.Loading -> return StarXResult.Loading
        }
        val verified = when (val v = verifySession(tokens, userId, onboardingComplete)) {
            is StarXResult.Success -> v.data
            is StarXResult.Error -> return v
            StarXResult.Loading -> return StarXResult.Loading
        }
        sessions.serialized {
            sessions.activate(verified)
        }
        return StarXResult.Success(verified.user)
    }

    /* â”€â”€â”€ UNIFIED INBOX (CONVERSATIONS & MESSAGES) â”€â”€â”€ */

    suspend fun getConversations(
        channel: String? = null,
        status: String? = null,
        search: String? = null
    ): StarXResult<List<ConversationDto>> {
        val token = getAuthToken() ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        val scope = sessions.current()?.scope ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        return telemetry.traceSuspend("inbox_load") {
            try {
                val response = httpClient.get("$baseUrl/api/conversations") {
                    header("Authorization", "Bearer $token")
                    header("x-organization-id", scope.organizationId)
                    channel?.let { parameter("channel", it) }
                    status?.let { parameter("status", it) }
                    search?.let { parameter("search", it) }
                }
                if (response.status.isSuccess()) {
                    val body: ConversationsResponse = response.body()
                    if (sessions.current()?.scope !== scope) StarXResult.Error("Your active session changed.", statusCode = 401)
                    else if (body.conversations.any { it.organizationId != null && it.organizationId != scope.organizationId })
                        StarXResult.Error("Inbox response did not match the selected workspace.", statusCode = 403)
                    else StarXResult.Success(body.conversations)
                } else {
                    if (response.status.value >= 500) telemetry.recordNonFatal("inbox_load", "Server ${response.status.value}")
                    StarXResult.Error("Failed to fetch conversations", statusCode = response.status.value)
                }
            } catch (e: Exception) {
                telemetry.recordNonFatal("inbox_load", e.message ?: "Network error", e)
                StarXResult.Error(e.message ?: "Network error fetching conversations", e)
            }
        }
    }

    suspend fun getMessages(conversationId: String, limit: Int = 50): StarXResult<List<MessageDto>> {
        val token = getAuthToken() ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        val scope = sessions.current()?.scope ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        return try {
            val response = httpClient.get("$baseUrl/api/conversations/$conversationId/messages?limit=$limit") {
                header("Authorization", "Bearer $token")
                header("x-organization-id", scope.organizationId)
            }
            if (response.status.isSuccess()) {
                val body: MessagesResponse = response.body()
                if (sessions.current()?.scope !== scope) StarXResult.Error("Your active session changed.", statusCode = 401)
                else if (body.messages.any { it.conversationId != conversationId })
                    StarXResult.Error("Transcript did not match the selected conversation.", statusCode = 403)
                else StarXResult.Success(body.messages)
            } else {
                StarXResult.Error("Failed to load message transcript", statusCode = response.status.value)
            }
        } catch (e: Exception) {
            StarXResult.Error(e.message ?: "Network error loading messages", e)
        }
    }

    suspend fun postMessage(
        conversationId: String,
        content: String,
        role: String = "human",
        isInternal: Boolean = false
    ): StarXResult<PostMessageResponse> {
        val token = getAuthToken() ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        val scope = sessions.current()?.scope ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        return try {
            val response = httpClient.post("$baseUrl/api/conversations/$conversationId/messages") {
                contentType(ContentType.Application.Json)
                header("Authorization", "Bearer $token")
                header("x-organization-id", scope.organizationId)
                setBody(PostMessageRequest(content = content, role = role, isInternal = isInternal))
            }
            if (response.status.isSuccess()) {
                val body: PostMessageResponse = response.body()
                if (sessions.current()?.scope !== scope) StarXResult.Error("Your active session changed.", statusCode = 401)
                else if (body.success) StarXResult.Success(body)
                else StarXResult.Error(body.error ?: "Message was not saved")
            } else {
                StarXResult.Error("Failed to dispatch message to customer", statusCode = response.status.value)
            }
        } catch (e: Exception) {
            StarXResult.Error(e.message ?: "Network error dispatching message", e)
        }
    }

    suspend fun updateConversation(
        conversationId: String,
        controlMode: String? = null,
        handoffReason: String? = null,
        status: String? = null
    ): StarXResult<Boolean> {
        val token = getAuthToken() ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        val scope = sessions.current()?.scope ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        return try {
            val response = httpClient.patch("$baseUrl/api/conversations/$conversationId") {
                contentType(ContentType.Application.Json)
                header("Authorization", "Bearer $token")
                header("x-organization-id", scope.organizationId)
                setBody(PatchConversationRequest(
                    status = status,
                    controlMode = controlMode,
                    handoffReason = handoffReason
                ))
            }
            if (response.status.isSuccess()) {
                val body: UpdateConversationResponse = response.body()
                if (sessions.current()?.scope !== scope) StarXResult.Error("Your active session changed.", statusCode = 401)
                else if (body.success) StarXResult.Success(true)
                else StarXResult.Error("Conversation control change was not confirmed")
            } else {
                StarXResult.Error("Failed to update conversation controls", statusCode = response.status.value)
            }
        } catch (e: Exception) {
            StarXResult.Error(e.message ?: "Network error updating conversation", e)
        }
    }

    /* â”€â”€â”€ ORDERS â”€â”€â”€ */

    suspend fun getOrders(): StarXResult<List<OrderDto>> {
        val token = getAuthToken() ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        val scope = sessions.current()?.scope ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        return try {
            val response = httpClient.get("$baseUrl/api/orders") {
                header("Authorization", "Bearer $token")
                header("x-organization-id", scope.organizationId)
            }
            if (response.status.isSuccess()) {
                val body: OrdersResponse = response.body()
                if (sessions.current()?.scope !== scope) StarXResult.Error("Your active session changed.", statusCode = 401)
                else StarXResult.Success(body.orders)
            } else {
                StarXResult.Error("Failed to load workspace orders", statusCode = response.status.value)
            }
        } catch (e: Exception) {
            StarXResult.Error(e.message ?: "Network error loading orders", e)
        }
    }

    suspend fun createOrder(request: CreateOrderRequest): StarXResult<OrderDto> {
        val token = getAuthToken() ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        val scope = sessions.current()?.scope ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        return try {
            val response = httpClient.post("$baseUrl/api/orders") {
                contentType(ContentType.Application.Json)
                header("Authorization", "Bearer $token")
                header("x-organization-id", scope.organizationId)
                setBody(request)
            }
            if (response.status.isSuccess()) {
                val body: CreateOrderResponse = response.body()
                val order = body.order
                if (sessions.current()?.scope !== scope) StarXResult.Error("Your active session changed.", statusCode = 401)
                else if (order != null) StarXResult.Success(order)
                else StarXResult.Error(body.error ?: "Order was not returned by server")
            } else {
                StarXResult.Error("Failed to create order (${response.status.value})", statusCode = response.status.value)
            }
        } catch (e: Exception) {
            StarXResult.Error(e.message ?: "Network error creating order", e)
        }
    }

    suspend fun patchOrderStatus(orderId: String, status: String): StarXResult<OrderDto> {
        val token = getAuthToken() ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        val scope = sessions.current()?.scope ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        return try {
            val response = httpClient.patch("$baseUrl/api/orders") {
                contentType(ContentType.Application.Json)
                header("Authorization", "Bearer $token")
                header("x-organization-id", scope.organizationId)
                setBody(PatchOrderRequest(orderId = orderId, status = status))
            }
            if (response.status.isSuccess()) {
                val body: PatchOrderResponse = response.body()
                val updated = body.order
                if (sessions.current()?.scope !== scope) StarXResult.Error("Your active session changed.", statusCode = 401)
                else if (updated != null) StarXResult.Success(updated)
                else StarXResult.Error(body.error ?: "Order status update was not confirmed")
            } else {
                StarXResult.Error("Failed to update order status", statusCode = response.status.value)
            }
        } catch (e: Exception) {
            StarXResult.Error(e.message ?: "Network error updating order", e)
        }
    }

    /* â”€â”€â”€ DIRECT SUPABASE POSTGREST READS / WRITES â”€â”€â”€ */

    suspend fun getLeads(): StarXResult<List<LeadDto>> {
        val token = getAuthToken() ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        val scope = sessions.current()?.scope ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        return telemetry.traceSuspend("crm_load") {
            try {
                val response = httpClient.get("$baseUrl/api/crm/leads") {
                    header("Authorization", "Bearer $token")
                    header("x-organization-id", scope.organizationId)
                }
                if (response.status.isSuccess()) {
                    val body: CrmLeadsResponse = response.body()
                    if (sessions.current()?.scope !== scope) StarXResult.Error("Your active session changed.", statusCode = 401)
                    else if (body.success) StarXResult.Success(body.leads)
                    else StarXResult.Error("CRM snapshot was not confirmed")
                } else {
                    if (response.status.value >= 500) telemetry.recordNonFatal("crm_load", "Server ${response.status.value}")
                    StarXResult.Error("Failed to load leads directory", statusCode = response.status.value)
                }
            } catch (e: Exception) {
                telemetry.recordNonFatal("crm_load", e.message ?: "Network error", e)
                StarXResult.Error(e.message ?: "Network error loading leads", e)
            }
        }
    }

    suspend fun getAppointments(): StarXResult<List<AppointmentDto>> {
        val token = getAuthToken() ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        val scope = sessions.current()?.scope ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        return telemetry.traceSuspend("appointment_load") {
            try {
                val response = httpClient.get("$baseUrl/api/appointments") {
                    header("Authorization", "Bearer $token")
                    header("x-organization-id", scope.organizationId)
                }
                if (response.status.isSuccess()) {
                    val appointments = response.body<AppointmentsResponse>().appointments
                    if (sessions.current()?.scope !== scope) StarXResult.Error("Your active session changed.", statusCode = 401)
                    else if (appointments.any { it.organizationId != null && it.organizationId != scope.organizationId })
                        StarXResult.Error("Calendar response did not match the selected workspace.", statusCode = 403)
                    else StarXResult.Success(appointments)
                } else {
                    if (response.status.value >= 500) telemetry.recordNonFatal("appointment_load", "Server ${response.status.value}")
                    StarXResult.Error("Failed to load appointments", statusCode = response.status.value)
                }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                telemetry.recordNonFatal("appointment_load", e.message ?: "Network error", e)
                StarXResult.Error(e.message ?: "Network error loading appointments", e)
            }
        }
    }

    suspend fun getAgents(): StarXResult<AgentsFleetResponse> {
        val token = getAuthToken() ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        val scope = sessions.current()?.scope ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        return try {
            val response = httpClient.get("$baseUrl/api/agents") {
                header("Authorization", "Bearer $token")
                header("x-organization-id", scope.organizationId)
            }
            if (response.status.isSuccess()) {
                val body: AgentsFleetResponse = response.body()
                if (sessions.current()?.scope !== scope) StarXResult.Error("Your active session changed.", statusCode = 401)
                else if (body.success) StarXResult.Success(body)
                else StarXResult.Error(body.error ?: "Failed to load AI agent fleet")
            } else {
                StarXResult.Error("Failed to load AI agents (${response.status.value})", statusCode = response.status.value)
            }
        } catch (e: Exception) {
            StarXResult.Error(e.message ?: "Network error loading agents", e)
        }
    }

    suspend fun executeAgent(
        agentId: String,
        message: String,
        idempotencyKey: String
    ): StarXResult<ExecuteAgentJobDto> {
        val token = getAuthToken() ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        val scope = sessions.current()?.scope ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        return try {
            val response = httpClient.post("$baseUrl/api/agents/$agentId/execute") {
                contentType(ContentType.Application.Json)
                header("Authorization", "Bearer $token")
                header("x-organization-id", scope.organizationId)
                setBody(ExecuteAgentRequest(message = message, idempotencyKey = idempotencyKey))
            }
            if (response.status.isSuccess()) {
                val body: ExecuteAgentResponse = response.body()
                val job = body.job
                if (sessions.current()?.scope !== scope) StarXResult.Error("Your active session changed.", statusCode = 401)
                else if (body.success && job != null) StarXResult.Success(job)
                else StarXResult.Error(body.error ?: "Agent execution was not scheduled")
            } else {
                val errBody = runCatching { response.body<ExecuteAgentResponse>() }.getOrNull()
                val msg = when (response.status.value) {
                    403 -> "Workspace admin or owner permission required to dispatch agent jobs."
                    409 -> errBody?.error ?: "Activate this agent before scheduling execution."
                    else -> errBody?.error ?: "Failed to queue agent execution (${response.status.value})"
                }
                StarXResult.Error(msg, statusCode = response.status.value)
            }
        } catch (e: Exception) {
            StarXResult.Error(e.message ?: "Network error dispatching agent execution", e)
        }
    }

    suspend fun getAgentJobs(): StarXResult<List<AgentJobItemDto>> {
        val token = getAuthToken() ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        val scope = sessions.current()?.scope ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        return try {
            val response = httpClient.get("$baseUrl/api/agents/jobs") {
                header("Authorization", "Bearer $token")
                header("x-organization-id", scope.organizationId)
            }
            if (response.status.isSuccess()) {
                val body: AgentJobsResponse = response.body()
                if (sessions.current()?.scope !== scope) StarXResult.Error("Your active session changed.", statusCode = 401)
                else StarXResult.Success(body.jobs)
            } else {
                StarXResult.Error("Failed to load Fleet jobs (${response.status.value})", statusCode = response.status.value)
            }
        } catch (e: Exception) {
            StarXResult.Error(e.message ?: "Network error loading Fleet jobs", e)
        }
    }

    suspend fun getWorkflows(): StarXResult<List<WorkflowDto>> {
        val token = getAuthToken() ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        return try {
            val response = httpClient.get("$supabaseUrl/rest/v1/workflows?select=*") {
                header("apikey", supabaseAnonKey)
                header("Authorization", "Bearer $token")
            }
            if (response.status.isSuccess()) {
                val list: List<WorkflowDto> = response.body()
                StarXResult.Success(list)
            } else {
                StarXResult.Error("Failed to load workflows", statusCode = response.status.value)
            }
        } catch (e: Exception) {
            StarXResult.Error(e.message ?: "Network error loading workflows", e)
        }
    }

    /* â”€â”€â”€ SESSION REFRESH & TOKEN LIFECYCLE â”€â”€â”€ */

    private suspend fun refreshToken(refreshToken: String, organizationId: String? = null): StarXResult<SupabaseTokenResponse> {
        val cleanSupa = supabaseUrl.trim().trimEnd('/')
        // Prefer server-side first-party refresh endpoint whenever Supabase config is omitted or first-party auth is active
        if (cleanSupa.isBlank() || supabaseAnonKey.isBlank()) {
            return try {
                val payload = buildMap {
                    put("refresh_token", refreshToken)
                    if (!organizationId.isNullOrBlank()) put("organization_id", organizationId)
                }
                val response = httpClient.post("$baseUrl/api/auth/native/refresh") {
                    contentType(ContentType.Application.Json)
                    currentDeviceId()?.let { header("X-Device-ID", it) }
                    setBody(payload)
                }
                if (response.status.isSuccess()) {
                    StarXResult.Success(response.body<SupabaseTokenResponse>())
                } else {
                    StarXResult.Error("Failed to refresh session token (${response.status.value})", statusCode = response.status.value)
                }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                StarXResult.Error(e.message ?: "Network error during token refresh", e)
            }
        }
        return try {
            val response = httpClient.post("$cleanSupa/auth/v1/token?grant_type=refresh_token") {
                contentType(ContentType.Application.Json)
                header("apikey", supabaseAnonKey)
                setBody(mapOf("refresh_token" to refreshToken))
            }
            if (response.status.isSuccess()) {
                StarXResult.Success(response.body<SupabaseTokenResponse>())
            } else {
                StarXResult.Error("Failed to refresh session token (${response.status.value})", statusCode = response.status.value)
            }
        } catch (e: Exception) {
            StarXResult.Error(e.message ?: "Network error during token refresh", e)
        }
    }

    internal suspend fun restoreVerifiedSession(stored: StoredSession): StarXResult<StoredSession> {
        val remaining = stored.expiresAt - Clock.System.now().epochSeconds
        if (remaining !in 31..86400) return renewSession(stored)

        val result = verifySession(
            tokens = SupabaseTokenResponse(stored.accessToken, stored.refreshToken, expiresIn = remaining),
            userId = stored.user.id,
            onboardingComplete = stored.user.onboardingComplete,
            targetOrganizationId = stored.user.organizationId
        )
        return when {
            result is StarXResult.Success -> StarXResult.Success(result.data.copy(expiresAt = stored.expiresAt))
            result is StarXResult.Error && (result.statusCode == 401 ||
                (result.statusCode == 403 && stored.user.organizationId == stored.user.id)) -> renewSession(stored)
            else -> result
        }
    }

    internal suspend fun renewSession(stored: StoredSession): StarXResult<StoredSession> =
        when (val tokens = refreshToken(stored.refreshToken, stored.user.organizationId)) {
            is StarXResult.Success -> {
                val verified = verifySession(
                    tokens = tokens.data,
                    userId = stored.user.id,
                    onboardingComplete = stored.user.onboardingComplete,
                    targetOrganizationId = stored.user.organizationId
                )
                if (verified is StarXResult.Error && verified.statusCode == 403 &&
                    stored.user.organizationId == stored.user.id
                ) {
                    recoverProvisionedWorkspace(tokens.data, stored, verified)
                } else verified
            }
            is StarXResult.Error -> tokens
            StarXResult.Loading -> StarXResult.Loading
        }

    private suspend fun recoverProvisionedWorkspace(
        tokens: SupabaseTokenResponse,
        stored: StoredSession,
        previousError: StarXResult.Error
    ): StarXResult<StoredSession> {
        val accessToken = tokens.accessToken ?: return previousError
        return try {
            val response = httpClient.get("$baseUrl/api/team/workspaces") {
                header("Authorization", "Bearer $accessToken")
            }
            if (!response.status.isSuccess()) {
                return StarXResult.Error("Could not confirm your new workspace.", statusCode = response.status.value)
            }
            val membership = response.body<WorkspacesListResponse>()
            val workspace = membership.workspaces.singleOrNull()
            if (membership.userId != stored.user.id || workspace == null ||
                workspace.id.isBlank() || workspace.id == stored.user.id || workspace.role != "owner"
            ) return previousError

            verifySession(tokens, stored.user.id, stored.user.onboardingComplete, workspace.id)
        } catch (e: CancellationException) {
            throw e
        } catch (_: Exception) {
            StarXResult.Error("Could not confirm your new workspace. Please try again.")
        }
    }

    internal suspend fun verifySession(
        tokens: SupabaseTokenResponse,
        userId: String,
        onboardingComplete: Boolean,
        targetOrganizationId: String? = null
    ): StarXResult<StoredSession> {
        val accessToken = tokens.accessToken?.takeIf { it.isNotBlank() }
        val refreshToken = tokens.refreshToken?.takeIf { it.isNotBlank() }
        val lifetime = tokens.expiresIn?.takeIf { it in 1..86400 }
        if (accessToken == null || refreshToken == null || lifetime == null) {
            return StarXResult.Error("The verification service returned an incomplete session.", statusCode = 401)
        }
        val expiresAt = Clock.System.now().epochSeconds + lifetime

        return try {
            val response = httpClient.get("$baseUrl/api/settings/profile") {
                header("Authorization", "Bearer $accessToken")
                if (!targetOrganizationId.isNullOrBlank()) {
                    header("x-organization-id", targetOrganizationId)
                }
            }
            if (!response.status.isSuccess()) {
                return StarXResult.Error(
                    "Could not verify your workspace session (${response.status.value}).",
                    statusCode = response.status.value
                )
            }

            val body: WorkspaceProfileResponse = response.body()
            val profile = body.profile
            if (!body.success || profile == null || profile.userId != userId ||
                profile.email.isBlank() || profile.organizationId.isBlank() ||
                (targetOrganizationId != null && profile.organizationId != targetOrganizationId) ||
                profile.role !in setOf("owner", "admin", "agent")
            ) {
                return StarXResult.Error("The workspace session could not be confirmed.", statusCode = 401)
            }
            val user = User(
                id = profile.userId,
                email = profile.email,
                name = profile.name.ifBlank { profile.email.substringBefore('@') },
                businessName = profile.businessName.ifBlank { "My Business" },
                businessType = profile.businessType,
                role = profile.role,
                onboardingComplete = onboardingComplete,
                organizationId = profile.organizationId
            )
            StarXResult.Success(StoredSession(accessToken, refreshToken, expiresAt, user))
        } catch (e: CancellationException) {
            throw e
        } catch (_: Exception) {
            StarXResult.Error("Could not verify your workspace session. Please try again.")
        }
    }

    internal suspend fun revokeSession(accessToken: String) {
        val cleanSupa = supabaseUrl.trim().trimEnd('/')
        if (cleanSupa.isBlank() || supabaseAnonKey.isBlank()) return
        try {
            httpClient.post("$cleanSupa/auth/v1/logout?scope=local") {
                header("apikey", supabaseAnonKey)
                header("Authorization", "Bearer $accessToken")
            }
        } catch (e: CancellationException) {
            throw e
        } catch (_: Exception) {
            // Local access has already been removed.
        }
    }

    /* â”€â”€â”€ AGGREGATED DASHBOARD & ANALYTICS â”€â”€â”€ */

    suspend fun getDashboardSummary(): StarXResult<DashboardSummaryDto> {
        val token = getAuthToken() ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        val scope = sessions.current()?.scope ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        val appCheckToken = runCatching { appCheckProvider.getToken() }.getOrNull()
        return telemetry.traceSuspend("dashboard_load") {
            try {
                val response = httpClient.get("$baseUrl/api/mobile/v1/dashboard/summary") {
                    header("Authorization", "Bearer $token")
                    header("x-organization-id", scope.organizationId)
                    currentDeviceId()?.let { header("X-Device-ID", it) }
                    appCheckToken?.let { header("X-Firebase-AppCheck", it) }
                }
                if (response.status.isSuccess()) {
                    val body: DashboardSummaryResponse = response.body()
                    if (sessions.current()?.scope !== scope) {
                        StarXResult.Error("Your active session changed.", statusCode = 401)
                    } else if (body.summary != null) {
                        StarXResult.Success(body.summary)
                    } else {
                        StarXResult.Error(body.error ?: "Empty dashboard summary payload")
                    }
                } else {
                    if (response.status.value >= 500) telemetry.recordNonFatal("dashboard_load", "Server ${response.status.value}")
                    StarXResult.Error("Failed to load dashboard summary", statusCode = response.status.value)
                }
            } catch (e: Exception) {
                telemetry.recordNonFatal("dashboard_load", e.message ?: "Network error", e)
                StarXResult.Error(e.message ?: "Network error loading dashboard summary", e)
            }
        }
    }

    /* â”€â”€â”€ SERVER MUTATIONS (AGENTS, WORKFLOWS, BOOKINGS, CRM, NOTIFICATIONS) â”€â”€â”€ */

    suspend fun updateAgent(agentId: String, isActive: Boolean): StarXResult<Boolean> {
        val token = getAuthToken() ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        val scope = sessions.current()?.scope ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        return try {
            val response = httpClient.patch("$baseUrl/api/agents/$agentId") {
                contentType(ContentType.Application.Json)
                header("Authorization", "Bearer $token")
                header("x-organization-id", scope.organizationId)
                setBody(UpdateAgentFleetRequest(isActive = isActive))
            }
            if (response.status.isSuccess()) {
                val body: UpdateAgentFleetResponse = response.body()
                if (sessions.current()?.scope !== scope) StarXResult.Error("Your active session changed.", statusCode = 401)
                else if (body.success && body.agent?.id == agentId && body.agent.isActive == isActive) StarXResult.Success(true)
                else StarXResult.Error(body.error ?: "Agent update did not change an accessible record.", statusCode = 404)
            } else {
                val msg = if (response.status.value == 403) "Workspace admin or owner permission required."
                else "Failed to update agent status on server (${response.status.value})"
                StarXResult.Error(msg, statusCode = response.status.value)
            }
        } catch (e: Exception) {
            StarXResult.Error(e.message ?: "Network error updating agent", e)
        }
    }

    suspend fun updateWorkflow(workflowId: String, isActive: Boolean): StarXResult<Boolean> {
        val token = getAuthToken() ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        val scope = sessions.current()?.scope ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        return try {
            val response = httpClient.patch("$supabaseUrl/rest/v1/workflows?id=eq.$workflowId&user_id=eq.${scope.userId}") {
                contentType(ContentType.Application.Json)
                header("apikey", supabaseAnonKey)
                header("Authorization", "Bearer $token")
                header("Prefer", "return=representation")
                setBody(UpdateActiveRequest(isActive = isActive))
            }
            if (response.status.isSuccess()) {
                val updated: List<WorkflowDto> = response.body()
                if (sessions.current()?.scope !== scope) StarXResult.Error("Your active session changed.", statusCode = 401)
                else if (updated.size == 1 && updated.single().id == workflowId && updated.single().isActive == isActive) StarXResult.Success(true)
                else StarXResult.Error("Workflow update did not change an accessible record.", statusCode = 404)
            } else {
                StarXResult.Error("Failed to update workflow status on server", statusCode = response.status.value)
            }
        } catch (e: Exception) {
            StarXResult.Error(e.message ?: "Network error updating workflow", e)
        }
    }

    suspend fun createAppointment(request: CreateAppointmentRequest): StarXResult<AppointmentDto> {
        val token = getAuthToken() ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        val scope = sessions.current()?.scope ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        return try {
            val response = httpClient.post("$baseUrl/api/appointments") {
                contentType(ContentType.Application.Json)
                header("Authorization", "Bearer $token")
                header("x-organization-id", scope.organizationId)
                setBody(request)
            }
            if (response.status.isSuccess()) {
                val appointment = response.body<AppointmentResponse>().appointment
                if (sessions.current()?.scope !== scope) StarXResult.Error("Your active session changed.", statusCode = 401)
                else if (appointment.organizationId != scope.organizationId)
                    StarXResult.Error("The appointment was saved outside the selected workspace.", statusCode = 403)
                else {
                    telemetry.logEvent("appointment_created")
                    StarXResult.Success(appointment)
                }
            } else {
                val message = if (response.status.value == 409) "An appointment already occupies this time."
                else "Could not save the appointment. Please try again."
                StarXResult.Error(message, statusCode = response.status.value)
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            StarXResult.Error(e.message ?: "Network error creating appointment", e)
        }
    }

    suspend fun updateLeadStatus(leadId: String, status: String): StarXResult<Boolean> {
        val token = getAuthToken() ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        val scope = sessions.current()?.scope ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        return try {
            val response = httpClient.patch("$baseUrl/api/crm/leads/$leadId") {
                contentType(ContentType.Application.Json)
                header("Authorization", "Bearer $token")
                header("x-organization-id", scope.organizationId)
                setBody(UpdateLeadStatusRequest(status = status))
            }
            if (response.status.isSuccess()) {
                val body: CrmLeadResponse = response.body()
                if (sessions.current()?.scope !== scope) StarXResult.Error("Your active session changed.", statusCode = 401)
                else if (body.success && body.lead?.id == leadId && body.lead.status == status) StarXResult.Success(true)
                else StarXResult.Error("Lead status update was not confirmed")
            } else {
                StarXResult.Error("Failed to update lead status on server", statusCode = response.status.value)
            }
        } catch (e: Exception) {
            StarXResult.Error(e.message ?: "Network error updating lead status", e)
        }
    }

    suspend fun registerPushToken(
        token: String,
        platform: String,
        deviceLabel: String? = null
    ): StarXResult<NotificationPreferencesDto?> {
        val authToken = getAuthToken() ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        val scope = sessions.current()?.scope
        val appCheckToken = runCatching { appCheckProvider.getToken() }.getOrNull()
        return telemetry.traceSuspend("api_latency", mapOf("endpoint" to "notifications_register")) {
            try {
                val response = httpClient.post("$baseUrl/api/mobile/v1/notifications/register") {
                    contentType(ContentType.Application.Json)
                    header("Authorization", "Bearer $authToken")
                    scope?.let { header("x-organization-id", it.organizationId) }
                    appCheckToken?.let { header("X-Firebase-AppCheck", it) }
                    setBody(RegisterPushTokenRequest(token = token, platform = platform, deviceLabel = deviceLabel))
                }
                if (response.status.isSuccess()) {
                    val body: RegisterPushTokenResponse = response.body()
                    if (body.success) StarXResult.Success(body.preferences)
                    else StarXResult.Error(body.error ?: "Push registration failed")
                } else {
                    if (response.status.value >= 500) {
                        telemetry.recordNonFatal("push_register", "Server ${response.status.value}")
                    }
                    StarXResult.Error("Failed to register push token", statusCode = response.status.value)
                }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                telemetry.recordNonFatal("push_register", e.message ?: "Network failure", e)
                StarXResult.Error(e.message ?: "Network error registering push token", e)
            }
        }
    }

    suspend fun unregisterPushToken(
        token: String? = null,
        platform: String? = null,
        allForUser: Boolean = false
    ): StarXResult<Boolean> {
        val authToken = getAuthToken() ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        val appCheckToken = runCatching { appCheckProvider.getToken() }.getOrNull()
        return try {
            val response = httpClient.delete("$baseUrl/api/mobile/v1/notifications/register") {
                contentType(ContentType.Application.Json)
                header("Authorization", "Bearer $authToken")
                appCheckToken?.let { header("X-Firebase-AppCheck", it) }
                setBody(RevokePushTokenRequest(platform = platform, token = token, allForUser = allForUser))
            }
            if (response.status.isSuccess()) {
                val body: RevokePushTokenResponse = response.body()
                StarXResult.Success(body.success)
            } else {
                StarXResult.Error("Failed to revoke push token", statusCode = response.status.value)
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            StarXResult.Error(e.message ?: "Network error revoking push token", e)
        }
    }

    suspend fun getNotificationPreferences(): StarXResult<NotificationPreferencesDto> {
        val authToken = getAuthToken() ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        val scope = sessions.current()?.scope ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        val appCheckToken = runCatching { appCheckProvider.getToken() }.getOrNull()
        return try {
            val response = httpClient.get("$baseUrl/api/mobile/v1/notifications/preferences") {
                header("Authorization", "Bearer $authToken")
                header("x-organization-id", scope.organizationId)
                appCheckToken?.let { header("X-Firebase-AppCheck", it) }
            }
            if (response.status.isSuccess()) {
                val body: NotificationPreferencesResponse = response.body()
                StarXResult.Success(body.preferences)
            } else {
                StarXResult.Error("Failed to load notification preferences", statusCode = response.status.value)
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            StarXResult.Error(e.message ?: "Network error loading notification preferences", e)
        }
    }

    suspend fun updateNotificationPreferences(
        request: UpdateNotificationPreferencesRequest
    ): StarXResult<NotificationPreferencesDto> {
        val authToken = getAuthToken() ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        val scope = sessions.current()?.scope ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        val appCheckToken = runCatching { appCheckProvider.getToken() }.getOrNull()
        return try {
            val response = httpClient.patch("$baseUrl/api/mobile/v1/notifications/preferences") {
                contentType(ContentType.Application.Json)
                header("Authorization", "Bearer $authToken")
                header("x-organization-id", scope.organizationId)
                appCheckToken?.let { header("X-Firebase-AppCheck", it) }
                setBody(request)
            }
            if (response.status.isSuccess()) {
                val body: NotificationPreferencesResponse = response.body()
                StarXResult.Success(body.preferences)
            } else {
                StarXResult.Error("Failed to update notification preferences", statusCode = response.status.value)
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            StarXResult.Error(e.message ?: "Network error updating notification preferences", e)
        }
    }

    suspend fun getNotificationFeed(): StarXResult<MobileNotificationFeedResponse> {
        val authToken = getAuthToken() ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        val scope = sessions.current()?.scope ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        val appCheckToken = runCatching { appCheckProvider.getToken() }.getOrNull()
        return telemetry.traceSuspend("api_latency", mapOf("endpoint" to "notifications_feed")) {
            try {
                val response = httpClient.get("$baseUrl/api/mobile/v1/notifications/feed") {
                    header("Authorization", "Bearer $authToken")
                    header("x-organization-id", scope.organizationId)
                    appCheckToken?.let { header("X-Firebase-AppCheck", it) }
                }
                if (response.status.isSuccess()) {
                    val body: MobileNotificationFeedResponse = response.body()
                    StarXResult.Success(body)
                } else {
                    StarXResult.Error("Failed to load notification feed", statusCode = response.status.value)
                }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                StarXResult.Error(e.message ?: "Network error loading notification feed", e)
            }
        }
    }

    suspend fun markNotificationsRead(
        notificationId: String? = null,
        markAll: Boolean = false
    ): StarXResult<Int> {
        val authToken = getAuthToken() ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        val scope = sessions.current()?.scope ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        val appCheckToken = runCatching { appCheckProvider.getToken() }.getOrNull()
        return try {
            val response = httpClient.patch("$baseUrl/api/mobile/v1/notifications/feed") {
                contentType(ContentType.Application.Json)
                header("Authorization", "Bearer $authToken")
                header("x-organization-id", scope.organizationId)
                appCheckToken?.let { header("X-Firebase-AppCheck", it) }
                setBody(MarkNotificationReadRequest(notificationId = notificationId, markAll = markAll))
            }
            if (response.status.isSuccess()) {
                val body: MarkNotificationReadResponse = response.body()
                StarXResult.Success(body.updatedCount)
            } else {
                StarXResult.Error("Failed to mark notifications read", statusCode = response.status.value)
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            StarXResult.Error(e.message ?: "Network error updating notification feed", e)
        }
    }

    /* ─── WORKSPACES, SETTINGS, COPILOT SUGGEST, CRM CREATE, APPOINTMENTS PATCH, TASKS & PRIVACY ─── */

    suspend fun listWorkspaces(): StarXResult<List<WorkspaceOption>> {
        val token = getAuthToken() ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        val scope = sessions.current()?.scope ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        return try {
            val response = httpClient.get("$baseUrl/api/team/workspaces") {
                header("Authorization", "Bearer $token")
                header("x-organization-id", scope.organizationId)
            }
            if (response.status.isSuccess()) {
                val body: WorkspacesListResponse = response.body()
                StarXResult.Success(body.workspaces.map { WorkspaceOption(id = it.id, name = it.name, role = it.role) })
            } else {
                StarXResult.Error("Could not load workspaces", statusCode = response.status.value)
            }
        } catch (e: Exception) {
            StarXResult.Error(e.message ?: "Network error loading workspaces", e)
        }
    }

    suspend fun switchWorkspace(workspace: WorkspaceOption): StarXResult<User> {
        val token = getAuthToken() ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        return try {
            val response = httpClient.post("$baseUrl/api/team/workspaces") {
                contentType(ContentType.Application.Json)
                header("Authorization", "Bearer $token")
                setBody(SwitchWorkspaceRequest(organizationId = workspace.id))
            }
            if (!response.status.isSuccess()) {
                return StarXResult.Error("Could not switch to selected workspace", statusCode = response.status.value)
            }
            val body: SwitchWorkspaceResponse = response.body()
            if (!body.success || body.organizationId != workspace.id) {
                return StarXResult.Error(body.error ?: "Workspace selection was not confirmed")
            }
            val profileResponse = httpClient.get("$baseUrl/api/settings/profile") {
                header("Authorization", "Bearer $token")
                header("x-organization-id", workspace.id)
            }
            sessions.serialized {
                val active = sessions.current()
                    ?: return@serialized StarXResult.Error("Session ended during workspace switch", statusCode = 401)
                val nextUser = if (profileResponse.status.isSuccess()) {
                    val prof = runCatching { profileResponse.body<FullSettingsProfileResponse>().profile }.getOrNull()
                    active.credentials.user.copy(
                        organizationId = workspace.id,
                        businessName = prof?.businessName?.ifBlank { workspace.name } ?: workspace.name,
                        businessType = prof?.businessType ?: active.credentials.user.businessType,
                        role = prof?.role ?: workspace.role
                    )
                } else {
                    active.credentials.user.copy(
                        organizationId = workspace.id,
                        businessName = workspace.name,
                        role = workspace.role
                    )
                }
                val updated = active.credentials.copy(user = nextUser)
                sessions.activate(updated)
                StarXResult.Success(nextUser)
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            StarXResult.Error(e.message ?: "Network error switching workspace", e)
        }
    }

    suspend fun getFullSettingsProfile(): StarXResult<WorkspaceSettingsProfile> {
        val token = getAuthToken() ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        val scope = sessions.current()?.scope ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        return try {
            val response = httpClient.get("$baseUrl/api/settings/profile") {
                header("Authorization", "Bearer $token")
                header("x-organization-id", scope.organizationId)
            }
            if (response.status.isSuccess()) {
                val body: FullSettingsProfileResponse = response.body()
                val dto = body.profile ?: return StarXResult.Error("Missing workspace profile")
                if (sessions.current()?.scope !== scope || dto.organizationId != scope.organizationId) {
                    return StarXResult.Error("Settings response did not match the selected workspace.", statusCode = 403)
                }
                StarXResult.Success(
                    WorkspaceSettingsProfile(
                        userId = dto.userId,
                        organizationId = dto.organizationId,
                        role = dto.role,
                        email = dto.email,
                        name = dto.name,
                        businessName = dto.businessName,
                        businessType = dto.businessType,
                        industryId = dto.industryId,
                        autonomyMode = dto.autonomyMode,
                        leadEnrichment = dto.leadEnrichment,
                        selfTuning = dto.selfTuning,
                        googleReviewUrl = dto.googleReviewUrl.orEmpty(),
                        widgetGreeting = dto.widgetGreeting.orEmpty(),
                        plan = dto.plan
                    )
                )
            } else {
                StarXResult.Error("Could not load workspace settings", statusCode = response.status.value)
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            StarXResult.Error(e.message ?: "Network error loading settings", e)
        }
    }

    suspend fun updateSettingsProfile(request: UpdateSettingsProfileRequest): StarXResult<Boolean> {
        val token = getAuthToken() ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        val scope = sessions.current()?.scope ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        return try {
            val response = httpClient.put("$baseUrl/api/settings/profile") {
                contentType(ContentType.Application.Json)
                header("Authorization", "Bearer $token")
                header("x-organization-id", scope.organizationId)
                setBody(request)
            }
            if (response.status.isSuccess()) {
                sessions.serialized {
                    val active = sessions.current()
                    if (active != null && active.scope === scope) {
                        val updatedUser = active.credentials.user.copy(
                            name = request.name ?: active.credentials.user.name,
                            businessName = request.businessName ?: active.credentials.user.businessName,
                            businessType = request.businessType ?: active.credentials.user.businessType
                        )
                        sessions.activate(active.credentials.copy(user = updatedUser))
                    }
                }
                StarXResult.Success(true)
            } else {
                StarXResult.Error("Could not save workspace settings (${response.status.value})", statusCode = response.status.value)
            }
        } catch (e: Exception) {
            StarXResult.Error(e.message ?: "Network error saving settings", e)
        }
    }

    suspend fun getCustomIndustries(): StarXResult<List<WorkspaceCustomIndustry>> {
        val token = getAuthToken() ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        val scope = sessions.current()?.scope ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        return try {
            val response = httpClient.get("$baseUrl/api/industries/custom") {
                header("Authorization", "Bearer $token")
                header("x-organization-id", scope.organizationId)
            }
            if (response.status.isSuccess()) {
                val body: CustomIndustriesResponse = response.body()
                if (sessions.current()?.scope !== scope) {
                    return StarXResult.Error("Workspace switched during custom industry request.", statusCode = 403)
                }
                StarXResult.Success(
                    body.customIndustries.map {
                        WorkspaceCustomIndustry(
                            id = it.id,
                            organizationId = it.organizationId,
                            slug = it.slug,
                            name = it.name,
                            parentCategoryId = it.parentCategoryId,
                            description = it.description,
                            mainProductsServices = it.mainProductsServices,
                            typicalCustomerRequirements = it.typicalCustomerRequirements
                        )
                    }
                )
            } else {
                StarXResult.Error("Could not load custom business types (${response.status.value})", statusCode = response.status.value)
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            StarXResult.Error(e.message ?: "Network error loading custom business types", e)
        }
    }

    suspend fun createCustomIndustry(request: CreateCustomIndustryRequest): StarXResult<WorkspaceCustomIndustry> {
        val token = getAuthToken() ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        val scope = sessions.current()?.scope ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        return try {
            val response = httpClient.post("$baseUrl/api/industries/custom") {
                contentType(ContentType.Application.Json)
                header("Authorization", "Bearer $token")
                header("x-organization-id", scope.organizationId)
                setBody(request)
            }
            val body: CreateCustomIndustryResponse = response.body()
            if (response.status.isSuccess() && body.customIndustry != null) {
                val c = body.customIndustry
                StarXResult.Success(
                    WorkspaceCustomIndustry(
                        id = c.id,
                        organizationId = c.organizationId,
                        slug = c.slug,
                        name = c.name,
                        parentCategoryId = c.parentCategoryId,
                        description = c.description,
                        mainProductsServices = c.mainProductsServices,
                        typicalCustomerRequirements = c.typicalCustomerRequirements
                    )
                )
            } else {
                StarXResult.Error(body.error ?: "Could not save custom business type", statusCode = response.status.value)
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            StarXResult.Error(e.message ?: "Network error creating custom business type", e)
        }
    }

    suspend fun exportGdprData(): StarXResult<GdprExportSummary> {
        val token = getAuthToken() ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        val scope = sessions.current()?.scope ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        return try {
            val response = httpClient.get("$baseUrl/api/gdpr/export") {
                header("Authorization", "Bearer $token")
                header("x-organization-id", scope.organizationId)
            }
            if (response.status.isSuccess()) {
                val root = response.body<JsonObject>()
                fun arrCount(key: String) = root[key]?.jsonArray?.size ?: 0
                StarXResult.Success(
                    GdprExportSummary(
                        exportedAt = root["exported_at"]?.jsonPrimitive?.content ?: "",
                        email = root["email"]?.jsonPrimitive?.content,
                        leadsCount = arrCount("leads"),
                        conversationsCount = arrCount("conversations"),
                        appointmentsCount = arrCount("appointments"),
                        tasksCount = arrCount("tasks"),
                        ordersCount = arrCount("orders"),
                        workflowsCount = arrCount("workflows"),
                        legalNotice = root["legal_notice"]?.jsonPrimitive?.content
                    )
                )
            } else {
                val msg = if (response.status.value == 403) "Workspace administrator access required for GDPR export."
                else "Could not export workspace data (${response.status.value})"
                StarXResult.Error(msg, statusCode = response.status.value)
            }
        } catch (e: Exception) {
            StarXResult.Error(e.message ?: "Network error exporting privacy archive", e)
        }
    }

    suspend fun suggestReply(
        conversationId: String,
        hint: String? = null,
        role: String? = null
    ): StarXResult<SuggestReplyResult> {
        val token = getAuthToken() ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        val scope = sessions.current()?.scope ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        return try {
            val response = httpClient.post("$baseUrl/api/conversations/$conversationId/suggest") {
                contentType(ContentType.Application.Json)
                header("Authorization", "Bearer $token")
                header("x-organization-id", scope.organizationId)
                setBody(SuggestReplyRequest(hint = hint?.takeIf { it.isNotBlank() }, role = role))
            }
            if (response.status.isSuccess()) {
                val body: SuggestReplyResponse = response.body()
                val draft = body.draft?.takeIf { it.isNotBlank() }
                if (body.success && draft != null) {
                    StarXResult.Success(
                        SuggestReplyResult(
                            draft = draft,
                            provider = body.provider ?: "ai",
                            requiresHumanHandoff = body.requiresHumanHandoff
                        )
                    )
                } else {
                    StarXResult.Error(body.error ?: "No AI draft generated")
                }
            } else {
                StarXResult.Error("AI copilot unavailable (${response.status.value})", statusCode = response.status.value)
            }
        } catch (e: Exception) {
            StarXResult.Error(e.message ?: "Network error requesting AI suggestion", e)
        }
    }

    suspend fun createLead(request: CreateLeadRequest): StarXResult<LeadDto> {
        val token = getAuthToken() ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        val scope = sessions.current()?.scope ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        return try {
            val response = httpClient.post("$baseUrl/api/crm/leads") {
                contentType(ContentType.Application.Json)
                header("Authorization", "Bearer $token")
                header("x-organization-id", scope.organizationId)
                setBody(request)
            }
            if (response.status.isSuccess()) {
                val body: CrmLeadResponse = response.body()
                val lead = body.lead
                if (sessions.current()?.scope !== scope) StarXResult.Error("Your active session changed.", statusCode = 401)
                else if (body.success && lead != null) StarXResult.Success(lead)
                else StarXResult.Error("Lead creation was not confirmed")
            } else {
                StarXResult.Error("Failed to create customer lead (${response.status.value})", statusCode = response.status.value)
            }
        } catch (e: Exception) {
            StarXResult.Error(e.message ?: "Network error creating lead", e)
        }
    }

    suspend fun updateAppointmentStatus(appointmentId: String, status: String): StarXResult<AppointmentDto> {
        val token = getAuthToken() ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        val scope = sessions.current()?.scope ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        return try {
            val response = httpClient.patch("$baseUrl/api/appointments/$appointmentId") {
                contentType(ContentType.Application.Json)
                header("Authorization", "Bearer $token")
                header("x-organization-id", scope.organizationId)
                setBody(PatchAppointmentRequest(status = status))
            }
            if (response.status.isSuccess()) {
                val body: PatchAppointmentResponse = response.body()
                val updated = body.appointment
                if (sessions.current()?.scope !== scope) StarXResult.Error("Your active session changed.", statusCode = 401)
                else if (updated != null) StarXResult.Success(updated)
                else StarXResult.Error(body.error ?: "Appointment status update was not confirmed")
            } else {
                val msg = if (response.status.value == 409) "Appointment status transition not allowed or changed remotely."
                else "Failed to update appointment (${response.status.value})"
                StarXResult.Error(msg, statusCode = response.status.value)
            }
        } catch (e: Exception) {
            StarXResult.Error(e.message ?: "Network error updating appointment", e)
        }
    }

    suspend fun getTasks(): StarXResult<List<TaskDto>> {
        val token = getAuthToken() ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        val scope = sessions.current()?.scope ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        return try {
            val response = httpClient.get("$baseUrl/api/tasks") {
                header("Authorization", "Bearer $token")
                header("x-organization-id", scope.organizationId)
            }
            if (response.status.isSuccess()) {
                val body: TasksResponse = response.body()
                if (sessions.current()?.scope !== scope) StarXResult.Error("Your active session changed.", statusCode = 401)
                else StarXResult.Success(body.tasks)
            } else {
                StarXResult.Error("Failed to load tasks", statusCode = response.status.value)
            }
        } catch (e: Exception) {
            StarXResult.Error(e.message ?: "Network error loading tasks", e)
        }
    }

    suspend fun createTask(request: CreateTaskRequest): StarXResult<TaskDto> {
        val token = getAuthToken() ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        val scope = sessions.current()?.scope ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        return try {
            val response = httpClient.post("$baseUrl/api/tasks") {
                contentType(ContentType.Application.Json)
                header("Authorization", "Bearer $token")
                header("x-organization-id", scope.organizationId)
                setBody(request)
            }
            if (response.status.isSuccess()) {
                val body: TaskSingleResponse = response.body()
                val task = body.task
                if (sessions.current()?.scope !== scope) StarXResult.Error("Your active session changed.", statusCode = 401)
                else if (task != null) StarXResult.Success(task)
                else StarXResult.Error(body.error ?: "Task was not returned by server")
            } else {
                StarXResult.Error("Failed to create task (${response.status.value})", statusCode = response.status.value)
            }
        } catch (e: Exception) {
            StarXResult.Error(e.message ?: "Network error creating task", e)
        }
    }

    suspend fun updateTaskStatus(taskId: String, status: String): StarXResult<TaskDto> {
        val token = getAuthToken() ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        val scope = sessions.current()?.scope ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        return try {
            val response = httpClient.patch("$baseUrl/api/tasks/$taskId") {
                contentType(ContentType.Application.Json)
                header("Authorization", "Bearer $token")
                header("x-organization-id", scope.organizationId)
                setBody(PatchTaskRequest(status = status))
            }
            if (response.status.isSuccess()) {
                val body: TaskSingleResponse = response.body()
                val task = body.task
                if (sessions.current()?.scope !== scope) StarXResult.Error("Your active session changed.", statusCode = 401)
                else if (task != null) {
                    if (status == "completed") telemetry.logEvent("task_completed")
                    StarXResult.Success(task)
                } else {
                    StarXResult.Error(body.error ?: "Task status update was not confirmed")
                }
            } else {
                StarXResult.Error("Failed to update task (${response.status.value})", statusCode = response.status.value)
            }
        } catch (e: Exception) {
            StarXResult.Error(e.message ?: "Network error updating task", e)
        }
    }

    suspend fun deleteTask(taskId: String): StarXResult<Boolean> {
        val token = getAuthToken() ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        val scope = sessions.current()?.scope ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        return try {
            val response = httpClient.delete("$baseUrl/api/tasks/$taskId") {
                header("Authorization", "Bearer $token")
                header("x-organization-id", scope.organizationId)
            }
            if (response.status.isSuccess()) {
                StarXResult.Success(true)
            } else {
                StarXResult.Error("Failed to delete task (${response.status.value})", statusCode = response.status.value)
            }
        } catch (e: Exception) {
            StarXResult.Error(e.message ?: "Network error deleting task", e)
        }
    }

    suspend fun getMetaCatalogStatus(): StarXResult<MetaCatalogStatusSnapshot> {
        val token = getAuthToken() ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        val scope = sessions.current()?.scope ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        return try {
            val response = httpClient.get("$baseUrl/api/integrations/catalog") {
                header("Authorization", "Bearer $token")
                header("x-organization-id", scope.organizationId)
            }
            if (response.status.isSuccess()) {
                val body: MetaCatalogStatusResponse = response.body()
                if (sessions.current()?.scope !== scope) StarXResult.Error("Your active session changed.", statusCode = 401)
                else StarXResult.Success(
                    MetaCatalogStatusSnapshot(
                        connected = body.connected,
                        activeProductCount = body.activeProductCount,
                        catalogs = body.catalogs.map { c ->
                            MetaCatalogItemSummary(
                                id = c.id,
                                externalCatalogId = c.externalCatalogId,
                                name = c.name,
                                isSelected = c.isSelected,
                                syncStatus = c.syncStatus,
                                lastSyncedAt = c.lastSyncedAt,
                                lastSyncCount = c.lastSyncCount,
                                lastSyncError = c.lastSyncError
                            )
                        }
                    )
                )
            } else {
                StarXResult.Error("Could not load Meta catalog status", statusCode = response.status.value)
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            StarXResult.Error(e.message ?: "Network error loading Meta catalog", e)
        }
    }

    suspend fun syncMetaCatalog(): StarXResult<Int> {
        val token = getAuthToken() ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        val scope = sessions.current()?.scope ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        return try {
            val response = httpClient.post("$baseUrl/api/integrations/catalog/sync") {
                contentType(ContentType.Application.Json)
                header("Authorization", "Bearer $token")
                header("x-organization-id", scope.organizationId)
                setBody("{}")
            }
            if (response.status.isSuccess()) {
                val body: MetaCatalogSyncResponse = response.body()
                if (body.success) StarXResult.Success(body.importedProducts)
                else StarXResult.Error(body.errors.firstOrNull() ?: body.error ?: "Catalog sync failed")
            } else {
                StarXResult.Error("Catalog sync failed (${response.status.value})", statusCode = response.status.value)
            }
        } catch (e: Exception) {
            StarXResult.Error(e.message ?: "Network error syncing Meta catalog", e)
        }
    }

    suspend fun getEntitlementsOverview(): StarXResult<EntitlementsOverviewResponse> {
        val token = getAuthToken() ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        val scope = sessions.current()?.scope ?: return StarXResult.Error("Not authenticated", statusCode = 401)
        return try {
            val response = httpClient.get("$baseUrl/api/entitlements") {
                header("Authorization", "Bearer $token")
                header("x-organization-id", scope.organizationId)
            }
            if (response.status.isSuccess()) {
                val body: EntitlementsOverviewResponse = response.body()
                if (body.success) StarXResult.Success(body)
                else StarXResult.Error(body.error ?: "Entitlements load failed")
            } else {
                StarXResult.Error("Failed to load subscription (${response.status.value})", statusCode = response.status.value)
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            StarXResult.Error(e.message ?: "Network error loading subscription", e)
        }
    }

    suspend fun getLatestAppRelease(): StarXResult<AppReleaseManifestDto> {
        return try {
            val response = httpClient.get("$baseUrl/api/mobile/v1/releases/latest")
            if (response.status.isSuccess()) {
                val body: AppReleaseLatestResponse = response.body()
                val release = body.release
                if (body.success && release != null) StarXResult.Success(release)
                else StarXResult.Error("No approved release manifest returned")
            } else {
                StarXResult.Error("Failed to check for updates (${response.status.value})", statusCode = response.status.value)
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            StarXResult.Error(e.message ?: "Network error checking for updates", e)
        }
    }
}
