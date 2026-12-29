/**
 * StarX-Flow Unified Omnichannel Inbox Service (WS-02)
 * Backend engine managing organization-scoped conversations, cross-channel threading,
 * internal staff notes, assignment, collision detection, and audit logging.
 */

import { supabaseAdmin, isSupabaseAdminConfigured } from '../supabaseAdmin';
import { supabase } from '../supabase';
import { Conversation, Message, Lead } from '../../types/database';
import { OutboundDispatcher } from './outboundDispatcher';
import { isValidUuid, newUuid, resolveValidOrganizationId } from '../crm/organizationHelper';
import { normalizeMetaRecipientId } from '../meta/windowStatus';
import { leadWorkspaceFilter } from '../crm/leadScope';

function conversationInWorkspace(conversation: Conversation, userId: string, organizationId = userId): boolean {
  return conversation.organization_id === organizationId ||
    (!conversation.organization_id && organizationId === userId && conversation.user_id === userId);
}

export interface InboxFilterOptions {
  userId: string;
  organizationId?: string | null;
  channel?: string;
  status?: string;
  search?: string;
  assignedTo?: string;
  limit?: number;
  offset?: number;
}

export interface PostMessageOptions {
  conversationId: string;
  userId: string;
  organizationId?: string | null;
  role: 'user' | 'ai' | 'human' | 'system';
  content: string;
  isInternal?: boolean;
  attachments?: any[];
  agentName?: string;
  inReplyTo?: string;
  references?: string[];
  templateName?: string;
  templateLanguage?: string;
  templateComponents?: any[];
  messageTag?: 'HUMAN_AGENT';
  durableOperationId?: string;
}

export interface ConversationUpdateOptions {
  conversationId: string;
  userId: string;
  organizationId?: string | null;
  status?: 'active' | 'needs_attention' | 'resolved' | 'snoozed';
  controlMode?: 'ai' | 'human';
  handoffReason?: string | null;
  assignedTo?: string | null;
  priority?: 'low' | 'medium' | 'high' | 'urgent';
  unreadCount?: number;
  tags?: string[];
  actorId?: string;
}

interface PresenceViewer {
  agentId: string;
  agentName: string;
  lastSeenAt: number;
}

export class InboxService {
  // In-memory presence map for active viewer collision detection: conversationId -> agentId -> PresenceViewer
  private static presenceMap = new Map<string, Map<string, PresenceViewer>>();
  private static readonly PRESENCE_TIMEOUT_MS = 45000; // 45 seconds

  // In-memory cache for local tests and offline resilience
  private static inMemoryConversations = new Map<string, Conversation & { messages: Message[]; priority?: string }>();

  /**
   * Verifies that the requesting staff session owns or belongs to the organization of the conversation.
   */
  static async verifyConversationAccess(
    conversationId: string,
    session: { user: { id: string }; organizationId?: string }
  ): Promise<{ authorized: boolean; status?: 403 | 404; error?: string; conversation?: any }> {
    const client = typeof window === 'undefined' ? supabaseAdmin : supabase;

    // Check in-memory cache first
    const cached = isSupabaseAdminConfigured ? undefined : this.inMemoryConversations.get(conversationId);
    let convo = cached as any;

    if (!convo) {
      try {
        const { data, error } = await client
          .from('conversations')
          .select('*, leads(*), messages(*)')
          .eq('id', conversationId)
          .maybeSingle();

        if (!error && data) {
          convo = data;
        }
      } catch {
        // Fallback
      }
    }

    if (!convo) {
      return { authorized: false, status: 404, error: 'Conversation not found' };
    }

    if (!conversationInWorkspace(convo, session.user.id, session.organizationId)) {
      return {
        authorized: false,
        status: 403,
        error: 'Forbidden: You do not have access to this conversation',
      };
    }

    return { authorized: true, conversation: convo };
  }

  /**
   * Lightweight conversation authorization check for high-frequency endpoints (e.g., presence heartbeats).
   * Selects only ownership/scope columns instead of hydrating full leads + message history.
   */
  static async verifyConversationAccessLite(
    conversationId: string,
    session: { user: { id: string }; organizationId?: string }
  ): Promise<{ authorized: boolean; status?: 403 | 404; error?: string }> {
    const client = typeof window === 'undefined' ? supabaseAdmin : supabase;
    const cached = isSupabaseAdminConfigured ? undefined : this.inMemoryConversations.get(conversationId);
    let convo: { id: string; user_id: string; organization_id?: string | null } | null = cached ?? null;

    if (!convo) {
      try {
        const { data, error } = await client
          .from('conversations')
          .select('id, user_id, organization_id')
          .eq('id', conversationId)
          .maybeSingle();
        if (!error && data) {
          convo = data;
        }
      } catch {
        // Fallback
      }
    }

    if (!convo) {
      return { authorized: false, status: 404, error: 'Conversation not found' };
    }

    if (!conversationInWorkspace(convo as Conversation, session.user.id, session.organizationId)) {
      return {
        authorized: false,
        status: 403,
        error: 'Forbidden: You do not have access to this conversation',
      };
    }

    return { authorized: true };
  }

  /**
   * Fetches organization-scoped conversations with filtering, search, and pagination.
   */
  static async fetchConversations(options: InboxFilterOptions): Promise<{ conversations: any[]; totalCount: number }> {
    const { userId, organizationId, channel, status, search, assignedTo, limit = 50, offset = 0 } = options;
    const client = typeof window === 'undefined' ? supabaseAdmin : supabase;
    const selectedWorkspace = organizationId || userId;

    try {
      let query = client
        .from('conversations')
        .select(`
          *,
          leads (*),
          messages (*)
        `, { count: 'exact' })
        .order('updated_at', { ascending: false })
        .range(offset, offset + limit - 1);

      if (selectedWorkspace !== userId) {
        query = query.eq('organization_id', selectedWorkspace);
      } else {
        query = query.or(leadWorkspaceFilter(selectedWorkspace, userId));
      }

      if (channel && channel !== 'All') {
        query = query.eq('channel', channel);
      }

      if (status && status !== 'all') {
        query = query.eq('status', status);
      }

      if (assignedTo) {
        query = query.eq('assigned_to', assignedTo);
      }

      const { data, count, error } = await query;

      if (error && isSupabaseAdminConfigured) throw error;
      if (!error && data && (data.length > 0 || isSupabaseAdminConfigured)) {
        let results = data;
        if (search) {
          const s = search.toLowerCase();
          results = results.filter(
            (c: any) =>
              c.customer_name?.toLowerCase().includes(s) ||
              c.last_message?.toLowerCase().includes(s) ||
              c.customer_email?.toLowerCase().includes(s) ||
              c.customer_phone?.includes(s)
          );
        }

        return { conversations: results, totalCount: count || results.length };
      }
      if (isSupabaseAdminConfigured) throw new Error('Unable to load workspace conversations');
    } catch (error) {
      if (isSupabaseAdminConfigured) throw error;
    }

    // Local, unconfigured fixtures use the same selected-workspace rule.
    const all = Array.from(this.inMemoryConversations.values()).filter((c) => conversationInWorkspace(c, userId, selectedWorkspace));
    let filtered = all;

    if (channel && channel !== 'All') {
      filtered = filtered.filter((c) => c.channel.toLowerCase() === channel.toLowerCase());
    }
    if (status && status !== 'all') {
      filtered = filtered.filter((c) => c.status === status);
    }
    if (search) {
      const s = search.toLowerCase();
      filtered = filtered.filter(
        (c) =>
          c.customer_name?.toLowerCase().includes(s) ||
          c.last_message?.toLowerCase().includes(s) ||
          c.customer_email?.toLowerCase().includes(s) ||
          c.customer_phone?.includes(s)
      );
    }

    return {
      conversations: filtered.slice(offset, offset + limit),
      totalCount: filtered.length,
    };
  }

  /**
   * Fetches paginated message history for a conversation.
   * Internal notes are EXCLUDED by default unless explicitly requested with an authorized staff session.
   */
  static async fetchMessages(conversationId: string, limit = 50, includeInternal = false): Promise<Message[]> {
    const client = typeof window === 'undefined' ? supabaseAdmin : supabase;

    try {
      let query = client
        .from('messages')
        .select('*')
        .eq('conversation_id', conversationId)
        .order('created_at', { ascending: true })
        .limit(limit);

      if (!includeInternal) {
        query = query.eq('is_internal', false);
      }

      const { data, error } = await query;

      if (!error && data) {
        return data as Message[];
      }
    } catch {
      // In-memory fallback
    }

    const cached = this.inMemoryConversations.get(conversationId);
    const msgs = cached?.messages || [];
    return includeInternal ? msgs : msgs.filter((m) => !m.is_internal);
  }

  /**
   * Posts a new message or private internal note to a conversation.
   * Internal notes are NEVER dispatched to external channels (WhatsApp, Email, etc.).
   */
  static async postMessage(options: PostMessageOptions): Promise<{
    message: Message;
    isInternal: boolean;
    delivery?: {
      attempted: boolean;
      success: boolean;
      channel?: string;
      externalMessageId?: string;
      error?: string;
    };
  }> {
    const {
      conversationId,
      userId,
      role,
      content,
      isInternal = false,
      attachments,
      inReplyTo,
      references,
      templateName,
      templateLanguage,
      templateComponents,
      messageTag,
      durableOperationId,
    } = options;
    if (durableOperationId && (!isValidUuid(durableOperationId) || !isValidUuid(options.organizationId)
      || role !== 'human' || isInternal || !isSupabaseAdminConfigured)) {
      throw new Error('Governed delivery requires a workspace-scoped external message.');
    }
    const client = typeof window === 'undefined' ? supabaseAdmin : supabase;
    const timestamp = new Date().toISOString();
    const msgId = durableOperationId ?? newUuid();
    let delivery:
      | { attempted: boolean; success: boolean; channel?: string; externalMessageId?: string; error?: string }
      | undefined;

    const messageRecord: Message & {
      external_message_id?: string;
      email_message_id?: string;
      reply_to_external_id?: string;
      error_message?: string;
    } = {
      id: msgId,
      conversation_id: conversationId,
      direction: role === 'user' ? 'inbound' : 'outbound',
      role,
      content,
      attachments: attachments || [],
      status: durableOperationId ? 'sending' : 'sent',
      is_internal: isInternal,
      created_at: timestamp,
      ...(inReplyTo ? { reply_to_external_id: inReplyTo } : {}),
    };

    // Update in-memory thread, hydrating from DB if running in a fresh serverless worker
    const workspaceId = options.organizationId || userId;
    let cached = isSupabaseAdminConfigured ? undefined : this.inMemoryConversations.get(conversationId);
    if (cached && !conversationInWorkspace(cached, userId, workspaceId)) {
      throw new Error('Conversation is unavailable in this workspace.');
    }
    if (!cached && isValidUuid(conversationId)) {
      try {
        let conversation = client
          .from('conversations')
          .select('*')
          .eq('id', conversationId);
        if (isSupabaseAdminConfigured) conversation = conversation.or(leadWorkspaceFilter(workspaceId, userId));
        const { data: dbConvo } = await conversation.maybeSingle();
        if (dbConvo) {
          cached = { ...(dbConvo as any), messages: [] };
          this.inMemoryConversations.set(conversationId, cached as any);
        }
      } catch {
        // Fallback below
      }
    }
    if (!cached) {
      if (isSupabaseAdminConfigured) throw new Error('Conversation is unavailable in this workspace.');
      const newConvo: Conversation & { messages: Message[]; priority?: string } = {
        id: conversationId,
        user_id: userId,
        lead_id: null as any,
        channel: 'Web',
        customer_name: 'Customer',
        last_message_at: timestamp,
        status: 'active',
        unread_count: 0,
        messages: [],
        created_at: timestamp,
        updated_at: timestamp,
      };
      this.inMemoryConversations.set(conversationId, newConvo);
      cached = newConvo;
    }
    const priorSubject = String((cached as any).metadata?.emailSubject || cached.last_message || 'Your inquiry').split('\n')[0];
    try {
      if (isValidUuid(conversationId)) {
        const { error: writeError } = await client.from('messages').insert({
          id: msgId,
          conversation_id: conversationId,
          direction: messageRecord.direction,
          role: messageRecord.role,
          content: messageRecord.content,
          attachments: messageRecord.attachments,
          status: messageRecord.status,
          is_internal: isInternal,
          created_at: timestamp,
          ...(inReplyTo ? { reply_to_external_id: inReplyTo } : {}),
        });
        if (writeError) {
          if (durableOperationId) throw new Error('Governed message could not reserve a unique operation.');
          const { error: fallbackWriteErr } = await client.from('messages').insert({
            id: msgId,
            conversation_id: conversationId,
            direction: messageRecord.direction,
            role: messageRecord.role,
            content: messageRecord.content,
            attachments: messageRecord.attachments,
            status: messageRecord.status,
            is_internal: isInternal,
            created_at: timestamp,
          });
          if (fallbackWriteErr) throw new Error('Could not persist conversation message');
        }

        // Update conversation last_message if not internal
        if (!isInternal) {
          let update = client
            .from('conversations')
            .update({
              last_message: content,
              last_message_at: timestamp,
              updated_at: timestamp,
            })
            .eq('id', conversationId);
          if (isSupabaseAdminConfigured) update = update.or(leadWorkspaceFilter(workspaceId, userId));
          const { error: updateError } = await update;
          if (updateError) throw new Error('Could not update conversation');
        }
      } else if (isSupabaseAdminConfigured) {
        throw new Error('Conversation identifier is invalid');
      }

      cached.messages.push(messageRecord);
      if (!isInternal) {
        cached.last_message = content;
        cached.last_message_at = timestamp;
      }
      cached.updated_at = timestamp;

      // If human staff posted message, dispatch outbound to customer's external channel
      if (!isInternal && role === 'human') {
        let recipient = cached.channel === 'Email'
          ? cached.customer_email || (cached as any).metadata?.senderIdentifier
          : cached.customer_phone || cached.customer_email ||
            (cached as any).metadata?.externalUserId || (cached as any).metadata?.senderIdentifier;

        if (!recipient && isValidUuid((cached as any).lead_id)) {
          let identity = client
            .from('channel_identities')
            .select('external_user_id')
            .eq('lead_id', (cached as any).lead_id)
            .eq('channel', String(cached.channel || '').toLowerCase())
            .limit(1);
          if (isSupabaseAdminConfigured) identity = identity.eq('organization_id', workspaceId);
          const { data: ident } = await identity.maybeSingle();
          if (ident?.external_user_id) {
            recipient = ident.external_user_id;
          }
        }

        if (recipient && (cached.channel === 'Messenger' || cached.channel === 'Instagram')) {
          recipient = normalizeMetaRecipientId(cached.channel, recipient) || recipient;
        }

        if (recipient) {
          const dispatchRes = await OutboundDispatcher.dispatch({
            conversationId,
            organizationId: options.organizationId || userId,
            channel: cached.channel as any,
            recipient,
            text: content,
            messageId: msgId,
            inReplyTo: inReplyTo || undefined,
            references,
            templateName,
            templateLanguage,
            templateComponents,
            attachments: attachments as any,
            idempotencyKey: durableOperationId ? `sxie-message:${durableOperationId}`
              : cached.channel === 'Email' ? `staff-email:${msgId}` : undefined,
            ...(durableOperationId ? { governedOperationId: durableOperationId, scheduleRetry: false, enforceWindowCheck: true } : {}),
            leadId: isValidUuid((cached as any).lead_id) ? (cached as any).lead_id : undefined,
            subject: cached.channel === 'Email' ? `Re: ${priorSubject.replace(/^Re:\s*/i, '').slice(0, 240)}` : undefined,
            requireProvider: Boolean(durableOperationId) || (
              (cached.channel === 'Email' || (cached.channel === 'WhatsApp' && Boolean(templateName))) &&
              (isSupabaseAdminConfigured || process.env.NODE_ENV === 'production')),
            ...(messageTag ? { messageTag, actorRole: role } : { actorRole: role }),
          });
          if (dispatchRes.externalMessageId) {
            messageRecord.external_message_id = dispatchRes.externalMessageId;
          }
          if (dispatchRes.emailMessageId) {
            messageRecord.email_message_id = dispatchRes.emailMessageId;
          }
          if (!dispatchRes.success) {
            if (cached.channel === 'Email' && isSupabaseAdminConfigured) {
              const { error: statusError } = await client.from('messages').update({ status: 'failed' }).eq('id', msgId);
              if (statusError) throw new Error('Could not persist email delivery failure');
            }
            messageRecord.status = 'failed';
            messageRecord.error_message = dispatchRes.error;
          } else {
            messageRecord.status =
              (cached.channel === 'WhatsApp' && !dispatchRes.simulated) || cached.channel === 'Email'
                ? 'sent'
                : 'delivered';
          }
          delivery = {
            attempted: true,
            success: dispatchRes.success && (!durableOperationId || !dispatchRes.simulated),
            channel: dispatchRes.channel,
            externalMessageId: dispatchRes.externalMessageId,
            error: dispatchRes.error,
          };
        } else {
          delivery = {
            attempted: false,
            success: false,
            channel: cached.channel,
            error: 'No verified external recipient identifier on thread',
          };
        }
      }
    } catch (error) {
      if (isSupabaseAdminConfigured) throw error;
    }

    return {
      message: messageRecord,
      isInternal,
      delivery,
    };
  }

  /**
   * Puts a conversation into human takeover mode, assigning staff and suppressing AI responses.
   */
  static async takeoverConversation(
    conversationId: string,
    actorId: string,
    organizationId?: string,
    reason?: string
  ): Promise<boolean> {
    return await this.updateConversation({
      conversationId,
      userId: organizationId || actorId,
      status: 'active',
      controlMode: 'human',
      assignedTo: actorId,
      handoffReason: reason || 'Staff manual takeover',
      actorId,
    });
  }

  /**
   * Releases a human-controlled conversation back to the automated AI Receptionist.
   */
  static async releaseToAI(
    conversationId: string,
    actorId: string,
    organizationId?: string
  ): Promise<boolean> {
    return await this.updateConversation({
      conversationId,
      userId: organizationId || actorId,
      status: 'active',
      controlMode: 'ai',
      handoffReason: null,
      actorId,
    });
  }

  /**
   * Updates conversation metadata (status, assignment, priority, tags) with audit logging.
   */
  static async updateConversation(options: ConversationUpdateOptions): Promise<boolean> {
    const { conversationId, userId, status, controlMode, handoffReason, assignedTo, priority, unreadCount, tags, actorId } = options;
    const client = typeof window === 'undefined' ? supabaseAdmin : supabase;
    const now = new Date().toISOString();

    const cached = this.inMemoryConversations.get(conversationId);
    if (cached) {
      if (status) cached.status = status;
      if (controlMode) cached.control_mode = controlMode;
      if (handoffReason !== undefined) cached.handoff_reason = handoffReason;
      if (assignedTo !== undefined) cached.assigned_to = assignedTo;
      if (priority) cached.priority = priority;
      if (typeof unreadCount === 'number' && Number.isInteger(unreadCount) && unreadCount >= 0 && unreadCount <= 10000) {
        cached.unread_count = unreadCount;
      }
      cached.updated_at = now;
    }

    const updates: Record<string, any> = { updated_at: now };
    if (status) updates.status = status;
    if (controlMode) updates.control_mode = controlMode;
    if (handoffReason !== undefined) updates.handoff_reason = handoffReason;
    if (assignedTo !== undefined) updates.assigned_to = assignedTo;
    if (priority) updates.metadata = { ...(cached?.metadata || {}), priority };
    if (typeof unreadCount === 'number' && Number.isInteger(unreadCount) && unreadCount >= 0 && unreadCount <= 10000) {
      updates.unread_count = unreadCount;
    }

    if (isValidUuid(conversationId)) {
      const validOrgId = await resolveValidOrganizationId(userId, options.organizationId);
      let updateQuery = client.from('conversations').update(updates).eq('id', conversationId);
      if (validOrgId) updateQuery = updateQuery.eq('organization_id', validOrgId);
      const { error: updateError } = await updateQuery;
      if (updateError) {
        console.error('[InboxService.updateConversation] DB update failed:', updateError.message);
        return false;
      }

      if (validOrgId) {
        const { error: auditError } = await client.from('audit_logs').insert({
          organization_id: validOrgId,
          actor_id: isValidUuid(actorId || userId) ? (actorId || userId) : null,
          actor_type: 'user',
          action: 'conversation.update',
          target_type: 'conversation',
          target_id: conversationId,
          changes: updates,
          created_at: now,
        });
        if (auditError) {
          console.error('[InboxService.updateConversation] Audit insert failed:', auditError.message);
        }
      }
    }

    return true;
  }

  /**
   * Registers agent presence for real-time collision detection.
   * Updates local cache and persists to distributed database table.
   */
  static async registerViewer(
    conversationId: string,
    agentId: string,
    agentName: string,
    organizationId?: string | null
  ): Promise<void> {
    if (!this.presenceMap.has(conversationId)) {
      this.presenceMap.set(conversationId, new Map());
    }

    const viewers = this.presenceMap.get(conversationId)!;
    viewers.set(agentId, {
      agentId,
      agentName,
      lastSeenAt: Date.now(),
    });

    // Distributed serverless presence persistence (throttled SQL RPC avoids redundant writes/WAL)
    try {
      const client = typeof window === 'undefined' ? supabaseAdmin : supabase;
      if (typeof window === 'undefined' && isSupabaseAdminConfigured) {
        const rpc = await client.rpc('upsert_conversation_presence_if_stale', {
          p_conversation_id: conversationId,
          p_agent_id: agentId,
          p_agent_name: agentName,
          p_organization_id: organizationId || null,
          p_min_refresh_seconds: 15,
          p_ttl_seconds: Math.round(this.PRESENCE_TIMEOUT_MS / 1000),
        });
        if (!rpc.error) return;
        if (rpc.error.code !== 'PGRST202' && rpc.error.code !== '42883') return;
      }
      const now = new Date();
      const expiresAt = new Date(now.getTime() + this.PRESENCE_TIMEOUT_MS);
      await client.from('conversation_presence').upsert({
        conversation_id: conversationId,
        agent_id: agentId,
        agent_name: agentName,
        organization_id: organizationId || null,
        last_seen_at: now.toISOString(),
        expires_at: expiresAt.toISOString(),
      });
    } catch {
      // In-memory fallback
    }
  }

  /**
   * Checks whether another agent is actively viewing or typing in this conversation.
   * Hybrid sync/async: provides immediate local cache properties while querying distributed table.
   */
  static getCollisionState(
    conversationId: string,
    currentAgentId: string
  ): Promise<{ hasCollision: boolean; activeViewers: string[] }> & { hasCollision: boolean; activeViewers: string[] } {
    const syncResult = this.getCollisionStateSync(conversationId, currentAgentId);

    const asyncExec = async (): Promise<{ hasCollision: boolean; activeViewers: string[] }> => {
      try {
        const client = typeof window === 'undefined' ? supabaseAdmin : supabase;
        const nowIso = new Date().toISOString();
        const { data, error } = await client
          .from('conversation_presence')
          .select('agent_id, agent_name')
          .eq('conversation_id', conversationId)
          .gt('expires_at', nowIso);

        if (!error && data && data.length > 0) {
          const otherViewers = data
            .filter((v: any) => v.agent_id !== currentAgentId)
            .map((v: any) => v.agent_name);

          return {
            hasCollision: otherViewers.length > 0,
            activeViewers: otherViewers,
          };
        }
      } catch {
        // Fallback to local map
      }
      return syncResult;
    };

    const promise = asyncExec();
    return Object.assign(promise, syncResult);
  }

  /**
   * Synchronous check for backward compatibility with local unit tests.
   */
  static getCollisionStateSync(
    conversationId: string,
    currentAgentId: string
  ): { hasCollision: boolean; activeViewers: string[] } {
    const viewers = this.presenceMap.get(conversationId);
    if (!viewers) {
      return { hasCollision: false, activeViewers: [] };
    }

    const now = Date.now();
    const otherViewers: string[] = [];

    for (const [id, viewer] of viewers.entries()) {
      if (now - viewer.lastSeenAt > this.PRESENCE_TIMEOUT_MS) {
        viewers.delete(id);
      } else if (id !== currentAgentId) {
        otherViewers.push(viewer.agentName);
      }
    }

    return {
      hasCollision: otherViewers.length > 0,
      activeViewers: otherViewers,
    };
  }

  /**
   * Removes agent presence when navigating away from a conversation.
   */
  static async removeViewer(conversationId: string, agentId: string): Promise<void> {
    const viewers = this.presenceMap.get(conversationId);
    if (viewers) {
      viewers.delete(agentId);
      if (viewers.size === 0) {
        this.presenceMap.delete(conversationId);
      }
    }

    try {
      const client = typeof window === 'undefined' ? supabaseAdmin : supabase;
      await client
        .from('conversation_presence')
        .delete()
        .eq('conversation_id', conversationId)
        .eq('agent_id', agentId);
    } catch {
      // In-memory fallback
    }
  }

  /**
   * In-memory seed helper for tests and mock environments.
   */
  static seedConversation(convo: Conversation & { messages: Message[]; priority?: string }): void {
    this.inMemoryConversations.set(convo.id, convo);
  }
}
