"use client";

import { useEffect, useState, type CSSProperties } from "react";
import Link from "next/link";
import { AUTHORED_SCENARIOS, FEATURED_CONFIG_INDUSTRIES, formatChannelMeta, type WorkspaceModuleId } from "@/lib/flagship/demoCatalog";
import { WORKSPACE_CAPTURES } from "@/lib/flagship/workspaceCaptures";
import { ProductCapture } from "./ProductCapture";
import { useDemoBusiness } from "./DemoBusinessContext";

const stageModules: Record<string, WorkspaceModuleId> = {
  "Unified Inbox": "inbox", "Knowledge Base": "ai-workforce", "Calendar & Bookings": "calendar",
  "Calendar Sync": "calendar", "Calendar": "calendar", "CRM & Leads": "crm", "CRM": "crm",
  "Workflow Automation": "automation", "CRM & Automation": "automation", "CRM & Tasks": "orders-tasks",
  "Human Team": "inbox", "Intake Checklists": "orders-tasks",
};

export function IndustryScenarioTheatre({ compact = false }: { compact?: boolean }) {
  const { scenario, industryId, setIndustryId, channel, setChannel, workflowStage, setWorkflowStage, humanTakeover, setHumanTakeover } = useDemoBusiness();
  const [playing, setPlaying] = useState(false);
  const stages = scenario.workflowSteps;
  const selectedStage = Math.min(stages.length - 1, workflowStage);
  const stage = stages[selectedStage];
  const atEnd = selectedStage === stages.length - 1;
  const meta = formatChannelMeta(channel);
  const capture = WORKSPACE_CAPTURES[stageModules[stage.module] ?? "overview"];
  const workflowProgress = stages.length > 1 ? selectedStage / (stages.length - 1) : 1;

  function inspectStage(index: number) {
    setPlaying(false);
    setWorkflowStage(index);
  }

  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(() => {
      if (atEnd) setPlaying(false);
      else setWorkflowStage(selectedStage + 1);
    }, 1900);
    return () => window.clearTimeout(timer);
  }, [atEnd, playing, selectedStage, setWorkflowStage, scenario.id]);

  function chooseIndustry(id: string) {
    setPlaying(false);
    setIndustryId(id);
  }

  const displayBusinessName = scenario.sampleBusinessName.replace(/\s*\(Sample\)$/i, "");
  const extraKnowledge = scenario.knowledgeFacts.slice(1);

  return (
    <section id={compact ? "industry-workbench" : "scene-industries"}
      className={`bp-industry-theatre ${compact ? "bp-industry-compact" : "bp-flagship-band"}`}
      aria-label={compact ? "Industry workflow workbench" : "Industry Scenario Theatre"}
      style={{ "--scenario-accent": scenario.accentHex, "--scenario-secondary": scenario.accentSecondaryHex } as CSSProperties}>
      <div data-industry={scenario.id} className={compact ? "bp-theatre-inner" : "bp-theatre-inner bp-flagship-inner"}>
        <div className="bp-theatre-top">
          {!compact && (
            <div className="bp-theatre-title-group">
              <p className="bp-sample-eyebrow">Industry Scenario Theatre</p>
              <h2>See how the work changes <em>with your business.</em></h2>
            </div>
          )}
          <div className="bp-sample-choices bp-theatre-industries" role="group" aria-label="Featured industries">
            {FEATURED_CONFIG_INDUSTRIES.filter(item => Boolean(AUTHORED_SCENARIOS[item.id])).map(item =>
              <button key={item.id} type="button" aria-pressed={industryId === item.id} onClick={() => chooseIndustry(item.id)}>{item.label}</button>
            )}
          </div>
        </div>

        <div className="bp-theatre-workbench">
          <div className="bp-theatre-main-grid">
            <div className="bp-theatre-context">
              <div className="bp-theatre-kicker-row">
                <p className="bp-sample-eyebrow">{scenario.categoryLabel}</p>
                <span className="bp-theatre-sample-tag">Sample business</span>
              </div>
              <h3 className="bp-theatre-business">{displayBusinessName}</h3>
              <div className="bp-sample-choices bp-theatre-channels" role="group" aria-label="Example request source">
                <button aria-pressed={channel === "web_chat"} type="button" onClick={() => setChannel("web_chat")}>Web Chat</button>
                <button aria-pressed={channel === "email"} type="button" onClick={() => setChannel("email")}>Business Email</button>
              </div>
              <p className="bp-theatre-customer">{scenario.sampleCustomerName} · {meta.label}{meta.available ? "" : " · example interest only"}</p>
              <blockquote className="bp-theatre-quote">{scenario.inquiryMessage}</blockquote>
              <div className="bp-theatre-summaries">
                <p><strong>Approved knowledge</strong> · {scenario.knowledgeFacts[0]}</p>
                <p><strong>Operating boundary</strong> · {scenario.safetyGuardrail}</p>
              </div>
              <div className="bp-theatre-meta-footer">
                <Link className="bp-flagship-link" href={scenario.publicIndustryHref}>View industry details ↗</Link>
                <details className="bp-theatre-more">
                  <summary>More context</summary>
                  <ul>
                    {extraKnowledge.map((fact) => (
                      <li key={fact}>{fact}</li>
                    ))}
                    <li>CRM stage: {scenario.crmRecord.stage} · Next: {scenario.crmRecord.nextFollowUp}</li>
                  </ul>
                </details>
              </div>
            </div>

            <div className="bp-theatre-stage">
              <div className="bp-theatre-signal">
                <span>Inquiry</span><svg viewBox="0 0 330 24" preserveAspectRatio="none" aria-hidden="true">
                  <path d="M0 12C84 12 89 3 163 12S246 12 330 12" />
                  <path className="bp-theatre-path-progress" pathLength="100" strokeDasharray={`${Math.round(workflowProgress * 100)} 100`} d="M0 12C84 12 89 3 163 12S246 12 330 12" />
                </svg><strong key={stage.id}>{stage.module}</strong>
              </div>
              <ProductCapture capture={capture} />
            </div>
          </div>

          <div className="bp-theatre-bottom">
            <div className="bp-theatre-stages" aria-label="Workflow stages">
              {stages.map((item, index) => <button key={item.id} type="button" aria-pressed={selectedStage === index}
                data-complete={index < selectedStage} onClick={() => inspectStage(index)}>
                <span>{String(index + 1).padStart(2, "0")}</span><strong>{item.stage}</strong>
              </button>)}
            </div>
            <div className="bp-theatre-controls-bar">
              <div className="bp-theatre-step" aria-live={playing ? "off" : "polite"}>
                <strong>{atEnd ? "Sample outcome" : stage.stage} · {stage.module}</strong>
                <p>{stage.actionSummary}</p>
                <p className="bp-theatre-guard">{stage.guardNote}</p>
                {atEnd && <blockquote>{humanTakeover ? scenario.humanTakeoverReply : scenario.aiPreparedReply}</blockquote>}
              </div>
              <div className="bp-sample-choices bp-theatre-playback">
                <button type="button" onClick={() => {
                  if (playing) setPlaying(false);
                  else { if (atEnd) setWorkflowStage(0); setPlaying(true); }
                }}>{playing ? "Pause" : selectedStage > 0 && !atEnd ? "Resume workflow" : "Run workflow"}</button>
                <button type="button" aria-label="Previous workflow stage" disabled={selectedStage === 0} onClick={() => inspectStage(selectedStage - 1)}>Previous</button>
                <button type="button" aria-label="Next workflow stage" disabled={atEnd} onClick={() => inspectStage(selectedStage + 1)}>Next</button>
                <button type="button" onClick={() => { inspectStage(0); setHumanTakeover(false); }}>Reset workflow</button>
                <button type="button" aria-pressed={humanTakeover} onClick={() => {
                  setPlaying(false); setHumanTakeover(!humanTakeover); setWorkflowStage(stages.length - 1);
                }}>{humanTakeover ? "Resume AI" : "Review with a teammate"}</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
