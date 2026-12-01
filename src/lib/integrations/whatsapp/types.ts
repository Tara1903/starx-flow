/**
 * StarX-Flow Official Meta WhatsApp Cloud API Types
 */

export type WhatsAppConnectionMode = 'test' | 'production';

export type WhatsAppMessageDeliveryStatus =
  | 'sending'
  | 'sent'
  | 'delivered'
  | 'read'
  | 'failed';

export type WhatsAppMediaType = 'image' | 'document' | 'audio' | 'video' | 'sticker';

export interface WhatsAppWorkspaceCredentials {
  organizationId: string | null;
  userId: string | null;
  phoneNumberId: string;
  wabaId: string | null;
  accessToken: string;
  displayPhoneNumber?: string | null;
  verifiedName?: string | null;
  mode: WhatsAppConnectionMode;
  autonomousAiEnabled: boolean;
  source: 'connected_accounts' | 'connected_channels' | 'environment';
  tokenExpiresAt?: string | null;
}

export interface WhatsAppTemplateComponentParameter {
  type: 'text' | 'currency' | 'date_time' | 'image' | 'document' | 'video';
  text?: string;
  image?: { id?: string; link?: string };
  document?: { id?: string; link?: string; filename?: string };
  video?: { id?: string; link?: string };
}

export interface WhatsAppTemplateComponent {
  type: 'header' | 'body' | 'button';
  sub_type?: 'quick_reply' | 'url';
  index?: string;
  parameters?: WhatsAppTemplateComponentParameter[];
}

export interface WhatsAppTemplateSummary {
  id: string;
  name: string;
  language: string;
  status: string;
  category?: string;
  bodyText?: string;
}

export interface WhatsAppSendResult {
  success: boolean;
  messageId: string;
  waId?: string;
  simulated?: boolean;
  status: WhatsAppMessageDeliveryStatus;
  rawResponse?: Record<string, any>;
}

export interface WhatsAppMediaMetadata {
  id: string;
  url: string;
  mimeType: string;
  sha256?: string;
  fileSize?: number;
}

export interface WhatsAppWindowStatus {
  isOpen: boolean;
  lastInboundAt: string | null;
  expiresAt: string | null;
  remainingMinutes: number;
  requiresTemplate: boolean;
}

export interface WhatsAppStatusErrorDetail {
  code?: number;
  title?: string;
  message?: string;
  details?: string;
}

export interface WhatsAppWebhookStatusEvent {
  messageId: string;
  recipientId: string;
  status: 'sent' | 'delivered' | 'read' | 'failed';
  timestamp: string;
  phoneNumberId: string | null;
  businessAccountId: string | null;
  conversationId?: string | null;
  error?: WhatsAppStatusErrorDetail;
  rawPayload: Record<string, any>;
}

export interface WhatsAppHealthSnapshot {
  connected: boolean;
  mode: WhatsAppConnectionMode;
  source: 'connected_accounts' | 'connected_channels' | 'environment' | 'none';
  phoneNumberId: string | null;
  wabaId: string | null;
  displayPhoneNumber: string | null;
  verifiedName: string | null;
  qualityRating: string | null;
  codeVerificationStatus: string | null;
  tokenMasked: string | null;
  tokenValid: boolean | null;
  tokenExpiresAt: string | null;
  graphApiVersion: string;
  graphReachable: boolean | null;
  autonomousAiEnabled: boolean;
  lastWebhookAt: string | null;
  lastApiSuccessAt: string | null;
  lastApiError: string | null;
  templates: WhatsAppTemplateSummary[];
}
