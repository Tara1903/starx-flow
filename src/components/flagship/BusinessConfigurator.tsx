"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { CalendarDays, ContactRound, Inbox, ListChecks, Sparkles, Workflow } from "lucide-react";
import { ALL_CHANNEL_OPTIONS, BUSINESS_OBJECTIVES, FEATURED_CONFIG_INDUSTRIES, VERIFIED_CATEGORIES, VERIFIED_INDUSTRIES, formatChannelMeta, type BusinessObjectiveId, type WorkspaceModuleId } from "@/lib/flagship/demoCatalog";
import { INDUSTRY_BY_ID, INDUSTRY_CATEGORIES_BY_ID } from "@/lib/industries/registry";
import { WORKSPACE_CAPTURES } from "@/lib/flagship/workspaceCaptures";
import { useDemoBusiness } from "./DemoBusinessContext";
import { ProductCapture } from "./ProductCapture";

const objectiveIcons = {
  inquiries: Inbox, appointments: CalendarDays, crm: ContactRound,
  followups: Workflow, orders_tasks: ListChecks, coordination: Sparkles,
};

const objectiveLabels: Record<BusinessObjectiveId, string> = {
  inquiries: "Customer inquiries",
  appointments: "Appointments",
  crm: "Customers and leads",
  followups: "Follow-ups",
  orders_tasks: "Orders and tasks",
  coordination: "Team coordination",
};

const industryOptics: Record<string, { light: string; module: WorkspaceModuleId }> = {
  "beauty-personal-care": { light: "beauty", module: "calendar" },
  "healthcare-medical": { light: "healthcare", module: "calendar" },
  "fitness-wellness": { light: "fitness", module: "automation" },
  "real-estate-property": { light: "property", module: "crm" },
};

const lightPalettes = ["beauty", "healthcare", "fitness", "property", "emerald"];

export function BusinessConfigurator() {
  const { industryId, setIndustryId, objectives, toggleObjective, channel, setChannel, scenario, setActiveModule, resetDemo } = useDemoBusiness();
  const [search, setSearch] = useState("");
  const [objectiveFocus, setObjectiveFocus] = useState<{ industryId: string; id: BusinessObjectiveId } | null>(null);
  const motion = useRef({ x: 0, y: 0, targetX: 0, targetY: 0, frame: 0 });
  const motionPreference = useRef<MediaQueryList>(null);
  useEffect(() => {
    motionPreference.current = matchMedia("(prefers-reduced-motion: reduce)");
    const state = motion.current;
    return () => cancelAnimationFrame(state.frame);
  }, []);

  const channelMeta = formatChannelMeta(channel);
  const selected = BUSINESS_OBJECTIVES.filter(objective => objectives.includes(objective.id));
  const categoryId = INDUSTRY_BY_ID[scenario.registryIndustryId]?.categoryId;
  const optics = industryOptics[categoryId] ?? { light: "emerald", module: "overview" };
  const focused = objectiveFocus?.industryId === industryId ? selected.find(item => item.id === objectiveFocus.id) : undefined;
  const module = focused?.highlightedModule ?? optics.module;
  const capture = optics.light === "beauty" && module === "calendar"
    ? { label: "Appointments", image: "/motion-v3/appointments.webp", alt: "StarX Flow appointments with sample bookings" }
    : WORKSPACE_CAPTURES[module];
  const query = search.trim().toLowerCase();
  const featured = FEATURED_CONFIG_INDUSTRIES.filter(item => {
    const category = INDUSTRY_BY_ID[item.registryId]?.categoryId;
    return item.label.toLowerCase().includes(query) || INDUSTRY_CATEGORIES_BY_ID[category]?.label.toLowerCase().includes(query);
  });
  const industryMatches = VERIFIED_INDUSTRIES.filter(item =>
    [item.label, INDUSTRY_CATEGORIES_BY_ID[item.categoryId]?.label, ...item.alternativeNames, ...item.aliases]
      .some(name => name?.toLowerCase().includes(query))
  );
  const includesSelection = [...featured, ...industryMatches].some(item => item.id === industryId);
  const sampleSlot = scenario.calendarSlots.find(slot => slot.status === "Open");
  const operationalContext = module === "calendar"
    ? sampleSlot ? `${sampleSlot.label} · ${sampleSlot.staffOrResource}` : "Check the example calendar before offering a time."
    : module === "crm" ? `${scenario.crmRecord.stage} · ${scenario.crmRecord.contact}`
    : module === "automation" || module === "orders-tasks" ? scenario.automationRule.action
    : scenario.inquiryIntent;

  function moveLight(vessel: HTMLDivElement, x: number, y: number) {
    if (motionPreference.current?.matches) return;
    const state = motion.current;
    state.targetX = x;
    state.targetY = y;
    if (state.frame) return;
    const ease = () => {
      state.x += (state.targetX - state.x) * .15;
      state.y += (state.targetY - state.y) * .15;
      const moving = Math.abs(state.targetX - state.x) + Math.abs(state.targetY - state.y) > .005;
      if (!moving) {
        state.x = state.targetX;
        state.y = state.targetY;
      }
      vessel.style.setProperty("--glass-x", `${state.x * 12}px`);
      vessel.style.setProperty("--glass-y", `${state.y * 10}px`);
      vessel.style.setProperty("--glass-rx", `${state.y * -2.4}deg`);
      vessel.style.setProperty("--glass-ry", `${state.x * 2.4}deg`);
      state.frame = moving ? requestAnimationFrame(ease) : 0;
    };
    state.frame = requestAnimationFrame(ease);
  }

  function moveStage(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== "mouse" || motionPreference.current?.matches) return;
    const { left, top, width, height } = event.currentTarget.getBoundingClientRect();
    moveLight(event.currentTarget, 2 * (event.clientX - left) / width - 1, 2 * (event.clientY - top) / height - 1);
  }

  return (
    <section className="bp-flagship-band bp-configurator bp-configurator-finished" id="scene-configurator" aria-labelledby="bp-config-title">
      <div className="bp-flagship-inner bp-config-vessel" data-light={optics.light} onPointerMove={moveStage} onPointerLeave={event => moveLight(event.currentTarget, 0, 0)}>
        <div className="bp-config-rear" aria-hidden="true">
          {lightPalettes.map(light => <i key={light} className="bp-config-spectrum" data-palette={light} data-lit={light === optics.light} />)}
        </div>
        <div className="bp-config-glass" aria-hidden="true"><i /></div>
        <div className="bp-config-controls">
          <p className="bp-sample-eyebrow">Business configurator</p>
          <h2 id="bp-config-title">Your business. <em>Your intelligence.</em></h2>
          <p className="bp-config-intro">Choose a business to see how StarX Flow connects its conversations, people and operations.</p>
          <div className="bp-flagship-form">
            <div className="bp-config-selector">
              <div>
                <label htmlFor="bp-config-search">Search business types</label>
                <input id="bp-config-search" type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Industry or business" />
              </div>
              <div>
                <label htmlFor="bp-config-type">Business type</label>
                <select id="bp-config-type" value={industryId} onChange={event => {
                  const id = event.target.value;
                  setObjectiveFocus(null);
                  setIndustryId(id);
                }}>
                {!includesSelection && <option value={industryId}>{scenario.shortLabel} (current)</option>}
                {featured.length > 0 && <optgroup label="Featured examples">{featured.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</optgroup>}
                {VERIFIED_CATEGORIES.map(category => {
                  const matches = industryMatches.filter(item => item.categoryId === category.id);
                  return matches.length > 0 && <optgroup key={category.id} label={category.label}>{matches.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</optgroup>;
                })}
                </select>
              </div>
            </div>
            {query && <p className="bp-config-search-status" role="status">{featured.length + industryMatches.length} matches</p>}
            <fieldset aria-describedby="bp-config-channel-note">
              <legend>Customer communication</legend>
              <div className="bp-config-choices bp-config-channels">
                {ALL_CHANNEL_OPTIONS.map(item => <button key={item.channel} type="button" aria-pressed={item.channel === channel} onClick={() => setChannel(item.channel)}>
                  {item.label}
                </button>)}
              </div>
              <p id="bp-config-channel-note" className="bp-config-channel-note">Meta App Review approved for WhatsApp, Instagram and Messenger — connect your business account in Settings.</p>
            </fieldset>
            <fieldset>
              <legend>Business objectives</legend>
              <div className="bp-config-choices bp-config-objectives">
                {BUSINESS_OBJECTIVES.map(objective => {
                  const Icon = objectiveIcons[objective.id];
                  return <button key={objective.id} type="button" aria-label={objective.label} aria-pressed={objectives.includes(objective.id)} onClick={() => {
                    const enabled = !objectives.includes(objective.id) || objectives.length === 1;
                    setObjectiveFocus(enabled ? { industryId, id: objective.id } : null);
                    if (enabled) setActiveModule(objective.highlightedModule);
                    toggleObjective(objective.id);
                  }}><Icon size={14} aria-hidden="true" />{objectiveLabels[objective.id]}</button>;
                })}
              </div>
            </fieldset>
            <button type="button" className="bp-config-reset" onClick={() => { setSearch(""); setObjectiveFocus(null); resetDemo(); }}>Reset example</button>
          </div>
        </div>
        <article className="bp-config-stage" aria-label="Illustrative workspace">
          <div className="bp-config-capture"><ProductCapture capture={capture} /></div>
          <div className="bp-config-context" aria-live="polite">
            <div>
              <h3 className="bp-config-business">{scenario.sampleBusinessName}</h3>
              <p className="bp-config-caption"><span className="bp-config-channel-status" data-pending={!channelMeta.available}>{channelMeta.label}</span> {channelMeta.available ? "· Example intake" : "· Interest only"}</p>
              <p className="bp-config-inquiry">{scenario.inquiryMessage}</p>
              {!channelMeta.available && <small>Account authorization required.</small>}
            </div>
            <div>
              <p className="bp-config-caption">{capture.label} · Sample next step</p>
              <p>{operationalContext}</p>
              <details><summary>Business knowledge</summary><p>{scenario.knowledgeFacts[0]}</p></details>
            </div>
          </div>
          <div className="bp-config-links" aria-label="Continue from this example">
            {selected.map(item => <a key={item.id} href="#scene-product-lab" onClick={() => setActiveModule(item.highlightedModule)}>{WORKSPACE_CAPTURES[item.highlightedModule].label} ↗</a>)}
            <a href="#scene-industries">Explore this workflow</a>
            <a href="#scene-plan">Compare suitable plans</a>
            <Link href="/signup">Start free trial</Link>
          </div>
        </article>
      </div>
    </section>
  );
}
