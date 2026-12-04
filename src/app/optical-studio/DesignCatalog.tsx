"use client";

import { useRef, useState } from "react";
import { motion, LayoutGroup, useReducedMotion } from "motion/react";
import { Settings, MoveHorizontal } from "lucide-react";
import {
  AnimatedStatsCard, Breadcrumbs, ConversationBubble, CopyButton, DeviceFrame, GlassButton, GlassInput,
  GlassDropdown, GlassModal, GlassSegmentedControl, GlassSheet, GlassSkeleton, GlassSwitch, GlassTextarea,
  GlassTooltip, OTPInput, Pagination, ResponsiveDataTable, SolidSurface, StatusIndicator, Timeline,
} from "@/components/ui";
import { ChartShell } from "@/components/dashboard/charts/ChartShell";
import { paletteTokens } from "@/lib/optical/materials";
import { semanticColours, signatureGradients, typeRoles } from "@/lib/design/foundation";
import { spatialMotion } from "@/lib/motion/SpatialChoreography";
import styles from "./designStudio.module.css";

export function FoundationCatalog() {
  return (
    <section className={styles.catalog} aria-label="Design foundations">
      <SolidSurface aria-label="Liquid Emerald palette">
        <h2 className="sx-type-section">Liquid Emerald</h2>
        <div className={styles.palette}>
          {[...paletteTokens, ...semanticColours].map((name) => (
            <div key={name} className={`${styles.swatch} sx-type-technical`}>
              <span style={{ background: `var(--${name})` }} />
              {name}
            </div>
          ))}
        </div>
      </SolidSurface>
      <SolidSurface aria-label="Signature gradients">
        <h2 className="sx-type-feature">Signature gradients</h2>
        <div className={styles.palette}>
          {signatureGradients.map((name) => (
            <div key={name} className={`${styles.swatch} sx-type-technical`}>
              <span style={{ backgroundImage: `var(--gradient-${name})` }} />
              {name}
            </div>
          ))}
        </div>
      </SolidSurface>
      <SolidSurface aria-label="Typography roles">
        <h2 className="sx-type-feature">Typography</h2>
        <div className={styles.samples}>
          {typeRoles.map((role) => (
            <div key={role} className={styles.sampleRole}>
              <span className="sx-type-technical">{role}</span>
              <p className={`sx-type-${role}`}>A clearer view of your work.</p>
            </div>
          ))}
        </div>
      </SolidSurface>
      <SolidSurface aria-label="Responsive composition">
        <h2 className="sx-type-feature">Asymmetric editorial layout</h2>
        <div className="sx-asymmetric">
          <div className="sx-stack"><p className="sx-type-editorial">Product detail</p><p className="sx-prose sx-type-body">Use a wider column for the main product view and a narrower column for supporting detail.</p></div>
          <DeviceFrame device="phone" label="Responsive phone frame">
            <div className="sx-stack p-4">
              <ConversationBubble>Can I move my appointment?</ConversationBubble>
              <ConversationBubble outbound>Yes. What time works for you?</ConversationBubble>
            </div>
          </DeviceFrame>
        </div>
      </SolidSurface>
    </section>
  );
}

const rows = [{ id: "one", label: "Bookings", count: "24" }, { id: "two", label: "Conversations", count: "08" }];

export function ComponentCatalog() {
  const [dialog, setDialog] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [enabled, setEnabled] = useState(true);
  const [state, setState] = useState("ready");
  const [page, setPage] = useState(1);
  const [code, setCode] = useState(() => Array<string>(8).fill(""));
  return (
    <section className={styles.panelGrid} aria-label="UI components">
      <SolidSurface className="sx-stack" aria-label="Actions, navigation and overlays">
        <h2 className="sx-type-feature">Actions and overlays</h2>
        <Breadcrumbs items={[{ label: "Studio", href: "?section=components" }, { label: "Components" }]} />
        <div className="sx-choice-row" role="group" aria-label="Sample actions">
          <GlassButton magnetic variant="primary" onClick={() => setDialog(true)}>Open dialog</GlassButton>
          <GlassButton variant="secondary" onClick={() => setSheet(true)}>Open sheet</GlassButton>
          <GlassTooltip content="Workspace settings">
            <GlassButton variant="ghost" aria-label="Workspace settings" className="sx-ui-icon-button" onClick={() => setDialog(true)}><Settings size={18} /></GlassButton>
          </GlassTooltip>
          <CopyButton value="SX-204" />
          <GlassDropdown triggerLabel="Context actions" items={[
            { label: "Set ready", onClick: () => setState("ready") },
            { label: "Set pending", onClick: () => setState("pending") },
          ]} />
          <details className="sx-control"><summary>Workspace information</summary><p className="sx-type-support">Compact disclosure for supplementary information.</p></details>
        </div>
        <GlassSegmentedControl ariaLabel="Preview state" options={[{ value: "ready", label: "Ready" }, { value: "pending", label: "Pending" }]} value={state} onChange={setState} />
        <GlassModal open={dialog} onClose={() => setDialog(false)} title="Workspace preview">
          <p className="sx-type-body">This sample keeps its content and focus in the dialog.</p>
          <GlassButton className="mt-4" onClick={() => setDialog(false)}>Done</GlassButton>
        </GlassModal>
        <GlassSheet open={sheet} onClose={() => setSheet(false)} title="Workspace options" side="bottom">
          <GlassSwitch checked={enabled} onCheckedChange={setEnabled} label="Send updates" />
        </GlassSheet>
      </SolidSurface>
      <SolidSurface className="sx-stack" aria-label="Inputs and validation">
        <h2 className="sx-type-feature">Inputs and validation</h2>
        <form className="sx-stack" onSubmit={(event) => event.preventDefault()}>
          <label>Search<GlassInput type="search" placeholder="Find a conversation" /></label>
          <label>Password<GlassInput type="password" autoComplete="off" placeholder="Enter password" /></label>
          <label>Message<GlassTextarea placeholder="Add a note" /></label>
          <label>Date and time<input type="datetime-local" className="sx-control" /></label>
          <label>Channel<select className="sx-control"><option>Email</option><option>Web chat</option></select></label>
          <div className="sx-choice-row">
            <label><input type="checkbox" /> Notify the team</label>
            <label><input type="radio" name="priority" defaultChecked /> Standard</label>
            <label><input type="radio" name="priority" /> High</label>
          </div>
          <GlassSwitch checked={enabled} onCheckedChange={setEnabled} label="Send updates" />
          <fieldset><legend>Eight-digit verification</legend><OTPInput value={code} onChange={setCode} autoFocus={false} /></fieldset>
        </form>
      </SolidSurface>
      <SolidSurface className="sx-stack" aria-label="Feedback and data">
        <h2 className="sx-type-feature">Feedback and data</h2>
        <div className="sx-choice-row">
          <StatusIndicator state={state === "ready" ? "success" : "warning"}>{state === "ready" ? "Ready" : "Pending"}</StatusIndicator>
          <StatusIndicator state="information">Queued</StatusIndicator>
          <StatusIndicator state="error">Invalid</StatusIndicator>
        </div>
        <AnimatedStatsCard label="Completed" value="24" />
        <ChartShell title="Weekly bookings" subtitle="Sample totals for five working days">
          <svg viewBox="0 0 240 72" role="img" aria-label="Monday 2, Tuesday 5, Wednesday 4, Thursday 6, Friday 7">
            <path d="M0 70H240" stroke="var(--sx-control-border)" />
            <path d="M8 56L64 32 120 40 176 24 232 16" fill="none" stroke="var(--sx-selected)" strokeWidth="4" strokeLinecap="round" />
          </svg>
        </ChartShell>
        <progress value={24} max={40} aria-label="Sample progress" />
        <GlassSkeleton variant="panel" />
        <ResponsiveDataTable data={rows.slice(page - 1, page)} tableLabel="Sample metrics" getRowKey={(row) => row.id}
          columns={[{ key: "label", header: "Metric", render: (row) => row.label }, { key: "count", header: "Count", render: (row) => row.count }]}
          renderMobileCard={(row) => <div className="sx-choice-row">{row.label}<strong>{row.count}</strong></div>} />
        <Pagination page={page} count={rows.length} onPage={setPage} />
        <Timeline entries={[{ id: "confirmed", time: "09:18", dateTime: "09:18", label: "Booking confirmed" }, { id: "replied", time: "09:14", dateTime: "09:14", label: "Customer replied" }]} />
      </SolidSurface>
    </section>
  );
}

export function MotionCatalog() {
  const reduced = useReducedMotion();
  const track = useRef<HTMLDivElement>(null);
  const [right, setRight] = useState(false);
  return (
    <section className={styles.catalog} aria-label="Motion and interaction samples">
      <SolidSurface className="sx-stack">
        <h2 className="sx-type-feature">Gesture and momentum</h2>
        <div className={styles.dragTrack} ref={track}>
          <motion.div drag={reduced ? false : "x"} dragConstraints={track} dragElastic={0.14}
            dragTransition={spatialMotion.gesture} className={styles.dragSample}>
            <GlassButton variant="outline" className="cursor-grab" onClick={() => setRight(!right)}><MoveHorizontal size={18} /> Drag or switch sides</GlassButton>
          </motion.div>
        </div>
        <LayoutGroup>
          <div className="sx-choice-row justify-between">
            <GlassButton variant="ghost" aria-pressed={!right} onClick={() => setRight(false)}>
              {!right && <motion.span layoutId="studio-motion-capsule" transition={spatialMotion.indicator} aria-hidden="true" className="absolute inset-0 rounded-full bg-action/20" />} Left
            </GlassButton>
            <GlassButton variant="ghost" aria-pressed={right} onClick={() => setRight(true)}>
              {right && <motion.span layoutId="studio-motion-capsule" transition={spatialMotion.indicator} aria-hidden="true" className="absolute inset-0 rounded-full bg-action/20" />} Right
            </GlassButton>
          </div>
        </LayoutGroup>
        <GlassButton magneticStrength="medium" variant="secondary">Magnetic focus target</GlassButton>
      </SolidSurface>
    </section>
  );
}
