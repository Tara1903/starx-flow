"use client";

import React, { useEffect, useRef, useState, useCallback, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useUIStore } from "@/store/uiStore";
import { useAuthStore } from "@/store/authStore";
import { StarXCoreCanvas } from "./spatial/StarXCoreCanvas";
import { useMagneticButton } from "@/lib/motion/MagneticController";
import { StarXFlowMobileStage } from "./StarXFlowMobileStage";
import { ActionSmartphone } from "./ActionSmartphoneShowcase";
import { InteractiveAiPlayground } from "./InteractiveAiPlayground";
import { HowItWorksFlowSection } from "./HowItWorksFlowSection";
import { PromoVideoModal } from "./modals/PromoVideoModal";
import { Footer } from "./Footer";
import {
  buildHeroCalendarGrid,
  formatClock24,
  formatMonthOnly,
  formatMonthYear,
  formatShortWeekdayDate,
  getAvailableHeroSchedule,
  parseLocalDateKey,
  toLocalDateKey,
  type HeroCalendarCell,
} from "@/lib/scheduling/heroSchedule";

/* ─────────────────────────────────────────────────────────────────────────────
   STATIC DATA DEFINITIONS FROM STARX FLOW RUNTIME
   ───────────────────────────────────────────────────────────────────────────── */

const workflowTabsData: Record<string, {
  sideTitle: string;
  sideDesc: string;
  phoneHeader: string;
  phoneStatus: string;
  incomingText: string;
  botPrompt: string;
  confirmedTitle: string;
}> = {
  whatsapp: {
    sideTitle: '24/7 WhatsApp Bookings',
    sideDesc: 'Turn enquiries into confirmed appointments automatically, anytime, day or night.',
    phoneHeader: 'Your Business',
    phoneStatus: 'Online',
    incomingText: 'Hi! Can I book a consultation?',
    botPrompt: 'Sure! Here are the available slots:',
    confirmedTitle: 'Booking Confirmed'
  },
  ai: {
    sideTitle: 'AI-Powered Client Triage',
    sideDesc: 'Instantly answer FAQs, qualify service needs, and recommend the right specialist in natural language.',
    phoneHeader: 'StarX AI Concierge',
    phoneStatus: 'AI Active • Instant Reply',
    incomingText: 'Do you have evening slots this week?',
    botPrompt: 'Yes! I found 3 priority openings for you:',
    confirmedTitle: 'AI Triage Complete'
  },
  scheduling: {
    sideTitle: 'Multi-Staff Calendar Sync',
    sideDesc: 'Real-time two-way sync across Google, Outlook, and staff rosters with zero double-bookings.',
    phoneHeader: 'Smart Scheduler',
    phoneStatus: '4 Providers Synced',
    incomingText: 'Can I reschedule to Tuesday?',
    botPrompt: 'Tap a verified conflict-free slot below:',
    confirmedTitle: 'Calendar Synced'
  },
  crm: {
    sideTitle: 'Unified Service CRM & History',
    sideDesc: 'Every chat, intake form, booking note, and visit audit trail linked automatically to one client profile.',
    phoneHeader: 'Client CRM Profile',
    phoneStatus: '100% Direct Ownership',
    incomingText: 'Same treatment as my last visit please!',
    botPrompt: 'Loaded your preferences! Pick a time:',
    confirmedTitle: 'CRM Record Updated'
  }
};

const challengeInsights = [
  { title: 'Missed enquiries eliminated', desc: 'StarX Flow responds on WhatsApp in under 2 seconds, 24/7—capturing 100% of after-hours leads.', nodeIdx: 2 },
  { title: 'Manual bookings automated', desc: 'Clients pick live slots directly inside WhatsApp without back-and-forth phone calls.', nodeIdx: 0 },
  { title: 'Scheduling conflicts prevented', desc: 'Real-time multi-provider calendar locking guarantees zero double-bookings.', nodeIdx: 4 },
  { title: 'No-shows reduced by 78%', desc: 'Automated WhatsApp reminders and 1-tap rescheduling keep your daily roster full.', nodeIdx: 5 }
];

const capabilityDetails = [
  { title: '24/7 WhatsApp Bookings', subtitle: 'Native conversational booking flow inside WhatsApp with instant slot selection and calendar locking.' },
  { title: 'No-Show Prevention', subtitle: 'Automated 24h and 2h WhatsApp reminders with one-tap confirmation or instant waitlist backfill.' },
  { title: 'Google Review Booster', subtitle: 'Automatically sends a personalized review link via WhatsApp 1 hour after appointment completion.' },
  { title: 'Staff Calendar Sync', subtitle: 'Two-way real-time sync with Google Calendar and Microsoft Outlook for every team member.' },
  { title: 'WhatsApp Intake Forms', subtitle: 'Collect client preferences, consent forms, and consultation notes right inside the chat thread.' },
  { title: 'Unified Service CRM & Audit Trail', subtitle: 'Complete chronological history of every message, booking, provider note, and visit outcome.' }
];

export function StarXFlowLanding() {
  const router = useRouter();
  const { openLogin, openSignup } = useUIStore();
  const { isLoggedIn } = useAuthStore();
  const heroGetStartedRef = useMagneticButton<HTMLButtonElement>({ strength: 0.8 });

  const [now, setNow] = useState<Date>(() => new Date(2026, 10, 25, 10, 0, 0, 0));
  const [isClockReady, setIsClockReady] = useState(false);
  const [viewYear, setViewYear] = useState(2026);
  const [viewMonth, setViewMonth] = useState(10);
  const [selectedDateKey, setSelectedDateKey] = useState('2026-11-25');
  const [selectedSlot, setSelectedSlot] = useState('Wed, 11:00 AM');
  const [activeWorkflowTab, setActiveWorkflowTab] = useState('whatsapp');
  const [activeProvider, setActiveProvider] = useState('Dr. Elena');
  const [beamPulsing, setBeamPulsing] = useState(false);
  const [actionSyncNote, setActionSyncNote] = useState('Google Calendar & WhatsApp Synced');
  const [activeChallengeIdx, setActiveChallengeIdx] = useState(0);
  const [activeOrbitalIdx, setActiveOrbitalIdx] = useState(0);
  const [promoVideoOpen, setPromoVideoOpen] = useState(false);

  const beamPulseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const currentWorkflowTabData = workflowTabsData[activeWorkflowTab] || workflowTabsData.whatsapp;

  const triggerActionPulse = useCallback((summary?: string) => {
    if (summary) setActionSyncNote(summary);
    setBeamPulsing(true);
    if (beamPulseTimerRef.current) clearTimeout(beamPulseTimerRef.current);
    beamPulseTimerRef.current = setTimeout(() => setBeamPulsing(false), 950);
  }, []);

  const appStateRef = useRef({
    selectedDateKey: '2026-11-25',
    selectedSlot: 'Wed, 11:00 AM',
    selectedFullSlot: 'Nov 25 • Wed, 11:00 AM',
    activeWorkflowTab: 'whatsapp',
    activeOrbitalNode: 0,
    renderMode: 'hybrid'
  });

  const calendarCells = useMemo(
    () => buildHeroCalendarGrid(viewYear, viewMonth, now),
    [viewYear, viewMonth, now]
  );

  const heroSchedule = useMemo(
    () => getAvailableHeroSchedule(selectedDateKey, now),
    [selectedDateKey, now]
  );

  const activeSlotObj = useMemo(
    () => heroSchedule.slots.find((s) => s.shortLabel === selectedSlot) || heroSchedule.slots[0] || null,
    [heroSchedule.slots, selectedSlot]
  );

  const activeSlotLabel = activeSlotObj?.shortLabel || selectedSlot;
  const activeSlotFullLabel = activeSlotObj?.fullLabel || appStateRef.current.selectedFullSlot;
  const canPrevMonth = viewYear * 12 + viewMonth > now.getFullYear() * 12 + now.getMonth();
  const canNextMonth = viewYear * 12 + viewMonth < now.getFullYear() * 12 + now.getMonth() + 6;

  useEffect(() => {
    appStateRef.current.selectedDateKey = selectedDateKey;
    appStateRef.current.selectedSlot = activeSlotLabel;
    appStateRef.current.selectedFullSlot = activeSlotFullLabel;
  }, [selectedDateKey, activeSlotLabel, activeSlotFullLabel]);

  const toastTimerRef = useRef<NodeJS.Timeout | null>(null);
  const spatialMotionRef = useRef<{
    targetX: number;
    targetY: number;
    currentX: number;
    currentY: number;
    cursorX: number;
    cursorY: number;
    ringX: number;
    ringY: number;
    reducedMotion: boolean;
    rafId: number | null;
  }>({
    targetX: 0,
    targetY: 0,
    currentX: 0,
    currentY: 0,
    cursorX: 720,
    cursorY: 380,
    ringX: 720,
    ringY: 380,
    reducedMotion: false,
    rafId: null
  });

  const checkReducedMotionPreference = useCallback(() => {
    if (typeof document === 'undefined') return false;
    if (document.body.classList.contains('force-motion-enabled')) {
      return false;
    }
    if (document.body.classList.contains('reduced-motion-forced')) {
      return true;
    }
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return true;
    }
    return false;
  }, []);

  const showToast = useCallback((msg: string) => {
    if (typeof document === 'undefined') return;
    const toast = document.getElementById('starx-toast');
    const text = document.getElementById('toast-text');
    if (!toast || !text) return;
    text.textContent = msg;
    toast.classList.remove('hidden');
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      hideToast();
    }, 3400);
  }, []);

  const hideToast = useCallback(() => {
    if (typeof document === 'undefined') return;
    const toast = document.getElementById('starx-toast');
    if (toast) toast.classList.add('hidden');
  }, []);

  const triggerCardConfirmationPulse = useCallback(() => {
    if (typeof document === 'undefined') return;
    ['action-confirmed-card', 'hero-ai-card'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) {
        el.style.transform = 'scale(1.03)';
        setTimeout(() => {
          el.style.transform = '';
        }, 220);
      }
    });
  }, []);

  const selectTimeSlot = useCallback((slotName: string) => {
    const matched = heroSchedule.slots.find((s) => s.shortLabel === slotName);
    const fullLabel = matched?.fullLabel || slotName;
    setSelectedSlot(slotName);
    appStateRef.current.selectedSlot = slotName;
    appStateRef.current.selectedFullSlot = fullLabel;
    triggerCardConfirmationPulse();
    showToast('Appointment slot updated to: ' + fullLabel);
  }, [heroSchedule.slots, triggerCardConfirmationPulse, showToast]);

  const handleSelectCalendarDate = useCallback(
    (cell: HeroCalendarCell) => {
      if (cell.isPast) {
        showToast('Past dates cannot be booked — select today or a future date.');
        return;
      }

      const targetDate = parseLocalDateKey(cell.dateKey);
      setViewYear(targetDate.getFullYear());
      setViewMonth(targetDate.getMonth());
      setSelectedDateKey(cell.dateKey);

      const nextAvail = getAvailableHeroSchedule(cell.dateKey, now);
      const firstSlot = nextAvail.slots[0];
      if (firstSlot) {
        setSelectedSlot(firstSlot.shortLabel);
        appStateRef.current.selectedSlot = firstSlot.shortLabel;
        appStateRef.current.selectedFullSlot = firstSlot.fullLabel;
      }
      appStateRef.current.selectedDateKey = cell.dateKey;
      triggerCardConfirmationPulse();
      showToast(`${formatShortWeekdayDate(targetDate)} • ${nextAvail.statusNote}`);
    },
    [now, triggerCardConfirmationPulse, showToast]
  );

  const handleShiftMonth = useCallback(
    (delta: -1 | 1) => {
      const minAbsMonth = now.getFullYear() * 12 + now.getMonth();
      const maxAbsMonth = minAbsMonth + 6;
      const targetAbs = viewYear * 12 + viewMonth + delta;
      if (targetAbs < minAbsMonth || targetAbs > maxAbsMonth) return;
      const nextYear = Math.floor(targetAbs / 12);
      const nextMonth = targetAbs % 12;
      setViewYear(nextYear);
      setViewMonth(nextMonth);
    },
    [now, viewYear, viewMonth]
  );

  const selectWorkflowTab = useCallback((tabKey: string) => {
    setActiveWorkflowTab(tabKey);
    if (!workflowTabsData[tabKey] || typeof document === 'undefined') return;
    appStateRef.current.activeWorkflowTab = tabKey;

    ['whatsapp', 'ai', 'scheduling', 'crm'].forEach((k) => {
      const btn = document.getElementById('tab-btn-' + k);
      if (btn) {
        if (k === tabKey) btn.classList.add('active');
        else btn.classList.remove('active');
      }
    });

    const noteMap: Record<string, string> = {
      whatsapp: 'Google Calendar & WhatsApp Synced',
      ai: '24/7 AI Concierge Active',
      scheduling: `Two-Way Sync • ${activeProvider}`,
      crm: 'Audit Trail & Waiver Linked',
    };
    triggerActionPulse(noteMap[tabKey] || 'Synced');
  }, [activeProvider, triggerActionPulse]);

  const cycleWorkflowTab = useCallback(() => {
    const order = ['whatsapp', 'ai', 'scheduling', 'crm'];
    const nextIdx = (order.indexOf(appStateRef.current.activeWorkflowTab) + 1) % order.length;
    selectWorkflowTab(order[nextIdx]);
    showToast('Switched workflow preview: ' + workflowTabsData[order[nextIdx]].sideTitle);
  }, [selectWorkflowTab, showToast]);

    const pulseAllNodes = useCallback(() => {
    if (typeof document === 'undefined') return;
    for (let i = 0; i < 6; i++) {
      const btn = document.getElementById('orbital-node-' + i);
      const beam = document.getElementById('orb-beam-' + i);
      if (btn) btn.classList.add('active');
      if (beam) {
        beam.setAttribute('stroke-opacity', '0.95');
        beam.setAttribute('stroke-width', '2.8');
      }
    }
    showToast('All 6 StarX operations synchronized in real time');
  }, [showToast]);

  const selectOrbitalNode = useCallback((idx: number, name?: string) => {
    setActiveOrbitalIdx(idx);
    if (typeof document === 'undefined') return;
    appStateRef.current.activeOrbitalNode = idx;
    for (let i = 0; i < 6; i++) {
      const btn = document.getElementById('orbital-node-' + i);
      const beam = document.getElementById('orb-beam-' + i);
      if (btn) {
        if (i === idx) btn.classList.add('active');
        else btn.classList.remove('active');
      }
      if (beam) {
        if (i === idx) {
          beam.style.opacity = '1';
          beam.style.stroke = 'var(--sx-selected)';
          beam.style.strokeWidth = '2.5';
        } else {
          beam.style.opacity = '0.38';
          beam.style.stroke = 'var(--sx-hover)';
          beam.style.strokeWidth = '1.8';
        }
      }
    }
    showToast('Active operation hub: ' + (name || ('Node ' + (idx + 1))));
  }, [showToast]);

  const highlightChallenge = useCallback((idx: number) => {
    setActiveChallengeIdx(idx);
    if (typeof document === 'undefined') return;
    for (let i = 0; i < 4; i++) {
      const card = document.getElementById('challenge-card-' + i);
      if (card) {
        if (i === idx) card.classList.add('active');
        else card.classList.remove('active');
      }
    }
    const info = challengeInsights[idx];
    if (info) {
      selectOrbitalNode(info.nodeIdx, info.title);
      showToast(info.title + ' — ' + info.desc);
    }
  }, [selectOrbitalNode, showToast]);

  const scrollToSection = useCallback((id: string) => {
    if (typeof document === 'undefined') return;
    const isMobile = window.innerWidth < 768;
    const mobileMappedId = id === 'hero-section' ? 'hero-mobile-section' :
      id === 'challenge-section' ? 'challenge-mobile-section' :
      id === 'action-section' ? 'action-mobile-section' :
      id === 'capabilities-section' ? 'capabilities-mobile-section' :
      id === 'pricing-section' ? 'pricing-mobile-section' : id;
    const targetId = isMobile ? mobileMappedId : id;
    const el = document.getElementById(targetId) || document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  const setRenderMode = useCallback((mode: string) => {
    if (typeof document === 'undefined') return;
    const stage = document.getElementById('starx-stage');
    const btnHybrid = document.getElementById('btn-mode-hybrid');
    const btnPure = document.getElementById('btn-mode-pure');
    if (!stage) return;
    if (mode === 'pure-css') {
      stage.classList.remove('mode-hybrid');
      stage.classList.add('mode-pure-css');
      if (btnPure) btnPure.classList.add('active');
      if (btnHybrid) btnHybrid.classList.remove('active');
      showToast('Render mode: Pure CSS Vector Geometry (Background image disabled)');
    } else {
      stage.classList.remove('mode-pure-css');
      stage.classList.add('mode-hybrid');
      if (btnHybrid) btnHybrid.classList.add('active');
      if (btnPure) btnPure.classList.remove('active');
      showToast('Render mode: Hybrid 3D Sanctuary (Fidelity aligned)');
    }
  }, [showToast]);

  const updateXrayOpacity = useCallback((val: string | number) => {
    if (typeof document === 'undefined') return;
    const img = document.getElementById('xray-ref-img');
    const pct = document.getElementById('xray-opacity-val');
    if (img) img.style.opacity = String(Number(val) / 100);
    if (pct) pct.textContent = val + '%';
  }, []);

  const openModal = useCallback((mode: string, planOrTitle?: string, customSubtitle?: string) => {
    // Check live authentication system
    if (mode === 'login') {
      if (isLoggedIn) {
        router.push('/dashboard');
        return;
      }
      if (openLogin) {
        openLogin();
        return;
      }
    }
    if (mode === 'signup') {
      if (isLoggedIn) {
        router.push('/dashboard');
        return;
      }
      if (openSignup) {
        openSignup();
        return;
      }
    }

    if (typeof document === 'undefined') return;
    const backdrop = document.getElementById('starx-modal-backdrop');
    const eyebrow = document.getElementById('modal-eyebrow');
    const title = document.getElementById('modal-title');
    const subtitle = document.getElementById('modal-subtitle');
    const nameGroup = document.getElementById('modal-name-group');
    const submitBtn = document.getElementById('modal-submit-btn');
    const successBox = document.getElementById('modal-success-box');
    const form = document.getElementById('modal-form');

    if (!backdrop) return;
    if (successBox) successBox.classList.add('hidden');
    if (form) form.classList.remove('hidden');

    if (mode === 'capability') {
      if (eyebrow) eyebrow.textContent = 'CORE CAPABILITY MODULE';
      if (title) title.textContent = planOrTitle || 'Capability Details';
      if (subtitle) subtitle.textContent = customSubtitle || 'Enterprise module specification and operational workflow configuration.';
      if (nameGroup) nameGroup.classList.remove('hidden');
      if (submitBtn) submitBtn.textContent = 'Enable This Module →';
    } else if (mode === 'login') {
      if (eyebrow) eyebrow.textContent = 'CLIENT & STAFF PORTAL';
      if (title) title.textContent = 'Access StarX Flow';
      if (subtitle) subtitle.textContent = 'Sign in to access your autonomous front desk, provider calendars, and client records.';
      if (nameGroup) nameGroup.classList.add('hidden');
      if (submitBtn) submitBtn.textContent = 'Sign In to Workspace →';
    } else {
      if (eyebrow) eyebrow.textContent = planOrTitle ? ('SELECTED: ' + planOrTitle.toUpperCase()) : 'STARX FLOW ENVIRONMENT';
      if (title) title.textContent = 'Run Your Business on One Flow';
      if (subtitle) subtitle.textContent = 'Connect your WhatsApp Business number, staff calendars, and customer CRM in under 3 minutes.';
      if (nameGroup) nameGroup.classList.remove('hidden');
      if (submitBtn) submitBtn.textContent = 'Start 14-Day Free Trial →';
    }

    backdrop.classList.remove('hidden');
    backdrop.classList.add('flex');
  }, [isLoggedIn, router, openLogin, openSignup]);

  const closeModal = useCallback(() => {
    if (typeof document === 'undefined') return;
    const backdrop = document.getElementById('starx-modal-backdrop');
    if (backdrop) {
      backdrop.classList.add('hidden');
      backdrop.classList.remove('flex');
    }
  }, []);

  const handleModalSubmit = useCallback((e: React.FormEvent) => {
    if (e && e.preventDefault) e.preventDefault();
    if (typeof document === 'undefined') return;
    const form = document.getElementById('modal-form');
    const successBox = document.getElementById('modal-success-box');
    const bizInput = (document.getElementById('modal-business-input') || document.getElementById('modal-biz-name')) as HTMLInputElement | null;
    const emailInput = (document.getElementById('modal-email-input') || document.getElementById('modal-email')) as HTMLInputElement | null;
    const successTitle = document.getElementById('modal-success-title');
    const successMsg = document.getElementById('modal-success-msg');

    const bizName = (bizInput && bizInput.value.trim()) ? bizInput.value.trim() : 'Your Business';
    const contact = (emailInput && emailInput.value.trim()) ? emailInput.value.trim() : 'your account';

    if (form) form.classList.add('hidden');
    if (successTitle) successTitle.textContent = bizName + ' is Connected!';
    if (successMsg) {
      successMsg.textContent = 'Confirmation sent to ' + contact + ' for ' + appStateRef.current.selectedFullSlot + '.';
    }
    if (successBox) successBox.classList.remove('hidden');

    const phoneHeader = document.getElementById('phone-header-title');
    if (phoneHeader) phoneHeader.textContent = bizName + ' AI Assistant';
    showToast('Live environment generated for ' + bizName + '!');
    setTimeout(() => {
      closeModal();
    }, 3200);
  }, [showToast, closeModal]);

  const openCapabilityDetail = useCallback((idx: number) => {
    const cap = capabilityDetails[idx];
    if (!cap) return;
    openModal('capability', cap.title, cap.subtitle);
  }, [openModal]);

  /* ─────────────────────────────────────────────────────────────────────────
     TOP-LEVEL INTERACTIVE HANDLERS AS REQUIRED BY PHASE 4.1 RUNTIME
     ───────────────────────────────────────────────────────────────────────── */

  const updateRoiCalculator = useCallback(() => {
    if (typeof document === 'undefined') return;
    const valInput = document.getElementById('roi-session-val') as HTMLInputElement | null;
    const callsInput = document.getElementById('roi-missed-calls') as HTMLInputElement | null;
    const valReadout = document.getElementById('roi-session-readout');
    const callsReadout = document.getElementById('roi-missed-readout');
    const recOut = document.getElementById('roi-monthly-recovery');
    const hrsOut = document.getElementById('roi-hours-saved');

    const sessionVal = valInput ? Number(valInput.value) : 80;
    const missedCalls = callsInput ? Number(callsInput.value) : 20;

    if (valReadout) valReadout.textContent = '$' + sessionVal;
    if (callsReadout) callsReadout.textContent = missedCalls + ' inquiries';

    const recovered = Math.round(sessionVal * missedCalls * 0.75);
    const hours = Math.round(missedCalls * 1.5);

    if (recOut) recOut.textContent = '$' + recovered.toLocaleString();
    if (hrsOut) hrsOut.textContent = hours + ' hrs/mo';
  }, []);

  const handleSarahDemoReply = useCallback((e: React.FormEvent) => {
    if (e && e.preventDefault) e.preventDefault();
    if (typeof document === 'undefined') return;
    const input = document.getElementById('sarah-demo-input') as HTMLInputElement | null;
    const thread = document.getElementById('sarah-demo-thread');
    const bannerText = document.getElementById('sarah-demo-confirmed-text');
    if (!input || !thread) return;
    const msg = input.value.trim() || 'Book 2:00 PM please';
    input.value = '';

    const userBubble = document.createElement('div');
    userBubble.className = 'max-w-[85%] rounded-2xl rounded-tl-sm bg-surface/90 border border-emerald-500/25 px-4 py-2.5 text-emerald-50 text-xs';
    userBubble.textContent = msg;
    thread.appendChild(userBubble);

    const botBubble = document.createElement('div');
    botBubble.className = 'max-w-[88%] ml-auto rounded-2xl rounded-tr-sm bg-emerald-900/50 border border-emerald-400/40 px-4 py-2.5 text-white text-xs';
    const chosenTime = msg.includes('10:30') ? '10:30 AM' : '2:00 PM';
    botBubble.innerHTML = 'Done! You are confirmed for a <strong>Deep Tissue Massage</strong> tomorrow at <strong>' + chosenTime + '</strong> with Sarah K. Calendar invite sent!';
    thread.appendChild(botBubble);
    thread.scrollTop = thread.scrollHeight;

    if (bannerText) {
      bannerText.textContent = 'Appointment confirmed — Sarah K., Deep Tissue, ' + chosenTime;
    }
    showToast('AI Receptionist confirmed slot: ' + chosenTime + ' with Sarah K.');
  }, [showToast]);

  const initSpatialMotionEngine = useCallback(() => {
    if (typeof window === 'undefined') return () => {};
    const stageInner = document.querySelector('.starx-stage-inner') as HTMLElement | null;
    const spatialMotion = spatialMotionRef.current;
    const finePointerMq = window.matchMedia('(hover: hover) and (pointer: fine)');

    const tickSpatialFrame = () => {
      spatialMotion.rafId = null;
      if (checkReducedMotionPreference() || !finePointerMq.matches || window.innerWidth < 768) {
        return;
      }

      spatialMotion.currentX += (spatialMotion.targetX - spatialMotion.currentX) * 0.1;
      spatialMotion.currentY += (spatialMotion.targetY - spatialMotion.currentY) * 0.1;

      const dx = Math.abs(spatialMotion.targetX - spatialMotion.currentX);
      const dy = Math.abs(spatialMotion.targetY - spatialMotion.currentY);
      const settled = dx < 0.002 && dy < 0.002;
      if (settled) {
        spatialMotion.currentX = spatialMotion.targetX;
        spatialMotion.currentY = spatialMotion.targetY;
      }

      document.documentElement.style.setProperty('--cam-x', spatialMotion.currentX.toFixed(4));
      document.documentElement.style.setProperty('--cam-y', spatialMotion.currentY.toFixed(4));

      if (!settled) {
        spatialMotion.rafId = requestAnimationFrame(tickSpatialFrame);
      }
    };

    const scheduleCameraFrame = () => {
      if (
        spatialMotion.rafId === null &&
        !checkReducedMotionPreference() &&
        finePointerMq.matches &&
        window.innerWidth >= 768
      ) {
        spatialMotion.rafId = requestAnimationFrame(tickSpatialFrame);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || checkReducedMotionPreference() || !finePointerMq.matches || window.innerWidth < 768) {
        return;
      }
      const vw = Math.max(window.innerWidth || document.documentElement.clientWidth || 1440, 320);
      const vh = Math.max(window.innerHeight || document.documentElement.clientHeight || 900, 320);
      spatialMotion.targetX = ((e.clientX / vw) - 0.5) * 2;
      spatialMotion.targetY = ((e.clientY / vh) - 0.5) * 2;

      if (stageInner) {
        const pctX = Math.round((e.clientX / vw) * 100);
        const pctY = Math.round((e.clientY / vh) * 100);
        stageInner.style.setProperty('--pointer-x', pctX + '%');
        stageInner.style.setProperty('--pointer-y', pctY + '%');
      }

      scheduleCameraFrame();
    };

    const onPointerLeaveWindow = () => {
      spatialMotion.targetX = 0;
      spatialMotion.targetY = 0;
      scheduleCameraFrame();
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerleave', onPointerLeaveWindow);

    const storySections = document.querySelectorAll(
      '#scene-legacy-hero-bridge, #scene-revenue-leakage, #scene-onboarding, #scene-operational-excellence, #scene-customer-segments, #scene-guarantees, #scene-pricing-comparison, #scene-faq, #scene-final-cta-footer'
    );
    storySections.forEach((sec) => {
      sec.classList.add('scroll-scene-reveal', 'scene-active');
    });

    let io: IntersectionObserver | null = null;
    if ('IntersectionObserver' in window) {
      io = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.remove('scene-entering');
            entry.target.classList.add('scene-active');
          }
        });
      }, { threshold: 0.08 });
      storySections.forEach((sec) => io!.observe(sec));
    }

    const onScroll = () => {
      if (checkReducedMotionPreference() || window.innerWidth < 768) return;
      const sy = window.scrollY || window.pageYOffset || 0;
      const maxScroll = Math.max(document.documentElement.scrollHeight - window.innerHeight, 1);
      const progress = Math.min(Math.max(sy / maxScroll, 0), 1);
      document.documentElement.style.setProperty('--scroll-progress', progress.toFixed(4));

      const heroSec = document.getElementById('hero-section');
      const challengeSec = document.getElementById('challenge-section');
      const actionSec = document.getElementById('action-section');
      if (heroSec) {
        heroSec.style.setProperty('--scene-offset', Math.min(sy * -0.04, 0).toFixed(1) + 'px');
      }
      if (challengeSec) {
        const offset = (sy - 450) * -0.03;
        challengeSec.style.setProperty('--scene-offset', Math.max(Math.min(offset, 14), -14).toFixed(1) + 'px');
      }
      if (actionSec) {
        const offset = (sy - 950) * -0.025;
        actionSec.style.setProperty('--scene-offset', Math.max(Math.min(offset, 12), -12).toFixed(1) + 'px');
      }
    };

    window.addEventListener('scroll', onScroll, { passive: true });

    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerleave', onPointerLeaveWindow);
      window.removeEventListener('scroll', onScroll);
      if (io) io.disconnect();
      if (spatialMotion.rafId) {
        cancelAnimationFrame(spatialMotion.rafId);
        spatialMotion.rafId = null;
      }
    };
  }, [checkReducedMotionPreference]);

  /* ─────────────────────────────────────────────────────────────────────────
     TOP-LEVEL MOUNT HOOK
     ───────────────────────────────────────────────────────────────────────── */

  // Mount-only live clock & visitor local date initialization
  useEffect(() => {
    const syncLiveClock = () => {
      const liveNow = new Date();
      const todayKey = toLocalDateKey(liveNow);
      const initialAvail = getAvailableHeroSchedule(todayKey, liveNow);
      setNow(liveNow);
      setIsClockReady(true);
      setViewYear(liveNow.getFullYear());
      setViewMonth(liveNow.getMonth());
      setSelectedDateKey(todayKey);
      if (initialAvail.slots[0]) {
        setSelectedSlot(initialAvail.slots[0].shortLabel);
        appStateRef.current.selectedSlot = initialAvail.slots[0].shortLabel;
        appStateRef.current.selectedFullSlot = initialAvail.slots[0].fullLabel;
      }
      appStateRef.current.selectedDateKey = todayKey;
    };

    syncLiveClock();
    const clockInterval = setInterval(() => {
      setNow(new Date());
    }, 30000);

    return () => clearInterval(clockInterval);
  }, []);

  useEffect(() => {
    // Expose runtime functions on window for complete parity with starx_flow.html
    if (typeof window !== 'undefined') {
      (window as any).selectTimeSlot = selectTimeSlot;
      (window as any).selectWorkflowTab = selectWorkflowTab;
      (window as any).cycleWorkflowTab = cycleWorkflowTab;
      (window as any).selectOrbitalNode = selectOrbitalNode;
      (window as any).pulseAllNodes = pulseAllNodes;
      (window as any).highlightChallenge = highlightChallenge;
      (window as any).openCapabilityDetail = openCapabilityDetail;
      (window as any).scrollToSection = scrollToSection;
      (window as any).setRenderMode = setRenderMode;
      (window as any).updateXrayOpacity = updateXrayOpacity;
      (window as any).openModal = openModal;
      (window as any).closeModal = closeModal;
      (window as any).hideToast = hideToast;
      (window as any).handleModalSubmit = handleModalSubmit;
      (window as any).updateRoiCalculator = updateRoiCalculator;
      (window as any).handleSarahDemoReply = handleSarahDemoReply;
      (window as any).initSpatialMotionEngine = initSpatialMotionEngine;
    }

    // 1. Initialize ROI calculator
    updateRoiCalculator();

    // 2. Initialize Spatial Motion Engine & Cursor Runtime
    const motionCleanup = initSpatialMotionEngine();

    return () => {
      if (motionCleanup) motionCleanup();
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      if (beamPulseTimerRef.current) clearTimeout(beamPulseTimerRef.current);
    };
  }, [
    updateRoiCalculator,
    initSpatialMotionEngine,
    selectTimeSlot,
    selectWorkflowTab,
    cycleWorkflowTab,
    selectOrbitalNode,
    pulseAllNodes,
    highlightChallenge,
    openCapabilityDetail,
    scrollToSection,
    setRenderMode,
    updateXrayOpacity,
    openModal,
    closeModal,
    hideToast,
    handleModalSubmit,
    handleSarahDemoReply,
  ]);

  return (
    <>


  {/* MAIN PROPORTIONAL 1440x2362 FULL-SCALE WEBSITE CANVAS (DESKTOP/TABLET >= 768px) */}
  <div className="starx-viewport-wrapper hidden md:block">
    <main id="starx-stage" className="starx-stage mode-hybrid">
      <div className="starx-stage-inner">

        {/* ========================================================================= */}
        {/* LAYER 0A: FULL-SCALE 1440x2362 3D SANCTUARY & PEDESTAL STUDIO RENDER      */}
        {/* ========================================================================= */}
        <img
          id="studio-env-img"
          src="/assets/starx_clean_env.webp"
          alt="StarX Flow 3D Sanctuary Environment"
          className="studio-env-img position-absolute inset-0 w-full h-full object-cover pointer-events-none select-none transition-opacity duration-300"
          style={{ position: 'absolute', inset: '0', width: '100%', height: '100%', zIndex: 1 } as React.CSSProperties}
        />
        {/* LAYER 0A-GLOW: HERO ARCHITECTURAL PORTAL AURORA & POINTER LIGHT */}
        <div id="hero-portal-aurora" className="hero-portal-aurora"></div>

        {/* LAYER 0C: REAL-TIME THREE.JS 3D SPATIAL CORE & ORBITAL RINGS */}
        <div
          id="hero-spatial-3d-canvas"
          className="pointer-events-none select-none"
          style={{
            position: 'absolute',
            top: '0',
            right: '0',
            width: '60%',
            height: '750px',
            zIndex: 2,
            opacity: 0.82,
            overflow: 'hidden'
          } as React.CSSProperties}
          aria-hidden="true"
        >
          <StarXCoreCanvas />
        </div>


        {/* ========================================================================= */}
        {/* LAYER 0B: PURE CSS/SVG ARCHITECTURAL SANCTUARY ENGINE (FOR PURE CSS MODE) */}
        {/* ========================================================================= */}
        <div className="pure-css-sanctuary" style={{ position: 'absolute', inset: '0', width: '100%', height: '100%', zIndex: 1, pointerEvents: 'none', background: 'radial-gradient(circle at 72% 16%, var(--sx-raised), transparent 65%), var(--gradient-midnight-atmosphere)' } as React.CSSProperties}>
          <svg viewBox="0 0 1440 2362" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ width: '100%', height: '100%' } as React.CSSProperties}>
            <defs>
              <radialGradient id="orbGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="var(--sx-selected)" stopOpacity="0.65"/>
                <stop offset="45%" stopColor="var(--sx-action)" stopOpacity="0.25"/>
                <stop offset="100%" stopColor="var(--sx-canvas)" stopOpacity="0"/>
              </radialGradient>
              <linearGradient id="waveEdge" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="var(--sx-hover)" stopOpacity="0.2"/>
                <stop offset="48%" stopColor="var(--crystal-mint)" stopOpacity="0.95"/>
                <stop offset="100%" stopColor="var(--sx-action)" stopOpacity="0.25"/>
              </linearGradient>
              <linearGradient id="pedestalGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="var(--sx-glass)"/>
                <stop offset="30%" stopColor="var(--sx-selected)"/>
                <stop offset="50%" stopColor="var(--frosted-silver)"/>
                <stop offset="70%" stopColor="var(--sx-hover)"/>
                <stop offset="100%" stopColor="var(--sx-glass)"/>
              </linearGradient>
            </defs>
            <circle cx="1116" cy="1035" r="240" fill="url(#orbGlow)"/>
            <ellipse cx="810" cy="605" rx="360" ry="85" fill="url(#orbGlow)"/>
            <ellipse cx="730" cy="1560" rx="340" ry="120" fill="url(#orbGlow)"/>
            <path d="M600 585 V285 A135 135 0 0 1 870 285 V585" stroke="url(#waveEdge)" strokeWidth="24" strokeOpacity="0.45"/>
            <ellipse cx="785" cy="612" rx="320" ry="24" fill="url(#pedestalGrad)" opacity="0.65"/>
            <path d="M0 760 C 330 725, 560 780, 720 860 C 830 695, 1070 730, 1440 748" stroke="url(#waveEdge)" strokeWidth="3.5"/>
            <path d="M0 1215 C 270 1230, 520 1240, 635 1120 C 725 1020, 710 885, 815 815 C 930 750, 1190 785, 1440 795" stroke="url(#waveEdge)" strokeWidth="5"/>
            <circle cx="1116" cy="1035" r="66" fill="var(--sx-raised)" stroke="var(--sx-selected)" strokeWidth="3"/>
            <path d="M1116 990 L1127 1024 L1161 1035 L1127 1046 L1116 1080 L1105 1046 L1071 1035 L1105 1024 Z" fill="var(--crystal-mint)"/>
            <path d="M0 1250 C 440 1228, 940 1228, 1440 1252" stroke="url(#waveEdge)" strokeWidth="2.5"/>
            <polygon points="482,1378 812,1382 952,1688 578,1702" fill="var(--sx-surface)" stroke="var(--sx-selected)" strokeWidth="5" opacity="0.9"/>
            <path d="M0 1672 C 300 1655, 480 1705, 730 1712 C 980 1720, 1150 1640, 1320 1740" stroke="url(#waveEdge)" strokeWidth="4"/>
            <path d="M0 1965 L1440 1965" stroke="url(#waveEdge)" strokeWidth="2.5"/>
          </svg>
        </div>

        {/* ========================================================================= */}
        {/* LAYER 1: TOP NAVIGATION BAR                                               */}
        {/* Unified global <Navbar /> rendered from ClientShell at fixed z-50         */}
        {/* ========================================================================= */}

        {/* ========================================================================= */}
        {/* SECTION 1: FULL-VIEWPORT HERO (y: 0..756 = 100vh on standard laptop)      */}
        {/* ========================================================================= */}
        <section id="hero-section"  style={{ position: 'relative', zIndex: 15 } as React.CSSProperties}>
          {/* Eyebrow */}
          <div
            id="hero-eyebrow"
            className="pos-auto font-mono"
            style={{ '--x': 72, '--y': 174, fontSize: 'calc(12 * var(--u))', fontWeight: 500, letterSpacing: 'calc(0.5 * var(--u))', color: 'var(--sx-selected)', whiteSpace: 'nowrap' } as React.CSSProperties}
          >
            AI Business Operating System
          </div>

          {/* Editorial Main Headline */}
          <h1
            className="pos-auto font-editorial m-0"
            style={{ '--x': 70, '--y': 198, fontSize: 'calc(74 * var(--u))', fontWeight: 400, lineHeight: '0.94', letterSpacing: 'calc(-0.8 * var(--u))', color: 'var(--sx-text)', whiteSpace: 'nowrap' } as React.CSSProperties}
          >
            <span style={{ display: 'block' } as React.CSSProperties}>Run Your Business</span>
            <span style={{ display: 'block', marginTop: 'calc(4 * var(--u))' } as React.CSSProperties}>
              on <strong style={{ fontWeight: 600, color: 'var(--sx-text)' } as React.CSSProperties}>One Flow</strong>
            </span>
          </h1>

          {/* Hero Subheadline */}
          <p
            className="pos-auto m-0"
            style={{ '--x': 72, '--y': 368, fontSize: 'calc(18.2 * var(--u))', lineHeight: '1.45', fontWeight: 400, color: 'color-mix(in srgb, var(--sx-text-support) 88%, transparent)' } as React.CSSProperties}
          >
            StarX Flow is an AI-powered Business Operating System<br/>
            designed for service businesses worldwide.
          </p>

          {/* Hero Primary CTA & Secondary CTA */}
          <button
            ref={heroGetStartedRef}
            id="btn-hero-get-started"
            type="button"
            onClick={() => openModal('signup', 'Full Suite')}
            className="pos btn-mint-pill flex items-center justify-center rounded-full"
            style={{ '--x': 69, '--y': 454, '--w': 158, '--h': 56, fontSize: 'calc(16.8 * var(--u))', gap: 'calc(7 * var(--u))' } as React.CSSProperties}
          >
            <span>Get Started</span>
            <span style={{ fontSize: 'calc(18 * var(--u))' } as React.CSSProperties}>→</span>
          </button>

          <button
            id="btn-hero-see-action"
            type="button"
            onClick={() => setPromoVideoOpen(true)}
            className="pos btn-glass-pill flex items-center justify-center rounded-full"
            style={{ '--x': 245, '--y': 454, '--w': 188, '--h': 56, fontSize: 'calc(16.5 * var(--u))', fontWeight: 500, gap: 'calc(9 * var(--u))' } as React.CSSProperties}
          >
            <span>See It in Action</span>
            <svg style={{ width: 'calc(21 * var(--u))', height: 'calc(21 * var(--u))', opacity: 0.92, flexShrink: 0 } as React.CSSProperties} viewBox="0 0 20 20" fill="none">
              <circle cx="10" cy="10" r="8.5" stroke="var(--sx-selected)" strokeWidth="1.3" strokeOpacity="0.7"/>
              <path d="M8.5 7L13 10L8.5 13V7Z" fill="var(--frosted-silver)"/>
            </svg>
          </button>

          {/* Hero Bottom Feature Strip */}
          <div
            className="pos-auto flex items-center"
            style={{ '--x': 72, '--y': 558, gap: 'calc(28 * var(--u))', fontSize: 'calc(15 * var(--u))', fontWeight: 500, color: 'color-mix(in srgb, var(--sx-text-support) 92%, transparent)', whiteSpace: 'nowrap' } as React.CSSProperties}
          >
            <button type="button" onClick={() => { selectWorkflowTab('whatsapp'); scrollToSection('action-section'); }} className="flex items-center hover:text-emerald-300 transition-colors bg-transparent border-0 p-0 cursor-pointer text-inherit" style={{ gap: 'calc(7.5 * var(--u))' } as React.CSSProperties}>
              <svg style={{ width: 'calc(19 * var(--u))', height: 'calc(19 * var(--u))', color: 'var(--sx-hover)' } as React.CSSProperties} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/>
              </svg>
              <span>WhatsApp Bookings</span>
            </button>

            <button type="button" onClick={() => { selectWorkflowTab('scheduling'); scrollToSection('action-section'); }} className="flex items-center hover:text-emerald-300 transition-colors bg-transparent border-0 p-0 cursor-pointer text-inherit" style={{ gap: 'calc(7.5 * var(--u))' } as React.CSSProperties}>
              <svg style={{ width: 'calc(19 * var(--u))', height: 'calc(19 * var(--u))', color: 'var(--sx-hover)' } as React.CSSProperties} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="3" y="4" width="18" height="18" rx="2" ry="2"/>
                <line x1="16" y1="2" x2="16" y2="6"/>
                <line x1="8" y1="2" x2="8" y2="6"/>
                <line x1="3" y1="10" x2="21" y2="10"/>
              </svg>
              <span>Scheduling</span>
            </button>

            <button type="button" onClick={() => { selectWorkflowTab('crm'); scrollToSection('action-section'); }} className="flex items-center hover:text-emerald-300 transition-colors bg-transparent border-0 p-0 cursor-pointer text-inherit" style={{ gap: 'calc(7.5 * var(--u))' } as React.CSSProperties}>
              <svg style={{ width: 'calc(20 * var(--u))', height: 'calc(20 * var(--u))', color: 'var(--sx-hover)' } as React.CSSProperties} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
                <circle cx="9" cy="7" r="4"/>
                <path d="M23 21v-2a4 4 0 0 0-3-3.87"/>
                <path d="M16 3.13a4 4 0 0 1 0 7.75"/>
              </svg>
              <span>Customer CRM</span>
            </button>
          </div>

          {/* ===================================================================== */}
          {/* HERO RIGHT: 3D FLOATING GLASS HUB CARDS                               */}
          {/* ===================================================================== */}

          {/* 1) BACK TABLET: BOOKINGS CALENDAR (left: 896, top: 171, w: 289, h: 348) */}
          <div
            id="hero-bookings-tablet"
            className="pos"
            style={{ '--x': 896, '--y': 171, '--w': 289, '--h': 348, pointerEvents: 'auto' } as React.CSSProperties}
          >
            {/* Small left sidebar icon + live local clock on tablet */}
            <div
              className="pos-auto flex flex-col items-center"
              style={{ '--x': 10, '--y': 54, gap: 'calc(4 * var(--u))', opacity: 0.88 } as React.CSSProperties}
            >
              <div style={{ width: 'calc(21 * var(--u))', height: 'calc(21 * var(--u))', borderRadius: 'calc(5 * var(--u))', border: 'calc(1.2 * var(--u)) solid rgba(167, 243, 208, 0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center' } as React.CSSProperties}>
                <svg style={{ width: 'calc(12 * var(--u))', height: 'calc(12 * var(--u))', color: 'var(--crystal-mint)' } as React.CSSProperties} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 3"/>
                </svg>
              </div>
              <span
                suppressHydrationWarning
                className="tabular-nums"
                style={{ fontSize: 'calc(9 * var(--u))', color: 'color-mix(in srgb, var(--sx-text-secondary) 82%, transparent)', fontWeight: 500 } as React.CSSProperties}
              >
                {formatClock24(now)}
              </span>
            </div>

            {/* Bookings Tablet Header */}
            <div
              className="pos-auto flex items-center"
              style={{ '--x': 74, '--y': 58, gap: 'calc(8 * var(--u))', transform: 'rotate(-4.5deg)', whiteSpace: 'nowrap' } as React.CSSProperties}
            >
              <div style={{ width: 'calc(25 * var(--u))', height: 'calc(25 * var(--u))', borderRadius: 'calc(6 * var(--u))', background: 'color-mix(in srgb, var(--sx-hover) 22%, transparent)', border: 'calc(1.2 * var(--u)) solid rgba(110, 231, 183, 0.58)', display: 'flex', alignItems: 'center', justifyContent: 'center' } as React.CSSProperties}>
                <svg style={{ width: 'calc(15 * var(--u))', height: 'calc(15 * var(--u))', color: 'var(--sx-selected)' } as React.CSSProperties} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                  <rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>
                </svg>
              </div>
              <span style={{ fontSize: 'calc(17 * var(--u))', fontWeight: 600, color: 'var(--sx-text)', letterSpacing: 'calc(-0.2 * var(--u))' } as React.CSSProperties}>
                Bookings
              </span>
            </div>

            {/* Interactive Month Switcher Header */}
            <div
              className="pos flex items-center justify-between"
              style={{ '--x': 112, '--y': 108, '--w': 154, '--h': 20, transform: 'rotate(-1.5deg)' } as React.CSSProperties}
            >
              <button
                type="button"
                aria-label="Previous month"
                disabled={!canPrevMonth}
                onClick={() => handleShiftMonth(-1)}
                style={{
                  width: 'calc(18 * var(--u))',
                  height: 'calc(18 * var(--u))',
                  borderRadius: '999px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: canPrevMonth ? '#a7f3d0' : 'rgba(167, 243, 208, 0.25)',
                  background: canPrevMonth ? 'rgba(52, 211, 153, 0.14)' : 'transparent',
                  cursor: canPrevMonth ? 'pointer' : 'not-allowed',
                  fontSize: 'calc(11 * var(--u))',
                  lineHeight: 1,
                } as React.CSSProperties}
              >
                ‹
              </button>
              <span
                suppressHydrationWarning
                style={{ fontSize: 'calc(11.4 * var(--u))', fontWeight: 600, color: 'color-mix(in srgb, var(--sx-text-support) 94%, transparent)', whiteSpace: 'nowrap' } as React.CSSProperties}
              >
                {formatMonthYear(viewYear, viewMonth)}
              </span>
              <button
                type="button"
                aria-label="Next month"
                disabled={!canNextMonth}
                onClick={() => handleShiftMonth(1)}
                style={{
                  width: 'calc(18 * var(--u))',
                  height: 'calc(18 * var(--u))',
                  borderRadius: '999px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: canNextMonth ? '#a7f3d0' : 'rgba(167, 243, 208, 0.25)',
                  background: canNextMonth ? 'rgba(52, 211, 153, 0.14)' : 'transparent',
                  cursor: canNextMonth ? 'pointer' : 'not-allowed',
                  fontSize: 'calc(11 * var(--u))',
                  lineHeight: 1,
                } as React.CSSProperties}
              >
                ›
              </button>
            </div>

            {/* Interactive 7-Column Live Calendar Grid (S M T W T F S) */}
            <div
              id="hero-calendar-grid"
              className="pos"
              style={{
                '--x': 112,
                '--y': 132,
                '--w': 154,
                '--h': 186,
                display: 'grid',
                gridTemplateColumns: 'repeat(7, 1fr)',
                alignItems: 'center',
                justifyItems: 'center',
                fontSize: 'calc(9.5 * var(--u))',
                rowGap: 'calc(2 * var(--u))',
              } as React.CSSProperties}
            >
              {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((dow, i) => (
                <div
                  key={`dow-${i}`}
                  style={{
                    fontSize: 'calc(8.4 * var(--u))',
                    fontWeight: 600,
                    color: i === 0 ? 'rgba(167, 243, 208, 0.45)' : 'rgba(167, 243, 208, 0.72)',
                    paddingBottom: 'calc(2 * var(--u))',
                  } as React.CSSProperties}
                >
                  {dow}
                </div>
              ))}
              {calendarCells.map((cell) => {
                const isSelected = cell.dateKey === selectedDateKey;
                const disabled = cell.isPast;
                let color = 'rgba(236, 253, 245, 0.92)';
                let background = 'transparent';
                let border = 'none';
                let boxShadow = 'none';
                let fontWeight: number | string = 500;
                let opacity = 1;

                if (!cell.isCurrentMonth) {
                  opacity = cell.isPast ? 0.55 : 0.68;
                  color = 'rgba(187, 247, 208, 0.85)';
                } else if (cell.isPast) {
                  opacity = 0.72;
                  color = 'rgba(220, 252, 231, 0.86)';
                } else if (isSelected) {
                  background = 'radial-gradient(circle at 35% 30%, #6ee7b7 0%, #22c55e 75%, #15803d 100%)';
                  color = '#032014';
                  fontWeight = 700;
                  boxShadow = '0 0 calc(11 * var(--u)) rgba(74, 222, 128, 0.78)';
                } else if (cell.isToday) {
                  background = 'rgba(34, 197, 94, 0.18)';
                  border = 'calc(1.2 * var(--u)) solid rgba(110, 231, 183, 0.9)';
                  color = '#a7f3d0';
                  fontWeight = 700;
                } else if (cell.isClosedDay) {
                  color = 'rgba(209, 250, 229, 0.78)';
                }

                return (
                  <button
                    key={cell.dateKey}
                    type="button"
                    disabled={disabled}
                    aria-label={`${cell.dateKey}${cell.isToday ? ' (Today)' : ''}${cell.isClosedDay ? ' (Closed Sunday)' : ''}`}
                    aria-pressed={isSelected}
                    title={
                      cell.isPast
                        ? `${cell.dateKey} (Past date)`
                        : cell.isClosedDay
                          ? `${cell.dateKey} (Closed Sunday — click for Monday slots)`
                          : cell.isToday
                            ? `Today (${cell.dateKey})`
                            : `Check slots for ${cell.dateKey}`
                    }
                    onClick={() => handleSelectCalendarDate(cell)}
                    className="tabular-nums transition-transform hover:scale-110"
                    style={{
                      width: 'calc(18.5 * var(--u))',
                      height: 'calc(18.5 * var(--u))',
                      borderRadius: '999px',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: 'calc(8.9 * var(--u))',
                      lineHeight: 1,
                      cursor: disabled ? 'not-allowed' : 'pointer',
                      color,
                      background,
                      border,
                      boxShadow,
                      fontWeight,
                      opacity,
                    } as React.CSSProperties}
                  >
                    {cell.day}
                  </button>
                );
              })}
            </div>

            {/* Subtle footer status / jump to today control */}
            <div
              className="pos flex items-center justify-between"
              style={{ '--x': 112, '--y': 324, '--w': 154, '--h': 18 } as React.CSSProperties}
            >
              <span
                suppressHydrationWarning
                style={{ fontSize: 'calc(8.2 * var(--u))', color: 'color-mix(in srgb, var(--crystal-mint) 78%, transparent)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' } as React.CSSProperties}
              >
                {selectedDateKey === toLocalDateKey(now) ? 'Live today' : `Selected: ${formatShortWeekdayDate(parseLocalDateKey(selectedDateKey))}`}
              </span>
              {selectedDateKey !== toLocalDateKey(now) && (
                <button
                  type="button"
                  onClick={() => handleSelectCalendarDate({
                    dateKey: toLocalDateKey(now),
                    day: now.getDate(),
                    isCurrentMonth: true,
                    isPast: false,
                    isToday: true,
                    isClosedDay: now.getDay() === 0,
                  })}
                  style={{
                    fontSize: 'calc(8 * var(--u))',
                    fontWeight: 600,
                    color: 'var(--sx-selected)',
                    background: 'color-mix(in srgb, var(--sx-action) 16%, transparent)',
                    border: 'calc(0.8 * var(--u)) solid rgba(110, 231, 183, 0.45)',
                    borderRadius: '999px',
                    padding: 'calc(1.5 * var(--u)) calc(6 * var(--u))',
                    cursor: 'pointer',
                    flexShrink: 0,
                  } as React.CSSProperties}
                >
                  Today
                </button>
              )}
            </div>
          </div>

          {/* 2) FRONT-LEFT CARD: WHATSAPP FLOATING GLASS CARD (left: 742, top: 274, w: 262, h: 317) */}
          <div
            id="hero-whatsapp-card"
            className="pos glass-shell"
            style={{ '--x': 742, '--y': 274, '--w': 262, '--h': 317, borderRadius: 'calc(24 * var(--u))', padding: 'calc(20 * var(--u))' } as React.CSSProperties}
          >
            {/* WhatsApp Card Header */}
            <div className="flex items-center" style={{ gap: 'calc(11 * var(--u))', marginTop: 'calc(2 * var(--u))' } as React.CSSProperties}>
              <div style={{ width: 'calc(32 * var(--u))', height: 'calc(32 * var(--u))', borderRadius: '999px', background: 'radial-gradient(circle at 30% 30%, #25D366 0%, #128C7E 65%, #075E54 100%)', boxShadow: '0 0 calc(14 * var(--u)) rgba(37, 211, 102, 0.24)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 } as React.CSSProperties}>
                <svg style={{ width: 'calc(18 * var(--u))', height: 'calc(18 * var(--u))', color: 'var(--sx-text)' } as React.CSSProperties} viewBox="0 0 24 24" fill="currentColor">
                  <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91C2.13 13.66 2.59 15.36 3.45 16.86L2.05 22L7.3 20.62C8.75 21.41 10.38 21.83 12.04 21.83C17.5 21.83 21.95 17.38 21.95 11.92C21.95 9.27 20.92 6.78 19.05 4.91C17.18 3.03 14.69 2 12.04 2M12.05 3.67C14.25 3.67 16.31 4.53 17.87 6.09C19.42 7.65 20.28 9.72 20.28 11.92C20.28 16.46 16.58 20.15 12.04 20.15C10.56 20.15 9.11 19.76 7.85 19L7.55 18.83L4.43 19.65L5.26 16.61L5.06 16.29C4.24 15 3.8 13.47 3.8 11.91C3.81 7.37 7.5 3.67 12.05 3.67M8.53 7.33C8.37 7.33 8.1 7.39 7.87 7.64C7.65 7.89 7 8.5 7 9.71C7 10.93 7.89 12.1 8 12.27C8.14 12.44 9.76 14.94 12.25 16C12.84 16.27 13.3 16.42 13.66 16.53C14.25 16.72 14.79 16.69 15.22 16.63C15.7 16.56 16.68 16.03 16.89 15.45C17.1 14.87 17.1 14.38 17.04 14.27C16.97 14.17 16.81 14.11 16.56 14C16.31 13.86 15.09 13.26 14.87 13.18C14.64 13.1 14.5 13.06 14.31 13.3C14.15 13.55 13.67 14.11 13.53 14.27C13.38 14.44 13.24 14.46 13 14.34C12.74 14.21 11.94 13.95 11 13.11C10.26 12.45 9.77 11.64 9.62 11.39C9.5 11.15 9.61 11 9.73 10.89C9.84 10.78 10 10.6 10.1 10.45C10.23 10.31 10.27 10.2 10.35 10.04C10.43 9.87 10.39 9.73 10.33 9.61C10.27 9.5 9.77 8.26 9.56 7.77C9.36 7.29 9.16 7.35 9 7.34C8.86 7.34 8.7 7.33 8.53 7.33Z"/>
                </svg>
              </div>
              <span style={{ fontSize: 'calc(17 * var(--u))', fontWeight: 600, color: 'var(--sx-text)' } as React.CSSProperties}>WhatsApp</span>
            </div>

            {/* Incoming Message Bubble */}
            <div
              style={{ marginTop: 'calc(16 * var(--u))', width: 'calc(210 * var(--u))', background: 'color-mix(in srgb, var(--sx-surface) 85%, transparent)', border: 'calc(1.1 * var(--u)) solid rgba(110, 231, 183, 0.32)', borderRadius: 'calc(14 * var(--u))', padding: 'calc(10 * var(--u)) calc(13 * var(--u))', boxShadow: '0 calc(4 * var(--u)) calc(12 * var(--u)) rgba(0, 0, 0, 0.4)' } as React.CSSProperties}
            >
              <div style={{ fontSize: 'calc(13.4 * var(--u))', lineHeight: '1.34', color: 'var(--sx-text)', fontWeight: 400 } as React.CSSProperties}>
                Hi! Can I book an<br/>appointment for this week?
              </div>
            </div>

            {/* Outgoing Reply Bubble + Interactive Slot Pills (fitted cleanly inside card) */}
            <div
              style={{ marginTop: 'calc(10 * var(--u))', marginLeft: 'calc(36 * var(--u))', width: 'calc(184 * var(--u))', background: 'color-mix(in srgb, var(--sx-glass) 90%, transparent)', border: 'calc(1.1 * var(--u)) solid rgba(110, 231, 183, 0.38)', borderRadius: 'calc(14 * var(--u))', padding: 'calc(10 * var(--u)) calc(12 * var(--u))', boxShadow: '0 calc(4 * var(--u)) calc(14 * var(--u)) rgba(0, 0, 0, 0.4)' } as React.CSSProperties}
            >
              <div
                suppressHydrationWarning
                style={{ fontSize: 'calc(12.2 * var(--u))', lineHeight: '1.28', fontWeight: 500, color: 'var(--sx-text)', marginBottom: 'calc(9 * var(--u))', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' } as React.CSSProperties}
              >
                {heroSchedule.promptText}
              </div>

              {/* Dynamic Available Slot Buttons */}
              <div className="flex flex-col" style={{ gap: 'calc(6.5 * var(--u))' } as React.CSSProperties}>
                {heroSchedule.slots.map((slot) => {
                  const isActive = slot.shortLabel === activeSlotLabel;
                  return (
                    <button
                      key={slot.id}
                      type="button"
                      data-slot={slot.shortLabel}
                      onClick={() => selectTimeSlot(slot.shortLabel)}
                      className={`wa-slot-pill hero-slot-btn ${isActive ? 'active' : ''} flex items-center rounded-full`}
                      style={{ height: 'calc(27 * var(--u))', padding: '0 calc(11 * var(--u))', fontSize: 'calc(12.2 * var(--u))', fontWeight: 500, gap: 'calc(7 * var(--u))' } as React.CSSProperties}
                    >
                      <span style={{ width: 'calc(6 * var(--u))', height: 'calc(6 * var(--u))', borderRadius: '999px', background: isActive ? 'var(--sx-on-action)' : 'var(--sx-selected)', display: 'inline-block', flexShrink: 0 } as React.CSSProperties}></span>
                      <span suppressHydrationWarning className="tabular-nums">{slot.shortLabel}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 3) FRONT-RIGHT TOP CARD: AI ASSISTANT (left: 1163, top: 266, w: 211, h: 160) */}
          <div
            id="hero-ai-card"
            className="pos glass-shell"
            style={{ '--x': 1163, '--y': 266, '--w': 211, '--h': 160, borderRadius: 'calc(22 * var(--u))', padding: 'calc(20 * var(--u)) calc(18 * var(--u))' } as React.CSSProperties}
          >
            <div className="flex items-center" style={{ gap: 'calc(9 * var(--u))', marginTop: 'calc(8 * var(--u))', whiteSpace: 'nowrap' } as React.CSSProperties}>
              <svg style={{ width: 'calc(20 * var(--u))', height: 'calc(20 * var(--u))', color: 'var(--sx-selected)', flexShrink: 0 } as React.CSSProperties} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
                <circle cx="12" cy="7" r="4"/>
              </svg>
              <span style={{ fontSize: 'calc(15 * var(--u))', fontWeight: 500, color: 'var(--sx-text-support)' } as React.CSSProperties}>AI Assistant</span>
            </div>

            {/* Compact single-line status pill so it never wraps or overlaps Customer card */}
            <div
              id="hero-ai-status-box"
              style={{ marginTop: 'calc(14 * var(--u))', background: 'color-mix(in srgb, var(--sx-surface) 88%, transparent)', border: 'calc(1.1 * var(--u)) solid rgba(110, 231, 183, 0.35)', borderRadius: 'calc(13 * var(--u))', padding: 'calc(9.5 * var(--u)) calc(12 * var(--u))', boxShadow: '0 calc(4 * var(--u)) calc(12 * var(--u)) rgba(0, 0, 0, 0.4)' } as React.CSSProperties}
            >
              <div className="flex items-center justify-between" style={{ gap: 'calc(6 * var(--u))', whiteSpace: 'nowrap' } as React.CSSProperties}>
                <span id="hero-ai-status-text" style={{ fontSize: 'calc(14 * var(--u))', fontWeight: 600, color: 'var(--sx-text)' } as React.CSSProperties}>Booking confirmed</span>
                <span style={{ width: 'calc(17 * var(--u))', height: 'calc(17 * var(--u))', borderRadius: '999px', background: 'var(--sx-action)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', color: 'var(--sx-on-action)', fontSize: 'calc(11 * var(--u))', fontWeight: 800, flexShrink: 0 } as React.CSSProperties}>✓</span>
              </div>
              <div className="flex items-center" style={{ gap: 'calc(5.5 * var(--u))', marginTop: 'calc(4.5 * var(--u))', opacity: 0.88, whiteSpace: 'nowrap' } as React.CSSProperties}>
                <span style={{ width: 'calc(9 * var(--u))', height: 'calc(9 * var(--u))', borderRadius: 'calc(2.5 * var(--u))', background: 'var(--sx-hover)', display: 'inline-block', flexShrink: 0 } as React.CSSProperties}></span>
                <span
                  suppressHydrationWarning
                  style={{ fontSize: 'calc(10.2 * var(--u))', color: 'var(--crystal-mint)', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '100%' } as React.CSSProperties}
                >
                  {isClockReady ? `Synced • ${activeSlotLabel}` : 'Synced to Calendar & CRM'}
                </span>
              </div>
            </div>
          </div>

          {/* 4) FRONT-RIGHT BOTTOM CARD: CUSTOMER (left: 1163, top: 433, w: 211, h: 145) */}
          <div
            id="hero-customer-card"
            className="pos glass-shell"
            style={{ '--x': 1163, '--y': 433, '--w': 211, '--h': 145, borderRadius: 'calc(22 * var(--u))', padding: 'calc(22 * var(--u)) calc(16 * var(--u))' } as React.CSSProperties}
          >
            <div className="flex items-start" style={{ gap: 'calc(9 * var(--u))', marginTop: 'calc(6 * var(--u))' } as React.CSSProperties}>
              <div style={{ width: 'calc(26 * var(--u))', height: 'calc(26 * var(--u))', borderRadius: '999px', background: 'radial-gradient(circle at 35% 30%, var(--crystal-mint) 0%, var(--sx-hover) 100%)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--sx-on-action)', flexShrink: 0, marginTop: 'calc(2 * var(--u))' } as React.CSSProperties}>
                <svg style={{ width: 'calc(15 * var(--u))', height: 'calc(15 * var(--u))' } as React.CSSProperties} viewBox="0 0 24 24" fill="currentColor">
                  <path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/>
                </svg>
              </div>
              <div style={{ whiteSpace: 'nowrap', minWidth: 0, flex: 1 } as React.CSSProperties}>
                <div style={{ fontSize: 'calc(15.6 * var(--u))', fontWeight: 600, color: 'var(--sx-text)', lineHeight: '1.15' } as React.CSSProperties}>Customer</div>
                <div style={{ fontSize: 'calc(13.6 * var(--u))', fontWeight: 400, color: 'color-mix(in srgb, var(--sx-text-support) 92%, transparent)', marginTop: 'calc(5 * var(--u))' } as React.CSSProperties}>New appointment</div>
                <div className="flex items-center" style={{ gap: 'calc(4 * var(--u))', marginTop: 'calc(5 * var(--u))', fontSize: 'calc(10.4 * var(--u))', color: 'var(--sx-selected)', fontWeight: 500 } as React.CSSProperties}>
                  <span style={{ flexShrink: 0 }}>•</span>
                  <span
                    id="hero-customer-slot-label"
                    suppressHydrationWarning
                    className="tabular-nums"
                    style={{ overflow: 'hidden', textOverflow: 'ellipsis', letterSpacing: '-0.01em' } as React.CSSProperties}
                  >
                    {activeSlotFullLabel}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* SCROLL TO EXPLORE INDICATOR (Single-line centered at bottom of 100vh Hero: y: 668) */}
          <button
            id="btn-scroll-explore"
            type="button"
            onClick={() => scrollToSection('challenge-section')}
            className="pos-auto flex flex-col items-center bg-transparent border-0 cursor-pointer group"
            style={{ '--x': 720, '--y': 668, transform: 'translateX(-50%)', whiteSpace: 'nowrap' } as React.CSSProperties}
          >
            <span className="group-hover:text-emerald-300 transition-colors" style={{ fontSize: 'calc(11.6 * var(--u))', fontWeight: 500, letterSpacing: 'calc(2.2 * var(--u))', color: 'color-mix(in srgb, var(--sx-text-secondary) 80%, transparent)' } as React.CSSProperties}>
              SCROLL TO EXPLORE
            </span>
            <svg className="group-hover:translate-y-0.5 transition-transform" style={{ width: 'calc(16 * var(--u))', height: 'calc(16 * var(--u))', marginTop: 'calc(6 * var(--u))', color: 'color-mix(in srgb, var(--crystal-mint) 82%, transparent)' } as React.CSSProperties} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="6 9 12 15 18 9"/>
            </svg>
          </button>
        </section>

        {/* ========================================================================= */}
        {/* SECTION 2: THE DAILY CHALLENGE vs THE STARX FLOW WAY (y: 790..1195)       */}
        {/* ========================================================================= */}
        <section id="challenge-section"  style={{ position: 'relative', zIndex: 15 } as React.CSSProperties}>
          {/* LEFT COLUMN: THE DAILY CHALLENGE */}
          <div
            className="pos-auto uppercase"
            style={{ '--x': 77, '--y': 810, fontSize: 'calc(12.2 * var(--u))', fontWeight: 600, letterSpacing: 'calc(1.9 * var(--u))', color: 'var(--sx-integration)', whiteSpace: 'nowrap' } as React.CSSProperties}
          >
            THE DAILY CHALLENGE
          </div>

          <h2
            className="pos-auto font-editorial m-0"
            style={{ '--x': 77, '--y': 830, fontSize: 'calc(46.5 * var(--u))', fontWeight: 400, lineHeight: '1.03', letterSpacing: 'calc(-0.4 * var(--u))', color: 'var(--sx-text)', whiteSpace: 'nowrap' } as React.CSSProperties}
          >
            Running a business<br/>
            shouldn’t feel fragmented.
          </h2>

          {/* 4 REFINED CHALLENGE CARDS (Clean, poised horizontal alignment with negative space) */}
          {/* Card 1: Missed enquiries */}
          <button
            type="button"
            onClick={() => highlightChallenge(0)}
            id="challenge-card-0"
            className="pos challenge-card glass-shell flex flex-col items-center justify-center text-center"
            style={{ '--x': 45, '--y': 975, '--w': 125, '--h': 130, borderRadius: 'calc(18 * var(--u))', transform: 'none' } as React.CSSProperties}
          >
            <svg style={{ width: 'calc(30 * var(--u))', height: 'calc(30 * var(--u))', color: 'color-mix(in srgb, var(--sx-text-support) 90%, transparent)', marginBottom: 'calc(10 * var(--u))' } as React.CSSProperties} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/>
              <circle cx="9.5" cy="11.5" r="0.8" fill="currentColor"/>
              <circle cx="12.5" cy="11.5" r="0.8" fill="currentColor"/>
              <circle cx="15.5" cy="11.5" r="0.8" fill="currentColor"/>
            </svg>
            <span style={{ fontSize: 'calc(14 * var(--u))', lineHeight: '1.2', fontWeight: 500, color: 'color-mix(in srgb, var(--sx-text-support) 94%, transparent)' } as React.CSSProperties}>
              Missed<br/>enquiries
            </span>
          </button>

          {/* Card 2: Manual bookings */}
          <button
            type="button"
            onClick={() => highlightChallenge(1)}
            id="challenge-card-1"
            className="pos challenge-card glass-shell flex flex-col items-center justify-center text-center"
            style={{ '--x': 190, '--y': 975, '--w': 125, '--h': 130, borderRadius: 'calc(18 * var(--u))', transform: 'none' } as React.CSSProperties}
          >
            <svg style={{ width: 'calc(30 * var(--u))', height: 'calc(30 * var(--u))', color: 'color-mix(in srgb, var(--sx-text-support) 90%, transparent)', marginBottom: 'calc(10 * var(--u))' } as React.CSSProperties} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
              <rect x="3" y="4" width="18" height="18" rx="2"/>
              <line x1="16" y1="2" x2="16" y2="6"/>
              <line x1="8" y1="2" x2="8" y2="6"/>
              <line x1="3" y1="10" x2="21" y2="10"/>
              <circle cx="12" cy="15" r="1.5" fill="currentColor"/>
            </svg>
            <span style={{ fontSize: 'calc(14 * var(--u))', lineHeight: '1.2', fontWeight: 500, color: 'color-mix(in srgb, var(--sx-text-support) 94%, transparent)' } as React.CSSProperties}>
              Manual<br/>bookings
            </span>
          </button>

          {/* Card 3: Scheduling conflicts */}
          <button
            type="button"
            onClick={() => highlightChallenge(2)}
            id="challenge-card-2"
            className="pos challenge-card glass-shell flex flex-col items-center justify-center text-center"
            style={{ '--x': 335, '--y': 975, '--w': 125, '--h': 130, borderRadius: 'calc(18 * var(--u))', transform: 'none' } as React.CSSProperties}
          >
            <svg style={{ width: 'calc(30 * var(--u))', height: 'calc(30 * var(--u))', color: 'color-mix(in srgb, var(--sx-text-support) 90%, transparent)', marginBottom: 'calc(10 * var(--u))' } as React.CSSProperties} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
              <polygon points="12 2 2 7 12 12 22 7 12 2"/>
              <polyline points="2 12 12 17 22 12"/>
              <polyline points="2 17 12 22 22 17"/>
            </svg>
            <span style={{ fontSize: 'calc(14 * var(--u))', lineHeight: '1.2', fontWeight: 500, color: 'color-mix(in srgb, var(--sx-text-support) 94%, transparent)' } as React.CSSProperties}>
              Scheduling<br/>conflicts
            </span>
          </button>

          {/* Card 4: No-shows */}
          <button
            type="button"
            onClick={() => highlightChallenge(3)}
            id="challenge-card-3"
            className="pos challenge-card glass-shell flex flex-col items-center justify-center text-center"
            style={{ '--x': 480, '--y': 975, '--w': 125, '--h': 130, borderRadius: 'calc(18 * var(--u))', transform: 'none' } as React.CSSProperties}
          >
            <svg style={{ width: 'calc(30 * var(--u))', height: 'calc(30 * var(--u))', color: 'color-mix(in srgb, var(--sx-text-support) 90%, transparent)', marginBottom: 'calc(10 * var(--u))' } as React.CSSProperties} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
              <circle cx="12" cy="7" r="4"/>
            </svg>
            <span style={{ fontSize: 'calc(14 * var(--u))', lineHeight: '1.2', fontWeight: 500, color: 'color-mix(in srgb, var(--sx-text-support) 94%, transparent)' } as React.CSSProperties}>
              No-shows
            </span>
          </button>

          {/* RIGHT COLUMN: THE STARX FLOW WAY */}
          <div
            className="pos-auto uppercase"
            style={{ '--x': 926, '--y': 772, fontSize: 'calc(12 * var(--u))', fontWeight: 600, letterSpacing: 'calc(1.9 * var(--u))', color: 'var(--sx-selected)', whiteSpace: 'nowrap' } as React.CSSProperties}
          >
            THE STARX FLOW WAY
          </div>

          <h2
            className="pos-auto font-editorial m-0"
            style={{ '--x': 926, '--y': 791, fontSize: 'calc(39.5 * var(--u))', fontWeight: 400, lineHeight: '1.02', letterSpacing: 'calc(-0.4 * var(--u))', color: 'var(--sx-text)', whiteSpace: 'nowrap' } as React.CSSProperties}
          >
            From scattered tasks to<br/>
            a <span style={{ color: 'var(--sx-selected)' } as React.CSSProperties}>connected</span> operation.
          </h2>

          {/* SVG Orbital Connection Arcs around the Central Star Sphere (Quiet, elegant architectural guides) */}
          <svg
            className="pos pointer-events-none"
            style={{ '--x': 820, '--y': 900, '--w': 590, '--h': 290 } as React.CSSProperties}
            viewBox="820 900 590 290"
            fill="none"
          >
            <ellipse cx="1116" cy="1038" rx="232" ry="88" stroke="var(--sx-hover)" strokeOpacity="0.14" strokeWidth="1.2" strokeDasharray="4 4"/>
            <ellipse cx="1116" cy="1038" rx="164" ry="104" stroke="var(--sx-selected)" strokeOpacity="0.16" strokeWidth="1.2"/>
            <line id="orb-beam-0" x1="995" y1="941" x2="1116" y2="1035" stroke="var(--sx-integration)" strokeOpacity="0.16" strokeWidth="1.2"/>
            <line id="orb-beam-1" x1="1239" y1="941" x2="1116" y2="1035" stroke="var(--sx-integration)" strokeOpacity="0.16" strokeWidth="1.2"/>
            <line id="orb-beam-2" x1="885" y1="1026" x2="1116" y2="1035" stroke="var(--sx-integration)" strokeOpacity="0.16" strokeWidth="1.2"/>
            <line id="orb-beam-3" x1="1348" y1="1026" x2="1116" y2="1035" stroke="var(--sx-integration)" strokeOpacity="0.16" strokeWidth="1.2"/>
            <line id="orb-beam-4" x1="969" y1="1130" x2="1116" y2="1035" stroke="var(--sx-integration)" strokeOpacity="0.16" strokeWidth="1.2"/>
            <line id="orb-beam-5" x1="1265" y1="1130" x2="1116" y2="1035" stroke="var(--sx-integration)" strokeOpacity="0.16" strokeWidth="1.2"/>
          </svg>

          {/* Center Star Sphere Interactive Trigger */}
          <button
            id="btn-center-orb"
            type="button"
            onClick={pulseAllNodes}
            aria-label="StarX Flow Core Intelligence"
            className="pos rounded-full bg-transparent border-0 cursor-pointer group"
            style={{ '--x': 1049, '--y': 962, '--w': 135, '--h': 148 } as React.CSSProperties}
            title="Click to synchronize all connected operations"
          >
            <span className="block w-full h-full rounded-full group-hover:shadow-[0_0_24px_rgba(110,231,183,0.3)] transition-shadow"></span>
          </button>

          {/* 6 ORBITAL NODES */}
          {/* Node 0: Bookings (center 995.3, 940.8) */}
          <div className="pos-auto flex flex-col items-center" style={{ '--x': 995, '--y': 913, transform: 'translateX(-50%)', whiteSpace: 'nowrap' } as React.CSSProperties}>
            <button
              type="button"
              id="orbital-node-0"
              onClick={() => selectOrbitalNode(0, 'Bookings')}
              className="orbital-node-btn active rounded-full flex items-center justify-center"
              style={{ width: 'calc(56 * var(--u))', height: 'calc(56 * var(--u))' } as React.CSSProperties}
            >
              <svg style={{ width: 'calc(25 * var(--u))', height: 'calc(25 * var(--u))', color: 'var(--crystal-mint)' } as React.CSSProperties} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>
              </svg>
            </button>
            <span style={{ marginTop: 'calc(6 * var(--u))', fontSize: 'calc(13.8 * var(--u))', fontWeight: 500, color: 'var(--frosted-silver)' } as React.CSSProperties}>Bookings</span>
          </div>

          {/* Node 1: Customers (center 1239.0, 940.8) */}
          <div className="pos-auto flex flex-col items-center" style={{ '--x': 1239, '--y': 913, transform: 'translateX(-50%)', whiteSpace: 'nowrap' } as React.CSSProperties}>
            <button
              type="button"
              id="orbital-node-1"
              onClick={() => selectOrbitalNode(1, 'Customers')}
              className="orbital-node-btn rounded-full flex items-center justify-center"
              style={{ width: 'calc(56 * var(--u))', height: 'calc(56 * var(--u))' } as React.CSSProperties}
            >
              <svg style={{ width: 'calc(25 * var(--u))', height: 'calc(25 * var(--u))', color: 'var(--crystal-mint)' } as React.CSSProperties} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>
              </svg>
            </button>
            <span style={{ marginTop: 'calc(6 * var(--u))', fontSize: 'calc(13.8 * var(--u))', fontWeight: 500, color: 'var(--frosted-silver)' } as React.CSSProperties}>Customers</span>
          </div>

          {/* Node 2: Communication (center 885.2, 1025.6) */}
          <div className="pos-auto flex flex-col items-center" style={{ '--x': 885, '--y': 998, transform: 'translateX(-50%)', whiteSpace: 'nowrap' } as React.CSSProperties}>
            <button
              type="button"
              id="orbital-node-2"
              onClick={() => selectOrbitalNode(2, 'Communication')}
              className="orbital-node-btn rounded-full flex items-center justify-center"
              style={{ width: 'calc(56 * var(--u))', height: 'calc(56 * var(--u))' } as React.CSSProperties}
            >
              <svg style={{ width: 'calc(25 * var(--u))', height: 'calc(25 * var(--u))', color: 'var(--crystal-mint)' } as React.CSSProperties} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/>
              </svg>
            </button>
            <span style={{ marginTop: 'calc(6 * var(--u))', fontSize: 'calc(13.8 * var(--u))', fontWeight: 500, color: 'var(--frosted-silver)' } as React.CSSProperties}>Communication</span>
          </div>

          {/* Node 3: Operations (center 1347.8, 1025.6) */}
          <div className="pos-auto flex flex-col items-center" style={{ '--x': 1348, '--y': 998, transform: 'translateX(-50%)', whiteSpace: 'nowrap' } as React.CSSProperties}>
            <button
              type="button"
              id="orbital-node-3"
              onClick={() => selectOrbitalNode(3, 'Operations')}
              className="orbital-node-btn rounded-full flex items-center justify-center"
              style={{ width: 'calc(56 * var(--u))', height: 'calc(56 * var(--u))' } as React.CSSProperties}
            >
              <svg style={{ width: 'calc(25 * var(--u))', height: 'calc(25 * var(--u))', color: 'var(--crystal-mint)' } as React.CSSProperties} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/>
              </svg>
            </button>
            <span style={{ marginTop: 'calc(6 * var(--u))', fontSize: 'calc(13.8 * var(--u))', fontWeight: 500, color: 'var(--frosted-silver)' } as React.CSSProperties}>Operations</span>
          </div>

          {/* Node 4: Scheduling (center 969.2, 1130.1) */}
          <div className="pos-auto flex flex-col items-center" style={{ '--x': 969, '--y': 1102, transform: 'translateX(-50%)', whiteSpace: 'nowrap' } as React.CSSProperties}>
            <button
              type="button"
              id="orbital-node-4"
              onClick={() => selectOrbitalNode(4, 'Scheduling')}
              className="orbital-node-btn rounded-full flex items-center justify-center"
              style={{ width: 'calc(56 * var(--u))', height: 'calc(56 * var(--u))' } as React.CSSProperties}
            >
              <svg style={{ width: 'calc(25 * var(--u))', height: 'calc(25 * var(--u))', color: 'var(--crystal-mint)' } as React.CSSProperties} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/><path d="M9 16l2 2 4-4"/>
              </svg>
            </button>
            <span style={{ marginTop: 'calc(6 * var(--u))', fontSize: 'calc(13.8 * var(--u))', fontWeight: 500, color: 'var(--frosted-silver)' } as React.CSSProperties}>Scheduling</span>
          </div>

          {/* Node 5: Automation (center 1265.2, 1130.1) */}
          <div className="pos-auto flex flex-col items-center" style={{ '--x': 1265, '--y': 1102, transform: 'translateX(-50%)', whiteSpace: 'nowrap' } as React.CSSProperties}>
            <button
              type="button"
              id="orbital-node-5"
              onClick={() => selectOrbitalNode(5, 'Automation')}
              className="orbital-node-btn rounded-full flex items-center justify-center"
              style={{ width: 'calc(56 * var(--u))', height: 'calc(56 * var(--u))' } as React.CSSProperties}
            >
              <svg style={{ width: 'calc(25 * var(--u))', height: 'calc(25 * var(--u))', color: 'var(--crystal-mint)' } as React.CSSProperties} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>
              </svg>
            </button>
            <span style={{ marginTop: 'calc(6 * var(--u))', fontSize: 'calc(13.8 * var(--u))', fontWeight: 500, color: 'var(--frosted-silver)' } as React.CSSProperties}>Automation</span>
          </div>
        </section>

        {/* ========================================================================= */}
        {/* SECTION 3: SEE IT IN ACTION ("Real workflows. Real business impact.")     */}
        {/* ========================================================================= */}
        <section id="action-section" style={{ position: 'relative', zIndex: 15 } as React.CSSProperties}>
          {/* Seamless Studio Mist Veil masking 100% of the legacy 2D painted tilted phone behind #phone-3d-screen */}
          <div
            aria-hidden="true"
            className="pos pointer-events-none"
            style={{
              '--x': 454,
              '--y': 1328,
              '--w': 492,
              '--h': 342,
              zIndex: 4,
              borderRadius: 'calc(48 * var(--u))',
              background:
                'radial-gradient(ellipse 75% 75% at 50% 50%, color-mix(in srgb, var(--sx-canvas-alt) 99.5%, transparent) 0%, color-mix(in srgb, var(--sx-canvas-alt) 96%, transparent) 62%, color-mix(in srgb, var(--sx-canvas-alt) 0%, transparent) 100%)',
            } as React.CSSProperties}
          />
          {/* Wide soft atmospheric transition blend around the tilted mist core */}
          <div
            aria-hidden="true"
            className="pos pointer-events-none"
            style={{
              '--x': 430,
              '--y': 1304,
              '--w': 560,
              '--h': 382,
              zIndex: 4,
              background:
                'radial-gradient(ellipse 68% 66% at 50% 49%, color-mix(in srgb, var(--sx-canvas-alt) 96%, transparent) 0%, color-mix(in srgb, var(--sx-canvas-alt) 85%, transparent) 64%, color-mix(in srgb, var(--sx-canvas-alt) 35%, transparent) 84%, transparent 100%)',
            } as React.CSSProperties}
          />
          {/* Subtle grounded emerald studio floor shadow under the upright 3D phone */}
          <div
            aria-hidden="true"
            className="pos pointer-events-none"
            style={{
              '--x': 616,
              '--y': 1712,
              '--w': 278,
              '--h': 42,
              zIndex: 5,
              background:
                'radial-gradient(ellipse 50% 50% at 50% 50%, color-mix(in srgb, var(--sx-canvas) 85%, transparent) 0%, color-mix(in srgb, var(--sx-action) 16%, transparent) 55%, transparent 100%)',
            } as React.CSSProperties}
          />
          {/* Luminous Emerald Studio Backlight Glow behind the New Flagship Smartphone */}
          <div
            aria-hidden="true"
            className="pos pointer-events-none"
            style={{
              '--x': 555,
              '--y': 1384,
              '--w': 395,
              '--h': 360,
              zIndex: 5,
              background:
                'radial-gradient(circle at 50% 52%, color-mix(in srgb, var(--sx-hover) 24%, transparent) 0%, color-mix(in srgb, var(--sx-action) 8%, transparent) 46%, transparent 72%)',
            } as React.CSSProperties}
          />

          {/* Left Eyebrow & Heading */}
          <div
            className="pos-auto uppercase"
            style={{ '--x': 85, '--y': 1305, fontSize: 'calc(12.2 * var(--u))', fontWeight: 600, letterSpacing: 'calc(1.9 * var(--u))', color: 'var(--sx-selected)', whiteSpace: 'nowrap', zIndex: 10 } as React.CSSProperties}
          >
            SEE IT IN ACTION
          </div>

          <h2
            className="pos-auto font-editorial m-0"
            style={{ '--x': 85, '--y': 1326, fontSize: 'calc(48 * var(--u))', fontWeight: 400, lineHeight: '1.03', letterSpacing: 'calc(-0.4 * var(--u))', color: 'var(--sx-text)', whiteSpace: 'nowrap', zIndex: 10 } as React.CSSProperties}
          >
            Real workflows.<br/>
            Real business impact.
          </h2>

          {/* Left Dynamic Feature Copy (Bound Reactively to Active Workflow Tab) */}
          <div className="pos-auto" style={{ '--x': 85, '--y': 1484, zIndex: 10 } as React.CSSProperties}>
            <span style={{ fontSize: 'calc(18 * var(--u))', color: 'color-mix(in srgb, var(--sx-selected) 48%, transparent)' } as React.CSSProperties}>→</span>
          </div>

          <div className="pos-auto" style={{ '--x': 160, '--y': 1479, width: 'calc(280 * var(--u))', zIndex: 10 } as React.CSSProperties}>
            <div
              className="uppercase font-mono"
              style={{ fontSize: 'calc(10.5 * var(--u))', letterSpacing: 'calc(1.4 * var(--u))', color: 'var(--sx-hover)', marginBottom: 'calc(6 * var(--u))', fontWeight: 600 } as React.CSSProperties}
            >
              LIVE INTERACTIVE DEVICE • TRY IT
            </div>
            <h3 id="workflow-side-title" className="m-0" style={{ fontSize: 'calc(20 * var(--u))', fontWeight: 600, color: 'var(--sx-text)', letterSpacing: 'calc(-0.2 * var(--u))' } as React.CSSProperties}>
              {currentWorkflowTabData.sideTitle}
            </h3>
            <p id="workflow-side-desc" className="m-0" style={{ marginTop: 'calc(10 * var(--u))', fontSize: 'calc(14.8 * var(--u))', lineHeight: '1.46', color: 'color-mix(in srgb, var(--sx-text-support) 86%, transparent)' } as React.CSSProperties}>
              {currentWorkflowTabData.sideDesc}
            </p>
            <button
              id="btn-explore-workflow"
              type="button"
              onClick={cycleWorkflowTab}
              className="inline-flex items-center bg-transparent border-0 p-0 cursor-pointer group"
              style={{ marginTop: 'calc(20 * var(--u))', fontSize: 'calc(14.5 * var(--u))', fontWeight: 500, color: 'var(--crystal-mint)', borderBottom: 'calc(1.2 * var(--u)) solid rgba(134, 239, 172, 0.48)', paddingBottom: 'calc(3 * var(--u))', gap: 'calc(7 * var(--u))' } as React.CSSProperties}
            >
              <span>Next workflow mode</span>
              <span className="group-hover:translate-x-1 transition-transform">→</span>
            </button>
          </div>

          {/* Top-Right 4 Workflow Pill Tabs (left: 599, top: 1308, w: 760, h: 55) */}
          <div
            className="pos flex items-center justify-between rounded-full"
            style={{ '--x': 599, '--y': 1308, '--w': 760, '--h': 55, zIndex: 18, padding: 'calc(4.5 * var(--u))', background: 'color-mix(in srgb, var(--sx-canvas-alt) 68%, transparent)', border: 'calc(1.2 * var(--u)) solid rgba(110, 231, 183, 0.26)', backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)' } as React.CSSProperties}
          >
            <button
              type="button"
              id="tab-btn-whatsapp"
              onClick={() => selectWorkflowTab('whatsapp')}
              className={`workflow-tab ${activeWorkflowTab === 'whatsapp' ? 'active' : ''} flex items-center justify-center rounded-full h-full`}
              style={{ padding: '0 calc(20 * var(--u))', fontSize: 'calc(14.5 * var(--u))', fontWeight: 500, gap: 'calc(8 * var(--u))' } as React.CSSProperties}
            >
              <span style={{ width: 'calc(21 * var(--u))', height: 'calc(21 * var(--u))', borderRadius: '999px', background: 'var(--sx-action)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', color: 'var(--sx-on-action)', flexShrink: 0 } as React.CSSProperties}>
                <svg style={{ width: 'calc(13 * var(--u))', height: 'calc(13 * var(--u))' } as React.CSSProperties} viewBox="0 0 24 24" fill="currentColor">
                  <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91C2.13 13.66 2.59 15.36 3.45 16.86L2.05 22L7.3 20.62C8.75 21.41 10.38 21.83 12.04 21.83C17.5 21.83 21.95 17.38 21.95 11.92C21.95 6.45 17.5 2 12.04 2Z"/>
                </svg>
              </span>
              <span>WhatsApp Bookings</span>
            </button>

            <button
              type="button"
              id="tab-btn-ai"
              onClick={() => selectWorkflowTab('ai')}
              className={`workflow-tab ${activeWorkflowTab === 'ai' ? 'active' : ''} flex items-center justify-center rounded-full h-full`}
              style={{ padding: '0 calc(19 * var(--u))', fontSize: 'calc(14.5 * var(--u))', fontWeight: 500, gap: 'calc(8 * var(--u))' } as React.CSSProperties}
            >
              <svg style={{ width: 'calc(18 * var(--u))', height: 'calc(18 * var(--u))', color: 'var(--sx-selected)', flexShrink: 0 } as React.CSSProperties} viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 2L14.6 9.4L22 12L14.6 14.6L12 22L9.4 14.6L2 12L9.4 9.4L12 2Z"/>
              </svg>
              <span>AI Communication</span>
            </button>

            <button
              type="button"
              id="tab-btn-scheduling"
              onClick={() => selectWorkflowTab('scheduling')}
              className={`workflow-tab ${activeWorkflowTab === 'scheduling' ? 'active' : ''} flex items-center justify-center rounded-full h-full`}
              style={{ padding: '0 calc(19 * var(--u))', fontSize: 'calc(14.5 * var(--u))', fontWeight: 500, gap: 'calc(8 * var(--u))' } as React.CSSProperties}
            >
              <svg style={{ width: 'calc(18 * var(--u))', height: 'calc(18 * var(--u))', color: 'var(--sx-selected)', flexShrink: 0 } as React.CSSProperties} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>
              </svg>
              <span>Scheduling</span>
            </button>

            <button
              type="button"
              id="tab-btn-crm"
              onClick={() => selectWorkflowTab('crm')}
              className={`workflow-tab ${activeWorkflowTab === 'crm' ? 'active' : ''} flex items-center justify-center rounded-full h-full`}
              style={{ padding: '0 calc(19 * var(--u))', fontSize: 'calc(14.5 * var(--u))', fontWeight: 500, gap: 'calc(8 * var(--u))' } as React.CSSProperties}
            >
              <svg style={{ width: 'calc(18 * var(--u))', height: 'calc(18 * var(--u))', color: 'var(--sx-selected)', flexShrink: 0 } as React.CSSProperties} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 12 12 17 22 12"/><polyline points="2 17 12 22 22 17"/>
              </svg>
              <span>CRM &amp; History</span>
            </button>
          </div>

          {/* ===================================================================== */}
          {/* ACTUAL REAL WORKING 3D SMARTPHONE RUNNING STARX FLOW LIVE             */}
          {/* ===================================================================== */}
          <div
            id="phone-3d-screen"
            className="pos"
            style={{
              '--x': 642,
              '--y': 1368,
              '--w': 226,
              '--h': 374,
              zIndex: 22,
              transformOrigin: 'center center',
            } as React.CSSProperties}
          >
            <ActionSmartphone
              variant="desktop"
              activeWorkflowTab={activeWorkflowTab}
              tabData={currentWorkflowTabData}
              slots={heroSchedule.slots}
              promptText={heroSchedule.promptText}
              selectedSlot={activeSlotLabel}
              selectedFullSlot={activeSlotFullLabel}
              activeProvider={activeProvider}
              onSelectProvider={setActiveProvider}
              onSelectSlot={selectTimeSlot}
              onTriggerPulse={triggerActionPulse}
              onShowToast={showToast}
              onSelectTab={selectWorkflowTab}
            />
          </div>

          {/* Animated Optical Connector Beam from Working Smartphone -> Booking Confirmed Card */}
          <svg
            className="pos pointer-events-none"
            style={{ '--x': 868, '--y': 1516, '--w': 154, '--h': 96, zIndex: 18 } as React.CSSProperties}
            viewBox="868 1516 154 96"
            fill="none"
          >
            <path
              d="M872 1574 C 925 1574, 956 1554, 1016 1554"
              stroke="var(--sx-selected)"
              strokeOpacity="0.24"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
            <path
              d="M872 1574 C 925 1574, 956 1554, 1016 1554"
              stroke="var(--crystal-mint)"
              strokeOpacity="0.72"
              strokeWidth="1.8"
              strokeLinecap="round"
              className={`sx-action-beam-flow ${beamPulsing ? 'pulsing' : ''}`}
            />
            <circle cx="872" cy="1574" r="3" fill="var(--sx-selected)" fillOpacity="0.8" />
            <circle cx="1016" cy="1554" r="3.5" fill="var(--crystal-mint)" fillOpacity={beamPulsing ? '1' : '0.65'} />
          </svg>

          {/* RIGHT FLOATING CARD: LIVE SYNCED BOOKING CONFIRMATION */}
          <div
            id="action-confirmed-card"
            className="pos glass-shell flex flex-col items-center justify-center text-center"
            style={{
              '--x': 1020,
              '--y': 1452,
              '--w': 294,
              '--h': 202,
              zIndex: 20,
              borderRadius: 'calc(22 * var(--u))',
              padding: 'calc(18 * var(--u))',
            } as React.CSSProperties}
          >
            {/* Glowing Checkmark Circle */}
            <div
              style={{
                width: 'calc(46 * var(--u))',
                height: 'calc(46 * var(--u))',
                borderRadius: '999px',
                background: 'radial-gradient(circle at 35% 30%, color-mix(in srgb, var(--sx-hover) 48%, transparent) 0%, color-mix(in srgb, var(--sx-action) 22%, transparent) 100%)',
                border: 'calc(2 * var(--u)) solid #6ee7b7',
                boxShadow: beamPulsing
                  ? '0 0 calc(32 * var(--u)) rgba(74, 222, 128, 0.9)'
                  : '0 0 calc(22 * var(--u)) rgba(74, 222, 128, 0.58)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: 'calc(10 * var(--u))',
                transition: 'box-shadow 0.25s ease',
              } as React.CSSProperties}
            >
              <svg style={{ width: 'calc(22 * var(--u))', height: 'calc(22 * var(--u))', color: 'var(--crystal-mint)' } as React.CSSProperties} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <polyline points="20 6 9 17 4 12"/>
              </svg>
            </div>

            <div id="confirmed-card-title" style={{ fontSize: 'calc(19 * var(--u))', fontWeight: 600, color: 'var(--sx-text)', letterSpacing: 'calc(-0.3 * var(--u))', whiteSpace: 'nowrap' } as React.CSSProperties}>
              {currentWorkflowTabData.confirmedTitle}
            </div>

            <div className="flex items-center justify-center" style={{ marginTop: 'calc(7 * var(--u))', gap: 'calc(6 * var(--u))', fontSize: 'calc(13.8 * var(--u))', color: 'color-mix(in srgb, var(--sx-text-support) 92%, transparent)', whiteSpace: 'nowrap' } as React.CSSProperties}>
              <svg style={{ width: 'calc(15 * var(--u))', height: 'calc(15 * var(--u))', color: 'var(--sx-selected)' } as React.CSSProperties} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>
              </svg>
              <span id="confirmed-card-slot" suppressHydrationWarning className="tabular-nums">{activeSlotFullLabel}</span>
            </div>

            <div
              style={{
                marginTop: 'calc(10 * var(--u))',
                padding: 'calc(3.5 * var(--u)) calc(10 * var(--u))',
                borderRadius: '999px',
                background: 'color-mix(in srgb, var(--sx-action) 14%, transparent)',
                border: 'calc(0.9 * var(--u)) solid rgba(110, 231, 183, 0.34)',
                fontSize: 'calc(10.8 * var(--u))',
                color: 'var(--crystal-mint)',
                fontWeight: 500,
                maxWidth: '94%',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              } as React.CSSProperties}
            >
              {activeWorkflowTab === 'scheduling' ? `Assigned: ${activeProvider}` : actionSyncNote}
            </div>
          </div>
        </section>

        {/* ========================================================================= */}
        {/* SECTION 4: CORE CAPABILITIES ("Everything you need, working together.")   */}
        {/* ========================================================================= */}
        <section id="capabilities-section" style={{ position: 'relative', zIndex: 15 } as React.CSSProperties}>
          <div
            className="pos-auto uppercase"
            style={{ '--x': 85, '--y': 1682, fontSize: 'calc(12 * var(--u))', fontWeight: 600, letterSpacing: 'calc(1.9 * var(--u))', color: 'var(--sx-selected)', whiteSpace: 'nowrap' } as React.CSSProperties}
          >
            CORE CAPABILITIES
          </div>

          <h2
            className="pos-auto font-editorial m-0"
            style={{ '--x': 85, '--y': 1700, fontSize: 'calc(34.5 * var(--u))', fontWeight: 400, lineHeight: '1.05', color: 'var(--sx-text)', whiteSpace: 'nowrap' } as React.CSSProperties}
          >
            Everything you need, working together.
          </h2>

          {/* 6 CORE CAPABILITY GLASS CARDS ON GLOWING PEDESTALS */}
          {/* Cap 1: 24/7 WhatsApp Bookings */}
          <button
            type="button"
            onClick={() => openCapabilityDetail(0)}
            className="pos glass-shell flex flex-col items-center justify-center text-center cursor-pointer group"
            style={{ '--x': 129, '--y': 1787, '--w': 162.5, '--h': 125, borderRadius: 'calc(16 * var(--u))', padding: 'calc(12 * var(--u))' } as React.CSSProperties}
          >
            <svg className="group-hover:scale-110 transition-transform" style={{ width: 'calc(32 * var(--u))', height: 'calc(32 * var(--u))', color: 'var(--sx-selected)', marginBottom: 'calc(9 * var(--u))' } as React.CSSProperties} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
              <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/>
              <path d="M9.5 9.5c.3.8 1.1 1.8 2.1 2.3.4.2.8.1 1-.2l.5-.6c.2-.2.5-.3.8-.1l1.2.6c.3.2.4.5.3.8-.2.8-.9 1.3-1.7 1.3-2.4 0-5.2-2.7-5.2-5.1 0-.8.5-1.5 1.3-1.7.3-.1.6 0 .8.3l.6 1.2c.1.3.1.6-.1.8l-.6.4z" fill="currentColor" stroke="none"/>
            </svg>
            <span style={{ fontSize: 'calc(13.6 * var(--u))', lineHeight: '1.24', fontWeight: 500, color: 'var(--frosted-silver)' } as React.CSSProperties}>
              24/7 WhatsApp<br/>Bookings
            </span>
          </button>

          {/* Cap 2: No-Show Prevention */}
          <button
            type="button"
            onClick={() => openCapabilityDetail(1)}
            className="pos glass-shell flex flex-col items-center justify-center text-center cursor-pointer group"
            style={{ '--x': 336, '--y': 1787, '--w': 162.5, '--h': 125, borderRadius: 'calc(16 * var(--u))', padding: 'calc(12 * var(--u))' } as React.CSSProperties}
          >
            <svg className="group-hover:scale-110 transition-transform" style={{ width: 'calc(32 * var(--u))', height: 'calc(32 * var(--u))', color: 'var(--sx-selected)', marginBottom: 'calc(9 * var(--u))' } as React.CSSProperties} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
              <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/>
              <path d="M13.73 21a2 2 0 0 1-3.46 0"/>
            </svg>
            <span style={{ fontSize: 'calc(13.6 * var(--u))', lineHeight: '1.24', fontWeight: 500, color: 'var(--frosted-silver)' } as React.CSSProperties}>
              No-Show<br/>Prevention
            </span>
          </button>

          {/* Cap 3: Google Review Booster */}
          <button
            type="button"
            onClick={() => openCapabilityDetail(2)}
            className="pos glass-shell flex flex-col items-center justify-center text-center cursor-pointer group"
            style={{ '--x': 544, '--y': 1787, '--w': 162.5, '--h': 125, borderRadius: 'calc(16 * var(--u))', padding: 'calc(12 * var(--u))' } as React.CSSProperties}
          >
            <svg className="group-hover:scale-110 transition-transform" style={{ width: 'calc(32 * var(--u))', height: 'calc(32 * var(--u))', color: 'var(--sx-selected)', marginBottom: 'calc(9 * var(--u))' } as React.CSSProperties} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
              <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
            </svg>
            <span style={{ fontSize: 'calc(13.6 * var(--u))', lineHeight: '1.24', fontWeight: 500, color: 'var(--frosted-silver)' } as React.CSSProperties}>
              Google<br/>Review Booster
            </span>
          </button>

          {/* Cap 4: Staff Calendar Sync */}
          <button
            type="button"
            onClick={() => openCapabilityDetail(3)}
            className="pos glass-shell flex flex-col items-center justify-center text-center cursor-pointer group"
            style={{ '--x': 752, '--y': 1787, '--w': 162.5, '--h': 125, borderRadius: 'calc(16 * var(--u))', padding: 'calc(12 * var(--u))' } as React.CSSProperties}
          >
            <svg className="group-hover:scale-110 transition-transform" style={{ width: 'calc(32 * var(--u))', height: 'calc(32 * var(--u))', color: 'var(--sx-selected)', marginBottom: 'calc(9 * var(--u))' } as React.CSSProperties} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
              <rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>
              <circle cx="9" cy="14" r="1" fill="currentColor"/><circle cx="15" cy="14" r="1" fill="currentColor"/><circle cx="12" cy="17" r="1" fill="currentColor"/>
            </svg>
            <span style={{ fontSize: 'calc(13.6 * var(--u))', lineHeight: '1.24', fontWeight: 500, color: 'var(--frosted-silver)' } as React.CSSProperties}>
              Staff<br/>Calendar Sync
            </span>
          </button>

          {/* Cap 5: WhatsApp Intake Forms */}
          <button
            type="button"
            onClick={() => openCapabilityDetail(4)}
            className="pos glass-shell flex flex-col items-center justify-center text-center cursor-pointer group"
            style={{ '--x': 958, '--y': 1787, '--w': 162.5, '--h': 125, borderRadius: 'calc(16 * var(--u))', padding: 'calc(12 * var(--u))' } as React.CSSProperties}
          >
            <svg className="group-hover:scale-110 transition-transform" style={{ width: 'calc(32 * var(--u))', height: 'calc(32 * var(--u))', color: 'var(--sx-selected)', marginBottom: 'calc(9 * var(--u))' } as React.CSSProperties} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
              <polyline points="14 2 14 8 20 8"/>
              <line x1="16" y1="13" x2="8" y2="13"/>
              <line x1="16" y1="17" x2="8" y2="17"/>
            </svg>
            <span style={{ fontSize: 'calc(13.6 * var(--u))', lineHeight: '1.24', fontWeight: 500, color: 'var(--frosted-silver)' } as React.CSSProperties}>
              WhatsApp<br/>Intake Forms
            </span>
          </button>

          {/* Cap 6: Unified Service CRM & Audit Trail */}
          <button
            type="button"
            onClick={() => openCapabilityDetail(5)}
            className="pos glass-shell flex flex-col items-center justify-center text-center cursor-pointer group"
            style={{ '--x': 1165, '--y': 1787, '--w': 162.5, '--h': 125, borderRadius: 'calc(16 * var(--u))', padding: 'calc(12 * var(--u))' } as React.CSSProperties}
          >
            <svg className="group-hover:scale-110 transition-transform" style={{ width: 'calc(32 * var(--u))', height: 'calc(32 * var(--u))', color: 'var(--sx-selected)', marginBottom: 'calc(9 * var(--u))' } as React.CSSProperties} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
              <polygon points="12 2 2 7 12 12 22 7 12 2"/>
              <polyline points="2 12 12 17 22 12"/>
              <polyline points="2 17 12 22 22 17"/>
            </svg>
            <span style={{ fontSize: 'calc(13.2 * var(--u))', lineHeight: '1.24', fontWeight: 500, color: 'var(--frosted-silver)' } as React.CSSProperties}>
              Unified Service<br/>CRM &amp; Audit Trail
            </span>
          </button>
        </section>

        {/* ========================================================================= */}
        {/* SECTION 5: SIMPLE, PREDICTABLE PRICING (y: 2010..2310)                    */}
        {/* ========================================================================= */}
        <section id="pricing-section" style={{ position: 'relative', zIndex: 15 } as React.CSSProperties}>
          {/* Left Eyebrow & Heading */}
          <div
            className="pos-auto uppercase"
            style={{ '--x': 88, '--y': 2040, fontSize: 'calc(12.2 * var(--u))', fontWeight: 600, letterSpacing: 'calc(1.9 * var(--u))', color: 'var(--sx-selected)', whiteSpace: 'nowrap' } as React.CSSProperties}
          >
            SIMPLE, PREDICTABLE PRICING
          </div>

          <h2
            className="pos-auto font-editorial m-0"
            style={{ '--x': 88, '--y': 2062, fontSize: 'calc(44 * var(--u))', fontWeight: 400, lineHeight: '1.05', color: 'var(--sx-text)', whiteSpace: 'nowrap' } as React.CSSProperties}
          >
            Choose the right plan<br/>
            for your business.
          </h2>

          {/* Bottom Left 3 Trust Badges (top: 2236) */}
          {/* Trust Badge 1 */}
          <div className="pos-auto flex items-center" style={{ '--x': 88, '--y': 2236, gap: 'calc(11 * var(--u))', whiteSpace: 'nowrap' } as React.CSSProperties}>
            <svg style={{ width: 'calc(30 * var(--u))', height: 'calc(30 * var(--u))', color: 'var(--sx-selected)', flexShrink: 0 } as React.CSSProperties} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
              <polyline points="9 12 11 14 15 10"/>
            </svg>
            <span style={{ fontSize: 'calc(12.8 * var(--u))', lineHeight: '1.26', fontWeight: 500, color: 'color-mix(in srgb, var(--sx-text-support) 92%, transparent)' } as React.CSSProperties}>
              Zero Double-Booking<br/>Guarantee
            </span>
          </div>

          {/* Trust Badge 2 */}
          <div className="pos-auto flex items-center" style={{ '--x': 285, '--y': 2236, gap: 'calc(11 * var(--u))', whiteSpace: 'nowrap' } as React.CSSProperties}>
            <svg style={{ width: 'calc(31 * var(--u))', height: 'calc(31 * var(--u))', color: 'var(--sx-selected)', flexShrink: 0 } as React.CSSProperties} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
              <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
              <circle cx="9" cy="7" r="4"/>
              <path d="M23 21v-2a4 4 0 0 0-3-3.87"/>
              <path d="M16 3.13a4 4 0 0 1 0 7.75"/>
            </svg>
            <span style={{ fontSize: 'calc(12.8 * var(--u))', lineHeight: '1.26', fontWeight: 500, color: 'color-mix(in srgb, var(--sx-text-support) 92%, transparent)' } as React.CSSProperties}>
              100% Direct<br/>Client Ownership
            </span>
          </div>

          {/* Trust Badge 3 */}
          <div className="pos-auto flex items-center" style={{ '--x': 469, '--y': 2236, gap: 'calc(11 * var(--u))', whiteSpace: 'nowrap' } as React.CSSProperties}>
            <svg style={{ width: 'calc(30 * var(--u))', height: 'calc(30 * var(--u))', color: 'var(--sx-selected)', flexShrink: 0 } as React.CSSProperties} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
              <polygon points="12 2 2 7 12 12 22 7 12 2"/>
              <polyline points="2 12 12 17 22 12"/>
              <polyline points="2 17 12 22 22 17"/>
            </svg>
            <span style={{ fontSize: 'calc(12.8 * var(--u))', lineHeight: '1.26', fontWeight: 500, color: 'color-mix(in srgb, var(--sx-text-support) 92%, transparent)' } as React.CSSProperties}>
              Predictable<br/>Flat-Rate Pricing
            </span>
          </div>

          {/* PRICING CARD 1: SOLO / SMALL BUSINESS (left: 647, top: 2014, w: 336, h: 270) */}
          <div
            id="pricing-card-solo"
            className="pos glass-shell"
            style={{ '--x': 647, '--y': 2014, '--w': 336, '--h': 270, borderRadius: 'calc(24 * var(--u))', padding: 'calc(28 * var(--u)) calc(32 * var(--u))' } as React.CSSProperties}
          >
            <div style={{ fontSize: 'calc(18.5 * var(--u))', fontWeight: 600, color: 'var(--sx-text)', whiteSpace: 'nowrap' } as React.CSSProperties}>
              Solo / Small Business
            </div>

            <div className="flex items-baseline" style={{ marginTop: 'calc(12 * var(--u))', gap: 'calc(6 * var(--u))', whiteSpace: 'nowrap' } as React.CSSProperties}>
              <span style={{ fontSize: 'calc(42 * var(--u))', fontWeight: 700, color: 'var(--sx-text)', letterSpacing: 'calc(-1 * var(--u))', lineHeight: '1' } as React.CSSProperties}>$29</span>
              <span style={{ fontSize: 'calc(15 * var(--u))', color: 'color-mix(in srgb, var(--sx-text-secondary) 88%, transparent)' } as React.CSSProperties}>/ month</span>
            </div>

            <p className="m-0" style={{ marginTop: 'calc(14 * var(--u))', fontSize: 'calc(14 * var(--u))', lineHeight: '1.42', color: 'color-mix(in srgb, var(--sx-text-support) 85%, transparent)' } as React.CSSProperties}>
              Everything you need to run bookings, customers, and operations in one place.
            </p>

            <button
              id="btn-plan-solo"
              type="button"
              onClick={() => openModal('signup', 'Solo / Small Business — $29/mo')}
              className="btn-mint-pill flex items-center justify-center rounded-full"
              style={{ marginTop: 'calc(22 * var(--u))', width: 'calc(184 * var(--u))', height: 'calc(44 * var(--u))', fontSize: 'calc(15 * var(--u))', gap: 'calc(7 * var(--u))' } as React.CSSProperties}
            >
              <span>Get Started</span>
              <span>→</span>
            </button>
          </div>

          {/* PRICING CARD 2: MULTI-PROVIDER GROUP (left: 1015, top: 2014, w: 336, h: 270) */}
          <div
            id="pricing-card-group"
            className="pos glass-shell"
            style={{ '--x': 1015, '--y': 2014, '--w': 336, '--h': 270, borderRadius: 'calc(24 * var(--u))', padding: 'calc(28 * var(--u)) calc(32 * var(--u))' } as React.CSSProperties}
          >
            <div style={{ fontSize: 'calc(18.5 * var(--u))', fontWeight: 600, color: 'var(--sx-text)', whiteSpace: 'nowrap' } as React.CSSProperties}>
              Multi-Provider Group
            </div>

            <div className="flex items-baseline" style={{ marginTop: 'calc(12 * var(--u))', gap: 'calc(6 * var(--u))', whiteSpace: 'nowrap' } as React.CSSProperties}>
              <span style={{ fontSize: 'calc(42 * var(--u))', fontWeight: 700, color: 'var(--sx-text)', letterSpacing: 'calc(-1 * var(--u))', lineHeight: '1' } as React.CSSProperties}>$99</span>
              <span style={{ fontSize: 'calc(15 * var(--u))', color: 'color-mix(in srgb, var(--sx-text-secondary) 88%, transparent)' } as React.CSSProperties}>/ month</span>
            </div>

            <p className="m-0" style={{ marginTop: 'calc(14 * var(--u))', fontSize: 'calc(14 * var(--u))', lineHeight: '1.42', color: 'color-mix(in srgb, var(--sx-text-support) 85%, transparent)' } as React.CSSProperties}>
              Built for teams with multiple providers, calendars, and higher booking volume.
            </p>

            <button
              id="btn-plan-group"
              type="button"
              onClick={() => openModal('signup', 'Multi-Provider Group — $99/mo')}
              className="btn-mint-pill flex items-center justify-center rounded-full"
              style={{ marginTop: 'calc(22 * var(--u))', width: 'calc(184 * var(--u))', height: 'calc(44 * var(--u))', fontSize: 'calc(15 * var(--u))', gap: 'calc(7 * var(--u))' } as React.CSSProperties}
            >
              <span>Get Started</span>
              <span>→</span>
            </button>
          </div>
        </section>

        {/* ========================================================================= */}
        {/* LAYER 30: X-RAY REFERENCE OVERLAY (FOR PIXEL-PERFECT VERIFICATION)        */}
        {/* ========================================================================= */}
        <img
          id="xray-ref-img"
          src="/assets/starx_ref_orig.webp"
          alt="Original Reference Image Overlay"
          style={{ position: 'absolute', inset: '0', width: '100%', height: '100%', zIndex: 30, opacity: 0, pointerEvents: 'none', transition: 'opacity 0.15s ease' } as React.CSSProperties}
        />

      </div>
    </main>
  </div>

  {/* ========================================================================= */}
  {/* MOBILE RECONSTRUCTED & ART-DIRECTED SPATIAL EXPERIENCE (< 768px)          */}
  {/* ========================================================================= */}
  <div className="block md:hidden">
    <StarXFlowMobileStage
      nowLabel={formatClock24(now)}
      monthYearLabel={formatMonthYear(viewYear, viewMonth)}
      canPrevMonth={canPrevMonth}
      canNextMonth={canNextMonth}
      onChangeMonth={handleShiftMonth}
      calendarCells={calendarCells}
      selectedDateKey={selectedDateKey}
      onSelectDate={handleSelectCalendarDate}
      heroSchedule={heroSchedule}
      selectedSlot={activeSlotLabel}
      selectedFullSlot={activeSlotFullLabel}
      onSelectSlot={selectTimeSlot}
      activeWorkflowTab={activeWorkflowTab}
      onSelectWorkflowTab={selectWorkflowTab}
      onCycleWorkflowTab={cycleWorkflowTab}
      activeProvider={activeProvider}
      onSelectProvider={setActiveProvider}
      onTriggerPulse={triggerActionPulse}
      onShowToast={showToast}
      activeChallengeIdx={activeChallengeIdx}
      onSelectChallenge={highlightChallenge}
      activeOrbitalIdx={activeOrbitalIdx}
      onSelectOrbitalNode={selectOrbitalNode}
      onPulseAllNodes={pulseAllNodes}
      onOpenModal={openModal}
      onOpenCapability={openCapabilityDetail}
      onScrollToSection={scrollToSection}
      onOpenVideoDemo={() => setPromoVideoOpen(true)}
    />
  </div>

  {/* =========================================================================== */}
  {/* EXPANDED 12-SCENE LEGACY CONTENT RESTORATION IN EMERALD LIQUID GLASS        */}
  {/* Preserves 100% of verified copy from https://starx-flow.runs-on.dev         */}
  {/* =========================================================================== */}
  <div id="starx-extended-scenes" className="emerald-sanctuary-ext text-emerald-50">

    {/* ========================================================================= */}
    {/* SCENE 01B: LIVE WHATSAPP CONVERSATION & SCHEDULING SIMULATION            */}
    {/* ========================================================================= */}
    <section id="scene-legacy-hero-bridge" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-16 pb-14">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        {/* Left: Conversational Intelligence Overview & Real Proof */}
        <div className="lg:col-span-6 space-y-5">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-white/[0.08] bg-surface/80 text-xs font-mono font-medium text-emerald-300">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
            <span>Live WhatsApp Simulation</span>
          </div>

          <h2 className="font-editorial text-3xl sm:text-4xl lg:text-5xl font-normal text-white leading-tight tracking-tight">
            Experience the autonomous receptionist,<br/>
            <span className="text-emerald-300">live in action.</span>
          </h2>

          <p className="text-base text-zinc-300 leading-relaxed max-w-xl">
            Test how StarX Flow converts client inquiries, handles scheduling questions, and confirms appointments inside WhatsApp in under two seconds.
          </p>

          <div className="flex flex-wrap items-center gap-4 pt-2">
            <button
              type="button"
              onClick={() => openModal('signup', '14-Day Free Trial')}
              className="px-6 py-3 rounded-full font-semibold text-xs text-emerald-950 bg-emerald-400 hover:bg-emerald-300 transition-colors cursor-pointer shadow-lg"
            >
              Start Free Trial →
            </button>
            <a
              href="#scene-onboarding"
              className="px-5 py-3 rounded-full font-medium text-xs text-zinc-300 hover:text-white border border-white/[0.1] hover:border-white/[0.2] bg-white/[0.02] transition-colors"
            >
              See 10-Minute Setup
            </a>
          </div>

          {/* Product Focus Strip */}
          <div className="flex items-center gap-3 pt-3">
            <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0 shadow-[0_0_8px_#34d399]" aria-hidden="true" />
            <div>
              <div className="text-sm font-medium text-white">Built for modern service businesses worldwide.</div>
              <div className="text-xs text-zinc-400">Clinics, salons, gyms, spas &amp; solo practitioners worldwide</div>
            </div>
          </div>
        </div>

        {/* Right: AI Receptionist Massage Demo Widget */}
        <div className="lg:col-span-6">
          <div className="rounded-3xl p-6 sm:p-7 relative overflow-hidden surface-card-emerald shadow-2xl">
            <div className="flex items-center justify-between pb-4 border-b border-white/[0.08]">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center text-emerald-300 font-semibold text-sm">
                  AI
                </div>
                <div>
                  <div className="text-sm font-semibold text-white">AI Receptionist</div>
                  <div className="text-xs text-emerald-400 flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
                    <span>Online • Operating normally</span>
                  </div>
                </div>
              </div>
              <span className="text-[11px] font-mono px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-400/25 text-emerald-300">
                Sub-2s Response
              </span>
            </div>

            {/* Conversation Thread */}
            <div id="sarah-demo-thread" className="space-y-3.5 my-5 text-sm">
              <div className="max-w-[85%] rounded-2xl rounded-tl-sm bg-surface border border-white/[0.06] px-4 py-3 text-zinc-200">
                Hi, do you have any slots for a deep tissue massage tomorrow?
              </div>

              <div className="max-w-[88%] ml-auto rounded-2xl rounded-tr-sm bg-raised border border-emerald-500/30 px-4 py-3 text-white shadow-lg">
                Hi! We have openings at <strong>10:30 AM</strong> and <strong>2:00 PM</strong> with therapist Sarah. Want me to book one?
              </div>
            </div>

            {/* Interactive Reply Simulation Input */}
            <form onSubmit={handleSarahDemoReply} className="flex items-center gap-2 mt-3">
              <input
                id="sarah-demo-input"
                aria-label="Message AI Receptionist demo"
                type="text"
                placeholder="Message AI Receptionist... (e.g. Book 2:00 PM please)"
                className="flex-1 rounded-full bg-canvas-alt border border-white/[0.1] px-4 py-2.5 text-xs text-white placeholder-zinc-400 focus:outline-none focus:border-emerald-400 transition-colors"
              />
              <button
                type="submit"
                className="px-4 py-2.5 rounded-full text-xs font-semibold text-emerald-950 bg-emerald-400 hover:bg-emerald-300 transition-colors cursor-pointer shrink-0"
              >
                Send
              </button>
            </form>

            {/* Confirmed Appointment Toast Strip inside Widget */}
            <div
              id="sarah-demo-confirmed-banner"
              className="mt-4 rounded-2xl bg-emerald-500/10 border border-emerald-400/30 px-4 py-2.5 flex items-center justify-between text-xs text-zinc-200"
            >
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-emerald-400 text-emerald-950 font-bold inline-flex items-center justify-center text-xs">✓</span>
                <span id="sarah-demo-confirmed-text" className="font-medium text-white">Appointment confirmed — Sarah K., Deep Tissue, 2:00 PM</span>
              </div>
              <span className="text-[11px] text-emerald-400 font-mono">Synced</span>
            </div>
          </div>
        </div>
      </div>

      {/* Scene 01C: Verified Platform Integrations & Security Architecture Bar */}
      <div id="scene-integrations" className="mt-14 rounded-3xl p-6 sm:p-8 surface-card-emerald shadow-xl">
        <div className="text-center max-w-3xl mx-auto">
          <div className="text-xs font-mono text-emerald-400">Verified Integrations &amp; Security Architecture</div>
          <p className="text-sm text-zinc-400 mt-2">
            Direct API integrations with Meta WhatsApp Cloud API, Google Calendar, Microsoft Graph Calendar, Instagram Graph API, Creem, and Supabase.
          </p>
        </div>

        {/* 6 Verified Integration Pills */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mt-6">
          <div className="rounded-xl bg-surface border border-white/[0.07] px-3.5 py-2.5 text-center text-xs font-mono text-zinc-300">Meta WhatsApp</div>
          <div className="rounded-xl bg-surface border border-white/[0.07] px-3.5 py-2.5 text-center text-xs font-mono text-zinc-300">Google Calendar</div>
          <div className="rounded-xl bg-surface border border-white/[0.07] px-3.5 py-2.5 text-center text-xs font-mono text-zinc-300">Microsoft Graph</div>
          <div className="rounded-xl bg-surface border border-white/[0.07] px-3.5 py-2.5 text-center text-xs font-mono text-zinc-300">Instagram API</div>
          <div className="rounded-xl bg-surface border border-white/[0.07] px-3.5 py-2.5 text-center text-xs font-mono text-zinc-300">Creem Billing</div>
          <div className="rounded-xl bg-surface border border-white/[0.07] px-3.5 py-2.5 text-center text-xs font-mono text-zinc-300">Supabase RLS</div>
        </div>

        {/* 4 Core Security & Commercial Trust Badges */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-4 pt-4 border-t border-white/[0.06]">
          <div className="flex items-center justify-center gap-2 text-xs font-medium text-zinc-300">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span><span>0% Booking Commission</span>
          </div>
          <div className="flex items-center justify-center gap-2 text-xs font-medium text-zinc-300">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span><span>Concurrency Exclusion Locks</span>
          </div>
          <div className="flex items-center justify-center gap-2 text-xs font-medium text-zinc-300">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span><span>100% Direct Client Ownership</span>
          </div>
          <div className="flex items-center justify-center gap-2 text-xs font-medium text-zinc-300">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span><span>TLS 1.3 &amp; At-Rest Encryption</span>
          </div>
        </div>
      </div>
    </section>

    <div className="spatial-pedestal-line max-w-5xl mx-auto"></div>

    {/* ========================================================================= */}
    {/* SCENE 02B: BUSINESS PROBLEMS, ZERO-COMMISSION PRICING & ROI CALCULATOR */}
    {/* ========================================================================= */}
    <section id="scene-revenue-leakage"  className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left 7 Cols: Your front desk is leaking revenue + 3 Numbered Problems */}
        <div className="lg:col-span-7 space-y-6">
          <div>
            <div className="eyebrow-emerald">The Daily Revenue Drain</div>
            <h2 className="font-editorial text-4xl sm:text-5xl font-normal text-white mt-2 leading-tight">
              Your front desk is leaking revenue.
            </h2>
            <p className="text-sm sm:text-base text-emerald-100/80 mt-3 leading-relaxed">
              When you are treating a patient, teaching a class, or styling hair, unanswered calls and late text replies go straight to your competitors.
            </p>
          </div>

          <div className="space-y-6 pt-3">
            <div className="flex items-start gap-5 pb-5 border-b border-emerald-500/15">
              <span className="font-editorial text-3xl font-semibold text-emerald-400 leading-none shrink-0">01</span>
              <div>
                <h3 className="text-base font-semibold text-white">Missed Bookings</h3>
                <p className="text-sm text-emerald-100/75 mt-1.5 leading-relaxed">
                  Over 62% of calls to local businesses go unanswered during busy hours or after-hours, leading directly to lost clients.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-5 pb-5 border-b border-emerald-500/15">
              <span className="font-editorial text-3xl font-semibold text-emerald-400 leading-none shrink-0">02</span>
              <div>
                <h3 className="text-base font-semibold text-white">Juggling Admin Tasks</h3>
                <p className="text-sm text-emerald-100/75 mt-1.5 leading-relaxed">
                  Manually managing booking links, reminder texts, calendar syncs, and intake forms wastes hours of high-value staff time.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-5">
              <span className="font-editorial text-3xl font-semibold text-emerald-400 leading-none shrink-0">03</span>
              <div>
                <h3 className="text-base font-semibold text-white">Leaked Leads</h3>
                <p className="text-sm text-emerald-100/75 mt-1.5 leading-relaxed">
                  No automated follow-ups to convert trial signups, rescue no-shows, or request post-visit Google reviews.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Right 5 Cols: Zero-Commission Card + Interactive ROI Recovery Calculator */}
        <div className="lg:col-span-5 space-y-6">
          <div className="rounded-3xl p-7 text-center border border-white/[0.1] surface-card-emerald shadow-xl relative overflow-hidden">
            <div className="text-xs font-mono text-emerald-400">Flat Software Pricing</div>
            <div className="font-editorial text-6xl sm:text-7xl font-light text-white mt-2 tracking-tight tabular-nums">
              0%
            </div>
            <p className="text-sm text-zinc-400 mt-2 font-normal">
              Per-booking commissions — keep every dollar of service revenue while automating inquiries around the clock
            </p>
          </div>

          {/* Interactive Lead & Time Recovery ROI Calculator (from /pricing) */}
          <div className="rounded-3xl p-6 space-y-4 border border-white/[0.1] surface-card-emerald shadow-xl">
            <div>
              <div className="text-xs font-mono font-medium text-emerald-400">Lead &amp; Time Recovery Calculator</div>
              <p className="text-xs text-zinc-400 mt-1">
                Estimate how much revenue and administrative time StarX Flow reclaims each month.
              </p>
            </div>

            <div>
              <div className="flex justify-between text-xs font-medium mb-1">
                <label htmlFor="roi-session-val" className="text-emerald-100">Average Session Value</label>
                <span id="roi-session-readout" className="text-emerald-300 font-bold">$80</span>
              </div>
              <input
                id="roi-session-val"
                type="range"
                min="30"
                max="300"
                step="5"
                value="80"
                onInput={updateRoiCalculator} onChange={updateRoiCalculator}
                className="w-full accent-emerald-400 cursor-pointer"
              />
              <div className="flex justify-between text-xs text-emerald-200/80">
                <span>$30</span><span>$150</span><span>$300</span>
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs font-medium mb-1">
                <label htmlFor="roi-missed-calls" className="text-emerald-100">Est. Missed Calls / Month</label>
                <span id="roi-missed-readout" className="text-emerald-300 font-bold">20 inquiries</span>
              </div>
              <input
                id="roi-missed-calls"
                type="range"
                min="5"
                max="100"
                step="1"
                value="20"
                onInput={updateRoiCalculator} onChange={updateRoiCalculator}
                className="w-full accent-emerald-400 cursor-pointer"
              />
              <div className="flex justify-between text-xs text-emerald-200/80">
                <span>5 leads</span><span>50 leads</span><span>100 leads</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2">
              <div className="rounded-2xl bg-canvas-alt/90 border border-emerald-400/35 p-3.5">
                <div className="text-xs text-emerald-300">Est. Monthly Recovery</div>
                <div id="roi-monthly-recovery" className="text-2xl font-bold text-white mt-0.5 tabular-nums">$1,200</div>
                <div className="text-xs text-emerald-200/80 mt-1">Conservative 75% capture rate via WhatsApp AI assistant.</div>
              </div>
              <div className="rounded-2xl bg-canvas-alt/90 border border-emerald-400/35 p-3.5">
                <div className="text-xs text-emerald-300">Staff Hours Saved</div>
                <div id="roi-hours-saved" className="text-2xl font-bold text-white mt-0.5 tabular-nums">30 hrs</div>
                <div className="text-xs text-emerald-200/80 mt-1">Saves 1.5 hours of reminders &amp; callbacks per lead.</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <div className="spatial-pedestal-line max-w-5xl mx-auto"></div>

    {/* ========================================================================= */}
    {/* SCENE 04: THREE-STAGE ARCHITECTURAL GLASS ONBOARDING (< 10 MINUTES)       */}
    {/* ========================================================================= */}
    <section id="scene-onboarding"  className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
      <div className="text-center max-w-3xl mx-auto">
        <div className="eyebrow-emerald">Onboarding Setup</div>
        <h2 className="font-editorial text-4xl sm:text-5xl font-normal text-white mt-2">
          Launch in under 10 minutes.
        </h2>
        <p className="text-sm sm:text-base text-emerald-100/80 mt-3 leading-relaxed">
          You don't need an engineering team to automate your front desk. We've built an operational workflow that integrates directly into your day-to-day.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-12">
        {/* Step 01 */}
        <div className="spatial-glass-card rounded-3xl p-8 relative">
          <div className="mb-5">
            <span className="font-editorial text-5xl font-semibold text-emerald-400/90">01</span>
          </div>
          <h3 className="text-lg font-semibold text-white">Connect Your Calendars</h3>
          <p className="text-sm text-emerald-100/75 mt-2 leading-relaxed">
            Sync Google Calendar, Outlook, and your POS systems in just two clicks. Keep your staff availability synchronized in real-time.
          </p>
        </div>

        {/* Step 02 */}
        <div className="spatial-glass-card rounded-3xl p-8 relative">
          <div className="mb-5">
            <span className="font-editorial text-5xl font-semibold text-emerald-400/90">02</span>
          </div>
          <h3 className="text-lg font-semibold text-white">Configure Services</h3>
          <p className="text-sm text-emerald-100/75 mt-2 leading-relaxed">
            Input your service menus, pricing, team rosters, and common questions. Our AI trains on your exact operational rules in under 5 minutes.
          </p>
        </div>

        {/* Step 03 */}
        <div className="spatial-glass-card rounded-3xl p-8 relative">
          <div className="mb-5">
            <span className="font-editorial text-5xl font-semibold text-emerald-400/90">03</span>
          </div>
          <h3 className="text-lg font-semibold text-white">Activate AI Receptionist</h3>
          <p className="text-sm text-emerald-100/75 mt-2 leading-relaxed">
            Launch your custom 24/7 WhatsApp AI receptionist. Instantly capture incoming leads, schedule appointments, and follow up.
          </p>
        </div>
      </div>
    </section>

    <div className="spatial-pedestal-line max-w-5xl mx-auto"></div>

    {/* ========================================================================= */}
    {/* SCENE 06B: ENGINEERED FOR OPERATIONAL EXCELLENCE (FULL EXPLANATIONS)      */}
    {/* ========================================================================= */}
    <section id="scene-operational-excellence"  className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
      <div className="text-center max-w-3xl mx-auto">
        <div className="eyebrow-emerald">Core Capabilities — Complete Specification</div>
        <h2 className="font-editorial text-4xl sm:text-5xl font-normal text-white mt-2">
          Engineered for Operational Excellence.
        </h2>
        <p className="text-sm sm:text-base text-emerald-100/80 mt-3 leading-relaxed">
          Stop losing leads to manual administration. Let AI and native automation scale your booking capacity and drive repeat visits.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mt-12">
        <div className="p-7 rounded-2xl bg-emerald-950/25 border border-emerald-500/15">
          <div className="text-xs font-mono font-medium text-emerald-400">01 / BOOKINGS</div>
          <h3 className="text-lg font-semibold text-white mt-2">24/7 WhatsApp Bookings</h3>
          <p className="text-sm text-emerald-100/75 mt-2 leading-relaxed">
            Enable clients to schedule, reschedule, or cancel slots late at night when your front desk is closed.
          </p>
        </div>

        <div className="p-7 rounded-2xl bg-emerald-950/25 border border-emerald-500/15">
          <div className="text-xs font-mono font-medium text-emerald-400">02 / ATTENDANCE</div>
          <h3 className="text-lg font-semibold text-white mt-2">No-Show Prevention</h3>
          <p className="text-sm text-emerald-100/75 mt-2 leading-relaxed">
            Auto-send smart confirmation invites and 24-hour reminders directly over WhatsApp to secure bookings.
          </p>
        </div>

        <div className="p-7 rounded-2xl bg-emerald-950/25 border border-emerald-500/15">
          <div className="text-xs font-mono font-medium text-emerald-400">03 / REPUTATION</div>
          <h3 className="text-lg font-semibold text-white mt-2">Google Review Booster</h3>
          <p className="text-sm text-emerald-100/75 mt-2 leading-relaxed">
            Automatically follow up with clients post-session to invite feedback and strengthen local search visibility.
          </p>
        </div>

        <div className="p-7 rounded-2xl bg-emerald-950/25 border border-emerald-500/15">
          <div className="text-xs font-mono font-medium text-emerald-400">04 / SYNCHRONIZATION</div>
          <h3 className="text-lg font-semibold text-white mt-2">Staff Calendar Sync</h3>
          <p className="text-sm text-emerald-100/75 mt-2 leading-relaxed">
            Real-time, two-way sync with Google Calendar and Microsoft Outlook across all staff members.
          </p>
        </div>

        <div className="p-7 rounded-2xl bg-emerald-950/25 border border-emerald-500/15">
          <div className="text-xs font-mono font-medium text-emerald-400">05 / ONBOARDING</div>
          <h3 className="text-lg font-semibold text-white mt-2">WhatsApp Intake Forms</h3>
          <p className="text-sm text-emerald-100/75 mt-2 leading-relaxed">
            Deliver digital waiver links, health questionnaires, and gym registration forms automatically prior to visits.
          </p>
        </div>

        <div className="p-7 rounded-2xl bg-emerald-950/25 border border-emerald-500/15">
          <div className="text-xs font-mono font-medium text-emerald-400">06 / TELEMETRY</div>
          <h3 className="text-lg font-semibold text-white mt-2">Unified Service CRM</h3>
          <p className="text-sm text-emerald-100/75 mt-2 leading-relaxed">
            Aggregate client session histories, staff notes, and scheduling labels in a beautiful unified dashboard.
          </p>
        </div>
      </div>
    </section>

    <div className="spatial-pedestal-line max-w-5xl mx-auto"></div>

    {/* ========================================================================= */}
    {/* SCENE 07: CUSTOMER SEGMENTS & USE CASES (SOLO VS. GROWING PRACTICES)      */}
    {/* ========================================================================= */}
    <section id="scene-customer-segments"  className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
      <div className="text-center max-w-3xl mx-auto">
        <div className="eyebrow-emerald">Purpose-Built For Your Scale</div>
        <h2 className="font-editorial text-4xl sm:text-5xl font-normal text-white mt-2">
          Engineered for Solo Operators and Growing Practices
        </h2>
        <p className="text-sm sm:text-base text-emerald-100/80 mt-3 leading-relaxed">
          Whether you operate a solo clinic chair or coordinate a multi-staff wellness center, StarX Flow provides the exact operational infrastructure you need without commission markups.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mt-12">
        {/* Segment 1: Small Businesses & Solo Practices */}
        <div className="spatial-glass-card rounded-3xl p-7 sm:p-8 flex flex-col justify-between">
          <div>
            <div className="inline-block px-3 py-1 rounded-full text-xs font-medium bg-emerald-500/15 border border-emerald-400/35 text-emerald-300">
              Dentists, Salons, Coaches, Solo Therapists
            </div>
            <h3 className="font-editorial text-3xl font-normal text-white mt-3">
              Small Businesses &amp; Solo Practices
            </h3>
            <p className="text-sm text-emerald-100/80 mt-2 leading-relaxed">
              Eliminate missed appointments when you are busy treating clients. StarX Flow acts as your full-time digital front desk with zero setup complexity.
            </p>

            <ul className="space-y-3.5 mt-6 text-sm text-emerald-100/90">
              <li className="flex items-start gap-2.5">
                <span className="text-emerald-400 font-bold mt-0.5">✓</span>
                <span><strong className="text-white">5-Minute Plug-and-Play Setup:</strong> Connect your Google Calendar, paste your services and FAQs, and go live instantly.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="text-emerald-400 font-bold mt-0.5">✓</span>
                <span><strong className="text-white">0% Booking Commission:</strong> Flat subscription pricing. You keep 100% of your service revenue with zero per-booking penalties.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="text-emerald-400 font-bold mt-0.5">✓</span>
                <span><strong className="text-white">Direct Chat Booking:</strong> Clients book in seconds on WhatsApp and Instagram without downloading specialized marketplace apps.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="text-emerald-400 font-bold mt-0.5">✓</span>
                <span><strong className="text-white">24/7 After-Hours Coverage:</strong> Never lose an evening or weekend lead. AI captures and confirms slots while your front office is closed.</span>
              </li>
            </ul>
          </div>

          <div className="mt-8 pt-5 border-t border-emerald-500/20 flex flex-wrap items-center justify-between gap-4">
            <span className="text-xs font-medium text-emerald-200">Starter plan from $29/mo (€29/mo) • 14-day free trial</span>
            <button
              type="button"
              onClick={() => openModal('signup', 'Starter Plan — $29/mo')}
              className="px-5 py-2.5 rounded-full text-xs font-semibold text-emerald-950 bg-emerald-400 hover:bg-emerald-300 transition-colors cursor-pointer"
            >
              Start Free Trial →
            </button>
          </div>
        </div>

        {/* Segment 2: Multi-Provider & Growing Groups */}
        <div className="spatial-glass-card rounded-3xl p-7 sm:p-8 flex flex-col justify-between">
          <div>
            <div className="inline-block px-3 py-1 rounded-full text-xs font-medium bg-emerald-500/15 border border-emerald-400/35 text-emerald-300">
              Clinics, Studios, Multi-Location Practices
            </div>
            <h3 className="font-editorial text-3xl font-normal text-white mt-3">
              Multi-Provider &amp; Growing Groups
            </h3>
            <p className="text-sm text-emerald-100/80 mt-2 leading-relaxed">
              Coordinate complex team schedules, manage room resources, and maintain enterprise data privacy with deterministic concurrency safeguards.
            </p>

            <ul className="space-y-3.5 mt-6 text-sm text-emerald-100/90">
              <li className="flex items-start gap-2.5">
                <span className="text-emerald-400 font-bold mt-0.5">✓</span>
                <span><strong className="text-white">Zero Double-Booking Guarantee:</strong> Database-level PostgreSQL exclusion constraints serialize simultaneous booking requests.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="text-emerald-400 font-bold mt-0.5">✓</span>
                <span><strong className="text-white">PostgreSQL Row-Level Security:</strong> Cryptographically isolated multi-tenant architecture on Supabase with GDPR export endpoints.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="text-emerald-400 font-bold mt-0.5">✓</span>
                <span><strong className="text-white">Multi-Staff Roster Synchronization:</strong> Real-time two-way synchronization with Google Calendar and Microsoft Outlook across all team members.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="text-emerald-400 font-bold mt-0.5">✓</span>
                <span><strong className="text-white">Deterministic Human Escalation:</strong> Intent triggers instantly flag high-priority inquiries and notify human desk staff with full conversation telemetry.</span>
              </li>
            </ul>
          </div>

          <div className="mt-8 pt-5 border-t border-emerald-500/20 flex flex-wrap items-center justify-between gap-4">
            <span className="text-xs font-medium text-emerald-200">Pro plan at $99/mo • Workspace data isolation</span>
            <a
              href="#scene-guarantees"
              className="px-5 py-2.5 rounded-full text-xs font-semibold text-emerald-100 border border-emerald-400/45 hover:bg-emerald-500/20 transition-colors"
            >
              Inspect Architecture →
            </a>
          </div>
        </div>
      </div>
    </section>

    <div className="spatial-pedestal-line max-w-5xl mx-auto"></div>

    {/* ========================================================================= */}
    {/* SCENE 08 & 10: PLATFORM GUARANTEES & OPERATIONAL INDEPENDENCE             */}
    {/* ========================================================================= */}
    <section id="scene-guarantees"  className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
      <div className="text-center max-w-3xl mx-auto">
        <div className="eyebrow-emerald">Platform Guarantees</div>
        <h2 className="font-editorial text-4xl sm:text-5xl font-normal text-white mt-2">
          Engineered for trust. Built for operational independence.
        </h2>
        <p className="text-sm sm:text-base text-emerald-100/80 mt-3 leading-relaxed">
          Independent service businesses depend on precision booking and client trust. Here are the core technical guarantees built into StarX Flow.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-12">
        {/* Guarantee 1 */}
        <div className="spatial-glass-card rounded-3xl p-7 flex flex-col justify-between">
          <div>
            <span className="px-3 py-1 rounded-full text-[11px] font-semibold bg-emerald-500/15 border border-emerald-400/35 text-emerald-300">
              Concurrency Locked
            </span>
            <h3 className="text-xl font-semibold text-white mt-4">Zero Double-Booking Guarantee</h3>
            <p className="text-sm text-emerald-100/80 mt-2.5 leading-relaxed">
              Real-time two-way synchronization with Google Calendar and Microsoft Outlook, reinforced with PostgreSQL exclusion constraint locks at the database engine level to mathematically prevent overlapping slot bookings.
            </p>
          </div>
          <button
            type="button"
            onClick={() => openModal('capability', 'Zero Double-Booking Architecture', 'PostgreSQL GIST exclusion constraints serialize concurrent slot reservations at the database kernel level alongside two-way Google & Outlook calendar webhooks.')}
            className="mt-6 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300 hover:text-white bg-transparent border-0 p-0 cursor-pointer"
          >
            <span>View Calendar Architecture</span><span>→</span>
          </button>
        </div>

        {/* Guarantee 2 */}
        <div className="spatial-glass-card rounded-3xl p-7 flex flex-col justify-between">
          <div>
            <span className="px-3 py-1 rounded-full text-[11px] font-semibold bg-emerald-500/15 border border-emerald-400/35 text-emerald-300">
              Zero Marketplace Lock-in
            </span>
            <h3 className="text-xl font-semibold text-white mt-4">100% Direct Client Ownership</h3>
            <p className="text-sm text-emerald-100/80 mt-2.5 leading-relaxed">
              Unlike marketplace directories that pool your clients into public aggregators and cross-sell competitors, StarX Flow stores your contacts, conversations, and appointments in your private tenant database with Row Level Security.
            </p>
          </div>
          <button
            type="button"
            onClick={() => openModal('capability', 'Tenant-Isolated Security Architecture', 'Every tenant workspace is isolated via Supabase PostgreSQL Row-Level Security [RLS], TLS 1.3 transport encryption, at-rest encryption, and instant GDPR export endpoints.')}
            className="mt-6 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300 hover:text-white bg-transparent border-0 p-0 cursor-pointer"
          >
            <span>View Security Architecture</span><span>→</span>
          </button>
        </div>

        {/* Guarantee 3 */}
        <div className="spatial-glass-card rounded-3xl p-7 flex flex-col justify-between">
          <div>
            <span className="px-3 py-1 rounded-full text-[11px] font-semibold bg-emerald-500/15 border border-emerald-400/35 text-emerald-300">
              0% Commission Deductions
            </span>
            <h3 className="text-xl font-semibold text-white mt-4">Predictable Flat-Rate Pricing</h3>
            <p className="text-sm text-emerald-100/80 mt-2.5 leading-relaxed">
              StarX Flow charges a flat monthly software subscription [$29 to $99/mo] with no per-booking fees or hidden percentages. When your clinic, gym, or salon grows, your software bill remains flat and predictable.
            </p>
          </div>
          <a
            href="#scene-pricing-comparison"
            className="mt-6 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300 hover:text-white"
          >
            <span>View Transparent Pricing</span><span>→</span>
          </a>
        </div>
      </div>
    </section>

    <div className="spatial-pedestal-line max-w-5xl mx-auto"></div>

    {/* ========================================================================= */}
    {/* TARGETED ADDITION 1: INTERACTIVE AI PLAYGROUND ("Don't just read it.")    */}
    {/* ========================================================================= */}
    <InteractiveAiPlayground />

    <div className="spatial-pedestal-line max-w-5xl mx-auto"></div>

    {/* ========================================================================= */}
    {/* TARGETED ADDITION 2: HOW IT WORKS FLOW ("Three steps. One smooth flow.")  */}
    {/* ========================================================================= */}
    <HowItWorksFlowSection />

    <div className="spatial-pedestal-line max-w-5xl mx-auto"></div>

    {/* ========================================================================= */}
    {/* SCENE 09B: COMPLETE 3-TIER PRICING COMPARISON ($29 / $59 / $99)           */}
    {/* ========================================================================= */}
    <section id="scene-pricing-comparison"  className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
      <div className="text-center max-w-3xl mx-auto">
        <div className="eyebrow-emerald">Transparent Pricing — Full Plan Specifications</div>
        <h2 className="font-editorial text-4xl sm:text-5xl font-normal text-white mt-2">
          Flat subscriptions. No booking commissions.
        </h2>
        <p className="text-sm sm:text-base text-emerald-100/80 mt-3 leading-relaxed">
          Choose a plan that matches your booking volume. Save time, recover missed calls, and run a modern front desk.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-12">
        {/* Tier 1: Starter ($29/mo) */}
        <div className="spatial-glass-card rounded-3xl p-7 flex flex-col justify-between">
          <div>
            <div className="text-lg font-semibold text-white">Starter (Solo / Small Business)</div>
            <p className="text-xs text-emerald-200/80 mt-1">Ideal for solo wellness, coaching, or beauty practitioners.</p>
            <div className="mt-5 flex items-baseline gap-1.5">
              <span className="font-editorial text-5xl font-bold text-white">$29</span>
              <span className="text-xs text-emerald-200/80">/month • Billed monthly</span>
            </div>
            <ul className="space-y-2.5 mt-6 text-xs text-emerald-100/90">
              <li className="flex items-center gap-2"><span className="text-emerald-400">✓</span><span>1 WhatsApp AI Receptionist</span></li>
              <li className="flex items-center gap-2"><span className="text-emerald-400">✓</span><span>Up to 150 bookings/month</span></li>
              <li className="flex items-center gap-2"><span className="text-emerald-400">✓</span><span>Google Calendar &amp; Outlook Sync</span></li>
              <li className="flex items-center gap-2"><span className="text-emerald-400">✓</span><span>Standard WhatsApp intake forms</span></li>
              <li className="flex items-center gap-2"><span className="text-emerald-400">✓</span><span>Basic CRM dashboards</span></li>
              <li className="flex items-center gap-2"><span className="text-emerald-400">✓</span><span>Email support</span></li>
            </ul>
          </div>
          <button
            type="button"
            onClick={() => openModal('signup', 'Starter — $29/month')}
            className="mt-7 w-full py-3 rounded-full text-xs font-semibold text-emerald-950 bg-emerald-400 hover:bg-emerald-300 transition-colors cursor-pointer"
          >
            Start 14-Day Trial →
          </button>
        </div>

        {/* Tier 2: Growth ($59/mo - Most Popular) */}
        <div className="spatial-glass-card rounded-3xl p-7 flex flex-col justify-between border-emerald-400/60 relative">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-lg font-semibold text-white">Growth</span>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-emerald-400 text-emerald-950">Most Popular</span>
            </div>
            <p className="text-xs text-emerald-200/80 mt-1">Best for established gyms, clinics, and multi-staff salons/spas.</p>
            <div className="mt-5 flex items-baseline gap-1.5">
              <span className="font-editorial text-5xl font-bold text-white">$59</span>
              <span className="text-xs text-emerald-200/80">/month • Billed monthly</span>
            </div>
            <ul className="space-y-2.5 mt-6 text-xs text-emerald-100/90">
              <li className="flex items-center gap-2"><span className="text-emerald-400">✓</span><span>3 WhatsApp AI Receptionists</span></li>
              <li className="flex items-center gap-2"><span className="text-emerald-400">✓</span><span>Unlimited bookings/month</span></li>
              <li className="flex items-center gap-2"><span className="text-emerald-400">✓</span><span>Google Review Booster &amp; CRM sequences</span></li>
              <li className="flex items-center gap-2"><span className="text-emerald-400">✓</span><span>Automated no-show recovery</span></li>
              <li className="flex items-center gap-2"><span className="text-emerald-400">✓</span><span>Staff calendar utilization logs</span></li>
              <li className="flex items-center gap-2"><span className="text-emerald-400">✓</span><span>Priority email support</span></li>
            </ul>
          </div>
          <button
            type="button"
            onClick={() => openModal('signup', 'Growth — $59/month')}
            className="mt-7 w-full py-3 rounded-full text-xs font-semibold text-emerald-950 bg-emerald-400 hover:bg-emerald-300 transition-colors cursor-pointer shadow-md"
          >
            Start 14-Day Trial →
          </button>
        </div>

        {/* Tier 3: Pro / Multi-Provider Group ($99/mo) */}
        <div className="spatial-glass-card rounded-3xl p-7 flex flex-col justify-between">
          <div>
            <div className="text-lg font-semibold text-white">Pro (Multi-Provider Group)</div>
            <p className="text-xs text-emerald-200/80 mt-1">Best for local franchises and multi-location service groups.</p>
            <div className="mt-5 flex items-baseline gap-1.5">
              <span className="font-editorial text-5xl font-bold text-white">$99</span>
              <span className="text-xs text-emerald-200/80">/month • Billed monthly</span>
            </div>
            <ul className="space-y-2.5 mt-6 text-xs text-emerald-100/90">
              <li className="flex items-center gap-2"><span className="text-emerald-400">✓</span><span>Unlimited AI Receptionists</span></li>
              <li className="flex items-center gap-2"><span className="text-emerald-400">✓</span><span>Multi-location routing rules</span></li>
              <li className="flex items-center gap-2"><span className="text-emerald-400">✓</span><span>Dedicated WhatsApp numbers</span></li>
              <li className="flex items-center gap-2"><span className="text-emerald-400">✓</span><span>Custom database CRM integrations</span></li>
              <li className="flex items-center gap-2"><span className="text-emerald-400">✓</span><span>White-label calendar widgets</span></li>
              <li className="flex items-center gap-2"><span className="text-emerald-400">✓</span><span>24/7 dedicated manager support</span></li>
            </ul>
          </div>
          <button
            type="button"
            onClick={() => openModal('signup', 'Pro — $99/month')}
            className="mt-7 w-full py-3 rounded-full text-xs font-semibold text-emerald-950 bg-emerald-400 hover:bg-emerald-300 transition-colors cursor-pointer"
          >
            Start 14-Day Trial →
          </button>
        </div>
      </div>
    </section>

    <div className="spatial-pedestal-line max-w-5xl mx-auto"></div>

    {/* ========================================================================= */}
    {/* SCENE 11: COMPREHENSIVE GLASS FAQ & 5 CORE DIFFERENTIATORS                */}
    {/* ========================================================================= */}
    <section id="scene-faq"  className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
      <div className="text-center max-w-3xl mx-auto">
        <div className="eyebrow-emerald">Product Intelligence &amp; FAQs</div>
        <h2 className="font-editorial text-4xl sm:text-5xl font-normal text-white mt-2">
          Everything you need to know about StarX Flow.
        </h2>
      </div>

      <div className="space-y-4 mt-10">
        {/* FAQ 1 */}
        <div className="spatial-glass-card rounded-2xl p-6">
          <h3 className="text-base font-semibold text-white">What is StarX Flow?</h3>
          <p className="text-sm text-emerald-100/85 mt-2 leading-relaxed">
            StarX Flow is an AI-powered Business Operating System designed for service businesses worldwide. Its AI receptionist helps teams answer customer questions and book appointments through channels such as WhatsApp. It brings calendars, CRM, and workflow automation into the same workspace.
          </p>
        </div>

        {/* FAQ 2 */}
        <div className="spatial-glass-card rounded-2xl p-6">
          <h3 className="text-base font-semibold text-white">Who is StarX Flow designed for?</h3>
          <p className="text-sm text-emerald-100/85 mt-2">
            StarX Flow is designed for appointment-driven service businesses worldwide, including:
          </p>
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-3 text-xs text-emerald-200">
            <li className="flex items-center gap-2"><span className="text-emerald-400">•</span><span>Gyms, fitness studios, and personal trainers</span></li>
            <li className="flex items-center gap-2"><span className="text-emerald-400">•</span><span>Medical clinics, dental offices, and physiotherapy practices</span></li>
            <li className="flex items-center gap-2"><span className="text-emerald-400">•</span><span>Hair salons, barber shops, and beauty studios</span></li>
            <li className="flex items-center gap-2"><span className="text-emerald-400">•</span><span>Spas, wellness centers, and pilates/yoga studios</span></li>
            <li className="flex items-center gap-2"><span className="text-emerald-400">•</span><span>Coaching, tutoring, and consulting practices</span></li>
          </ul>
        </div>

        {/* FAQ 3 */}
        <div className="spatial-glass-card rounded-2xl p-6">
          <h3 className="text-base font-semibold text-white">How does StarX Flow work?</h3>
          <p className="text-sm text-emerald-100/85 mt-2">StarX Flow works in three simple steps:</p>
          <ol className="space-y-2 mt-3 text-xs text-emerald-100/90 list-decimal list-inside">
            <li><strong className="text-white">Connect your calendar</strong> — Sync Google Calendar or Microsoft Outlook.</li>
            <li><strong className="text-white">Configure your AI receptionist</strong> — Enter your services, staff schedule, pricing, and FAQs into the dashboard.</li>
            <li><strong className="text-white">Go live on WhatsApp</strong> — Clients message your WhatsApp number. The AI checks availability, books the slot, and sends calendar confirmations.</li>
          </ol>
        </div>

        {/* FAQ 4 */}
        <div className="spatial-glass-card rounded-2xl p-6">
          <h3 className="text-base font-semibold text-white">Why use StarX Flow instead of traditional booking systems?</h3>
          <p className="text-sm text-emerald-100/85 mt-2 leading-relaxed">
            Traditional booking systems require clients to visit external websites, create accounts, and navigate complex calendars — leading to drop-off between inquiry and confirmation. StarX Flow reduces that friction by answering clients on WhatsApp, the messaging app they already use daily. With flat monthly pricing (no booking commissions), responsive AI replies, and full client data ownership, StarX Flow helps service businesses capture after-hours inquiries and streamline scheduling workflows.
          </p>
        </div>

        {/* FAQ 5 */}
        <div className="spatial-glass-card rounded-2xl p-6">
          <h3 className="text-base font-semibold text-white">What makes StarX Flow different from competitors?</h3>
          <p className="text-sm text-emerald-100/85 mt-2">StarX Flow stands apart through five key differentiators:</p>
          <ul className="space-y-2 mt-3 text-xs text-emerald-100/90">
            <li><strong className="text-emerald-300">WhatsApp-native:</strong> No app downloads or account creation required for clients</li>
            <li><strong className="text-emerald-300">Zero commissions:</strong> Flat subscription pricing — you keep 100% of your service revenue</li>
            <li><strong className="text-emerald-300">Sub-2-second response:</strong> AI engages leads at peak intent before they move to competitors</li>
            <li><strong className="text-emerald-300">Direct client ownership:</strong> Full CRM with booking history, unlike marketplace aggregators</li>
            <li><strong className="text-emerald-300">Enterprise features for SMBs:</strong> Calendar sync, a shared inbox, and workspace data isolation</li>
          </ul>
        </div>

        {/* FAQ 6 (from /pricing) */}
        <div className="spatial-glass-card rounded-2xl p-6">
          <h3 className="text-base font-semibold text-white">Do you charge a fee per booking?</h3>
          <p className="text-sm text-emerald-100/85 mt-2 leading-relaxed">
            No. Unlike marketplace schedulers that charge fees or commissions per client booked, we charge a simple flat monthly subscription. You keep 100% of your service revenue.
          </p>
        </div>
      </div>
    </section>

    {/* ========================================================================= */}
    {/* SCENE 12: FINAL CONVERSION CALL & COMPLETE MULTI-COLUMN FOOTER            */}
    {/* ========================================================================= */}
    <section id="scene-final-cta-footer"  className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-32 md:pb-20">
      {/* Final Conversion Banner */}
      <div className="spatial-glass-card rounded-3xl p-8 sm:p-12 text-center max-w-4xl mx-auto border-emerald-400/45">
        <div className="eyebrow-emerald">Final Call</div>
        <h2 className="font-editorial text-4xl sm:text-6xl font-normal text-white mt-2 leading-tight">
          Stop losing clients to<br/>
          <span className="text-emerald-300">unanswered calls.</span>
        </h2>
        <p className="text-sm sm:text-base text-emerald-100/85 mt-3 max-w-xl mx-auto">
          Deploy your AI receptionist in 5 minutes and capture every lead, 24/7.
        </p>
        <button
          type="button"
          onClick={() => openModal('signup', 'Claim Your Free AI Receptionist')}
          className="mt-7 px-8 py-4 rounded-full font-semibold text-sm text-emerald-950 transition-transform hover:scale-105 cursor-pointer"
          style={{ background: 'linear-gradient(180deg, var(--sx-text-secondary) 0%, var(--sx-selected) 50%, var(--sx-selected) 100%)', boxShadow: '0 0 32px color-mix(in srgb, var(--sx-hover) 50%, transparent)' } as React.CSSProperties}
        >
          Claim Your Free AI Receptionist →
        </button>
      </div>

      {/* Standard Unified Footer */}
      <div className="mt-14">
        <Footer />
      </div>
    </section>
  </div>

  {/* =========================================================================== */}
  {/* INTERACTIVE GLASS TOAST BANNER (FOR ORBITAL NODES & CHALLENGE CARDS)        */}
  {/* =========================================================================== */}
  <div
    id="live-status-toast"
    className="fixed top-4 left-1/2 -translate-x-1/2 z-50 hidden items-center gap-3 rounded-full px-4 py-2 text-xs font-medium text-emerald-50 shadow-2xl transition-all"
    style={{ background: 'color-mix(in srgb, var(--sx-surface) 92%, transparent)', border: '1px solid rgba(110, 231, 183, 0.55)', backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)' } as React.CSSProperties}
  >
    <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
    <span id="live-status-toast-text">Connected Operation Active</span>
    <button type="button" onClick={hideToast} className="text-emerald-300 hover:text-white ml-1">✕</button>
  </div>

  {/* =========================================================================== */}
  {/* INTERACTIVE MODAL (FOR GET STARTED, LOGIN, AND CAPABILITY DEEP-DIVES)       */}
  {/* =========================================================================== */}
  <div
    id="starx-modal-backdrop"
    role="dialog"
    aria-modal="true"
    aria-labelledby="modal-title"
    className="fixed inset-0 z-50 hidden items-center justify-center p-4"
    style={{ background: 'color-mix(in srgb, var(--sx-canvas) 78%, transparent)', backdropFilter: 'blur(10px)', WebkitBackdropFilter: 'blur(10px)' } as React.CSSProperties}
    onClick={(e) => { if (e.target === e.currentTarget) closeModal(); }}
  >
    <div
      className="relative w-full max-w-md rounded-2xl p-6 text-emerald-50 shadow-2xl"
      style={{ background: 'var(--sx-canvas-alt)', border: '1px solid rgba(255, 255, 255, 0.08)', boxShadow: '0 24px 64px -12px rgba(0, 0, 0, 0.85)' } as React.CSSProperties}
    >
      <button
        type="button"
        onClick={closeModal}
        aria-label="Close modal"
        className="absolute top-4 right-4 w-8 h-8 rounded-full flex items-center justify-center text-zinc-400 hover:bg-white/[0.06] hover:text-white transition-colors"
      >
        ✕
      </button>

      <div id="modal-eyebrow" className="text-xs font-mono font-medium text-emerald-400">
        StarX Flow Platform
      </div>
      <h3 id="modal-title" className="font-editorial text-3xl font-normal text-white mt-1">
        Start Your Connected Flow
      </h3>
      <p id="modal-subtitle" className="text-xs text-emerald-200/80 mt-1.5 leading-relaxed">
        Connect your WhatsApp Business number, staff calendars, and customer CRM in under 3 minutes.
      </p>

      <form id="modal-form" onSubmit={handleModalSubmit} className="mt-4 space-y-3">
        <div id="modal-name-group">
          <label htmlFor="modal-business-input" className="block text-xs font-medium text-emerald-200 mb-1">Business Name</label>
          <input
            id="modal-business-input"
            type="text"
            required
            placeholder="e.g. Emerald Wellness Studio"
            className="w-full rounded-xl px-3.5 py-2 text-xs text-white placeholder-emerald-200/40 focus:outline-none focus:ring-2 focus:ring-emerald-400"
            style={{ background: 'color-mix(in srgb, var(--sx-canvas-alt) 85%, transparent)', border: '1px solid rgba(110, 231, 183, 0.3)' } as React.CSSProperties}
          />
        </div>

        <div>
          <label htmlFor="modal-email-input" className="block text-xs font-medium text-emerald-200 mb-1">Work Email or WhatsApp Number</label>
          <input
            id="modal-email-input"
            type="text"
            required
            placeholder="you@yourbusiness.com"
            className="w-full rounded-xl px-3.5 py-2 text-xs text-white placeholder-emerald-200/40 focus:outline-none focus:ring-2 focus:ring-emerald-400"
            style={{ background: 'color-mix(in srgb, var(--sx-canvas-alt) 85%, transparent)', border: '1px solid rgba(110, 231, 183, 0.3)' } as React.CSSProperties}
          />
        </div>

        <div id="modal-slot-summary" className="rounded-xl p-3 text-xs flex items-center justify-between" style={{ background: 'color-mix(in srgb, var(--sx-raised) 45%, transparent)', border: '1px solid rgba(110, 231, 183, 0.25)' } as React.CSSProperties}>
          <span className="text-emerald-200/90">Selected Demo Slot:</span>
          <span id="modal-selected-slot-badge" suppressHydrationWarning className="font-semibold text-emerald-300 tabular-nums">{activeSlotFullLabel}</span>
        </div>

        <button
          type="submit"
          id="modal-submit-btn"
          className="w-full py-2.5 rounded-full text-xs font-semibold text-emerald-950 transition-transform active:scale-98 cursor-pointer"
          style={{ background: 'linear-gradient(90deg, var(--crystal-mint) 0%, var(--sx-hover) 55%, var(--sx-action) 100%)', boxShadow: '0 0 24px color-mix(in srgb, var(--sx-hover) 45%, transparent)' } as React.CSSProperties}
        >
          Launch Workspace →
        </button>
      </form>

      <div id="modal-success-box" className="hidden mt-4 rounded-xl p-4 text-center" style={{ background: 'color-mix(in srgb, var(--sx-border-strong) 55%, transparent)', border: '1px solid #4ade80' } as React.CSSProperties}>
        <div className="text-sm font-semibold text-white" id="modal-success-title">Workspace Ready!</div>
        <div className="text-xs text-emerald-200 mt-1" id="modal-success-msg">Your AI WhatsApp Flow has been provisioned and synced.</div>
      </div>
    </div>
  </div>

  {/* =========================================================================== */}
  {/* APPLICATION LOGIC & INTERACTIVE STATE ENGINE                                */}
  {/* =========================================================================== */}
  

  <PromoVideoModal
    open={promoVideoOpen}
    onClose={() => setPromoVideoOpen(false)}
    onExploreInteractive={() => {
      if (typeof window !== 'undefined' && window.innerWidth < 768) {
        scrollToSection('action-mobile-section');
      } else {
        scrollToSection('action-section');
      }
    }}
    onGetStarted={() => openModal('signup', 'Full Suite')}
  />

    </>
  );
}
