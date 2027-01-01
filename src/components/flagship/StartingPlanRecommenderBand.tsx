"use client";

import { useState } from "react";
import Link from "next/link";
import { recommendStartingPlan } from "@/lib/flagship/planRecommender";
import type { BillingCycle, PlatformChannel } from "@/lib/plans";
import { ALL_CHANNEL_OPTIONS } from "@/lib/flagship/demoCatalog";
import { useDemoBusiness } from "./DemoBusinessContext";

export function StartingPlanRecommenderBand({ compact = false }: { compact?: boolean }) {
  const { channel, setChannel } = useDemoBusiness();
  const [channels, setChannels] = useState<"single" | "multi">("single");
  const [team, setTeam] = useState("1");
  const [workspaces, setWorkspaces] = useState("1");
  const [cycle, setCycle] = useState<BillingCycle>("monthly");
  const [intake, setIntake] = useState(false);
  const [analytics, setAnalytics] = useState(false);
  const [reporting, setReporting] = useState(false);
  const inputValid = [team, workspaces].every(value => /^\d+$/.test(value) && Number(value) >= 1 && Number.isSafeInteger(Number(value)));
  const result = inputValid && recommendStartingPlan({
    channelsNeeded: channels, preferredSingleChannel: channel, teamSize: Number(team), workspacesNeeded: Number(workspaces),
    requiresDigitalWaiversOrIntake: intake, requiresAdvancedAnalytics: analytics, requiresCustomReporting: reporting, cycle,
  });
  return (
    <section id={compact ? "pricing-recommender" : "scene-plan"}
      className="bp-flagship-band bp-starting-plan" aria-labelledby="bp-plan-title">
      <div className="bp-flagship-inner bp-flagship-split">
        <div>
          <p className="bp-sample-eyebrow">Plan recommendation</p>
          <h2 id="bp-plan-title">Find your <em>starting point.</em></h2>
          <p>Flat USD subscriptions from $19–$99/mo (annual billing saves 2 months) with 0% booking commission and a 7-day free trial across Meta-approved WhatsApp, Instagram, Messenger, Web Chat, and Email.</p>
          <div className="bp-flagship-form">
            <label>Communication platforms
              <select value={channels} onChange={event => setChannels(event.target.value === "multi" ? "multi" : "single")}>
                <option value="single">One platform</option><option value="multi">Multiple platforms</option>
              </select>
            </label>
            {channels === "single" && <label>Preferred platform
              <select value={channel} onChange={event => setChannel(event.target.value as PlatformChannel)}>
                {ALL_CHANNEL_OPTIONS.map(item => <option key={item.channel} value={item.channel}>{item.label} · {item.statusLabel}</option>)}
              </select>
            </label>}
            <div className="bp-plan-inputs">
              <label>Team members<input type="number" min="1" step="1" value={team} onChange={event => setTeam(event.target.value)} /></label>
              <label>Workspaces<input type="number" min="1" step="1" value={workspaces} onChange={event => setWorkspaces(event.target.value)} /></label>
              <label>Billing period<select value={cycle} onChange={event => setCycle(event.target.value === "annual" ? "annual" : "monthly")}>
                <option value="monthly">Monthly</option><option value="annual">Annual</option>
              </select></label>
            </div>
            <fieldset><legend>Required capabilities</legend><div className="bp-plan-checkboxes">
              <label><input type="checkbox" checked={intake} onChange={event => setIntake(event.target.checked)} /> Non-clinical intake checklists</label>
              <label><input type="checkbox" checked={analytics} onChange={event => setAnalytics(event.target.checked)} /> Advanced analytics</label>
              <label><input type="checkbox" checked={reporting} onChange={event => setReporting(event.target.checked)} /> Custom reporting</label>
            </div></fieldset>
          </div>
        </div>
        <div className="bp-flagship-panel bp-plan-result" aria-live="polite">
          {!result ? <p>Enter a positive whole number for team members and workspaces.</p> : <>
            {result.evaluated ? <><p className="bp-sample-eyebrow">Lowest qualifying allowance</p><h3>{result.plan.name}</h3>
              <p className="bp-flagship-price" key={`${result.plan.name}-${cycle}`}>${result.displayedPrice} <small>{result.displayedPeriodLabel}</small></p>
              <dl className="bp-plan-allowances" key={`${result.plan.name}-${team}-${workspaces}-${channels}`}>
                <div><dt>Team capacity</dt><dd>{result.plan.limits.team_members} members</dd></div>
                <div><dt>Workspaces</dt><dd>{result.plan.limits.workspaces}</dd></div>
                <div><dt>Communication</dt><dd>{result.plan.limits.platforms} {result.plan.limits.platforms === 1 ? "platform" : "platforms"}</dd></div>
              </dl></>
              : <h3>Compare options with our team.</h3>}
            <ul>{result.suitabilityReasons.map(reason => <li key={reason}>{reason}</li>)}</ul>
            {result.singleChannelBlockedByMeta && <p>Your selected channel is currently unavailable for Single Platform checkout. The listed plan describes capacity only.</p>}
            <p>{result.estimatorDisclaimer}</p>
            <Link className="bp-flagship-link" href={result.evaluated ? (compact ? "#pricing-plans" : "/pricing") : "/demo"}>
              {result.evaluated ? "Compare plans ↗" : "Request a walkthrough ↗"}
            </Link>
          </>}
        </div>
      </div>
    </section>
  );
}
