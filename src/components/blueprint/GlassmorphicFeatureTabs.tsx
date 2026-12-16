"use client";

import { useRef } from "react";
import type { KeyboardEvent, PointerEvent } from "react";
import { WORKSPACE_CAPTURES } from "@/lib/flagship/workspaceCaptures";
import type { WorkspaceModuleId } from "@/lib/flagship/demoCatalog";
import { useDemoBusiness } from "@/components/flagship/DemoBusinessContext";
import { ProductCapture } from "@/components/flagship/ProductCapture";
import { WorkspaceSampleInteraction } from "@/components/flagship/WorkspaceSampleInteraction";

const LAB_MODULES = [
  { id: "inbox", colour: "#67E8F9", description: "Read the example thread and take it over from AI." },
  { id: "ai-workforce", colour: "#C084FC", description: "Inspect the knowledge that helps ground an answer." },
  { id: "crm", colour: "#F2D6A0", description: "Follow the sample customer and their next step." },
  { id: "calendar", colour: "#EAC786", description: "Inspect sample appointments, holds and openings." },
  { id: "automation", colour: "#818CF8", description: "Follow a rule from its trigger to its action." },
  { id: "orders-tasks", colour: "#38BDF8", description: "Review and complete the example follow-up task." },
] as const satisfies readonly { id: WorkspaceModuleId; colour: string; description: string }[];

export function GlassmorphicFeatureTabs() {
  const { scenario, activeModule, setActiveModule } = useDemoBusiness();
  const tabs = useRef<HTMLDivElement>(null);
  const firstMatch = LAB_MODULES.findIndex(module => module.id === activeModule);
  const selected = Math.max(0, firstMatch);
  const module = LAB_MODULES[selected];
  const capture = WORKSPACE_CAPTURES[module.id];

  function warmCapture(id: WorkspaceModuleId) {
    const preview = new Image();
    preview.src = WORKSPACE_CAPTURES[id].image;
  }

  function switchTab(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const count = LAB_MODULES.length;
    const next = ({
      ArrowRight: (index + 1) % count,
      ArrowLeft: (index + count - 1) % count,
      Home: 0,
      End: count - 1,
    } as Record<string, number>)[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setActiveModule(LAB_MODULES[next].id);
    tabs.current?.querySelectorAll("button")[next]?.focus();
  }

  function moveOptics(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== "mouse" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const box = event.currentTarget.getBoundingClientRect();
    event.currentTarget.style.setProperty("--lab-x", `${(event.clientX - box.left) / box.width * 100}%`);
    event.currentTarget.style.setProperty("--lab-y", `${(event.clientY - box.top) / box.height * 100}%`);
  }

  return (
    <section id="scene-product-lab" className="bp-gft-section bp-flagship-lab" aria-labelledby="bp-lab-title">
      <div className="bp-gft-inner">
        <div className="bp-gft-header">
          <h2 id="bp-lab-title" className="bp-gft-h2">Product Laboratory<span>Follow the work through StarX Flow.</span></h2>
          <p className="bp-gft-lead">Explore real captures and try each module interaction beside them using example data.</p>
        </div>
        <div className="bp-gft-tablist" ref={tabs} role="tablist" aria-label="Product Laboratory modules">
          {LAB_MODULES.map((item, i) => <button
            key={item.id} id={`bp-lab-tab-${item.id}`} type="button" role="tab" aria-controls="bp-lab-panel"
            aria-selected={i === selected} tabIndex={i === selected ? 0 : -1} className="bp-gft-tab"
            onPointerEnter={() => warmCapture(item.id)} onFocus={() => warmCapture(item.id)}
            onClick={() => setActiveModule(item.id)} onKeyDown={event => switchTab(event, i)}>
            {WORKSPACE_CAPTURES[item.id].label}
          </button>)}
        </div>
        <div className="bp-gft-stage" onPointerMove={moveOptics}
          style={{ "--lab-accent": module.colour } as React.CSSProperties}>
          <div className="bp-gft-bg-forest" aria-hidden="true" />
          <div className="bp-gft-vignette" aria-hidden="true" />
          <div id="bp-lab-panel" role="tabpanel" aria-labelledby={`bp-lab-tab-${module.id}`} className="bp-lab-workbench">
            <ProductCapture capture={capture} />
            <div className="bp-lab-action">
              <p className="bp-sample-eyebrow">{scenario.shortLabel} example</p>
              <h3>{capture.label}</h3>
              <p>{module.description}</p>
              <WorkspaceSampleInteraction key={`${scenario.id}-${module.id}`} module={module.id} />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
