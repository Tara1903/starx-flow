package com.starxflow.shared.data.network

import kotlinx.serialization.ExperimentalSerializationApi
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonNames
import com.starxflow.shared.domain.model.OrderItem

@Serializable
internal data class AgentPreviewRequest(
    val message: String,
    val channel: String = "Sandbox",
    val enableTools: Boolean = false
)

@Serializable
data class AgentPreviewResponse(
    val success: Boolean,
    val simulationMode: Boolean,
    val reply: String,
    val providerMode: String? = null,
    val provider: String? = null,
    val requiresHumanHandoff: Boolean = false,
    val handoffReason: String? = null
)
@Serializable
data class SendOtpRequest(
    val email: String,
    val purpose: String = "login",
    val metadata: Map<String, String>? = null
)

@Serializable
data class SendOtpResponse(
    val success: Boolean,
    val message: String? = null,
    val expiresAt: String? = null,
    val code: String? = null,
    val retryAfterSeconds: Int? = null,
    val error: String? = null
)

@Serializable
data class VerifyOtpRequest(
    val email: String,
    val code: String
)

@Serializable
data class VerifyOtpUserDto(
    val id: String,
    val email: String,
    val name: String,
    val businessName: String,
    val businessType: String = "General",
    val role: String = "owner",
    val onboardingComplete: Boolean = true
)

@Serializable
data class VerifyOtpResponse(
    val success: Boolean,
    val user: VerifyOtpUserDto? = null,
    val tokenHash: String? = null,
    val emailOtp: String? = null,
    val isNewUser: Boolean = false,
    val error: String? = null
)

@Serializable
data class SupabaseAuthUserDto(
    val id: String? = null,
    val email: String? = null
)

@Serializable
data class SupabaseTokenResponse(
    @SerialName("access_token") val accessToken: String? = null,
    @SerialName("refresh_token") val refreshToken: String? = null,
    @SerialName("token_type") val tokenType: String? = null,
    @SerialName("expires_in") val expiresIn: Long? = null,
    @SerialName("user") val user: SupabaseAuthUserDto? = null
)

@Serializable
data class NativeTokenUserDto(
    val id: String,
    val email: String,
    val name: String = "",
    val businessName: String = "Personal Workspace",
    val businessType: String = "General",
    val role: String = "owner",
    val onboardingComplete: Boolean = true,
    val organizationId: String
)

@Serializable
data class NativeTokenExchangeResponse(
    @SerialName("access_token") val accessToken: String? = null,
    @SerialName("refresh_token") val refreshToken: String? = null,
    @SerialName("token_type") val tokenType: String? = null,
    @SerialName("expires_in") val expiresIn: Long? = null,
    val user: NativeTokenUserDto? = null,
    @SerialName("organization_id") val organizationId: String? = null,
    @SerialName("provider_used") val providerUsed: String? = null,
    @SerialName("device_registered") val deviceRegistered: Boolean = false,
    @SerialName("session_bound") val sessionBound: Boolean = false,
    val error: String? = null,
    @SerialName("error_description") val errorDescription: String? = null
)

@Serializable
internal data class WorkspaceProfileResponse(
    val success: Boolean,
    val profile: WorkspaceProfileDto? = null
)

@Serializable
internal data class WorkspaceProfileDto(
    val userId: String,
    val organizationId: String,
    val role: String,
    val email: String,
    val name: String,
    val businessName: String,
    val businessType: String
)

@Serializable
data class PostMessageRequest(
    val content: String,
    val role: String = "human",
    val isInternal: Boolean = false,
    val agentName: String? = null
)

@Serializable
data class PostMessageResponse(
    val success: Boolean,
    val deduplicated: Boolean? = false,
    val isInternal: Boolean? = null,
    val deliveredToCustomer: Boolean? = null,
    val error: String? = null
)

@Serializable
data class UpdateConversationResponse(val success: Boolean)

@Serializable
data class PatchConversationRequest(
    val status: String? = null,
    @SerialName("control_mode") val controlMode: String? = null,
    @SerialName("handoff_reason") val handoffReason: String? = null,
    @SerialName("assigned_to") val assignedTo: String? = null
)

@Serializable
data class ConversationsResponse(
    val conversations: List<ConversationDto> = emptyList(),
    val total: Int = 0
)

@Serializable
data class ConversationDto(
    val id: String,
    @SerialName("user_id") val userId: String,
    @SerialName("organization_id") val organizationId: String? = null,
    @SerialName("lead_id") val leadId: String? = null,
    @SerialName("customer_name") val customerName: String,
    @SerialName("customer_phone") val customerPhone: String? = null,
    @SerialName("customer_email") val customerEmail: String? = null,
    val channel: String,
    val status: String = "active",
    @SerialName("control_mode") val controlMode: String = "ai",
    @SerialName("handoff_reason") val handoffReason: String? = null,
    @SerialName("unread_count") val unreadCount: Int = 0,
    @SerialName("assigned_to") val assignedTo: String? = null,
    @SerialName("last_message") val lastMessage: String? = null,
    @SerialName("last_message_at") val lastMessageAt: String? = null
)

@Serializable
data class MessagesResponse(
    val messages: List<MessageDto> = emptyList()
)

@Serializable
data class MessageDto(
    val id: String,
    @SerialName("conversation_id") val conversationId: String,
    val direction: String,
    val role: String,
    val content: String,
    val status: String = "sent",
    @SerialName("is_internal") val isInternal: Boolean = false,
    @SerialName("created_at") val createdAt: String
)

@Serializable
data class OrdersResponse(
    val orders: List<OrderDto> = emptyList()
)

@Serializable
data class OrderDto(
    val id: String,
    @SerialName("user_id") val userId: String,
    @SerialName("organization_id") val organizationId: String? = null,
    @SerialName("order_number") val orderNumber: String,
    @SerialName("customer_name") val customerName: String,
    @SerialName("customer_phone") val customerPhone: String? = null,
    @SerialName("customer_email") val customerEmail: String? = null,
    val status: String = "pending",
    @SerialName("payment_status") val paymentStatus: String = "unpaid",
    @SerialName("total_amount") val totalAmount: Double = 0.0,
    val currency: String = "EUR",
    val items: List<OrderItem> = emptyList(),
    @SerialName("created_at") val createdAt: String? = null
)

@Serializable
data class CreateOrderRequest(
    val customerName: String,
    val customerPhone: String? = null,
    val customerEmail: String? = null,
    val items: List<OrderItem>
)

@Serializable
data class CreateOrderResponse(
    val order: OrderDto? = null,
    val deduplicated: Boolean = false,
    val error: String? = null
)

@Serializable
data class PatchOrderRequest(
    val orderId: String,
    val status: String
)

@Serializable
data class PatchOrderResponse(
    val order: OrderDto? = null,
    val error: String? = null
)

@Serializable
data class LeadDto(
    val id: String,
    @SerialName("user_id") val userId: String,
    @SerialName("organization_id") val organizationId: String? = null,
    val name: String,
    val phone: String? = null,
    val email: String? = null,
    val status: String = "new",
    val source: String = "manual",
    val score: Int = 50,
    val tags: List<String> = emptyList(),
    val notes: String? = null,
    @SerialName("last_contact_at") val lastContactAt: String? = null,
    @SerialName("created_at") val createdAt: String? = null
)

@Serializable
data class CrmLeadsResponse(
    val success: Boolean,
    val leads: List<LeadDto> = emptyList()
)

@Serializable
data class CrmLeadResponse(
    val success: Boolean,
    val lead: LeadDto? = null
)

@Serializable
data class AppointmentDto(
    val id: String,
    @SerialName("user_id") val userId: String,
    @SerialName("organization_id") val organizationId: String? = null,
    @SerialName("lead_id") val leadId: String? = null,
    @SerialName("customer_name") val customerName: String,
    @SerialName("customer_phone") val customerPhone: String? = null,
    @SerialName("customer_email") val customerEmail: String? = null,
    @SerialName("service_name") val serviceName: String,
    @SerialName("start_time") val startTime: String,
    @SerialName("end_time") val endTime: String,
    val timezone: String = "Europe/Berlin",
    val status: String = "scheduled",
    val notes: String? = null
)

@OptIn(ExperimentalSerializationApi::class)
@Serializable
data class AgentDto(
    val id: String,
    @JsonNames("user_id") val userId: String = "",
    @JsonNames("organization_id") val organizationId: String? = null,
    val name: String,
    val role: String,
    val description: String? = null,
    @JsonNames("is_active") val isActive: Boolean = true,
    @JsonNames("system_prompt") val systemPrompt: String? = null,
    val permissions: List<String> = emptyList(),
    val knowledgeCategories: List<String> = emptyList(),
    val allowedHandoffRoles: List<String> = emptyList(),
    val maxExecutionSteps: Int = 4,
    val requireHumanApproval: Boolean = false
)

@Serializable
data class FleetAnalyticsDto(
    val totalAgents: Int = 0,
    val activeAgents: Int = 0,
    val totalExecutions: Int = 0,
    val handoffCount: Int = 0,
    val failureCount: Int = 0,
    val avgLatencyMs: Int = 0
)

@Serializable
data class AgentsFleetResponse(
    val success: Boolean = false,
    val agents: List<AgentDto> = emptyList(),
    val analytics: FleetAnalyticsDto? = null,
    val error: String? = null
)

@Serializable
data class UpdateAgentFleetRequest(
    val isActive: Boolean
)

@Serializable
data class UpdateAgentFleetResponse(
    val success: Boolean = false,
    val agent: AgentDto? = null,
    val error: String? = null
)

@Serializable
data class ExecuteAgentRequest(
    val message: String,
    val idempotencyKey: String
)

@Serializable
data class ExecuteAgentJobDto(
    val id: String,
    val status: String = "pending",
    val scheduledFor: String? = null
)

@Serializable
data class ExecuteAgentResponse(
    val success: Boolean = false,
    val job: ExecuteAgentJobDto? = null,
    val duplicate: Boolean = false,
    val error: String? = null
)

@Serializable
data class AgentJobPayloadDto(
    val message: String = ""
)

@Serializable
data class AgentJobItemDto(
    val id: String,
    @SerialName("target_id") val targetId: String? = null,
    val status: String = "pending",
    @SerialName("scheduled_for") val scheduledFor: String? = null,
    val attempts: Int = 0,
    @SerialName("max_attempts") val maxAttempts: Int = 3,
    @SerialName("last_error") val lastError: String? = null,
    @SerialName("created_at") val createdAt: String? = null,
    val payload: AgentJobPayloadDto? = null
)

@Serializable
data class AgentJobsResponse(
    val jobs: List<AgentJobItemDto> = emptyList()
)

@Serializable
data class WorkflowDto(
    val id: String,
    @SerialName("user_id") val userId: String,
    val name: String,
    val description: String? = null,
    val trigger: String? = null,
    val action: String? = null,
    @SerialName("is_active") val isActive: Boolean = false,
    val channel: String = "WhatsApp",
    @SerialName("ai_tone") val aiTone: String = "Professional",
    @SerialName("executions_count") val executionsCount: Int = 0,
    @SerialName("success_rate") val successRate: Double = 100.0,
    @SerialName("saved_hours") val savedHours: Double = 0.0
)

@Serializable
data class TrendPointDto(
    val label: String,
    val value: Double
)

@Serializable
data class ChannelShareDto(
    val channel: String,
    val count: Int,
    val percentage: String
)

@Serializable
data class DashboardConversationDto(
    val id: String,
    val userId: String,
    val customerName: String,
    val channel: String,
    val status: String,
    val controlMode: String = "ai",
    val unreadCount: Int = 0,
    val lastMessage: String? = null,
    val lastMessageAt: String? = null
)

@Serializable
data class DashboardSummaryDto(
    val totalRevenue: Double = 0.0,
    val revenueCurrency: String? = null,
    val activeLeadsCount: Int = 0,
    val upcomingBookingsCount: Int = 0,
    val activeAgentsCount: Int = 0,
    val conversionRate: Double = 0.0,
    val revenueTrend: List<TrendPointDto> = emptyList(),
    val leadTrend: List<TrendPointDto> = emptyList(),
    val channelDistribution: List<ChannelShareDto> = emptyList(),
    val recentConversations: List<DashboardConversationDto> = emptyList()
)

@Serializable
data class DashboardSummaryResponse(
    val success: Boolean = true,
    val summary: DashboardSummaryDto? = null,
    val error: String? = null
)

@Serializable
data class AppointmentsResponse(val appointments: List<AppointmentDto>)

@Serializable
data class AppointmentResponse(val appointment: AppointmentDto)

@Serializable
data class CreateAppointmentRequest(
    @SerialName("customer_name") val customerName: String,
    @SerialName("service_name") val serviceName: String,
    @SerialName("start_time") val startTime: String,
    @SerialName("end_time") val endTime: String,
    val timezone: String = "Europe/Berlin",
    @SerialName("customer_phone") val customerPhone: String? = null,
    @SerialName("customer_email") val customerEmail: String? = null,
    val notes: String? = null,
    val status: String = "scheduled"
)

@Serializable
data class NotificationPreferencesDto(
    val enabled: Boolean = true,
    val previewMode: String = "privacy_safe",
    val notifyInbox: Boolean = true,
    val notifyHandoffs: Boolean = true,
    val notifyBookings: Boolean = true,
    val notifyLeads: Boolean = true,
    val notifyTasks: Boolean = true,
    val notifyOrders: Boolean = true,
    val notifyWorkflows: Boolean = true,
    val notifyAgents: Boolean = true,
    val notifySecurity: Boolean = true,
    val activeDevicesCount: Int = 0
)

@Serializable
data class UpdateNotificationPreferencesRequest(
    val enabled: Boolean? = null,
    val previewMode: String? = null,
    val notifyInbox: Boolean? = null,
    val notifyHandoffs: Boolean? = null,
    val notifyBookings: Boolean? = null,
    val notifyLeads: Boolean? = null,
    val notifyTasks: Boolean? = null,
    val notifyOrders: Boolean? = null,
    val notifyWorkflows: Boolean? = null,
    val notifyAgents: Boolean? = null,
    val notifySecurity: Boolean? = null
)

@Serializable
data class NotificationPreferencesResponse(
    val success: Boolean = true,
    val preferences: NotificationPreferencesDto = NotificationPreferencesDto()
)

@Serializable
data class MobileNotificationFeedItemDto(
    val id: String,
    val organizationId: String,
    val eventType: String,
    val category: String = "operations",
    val channel: String? = null,
    val title: String,
    val body: String,
    val deepLinkRoute: String,
    val entityId: String? = null,
    val redacted: Boolean = true,
    val readAt: String? = null,
    val createdAt: String
)

@Serializable
data class MobileNotificationFeedResponse(
    val success: Boolean = true,
    val items: List<MobileNotificationFeedItemDto> = emptyList(),
    val unreadCount: Int = 0
)

@Serializable
data class MarkNotificationReadRequest(
    val notificationId: String? = null,
    val markAll: Boolean = false
)

@Serializable
data class MarkNotificationReadResponse(
    val success: Boolean = true,
    val updatedCount: Int = 0
)

@Serializable
data class RegisterPushTokenRequest(
    val token: String,
    val platform: String,
    val deviceLabel: String? = null
)

@Serializable
data class RegisterPushTokenResponse(
    val success: Boolean,
    val message: String? = null,
    val error: String? = null,
    val preferences: NotificationPreferencesDto? = null
)

@Serializable
data class RevokePushTokenRequest(
    val platform: String? = null,
    val token: String? = null,
    val allForUser: Boolean = false
)

@Serializable
data class RevokePushTokenResponse(
    val success: Boolean,
    val revokedCount: Int = 0,
    val message: String? = null
)

@Serializable
data class UpdateActiveRequest(
    @SerialName("is_active") val isActive: Boolean
)

@Serializable
data class UpdateLeadStatusRequest(
    val status: String
)

@Serializable
data class CreateLeadRequest(
    val name: String,
    val phone: String? = null,
    val email: String? = null,
    val status: String = "new",
    val source: String = "manual",
    val notes: String? = null
)

@Serializable
data class PatchAppointmentRequest(
    val status: String
)

@Serializable
data class PatchAppointmentResponse(
    val appointment: AppointmentDto? = null,
    val unchanged: Boolean = false,
    val error: String? = null
)

@Serializable
data class SuggestReplyRequest(
    val hint: String? = null,
    val role: String? = null
)

@Serializable
data class SuggestReplyResponse(
    val success: Boolean = false,
    val draft: String? = null,
    val provider: String? = null,
    val requiresHumanHandoff: Boolean = false,
    val error: String? = null
)

@Serializable
data class TaskDto(
    val id: String,
    @SerialName("user_id") val userId: String,
    @SerialName("organization_id") val organizationId: String? = null,
    @SerialName("assignee_id") val assigneeId: String? = null,
    @SerialName("lead_id") val leadId: String? = null,
    @SerialName("deal_id") val dealId: String? = null,
    @SerialName("customer_name") val customerName: String? = null,
    val title: String,
    val description: String? = null,
    val status: String = "todo",
    val priority: String = "medium",
    @SerialName("due_date") val dueDate: String? = null,
    @SerialName("created_at") val createdAt: String? = null,
    @SerialName("updated_at") val updatedAt: String? = null
)

@Serializable
data class TasksResponse(
    val tasks: List<TaskDto> = emptyList(),
    val total: Int = 0
)

@Serializable
data class CreateTaskRequest(
    val title: String,
    val description: String? = null,
    val priority: String = "medium",
    val dueDate: String? = null
)

@Serializable
data class PatchTaskRequest(
    val status: String
)

@Serializable
data class TaskSingleResponse(
    val task: TaskDto? = null,
    val error: String? = null
)

@Serializable
data class SuccessFlagResponse(
    val success: Boolean = false,
    val error: String? = null
)

@Serializable
data class WorkspaceOptionDto(
    val id: String,
    val name: String,
    val role: String = "owner"
)

@Serializable
data class WorkspacesListResponse(
    val userId: String? = null,
    val organizationId: String? = null,
    val role: String? = null,
    val selectionRequired: Boolean = false,
    val workspaces: List<WorkspaceOptionDto> = emptyList()
)

@Serializable
data class SwitchWorkspaceRequest(
    val organizationId: String
)

@Serializable
data class SwitchWorkspaceResponse(
    val success: Boolean = false,
    val organizationId: String? = null,
    val error: String? = null
)

@Serializable
data class FullSettingsProfileDto(
    val userId: String,
    val organizationId: String,
    val role: String,
    val email: String,
    val name: String = "",
    val businessName: String = "",
    val businessType: String = "General Business",
    val industryId: String? = null,
    val autonomyMode: String = "human",
    val leadEnrichment: Boolean = true,
    val selfTuning: Boolean = true,
    val googleReviewUrl: String? = null,
    val widgetGreeting: String? = null,
    val plan: String? = null
)

@Serializable
data class FullSettingsProfileResponse(
    val success: Boolean = false,
    val profile: FullSettingsProfileDto? = null,
    val error: String? = null
)

@Serializable
data class UpdateSettingsProfileRequest(
    val name: String? = null,
    val businessName: String? = null,
    val businessType: String? = null,
    val industryId: String? = null,
    val customIndustryId: String? = null,
    val autonomyMode: String? = null,
    val leadEnrichment: Boolean? = null,
    val selfTuning: Boolean? = null,
    val googleReviewUrl: String? = null,
    val widgetGreeting: String? = null
)

@Serializable
data class WorkspaceCustomIndustryDto(
    val id: String,
    val organizationId: String,
    val slug: String,
    val name: String,
    val parentCategoryId: String = "other",
    val description: String = "",
    val mainProductsServices: String = "",
    val typicalCustomerRequirements: String = ""
)

@Serializable
data class CustomIndustriesResponse(
    val success: Boolean = false,
    val customIndustries: List<WorkspaceCustomIndustryDto> = emptyList(),
    val error: String? = null
)

@Serializable
data class CreateCustomIndustryRequest(
    val name: String,
    val parentCategoryId: String? = null,
    val description: String = "",
    val mainProductsServices: String = "",
    val typicalCustomerRequirements: String = "",
    val generateAiDraft: Boolean = false,
    val applyToWorkspace: Boolean = true
)

@Serializable
data class CreateCustomIndustryResponse(
    val success: Boolean = false,
    val customIndustry: WorkspaceCustomIndustryDto? = null,
    val error: String? = null
)

@Serializable
data class MetaCatalogSummaryDto(
    val id: String,
    val externalCatalogId: String,
    val name: String,
    val isSelected: Boolean = false,
    val syncStatus: String = "idle",
    val lastSyncedAt: String? = null,
    val lastSyncCount: Int = 0,
    val lastSyncError: String? = null
)

@Serializable
data class MetaCatalogStatusResponse(
    val success: Boolean = false,
    val connected: Boolean = false,
    val activeProductCount: Int = 0,
    val catalogs: List<MetaCatalogSummaryDto> = emptyList(),
    val error: String? = null
)

@Serializable
data class MetaCatalogSyncResponse(
    val success: Boolean = false,
    val syncedCatalogs: Int = 0,
    val importedProducts: Int = 0,
    val errors: List<String> = emptyList(),
    val error: String? = null
)

@Serializable
data class PlanLimitsDto(
    val workspaces: Int = 1,
    @SerialName("team_members") val teamMembers: Int = 2,
    val platforms: Int = 5,
    @SerialName("connected_accounts") val connectedAccounts: Int = 5,
    @SerialName("ai_agents") val aiAgents: Int = 1,
    @SerialName("crm_contacts") val crmContacts: Int = 100,
    @SerialName("orders_per_month") val ordersPerMonth: Int = 50,
    @SerialName("appointments_per_month") val appointmentsPerMonth: Int = 25,
    @SerialName("active_workflows") val activeWorkflows: Int = 3,
    @SerialName("automation_executions_per_month") val automationExecutionsPerMonth: Int = 100,
    @SerialName("ai_credits_per_month") val aiCreditsPerMonth: Int = 100,
    @SerialName("total_storage_mb") val totalStorageMb: Int = 100
)

@Serializable
data class FeatureFlagsDto(
    @SerialName("unified_cross_channel_inbox") val unifiedCrossChannelInbox: Boolean = false,
    @SerialName("cross_platform_automation") val crossPlatformAutomation: Boolean = false,
    @SerialName("digital_waivers") val digitalWaivers: Boolean = false,
    @SerialName("health_intake_forms") val healthIntakeForms: Boolean = false,
    @SerialName("multiple_workspaces") val multipleWorkspaces: Boolean = false,
    @SerialName("advanced_analytics") val advancedAnalytics: Boolean = false,
    @SerialName("custom_reporting") val customReporting: Boolean = false
)

@Serializable
data class EffectiveEntitlementsDto(
    val organizationId: String = "",
    val planId: String = "trial",
    val planName: String = "7-Day Free Trial",
    val selectedPlatform: String? = null,
    val lifecycleState: String = "trialing",
    val isReadOnly: Boolean = false,
    val canPurchaseAddons: Boolean = false,
    val limits: PlanLimitsDto = PlanLimitsDto(),
    val featureFlags: FeatureFlagsDto = FeatureFlagsDto()
)

@Serializable
data class SubscriptionDetailsDto(
    val planId: String = "trial",
    val planName: String = "7-Day Free Trial",
    val status: String = "trialing",
    val lifecycleState: String = "trialing",
    val billingCycle: String = "monthly",
    val basePriceUsd: Double = 0.0,
    val recurringAddonsMonthlyUsd: Double = 0.0,
    val selectedPlatform: String? = null,
    val currentPeriodEnd: String? = null,
    val nextResetAt: String? = null,
    val trialStartedAt: String? = null,
    val trialEndsAt: String? = null,
    val cancelAtPeriodEnd: Boolean = false
)

@Serializable
data class CreditWalletDto(
    val includedTotal: Int = 0,
    val includedUsed: Int = 0,
    val includedRemaining: Int = 0,
    val purchasedRemaining: Int = 0,
    val reservedCredits: Int = 0,
    val availableTotal: Int = 0
)

@Serializable
data class PurchasedAddonDto(
    val id: String,
    val addonId: String,
    val name: String,
    val kind: String,
    val resource: String,
    val initialQuantity: Int = 0,
    val remainingQuantity: Int = 0,
    val status: String = "active",
    val expiresAt: String? = null
)

@Serializable
data class EntitlementsOverviewResponse(
    val success: Boolean = false,
    val entitlements: EffectiveEntitlementsDto? = null,
    val subscriptionDetails: SubscriptionDetailsDto? = null,
    val creditWallet: CreditWalletDto? = null,
    val purchasedAddons: List<PurchasedAddonDto> = emptyList(),
    val liveUsage: Map<String, Int> = emptyMap(),
    val error: String? = null
)

@Serializable
data class AppReleaseManifestDto(
    val applicationId: String = "com.starxflow.mobile",
    val versionName: String = "",
    val versionCode: Int = 0,
    val channel: String = "production",
    val publishedAt: String = "",
    val bytes: Long = 0L,
    val sha256: String = "",
    val filename: String = "StarX-Flow.apk",
    val downloadUrl: String = "",
    val minAndroid: String = "8.0",
    val minAndroidSdk: Int = 26,
    val minSupportedVersionCode: Int = 6,
    val updatePolicy: String = "optional",
    val approvalStatus: String = "approved",
    val approved: Boolean = false,
    val releaseNotes: List<String> = emptyList()
)

@Serializable
data class AppReleaseLatestResponse(
    val success: Boolean = false,
    val release: AppReleaseManifestDto? = null
)



