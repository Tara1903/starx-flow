'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { CANONICAL_PLANS } from '@/lib/plans';
import { INDUSTRY_REGISTRY_STATS } from '@/lib/industries/registry';
import {
  ACT5_WORKSPACE_MODULES,
  CRM_SAFEGUARDS,
  INDUSTRIES_VERIFIED_NOTE,
  INTEGRATION_READINESS,
  INTELLIGENCE_PILLARS,
  industries,
  workflow,
} from '@/lib/motionPrototype/commercialContent';
import { CommercialMotion } from './CommercialMotion';

export function CommercialActions({ variant = 'dark' }: { variant?: 'dark' | 'light' }) {
  return (
    <div className={`cm-actions ${variant === 'light' ? 'cm-actions-light' : ''}`}>
      <Link prefetch={false} className="cm-primary" href="/signup">
        Start 7-day free trial <span aria-hidden="true">↗</span>
      </Link>
      <Link prefetch={false} className="cm-secondary" href="/demo">
        See interactive demo <span aria-hidden="true">↗</span>
      </Link>
    </div>
  );
}

export function CommercialHome() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [activePillar, setActivePillar] = useState(0);
  const [activeStep, setActiveStep] = useState(0);
  const [activeModule, setActiveModule] = useState(0);
  const [activeIndustry, setActiveIndustry] = useState(0);
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('monthly');

  const plans = ['single_platform', 'starter', 'growth', 'pro'] as const;
  const currentPillar = INTELLIGENCE_PILLARS[activePillar];
  const currentModule = ACT5_WORKSPACE_MODULES[activeModule];
  const currentIndustry = industries[activeIndustry];

  const handleSelectModule = (index: number) => {
    setActiveModule(index);
    const motionEl = containerRef.current?.querySelector('.cm-motion');
    motionEl?.dispatchEvent(new CustomEvent('starx-workspace-module', { detail: index }));
  };

  return (
    <div className="cm-home" ref={containerRef}>
      <CommercialMotion>
        {/* ACT 1 — HERO CONSTELLATION */}
        <section className="cm-chapter cm-origin" data-motion-at="0" aria-labelledby="cm-title">
          <div className="cm-origin-copy">
            <p className="cm-kicker">StarX Flow · AI Business Operating System</p>
            <h1 id="cm-title">
              One intelligent system for <em>every conversation.</em>
            </h1>
            <h2>Inbox, AI Receptionist, Calendar booking and CRM in one connected workspace.</h2>
            <p>
              Respond on Web Chat and verified Email, qualify leads automatically, sync with
              Google Calendar and Outlook, and let your team take over cleanly at any moment.
            </p>
            <CommercialActions />
            <ul className="cm-readiness-strip" aria-label="Channel readiness">
              <li>
                <span className="cm-dot cm-dot-live" aria-hidden="true" /> Web Chat &amp; Resend Email live today
              </li>
              <li>
                <span className="cm-dot cm-dot-live" aria-hidden="true" /> Google &amp; Outlook Calendar synced
              </li>
              <li>
                <span className="cm-dot cm-dot-pending" aria-hidden="true" /> WhatsApp, IG &amp; Messenger awaiting Meta review
              </li>
            </ul>
          </div>
          <figure className="cm-hero-fallback">
            <img
              src="/prototype-v2/inbox-desktop.png"
              alt="StarX Flow unified workspace overview showing synthetic inbox conversations and AI assistance"
              width="1440"
              height="900"
            />
          </figure>
        </section>

        {/* ACT 2 — FRAGMENTATION TO UNIFICATION */}
        <section className="cm-chapter cm-unify" data-motion-at="0.16" aria-labelledby="cm-unify">
          <div className="cm-copy cm-glass-panel">
            <p className="cm-kicker">Act 02 · The Operational Shift</p>
            <h2 id="cm-unify">
              Stop losing context <em>between tools.</em>
            </h2>
            <p>
              When enquiries sit in disconnected tabs, spreadsheets track follow-ups and calendars
              live somewhere else, warm customers slip away. StarX Flow locks every message,
              contact record, booking constraint and follow-up into one shared timeline.
            </p>
            <div className="cm-fragments-grid" role="list" aria-label="Unified workspace layers">
              <div role="listitem">
                <strong>Unified Inbox Queue</strong>
                <span>Web Chat threads + verified Resend email history together</span>
              </div>
              <div role="listitem">
                <strong>Shared Customer Record</strong>
                <span>Lifecycle stage, notes and conversation summaries in view</span>
              </div>
              <div role="listitem">
                <strong>Conflict-Free Booking</strong>
                <span>Live Google &amp; Outlook availability checks before confirmation</span>
              </div>
              <div role="listitem">
                <strong>Scoped Workspace Isolation</strong>
                <span>Role-based permissions separating organizations cleanly</span>
              </div>
            </div>
          </div>
        </section>

        {/* ACT 3 — GROUNDED AI INTELLIGENCE ENGINE */}
        <section
          className="cm-chapter cm-intelligence"
          data-motion-at="0.33"
          aria-labelledby="cm-intelligence"
        >
          <div className="cm-copy cm-glass-panel">
            <p className="cm-kicker">Act 03 · Grounded Intelligence Engine</p>
            <h2 id="cm-intelligence">
              Seeded by your industry. <em>Grounded in your facts.</em>
            </h2>
            <p>
              Start without blank-page prompt engineering. Choose from{' '}
              {INDUSTRY_REGISTRY_STATS.totalCategories} industry categories and{' '}
              {INDUSTRY_REGISTRY_STATS.totalBusinessTypes} business types—or define your own custom
              profile—to establish policies, tone and guardrails automatically.
            </p>

            <div className="cm-pill-row" role="tablist" aria-label="AI Intelligence Capabilities">
              {INTELLIGENCE_PILLARS.map((pillar, i) => (
                <button
                  key={pillar.id}
                  type="button"
                  role="tab"
                  aria-selected={activePillar === i}
                  className={activePillar === i ? 'cm-pill cm-pill-active' : 'cm-pill'}
                  onClick={() => setActivePillar(i)}
                >
                  {pillar.label}
                </button>
              ))}
            </div>

            <article className="cm-detail-card" role="tabpanel">
              <span className="cm-detail-metric">{currentPillar.metric}</span>
              <h3>{currentPillar.headline}</h3>
              <p>{currentPillar.detail}</p>
            </article>
          </div>
        </section>

        {/* ACT 4 — CONVERSATION-TO-ACTION & HUMAN TAKEOVER */}
        <section
          className="cm-chapter cm-handoff"
          data-motion-at="0.50"
          aria-labelledby="cm-handoff"
        >
          <div className="cm-handoff-grid">
            <div className="cm-copy cm-glass-panel">
              <p className="cm-kicker">Act 04 · Orchestration &amp; Human Takeover</p>
              <h2 id="cm-handoff">
                AI when it helps. <em>Staff control always.</em>
              </h2>
              <p>
                Automated responses answer verified policy and scheduling questions using Google
                Gemini and NVIDIA AI runtimes. The instant a customer asks for a teammate—or staff
                click Take Over—AI replies pause automatically with the full thread preserved.
              </p>
              <div className="cm-conversation" aria-label="Synthetic human takeover preview">
                <p>
                  <strong>Jamie · Web Chat Inquiry</strong> “Could I speak with someone about first-visit options for Friday?”
                </p>
                <p className="cm-operator-line">
                  <strong>Alex · Manual Operator Active (AI Paused)</strong> “Hi Jamie, I’ve paused automated replies and checked Friday slots for you—does 11:00 work?”
                </p>
              </div>
            </div>

            <div className="cm-workflow-card cm-glass-panel" aria-label="Conversation to booking flow">
              <span className="cm-detail-metric">Interactive Conversation Trace</span>
              <ol className="cm-trace-list">
                {workflow.map((step, i) => (
                  <li key={step.title}>
                    <button
                      type="button"
                      className={activeStep === i ? 'cm-trace-btn cm-trace-active' : 'cm-trace-btn'}
                      onClick={() => setActiveStep(i)}
                    >
                      <span className="cm-trace-num">0{i + 1}</span>
                      <span>
                        <strong>{step.title}</strong>
                        <small>{step.line}</small>
                      </span>
                    </button>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </section>

        {/* ACT 5 — DAYLIGHT MINERAL DUAL-DEVICE PRODUCT STAGE */}
        <section
          className="cm-chapter cm-workspace"
          data-motion-at="0.67"
          aria-labelledby="cm-workspace"
        >
          <div className="cm-workspace-layout">
            <div className="cm-copy cm-light-panel">
              <p className="cm-kicker">Act 05 · Web Workstation &amp; Android Companion</p>
              <h2 id="cm-workspace">
                Real interface clarity. <em>Zero guesswork.</em>
              </h2>
              <p>
                Switch between core workspace views below to inspect the live 3D workstation monitor
                and companion Android screens inside your browser.
              </p>

              <div className="cm-pill-row cm-pill-row-light" role="tablist" aria-label="Workspace interface screens">
                {ACT5_WORKSPACE_MODULES.map((mod, i) => (
                  <button
                    key={mod.id}
                    type="button"
                    role="tab"
                    aria-selected={activeModule === i}
                    className={activeModule === i ? 'cm-pill-light cm-pill-light-active' : 'cm-pill-light'}
                    onClick={() => handleSelectModule(i)}
                  >
                    {mod.label}
                  </button>
                ))}
              </div>

              <article className="cm-detail-card-light" role="tabpanel">
                <span className="cm-detail-metric-light">{currentModule.badge}</span>
                <p>{currentModule.caption}</p>
                <div className="cm-inline-links">
                  <Link prefetch={false} className="cm-text-link" href="/app">
                    Explore Android companion <span aria-hidden="true">↗</span>
                  </Link>
                  <Link prefetch={false} className="cm-text-link" href="/demo">
                    Launch interactive demo <span aria-hidden="true">↗</span>
                  </Link>
                </div>
              </article>
            </div>

            <div className="cm-product-fallback" aria-label="Static device preview">
              <figure className="cm-fallback-frame">
                <img
                  src={currentModule.desktopImage}
                  alt={`StarX Flow desktop interface showing ${currentModule.label} with synthetic demonstration data`}
                  width="1440"
                  height="900"
                  loading="lazy"
                />
                <figcaption>{currentModule.label} · Synthetic workspace capture</figcaption>
              </figure>
              <figure className="cm-fallback-phone">
                <img
                  src={currentModule.mobileImage}
                  alt={`StarX Flow Android app preview for ${currentModule.label}`}
                  width="420"
                  height="880"
                  loading="lazy"
                />
              </figure>
            </div>
          </div>
        </section>

        {/* ACT 6 — INDUSTRIES, CRM HYGIENE & HONEST INTEGRATIONS */}
        <section
          className="cm-chapter cm-ecosystem"
          data-motion-at="0.84"
          aria-labelledby="cm-ecosystem"
        >
          <div className="cm-ecosystem-inner">
            <div className="cm-eco-head">
              <div>
                <p className="cm-kicker">
                  Act 06 · {INDUSTRY_REGISTRY_STATS.totalCategories} Industries ·{' '}
                  {INDUSTRY_REGISTRY_STATS.totalBusinessTypes} Business Types + Custom Builder
                </p>
                <h2 id="cm-ecosystem">
                  Tailored per sector. <em>Honest on readiness.</em>
                </h2>
              </div>
              <Link prefetch={false} className="cm-text-link" href="/integrations">
                View full integrations directory <span aria-hidden="true">↗</span>
              </Link>
            </div>

            <div className="cm-eco-grid">
              {/* Column 1: Sector Workflows */}
              <div className="cm-eco-col">
                <span className="cm-sub-label">Industry Workflows &amp; Guardrails</span>
                <div className="cm-pill-row" role="tablist" aria-label="Example sectors">
                  {industries.map((ind, i) => (
                    <button
                      key={ind.category}
                      type="button"
                      role="tab"
                      aria-selected={activeIndustry === i}
                      className={activeIndustry === i ? 'cm-pill cm-pill-active' : 'cm-pill'}
                      onClick={() => setActiveIndustry(i)}
                    >
                      {ind.category}
                    </button>
                  ))}
                </div>
                <article className="cm-detail-card" role="tabpanel">
                  <h3>{currentIndustry.title}</h3>
                  <p>{currentIndustry.detail}</p>
                  <ol className="cm-step-chips">
                    {currentIndustry.steps.map(step => (
                      <li key={step}>{step}</li>
                    ))}
                  </ol>
                  <div className="cm-inline-links">
                    <Link prefetch={false} className="cm-text-link" href={currentIndustry.href}>
                      {currentIndustry.label} <span aria-hidden="true">↗</span>
                    </Link>
                    <Link prefetch={false} className="cm-text-link" href="/industries">
                      All {INDUSTRY_REGISTRY_STATS.totalBusinessTypes} business types ↗
                    </Link>
                  </div>
                </article>
                <p className="cm-footnote">{INDUSTRIES_VERIFIED_NOTE}</p>
              </div>

              {/* Column 2: CRM Hygiene & Verified Integrations */}
              <div className="cm-eco-col">
                <span className="cm-sub-label">CRM Hygiene Safeguards</span>
                <div className="cm-safeguard-list">
                  {CRM_SAFEGUARDS.map(item => (
                    <div key={item.title} className="cm-safeguard-item">
                      <strong>{item.title}</strong>
                      <span>{item.detail}</span>
                    </div>
                  ))}
                </div>

                <span className="cm-sub-label">Platform &amp; Provider Status</span>
                <ul className="cm-integration-list">
                  {INTEGRATION_READINESS.map(item => (
                    <li key={item.name} className={item.state === 'pending' ? 'cm-int-pending' : ''}>
                      <div>
                        <strong>{item.name}</strong>
                        <small>{item.detail}</small>
                      </div>
                      <span className={item.state === 'live' ? 'cm-status-live' : 'cm-status-pending'}>
                        {item.status}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* ACT 7 — SECURITY, TRANSPARENT PRICING & CONVERSION */}
        <section
          className="cm-chapter cm-conversion"
          data-motion-at="1.0"
          aria-labelledby="cm-conversion"
        >
          <div className="cm-conversion-inner">
            <div className="cm-conv-header">
              <div>
                <p className="cm-kicker">Act 07 · Trust, Security &amp; Plans</p>
                <h2 id="cm-conversion">
                  Built cleanly. <em>Ready when your team is.</em>
                </h2>
              </div>
              <div className="cm-cycle-toggle" role="group" aria-label="Billing interval">
                <button
                  type="button"
                  aria-pressed={billingCycle === 'monthly'}
                  className={billingCycle === 'monthly' ? 'cm-cycle-active' : ''}
                  onClick={() => setBillingCycle('monthly')}
                >
                  Monthly
                </button>
                <button
                  type="button"
                  aria-pressed={billingCycle === 'annual'}
                  className={billingCycle === 'annual' ? 'cm-cycle-active' : ''}
                  onClick={() => setBillingCycle('annual')}
                >
                  Annual (2 months free)
                </button>
              </div>
            </div>

            <div className="cm-trust-triad">
              <article>
                <h3>Strict Multi-Tenant Isolation</h3>
                <p>
                  PostgreSQL Row-Level Security and workspace-scoped staff authorization ensure
                  organizations never cross boundaries.
                </p>
              </article>
              <article>
                <h3>Passkeys &amp; Encrypted Credentials</h3>
                <p>
                  Email/password, 8-character OTP, Google OAuth, Passkeys, plus Post-Quantum Hybrid
                  Auth hardening for internal cron dispatch.
                </p>
              </article>
              <article>
                <h3>7-Day Free Trial · No Card Needed</h3>
                <p>
                  Evaluate with {CANONICAL_PLANS.trial.limits.ai_credits_per_month} non-renewable AI
                  credits and switch or cancel anytime via Creem billing.
                </p>
              </article>
            </div>

            <div className="cm-plan-cards" aria-label="Subscription plans">
              {plans.map(id => {
                const plan = CANONICAL_PLANS[id];
                const displayPrice = billingCycle === 'annual' ? plan.annualPrice : plan.price;
                const unit = billingCycle === 'annual' ? '/ year' : '/ month';
                return (
                  <article
                    key={id}
                    className={plan.popular ? 'cm-plan-card cm-plan-popular' : 'cm-plan-card'}
                  >
                    <div className="cm-plan-top">
                      <strong>{plan.name}</strong>
                      {plan.popular && <span className="cm-popular-badge">Popular</span>}
                    </div>
                    <div className="cm-plan-price">
                      <span>${displayPrice}</span>
                      <small>{unit}</small>
                    </div>
                    <p>{plan.description}</p>
                    <ul>
                      {plan.features.slice(0, 4).map(feat => (
                        <li key={feat}>{feat}</li>
                      ))}
                    </ul>
                  </article>
                );
              })}
            </div>

            <div className="cm-conv-footer">
              <CommercialActions />
              <div className="cm-inline-links">
                <Link prefetch={false} className="cm-text-link" href="/pricing">
                  Compare full plan allowances ↗
                </Link>
                <Link prefetch={false} className="cm-text-link" href="/security">
                  Security architecture ↗
                </Link>
              </div>
            </div>
          </div>
        </section>
      </CommercialMotion>
    </div>
  );
}
