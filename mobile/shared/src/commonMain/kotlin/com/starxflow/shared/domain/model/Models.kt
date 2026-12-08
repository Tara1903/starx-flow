package com.starxflow.shared.domain.model

import kotlinx.serialization.Serializable

@Serializable
data class User(
    val id: String,
    val email: String,
    val name: String,
    val businessName: String,
    val businessType: String = "General",
    val role: String,
    val onboardingComplete: Boolean = false,
    val plan: String = "starter",
    val organizationId: String? = null
)

@Serializable
data class Organization(
    val id: String,
    val name: String,
    val slug: String,
    val plan: String = "starter",
    val currency: String = "EUR",
    val timezone: String = "Europe/Berlin"
)

@Serializable
data class Lead(
    val id: String,
    val userId: String,
    val organizationId: String? = null,
    val name: String,
    val phone: String? = null,
    val email: String? = null,
    val status: String = "new", // new, contacted, qualified, converted, lost
    val source: String = "manual", // whatsapp, instagram, sms, web_chat, manual
    val score: Int = 50,
    val tags: List<String> = emptyList(),
    val notes: String? = null,
    val lastContactAt: String? = null,
    val createdAt: String? = null
)

@Serializable
data class Conversation(
    val id: String,
    val userId: String,
    val organizationId: String? = null,
    val leadId: String? = null,
    val customerName: String,
    val customerPhone: String? = null,
    val customerEmail: String? = null,
    val channel: String, // WhatsApp, Instagram, SMS, Web, Email
    val status: String = "active", // active, needs_attention, resolved, snoozed
    val controlMode: String = "ai", // ai, human
    val handoffReason: String? = null,
    val unreadCount: Int = 0,
    val assignedTo: String? = null,
    val lastMessage: String? = null,
    val lastMessageAt: String? = null
)

@Serializable
data class Message(
    val id: String,
    val conversationId: String,
    val direction: String, // inbound, outbound
    val role: String, // user, ai, human, system
    val content: String,
    val status: String = "sent", // sent, delivered, read, failed
    val isInternal: Boolean = false,
    val createdAt: String
)

@Serializable
data class Appointment(
    val id: String,
    val userId: String,
    val organizationId: String? = null,
    val leadId: String? = null,
    val customerName: String,
    val customerPhone: String? = null,
    val customerEmail: String? = null,
    val serviceName: String,
    val startTime: String,
    val endTime: String,
    val timezone: String = "Europe/Berlin",
    val status: String = "scheduled", // scheduled, confirmed, completed, cancelled, no_show
    val notes: String? = null
)

@Serializable
data class OrderItem(
    val name: String,
    val quantity: Int = 1,
    val price: Double
)

@Serializable
data class Order(
    val id: String,
    val userId: String,
    val organizationId: String? = null,
    val orderNumber: String,
    val customerName: String,
    val customerPhone: String? = null,
    val customerEmail: String? = null,
    val status: String = "pending", // pending, processing, completed, cancelled
    val paymentStatus: String = "unpaid", // unpaid, paid, refunded
    val totalAmount: Double,
    val currency: String = "EUR",
    val items: List<OrderItem> = emptyList(),
    val createdAt: String? = null
)

@Serializable
data class Agent(
    val id: String,
    val userId: String,
    val name: String,
    val role: String, // receptionist, sales, support, appointment, order, followup, marketing, analyst
    val description: String? = null,
    val isActive: Boolean = true,
    val systemPrompt: String? = null,
    val permissions: List<String> = emptyList(),
    val knowledgeCategories: List<String> = emptyList(),
    val allowedHandoffRoles: List<String> = emptyList(),
    val maxExecutionSteps: Int = 4,
    val requireHumanApproval: Boolean = false
)

@Serializable
data class FleetAnalytics(
    val totalAgents: Int = 0,
    val activeAgents: Int = 0,
    val totalExecutions: Int = 0,
    val handoffCount: Int = 0,
    val failureCount: Int = 0,
    val avgLatencyMs: Int = 0
)

@Serializable
data class FleetJobItem(
    val id: String,
    val targetId: String? = null,
    val status: String = "pending",
    val scheduledFor: String? = null,
    val attempts: Int = 0,
    val maxAttempts: Int = 3,
    val lastError: String? = null,
    val message: String = "",
    val createdAt: String? = null
)

@Serializable
data class Workflow(
    val id: String,
    val userId: String,
    val name: String,
    val description: String? = null,
    val trigger: String? = null,
    val action: String? = null,
    val isActive: Boolean = false,
    val channel: String = "WhatsApp",
    val aiTone: String = "Professional",
    val executionsCount: Int = 0,
    val successRate: Double = 100.0,
    val savedHours: Double = 0.0
)

@Serializable
data class TrendPoint(
    val label: String,
    val value: Double
)

@Serializable
data class ChannelShare(
    val channel: String,
    val count: Int,
    val percentage: String
)

@Serializable
data class DashboardSummary(
    val totalRevenue: Double = 0.0,
    val revenueCurrency: String? = null,
    val activeLeadsCount: Int = 0,
    val upcomingBookingsCount: Int = 0,
    val activeAgentsCount: Int = 0,
    val conversionRate: Double = 0.0,
    val revenueTrend: List<TrendPoint> = emptyList(),
    val leadTrend: List<TrendPoint> = emptyList(),
    val channelDistribution: List<ChannelShare> = emptyList(),
    val recentConversations: List<Conversation> = emptyList()
)

@Serializable
data class TaskItem(
    val id: String,
    val userId: String,
    val organizationId: String? = null,
    val assigneeId: String? = null,
    val leadId: String? = null,
    val dealId: String? = null,
    val customerName: String? = null,
    val title: String,
    val description: String? = null,
    val status: String = "todo", // todo, in_progress, completed
    val priority: String = "medium", // low, medium, high, urgent
    val dueDate: String? = null,
    val createdAt: String? = null,
    val updatedAt: String? = null
)

@Serializable
data class WorkspaceOption(
    val id: String,
    val name: String,
    val role: String = "owner"
)

@Serializable
data class WorkspaceSettingsProfile(
    val userId: String,
    val organizationId: String,
    val role: String,
    val email: String,
    val name: String,
    val businessName: String,
    val businessType: String,
    val industryId: String? = null,
    val autonomyMode: String = "human",
    val leadEnrichment: Boolean = true,
    val selfTuning: Boolean = true,
    val googleReviewUrl: String = "",
    val widgetGreeting: String = "",
    val plan: String? = null
)

@Serializable
data class WorkspaceCustomIndustry(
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
data class SuggestReplyResult(
    val draft: String,
    val provider: String = "ai",
    val requiresHumanHandoff: Boolean = false
)

@Serializable
data class GdprExportSummary(
    val exportedAt: String,
    val email: String? = null,
    val leadsCount: Int = 0,
    val conversationsCount: Int = 0,
    val appointmentsCount: Int = 0,
    val tasksCount: Int = 0,
    val ordersCount: Int = 0,
    val workflowsCount: Int = 0,
    val legalNotice: String? = null
)

@Serializable
data class MetaCatalogItemSummary(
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
data class MetaCatalogStatusSnapshot(
    val connected: Boolean = false,
    val activeProductCount: Int = 0,
    val catalogs: List<MetaCatalogItemSummary> = emptyList()
)

