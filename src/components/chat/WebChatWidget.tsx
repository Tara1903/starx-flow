"use client";

import React, { useState, useRef, useEffect } from "react";
import { MessageSquare, Send, X, Bot, Sparkles, CheckCircle2, User, ChevronDown } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

interface ChatMessage {
  id: string;
  sender: "user" | "ai";
  text: string;
  timestamp: string;
  sources?: string[];
}

type GuestMessage = { id: string; role: 'user' | 'human' | 'ai'; content: string; created_at: string };

const initialMessage: ChatMessage = {
  id: "msg-init",
  sender: "ai",
  text: "Hello! Welcome to our 24/7 AI Receptionist. How can I help you today? Feel free to ask about our services, opening hours, or request an appointment.",
  timestamp: "Just now",
};

export function WebChatWidget({ businessId, organizationId }: { businessId?: string; organizationId?: string }) {
  const effectiveOrgId = organizationId || businessId || "default-org";
  const [isOpen, setIsOpen] = useState(false);
  const [businessName, setBusinessName] = useState("StarX Flow");
  const [isOpenNow, setIsOpenNow] = useState(true);
  const [hoursToday, setHoursToday] = useState("09:00 - 18:00");
  const [guestToken, setGuestToken] = useState<string | null>(null);
  const [showContactForm, setShowContactForm] = useState(false);
  const [visitorName, setVisitorName] = useState("");
  const [visitorEmail, setVisitorEmail] = useState("");
  const [visitorPhone, setVisitorPhone] = useState("");
  const [consentToContact, setConsentToContact] = useState(false);
  const [contactSaved, setContactSaved] = useState(false);

  const [messages, setMessages] = useState<ChatMessage[]>([initialMessage]);
  const [inputText, setInputText] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const recoveredGuest = useRef<string | null>(null);

  // A signed server token can continue an anonymous workspace chat.
  // Browser-generated session identifiers are never treated as identity.
  useEffect(() => {
    const controller = new AbortController();
    recoveredGuest.current = null;
    setMessages([initialMessage]);
    try {
      setGuestToken(localStorage.getItem(`starx_chat_guest_${effectiveOrgId}`));
    } catch {
      setGuestToken(null);
    }

    // Fetch public business config
    fetch(`/api/chat/config?organizationId=${encodeURIComponent(effectiveOrgId)}`, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!controller.signal.aborted && data && data.businessName) {
          setBusinessName(data.businessName);
          if (data.isOpen !== undefined) setIsOpenNow(data.isOpen);
          if (data.hoursToday) setHoursToday(data.hoursToday);
          if (data.greetingMessage) {
            setMessages(previous => previous.map(message => message.id === "msg-init"
              ? { ...message, text: data.greetingMessage }
              : message));
          }
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, [effectiveOrgId]);

  useEffect(() => {
    if (!isOpen || !guestToken || isLoading) return;
    const controller = new AbortController();
    let inFlight = false;
    let idlePolls = 0;
    let timer: number | undefined;
    let cancelled = false;
    const scheduleNext = () => {
      if (cancelled) return;
      // Adaptive backoff: 15s -> 30s -> 60s when thread is quiet; resets on arrival/send/open
      const delayMs = idlePolls >= 6 ? 60000 : idlePolls >= 2 ? 30000 : 15000;
      timer = window.setTimeout(() => {
        void refreshReplies();
      }, delayMs);
    };
    const refreshReplies = async () => {
      if (cancelled) return;
      if (document.hidden || inFlight) {
        scheduleNext();
        return;
      }
      inFlight = true;
      let receivedNew = false;
      try {
        const needsHistory = recoveredGuest.current !== guestToken;
        const response = await fetch(`/api/chat?organizationId=${encodeURIComponent(effectiveOrgId)}${needsHistory ? "&history=true" : ""}`, {
          headers: { "x-chat-guest-token": guestToken },
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) return;
        const data = await response.json() as { messages?: GuestMessage[]; replies?: GuestMessage[] };
        if (controller.signal.aborted) return;
        const replies = needsHistory ? data.messages : data.replies;
        if (!Array.isArray(replies)) return;
        if (needsHistory) recoveredGuest.current = guestToken;
        if (!replies.length) return;
        setMessages(previous => {
          const base = needsHistory ? previous.filter(message => message.id === "msg-init") : previous;
          const seen = new Set(base.map(message => message.id));
          const arrivals: ChatMessage[] = replies.filter(reply => !seen.has(reply.id)).map(reply => ({
            id: reply.id,
            sender: reply.role === "user" ? "user" : "ai",
            text: reply.role === "human" ? `Team: ${reply.content}` : reply.content,
            timestamp: new Date(reply.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          }));
          if (arrivals.length) receivedNew = true;
          return arrivals.length ? [...base, ...arrivals] : previous;
        });
      } catch {
        // Keep the current conversation visible during temporary connection loss.
      } finally {
        inFlight = false;
        idlePolls = receivedNew ? 0 : idlePolls + 1;
        scheduleNext();
      }
    };
    void refreshReplies();
    return () => {
      cancelled = true;
      controller.abort();
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [effectiveOrgId, guestToken, isLoading, isOpen]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    if (isOpen) {
      scrollToBottom();
    }
  }, [messages, isOpen]);

  const handleSendMessage = async (textToSend?: string) => {
    const text = textToSend || inputText;
    if (!text.trim() || isLoading) return;

    const userMsg: ChatMessage = {
      id: `usr-${Date.now()}`,
      sender: "user",
      text: text.trim(),
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    };

    setMessages((prev) => [...prev, userMsg]);
    if (!textToSend) setInputText("");
    setIsLoading(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          businessId: effectiveOrgId,
          organizationId: effectiveOrgId,
          guestToken,
          message: text.trim(),
          visitorName: visitorName.trim() || "Website Visitor",
          ...(consentToContact && (visitorEmail.trim() || visitorPhone.trim())
            ? {
                visitorEmail: visitorEmail.trim() || undefined,
                visitorPhone: visitorPhone.trim() || undefined,
                consentToContact: true,
              }
            : {}),
        }),
      });

      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) throw new Error(data?.error || "Message was not delivered");
      if (data?.leadCaptured) {
        setContactSaved(true);
        setShowContactForm(false);
      }
      if (typeof data?.guestToken === "string") {
        if (!guestToken) recoveredGuest.current = data.guestToken;
        setGuestToken(data.guestToken);
        try { localStorage.setItem(`starx_chat_guest_${effectiveOrgId}`, data.guestToken); } catch {}
      }

      if (data.reply) {
        const aiMsg: ChatMessage = {
          id: `ai-${Date.now()}`,
          sender: "ai",
          text: data.reply,
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          sources: data.sources,
        };
        setMessages((prev) => [...prev, aiMsg]);

      }
      if (data.requiresHandoff) {
        const handoffNotice: ChatMessage = {
          id: `notice-${Date.now()}`,
          sender: "ai",
          text: "Your message is available to the team for follow-up.",
          timestamp: "Just now",
        };
        setMessages((prev) => [...prev, handoffNotice]);
      } else if (!data.reply) {
        setMessages((prev) => [...prev, {
          id: `ack-${Date.now()}`,
          sender: "ai",
          text: "Your message was received.",
          timestamp: "Just now",
        }]);
      }
    } catch {
      setInputText(text.trim());
      const errorMsg: ChatMessage = {
        id: `err-${Date.now()}`,
        sender: "ai",
        text: "We could not confirm that your message was delivered. Please try again.",
        timestamp: "Just now",
      };
      setMessages((prev) => [...prev.filter((message) => message.id !== userMsg.id), errorMsg]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-50 flex flex-col items-end max-w-[calc(100vw-2rem)]">
      {/* Expanded Chat Window */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            role="dialog"
            aria-label={`${businessName} chat assistant`}
            initial={{ opacity: 0, scale: 0.9, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: 20 }}
            transition={{ duration: 0.2 }}
            className="w-[calc(100vw-2rem)] sm:w-[400px] h-[min(520px,calc(100dvh-6.5rem))] bg-surface/95 backdrop-blur-xl border border-divider/15 rounded-3xl shadow-2xl flex flex-col overflow-hidden mb-3 sm:mb-4"
            style={{ WebkitBackdropFilter: "blur(6px) saturate(185%)", backdropFilter: "blur(6px) saturate(185%)" }}
          >
            {/* Header */}
            <div className="p-4 bg-gradient-to-r from-emerald-500/20 via-white/5 to-transparent border-b border-white/10 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                  <Bot className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-white font-bold text-sm flex items-center gap-2">
                    {businessName}
                    <span className={`w-2 h-2 rounded-full ${isOpenNow ? "bg-emerald-400" : "bg-amber-400"} animate-pulse`}></span>
                  </h3>
                  <p className="text-zinc-400 text-xs">
                    {isOpenNow ? "Open Now" : "Currently Closed"} • {hoursToday}
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close chat window"
                onClick={() => setIsOpen(false)}
                className="w-11 h-11 sm:w-9 sm:h-9 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center text-zinc-300 hover:text-white transition-colors cursor-pointer flex-shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Quick Action Chips */}
            <div className="px-4 py-2 border-b border-white/5 flex gap-2 overflow-x-auto scrollbar-none text-[11px]">
              <button
                onClick={() => handleSendMessage("What are your business hours and location?")}
                className="px-2.5 py-1 rounded-full bg-white/5 hover:bg-white/10 text-zinc-300 border border-white/5 whitespace-nowrap transition-colors"
              >
                🕒 Opening hours
              </button>
              <button
                onClick={() => handleSendMessage("I'd like to book an appointment.")}
                className="px-2.5 py-1 rounded-full bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 border border-emerald-500/20 whitespace-nowrap transition-colors"
              >
                📅 Book Appointment
              </button>
              <button
                onClick={() => handleSendMessage("What are your pricing packages?")}
                className="px-2.5 py-1 rounded-full bg-white/5 hover:bg-white/10 text-zinc-300 border border-white/5 whitespace-nowrap transition-colors"
              >
                💶 Pricing
              </button>
            </div>

            {/* Message Thread */}
            <div className="flex-1 p-4 overflow-y-auto space-y-3" aria-live="polite">
              {messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex gap-2.5 ${m.sender === "user" ? "justify-end" : "justify-start"}`}
                >
                  {m.sender === "ai" && (
                    <div className="w-7 h-7 rounded-full bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 flex-shrink-0 mt-0.5">
                      <Sparkles className="w-3.5 h-3.5" />
                    </div>
                  )}
                  <div className="max-w-[80%] flex flex-col gap-1">
                    <div
                      className={`p-3 rounded-2xl text-xs leading-relaxed ${
                        m.sender === "user"
                          ? "bg-emerald-500 text-black font-medium rounded-tr-sm"
                          : "bg-white/5 border border-white/10 text-zinc-200 rounded-tl-sm"
                      }`}
                    >
                      {m.text}
                      {m.sender === "ai" && m.sources && m.sources.length > 0 && (
                        <div className="mt-2 pt-1.5 border-t border-white/10 flex flex-wrap gap-1">
                          {m.sources.slice(0, 3).map((src, idx) => (
                            <span
                              key={idx}
                              className="inline-flex items-center px-1.5 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/20 text-[10px] text-emerald-300"
                            >
                              Source: {src}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    <span className="text-[11px] text-zinc-400 px-1">
                      {m.timestamp}
                    </span>
                  </div>
                </div>
              ))}
              {isLoading && (
                <div className="flex gap-2.5 items-center text-zinc-400 text-xs pl-2">
                  <Sparkles className="w-3.5 h-3.5 text-emerald-400 animate-spin" />
                  <span>AI Assistant is typing...</span>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Input Bar */}
            <div className="p-3 bg-canvas border-t border-white/10">
              {showContactForm && !contactSaved && (
                <div className="mb-2.5 p-2.5 rounded-xl bg-white/5 border border-white/10 space-y-2 text-[11px]">
                  <div className="flex items-center justify-between text-zinc-200 font-medium">
                    <span>Optional: share contact details for follow-up</span>
                    <button
                      type="button"
                      onClick={() => setShowContactForm(false)}
                      className="text-zinc-400 hover:text-white cursor-pointer"
                    >
                      Hide
                    </button>
                  </div>
                  <input
                    type="text"
                    value={visitorName}
                    onChange={(e) => setVisitorName(e.target.value)}
                    placeholder="Your name"
                    className="w-full px-2.5 py-2 rounded-lg bg-black/40 border border-white/10 text-base sm:text-xs text-white placeholder-zinc-500 outline-none"
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    <input
                      type="email"
                      value={visitorEmail}
                      onChange={(e) => setVisitorEmail(e.target.value)}
                      placeholder="Email"
                      className="w-full px-2.5 py-2 rounded-lg bg-black/40 border border-white/10 text-base sm:text-xs text-white placeholder-zinc-500 outline-none"
                    />
                    <input
                      type="tel"
                      value={visitorPhone}
                      onChange={(e) => setVisitorPhone(e.target.value)}
                      placeholder="Phone"
                      className="w-full px-2.5 py-2 rounded-lg bg-black/40 border border-white/10 text-base sm:text-xs text-white placeholder-zinc-500 outline-none"
                    />
                  </div>
                  <label className="flex items-start gap-2 text-zinc-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={consentToContact}
                      onChange={(e) => setConsentToContact(e.target.checked)}
                      className="mt-0.5 accent-emerald-500"
                    />
                    <span>I agree to be contacted about my inquiry.</span>
                  </label>
                </div>
              )}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSendMessage();
                }}
                className="flex items-center gap-2 bg-white/5 border border-white/10 rounded-2xl px-3 py-1.5 focus-within:border-emerald-500/40 transition-colors"
              >
                <input
                  type="text"
                  aria-label="Type a message"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder="Type a message..."
                  className="bg-transparent border-none text-base sm:text-xs text-white placeholder-zinc-400 outline-none flex-1 min-w-0 py-1.5"
                />
                <button
                  type="submit"
                  aria-label="Send message"
                  disabled={!inputText.trim() || isLoading}
                  className="w-11 h-11 sm:w-9 sm:h-9 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 disabled:hover:bg-emerald-500 text-black flex items-center justify-center transition-all flex-shrink-0 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>
              <div className="flex justify-between items-center text-[11px] text-zinc-400 px-1 pt-1.5">
                {contactSaved ? (
                  <span className="text-emerald-300">Contact preferences saved</span>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowContactForm((v) => !v)}
                    className="text-zinc-300 hover:text-emerald-300 underline-offset-2 hover:underline cursor-pointer"
                  >
                    {showContactForm ? "Chat anonymously" : "Request follow-up"}
                  </button>
                )}
                <span className="text-emerald-300/90">Replies typically under 5s</span>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Trigger Floating Pill */}
      <motion.button
        type="button"
        aria-expanded={isOpen}
        aria-label={isOpen ? "Close chat assistant" : "Open chat with AI concierge"}
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.95 }}
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-3 px-5 py-3.5 bg-gradient-to-r from-emerald-500 to-teal-500 text-black font-bold text-sm rounded-full shadow-lg shadow-emerald-500/20 border border-emerald-400/40 hover:brightness-110 transition-all cursor-pointer"
      >
        <MessageSquare className="w-5 h-5" />
        <span>Chat with AI Concierge</span>
      </motion.button>
    </div>
  );
}
