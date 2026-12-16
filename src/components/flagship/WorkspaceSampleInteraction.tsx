"use client";

import { useState } from "react";
import { formatChannelMeta, type WorkspaceModuleId } from "@/lib/flagship/demoCatalog";
import { useDemoBusiness } from "./DemoBusinessContext";

export function SampleThread() {
  const { scenario, channel, humanTakeover, setHumanTakeover } = useDemoBusiness();
  const meta = formatChannelMeta(channel);
  return (
    <div className="bp-sample-thread">
      <p><strong>{scenario.sampleCustomerName}</strong> · {meta.label}{meta.available ? "" : " · example interest only"}</p>
      <blockquote>{scenario.inquiryMessage}</blockquote>
      <div aria-live="polite">
        <p><strong>{humanTakeover ? "Staff reply · AI paused" : "AI-assisted draft"}</strong></p>
        <p>{humanTakeover ? scenario.humanTakeoverReply : scenario.aiPreparedReply}</p>
      </div>
      <button type="button" aria-pressed={humanTakeover} onClick={() => setHumanTakeover(!humanTakeover)}>
        {humanTakeover ? "Resume AI" : "Take over conversation"}
      </button>
    </div>
  );
}

export const KNOWLEDGE_SOURCE_LABELS = ["Business information", "Services and policies", "Approved example document"] as const;

export function KnowledgeExample({ selectedSource }: { selectedSource?: number }) {
  const { scenario } = useDemoBusiness();
  const [localSource, setSource] = useState(0);
  const source = selectedSource ?? localSource;
  const [question, setQuestion] = useState<"request" | "policy">("request");
  const sources = [
    { label: KNOWLEDGE_SOURCE_LABELS[0], fact: `${scenario.sampleBusinessName} · ${scenario.categoryLabel}` },
    { label: KNOWLEDGE_SOURCE_LABELS[1], fact: scenario.knowledgeFacts[0] ?? scenario.safetyGuardrail },
    { label: KNOWLEDGE_SOURCE_LABELS[2], fact: scenario.knowledgeFacts[1] ?? scenario.knowledgeFacts[0] ?? scenario.safetyGuardrail },
  ];
  const fact = sources[source].fact;
  const preparedReply = question === "policy"
    ? `Here’s the rule our team follows. ${scenario.safetyGuardrail}`
    : source === 0
      ? `You’re speaking with ${scenario.sampleBusinessName}. ${scenario.aiPreparedReply}`
      : `${scenario.aiPreparedReply} Our workspace guidance also lists: ${fact}.`;
  return (
    <>
      {selectedSource === undefined && <div className="bp-sample-choices" role="group" aria-label="Sample knowledge sources">
        {sources.map((item, i) => <button key={item.label} type="button" aria-pressed={source === i} onClick={() => {
          setSource(i);
        }}>{item.label}</button>)}
      </div>}
      <div className="bp-sample-choices" role="group" aria-label="Example questions">
        <button type="button" aria-pressed={question === "request"} onClick={() => setQuestion("request")}>Customer inquiry</button>
        <button type="button" aria-pressed={question === "policy"} onClick={() => setQuestion("policy")}>Operating policy</button>
      </div>
      <div className="bp-sample-result" aria-live="polite">
        <p><strong>Selected sample source</strong></p><p>{fact}</p>
        <p><strong>{question === "request" ? scenario.inquiryMessage : "When should a teammate review the request?"}</strong></p>
        <blockquote>{preparedReply}</blockquote>
        <p>Illustrative response from example workspace information.</p>
      </div>
    </>
  );
}

export function WorkspaceSampleInteraction({ module }: { module: WorkspaceModuleId }) {
  const { scenario, channel, humanTakeover, workflowStage, setWorkflowStage } = useDemoBusiness();
  const [detail, setDetail] = useState(0);
  const [complete, setComplete] = useState(false);
  const [ruleRun, setRuleRun] = useState(false);
  const rule = scenario.automationRule;
  const crm = scenario.crmRecord;

  if (module === "inbox") return <SampleThread />;
  if (module === "ai-workforce") return <KnowledgeExample key={scenario.id} />;
  if (module === "orders-tasks") {
    return <div className="bp-sample-result">
      <p><strong>Follow-up task</strong></p><p>{crm.nextFollowUp}</p>
      <p role="status">{complete ? "Example task completed." : "Example task open."}</p>
      <button type="button" aria-pressed={complete} onClick={() => setComplete(!complete)}>{complete ? "Reopen sample task" : "Complete sample task"}</button>
    </div>;
  }
  if (module === "overview") {
    const active = scenario.workflowSteps[workflowStage] ?? scenario.workflowSteps[0];
    return <div className="bp-sample-result">
      <p><strong>Example workflow · {active.module}</strong></p>
      <p>{active.actionSummary}</p>
      <button type="button" onClick={() => setWorkflowStage((workflowStage + 1) % scenario.workflowSteps.length)}>Next workflow stage</button>
    </div>;
  }

  const details = module === "calendar" ? scenario.calendarSlots.map(slot => ({ title: slot.label, detail: `${slot.staffOrResource} · ${slot.status}` }))
    : module === "crm" ? [
      { title: "Customer", detail: crm.contact },
      { title: "Pipeline stage", detail: crm.stage },
      { title: "Channel", detail: formatChannelMeta(channel).label },
      { title: "Follow-up", detail: crm.nextFollowUp },
    ] : module === "automation" ? [
      { title: "Trigger", detail: rule.trigger }, { title: "Condition", detail: rule.condition }, { title: "Action", detail: rule.action },
    ] : [
      { title: "Inquiry", detail: scenario.inquiryIntent },
      { title: "Pipeline", detail: crm.stage },
      { title: "Staff review", detail: humanTakeover ? "AI paused while a teammate handles this example." : "No staff takeover in this example." },
    ];
  return (
    <>
      <div className="bp-sample-choices" role="group" aria-label="Inspect sample details">
        {details.map(({ title }, i) => <button key={title} type="button" aria-pressed={i === detail} onClick={() => setDetail(i)}>{title}</button>)}
      </div>
      <div className="bp-sample-result" aria-live="polite">
        <p><strong>{details[detail]?.title ?? details[0].title}</strong></p><p>{details[detail]?.detail ?? details[0].detail}</p>
      </div>
      {module === "automation" && <>
        <button className="bp-rule-run" type="button" onClick={() => { setRuleRun(true); setDetail(2); }}>Run sample rule</button>
        {ruleRun && <p role="status">Example condition evaluated. Prepared action: {rule.action}</p>}
      </>}
    </>
  );
}
