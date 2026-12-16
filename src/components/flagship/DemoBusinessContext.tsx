"use client";

import React, { createContext, useCallback, useContext, useMemo, useState } from "react";
import type { PlatformChannel } from "@/lib/plans";
import {
  resolveScenarioForSelection,
  type BusinessObjectiveId,
  type DemoIndustryScenario,
  type WorkspaceModuleId,
} from "@/lib/flagship/demoCatalog";

export interface DemoBusinessContextValue {
  industryId: string;
  channel: PlatformChannel;
  objectives: readonly BusinessObjectiveId[];
  workflowStage: number;
  activeModule: WorkspaceModuleId;
  selectedIntegrationId: string;
  humanTakeover: boolean;
  scenario: DemoIndustryScenario;
  isCustomized: boolean;
  setIndustryId: (id: string) => void;
  setChannel: (channel: PlatformChannel) => void;
  toggleObjective: (obj: BusinessObjectiveId) => void;
  setWorkflowStage: (stage: number) => void;
  setActiveModule: (mod: WorkspaceModuleId) => void;
  setSelectedIntegrationId: (id: string) => void;
  setHumanTakeover: (takeover: boolean) => void;
  resetDemo: () => void;
}

const DEFAULT_INDUSTRY = "beauty-salons";
const DEFAULT_CHANNEL: PlatformChannel = "web_chat";
const DEFAULT_OBJECTIVES: readonly BusinessObjectiveId[] = ["inquiries", "appointments"];
const DEFAULT_MODULE: WorkspaceModuleId = "overview";
const DEFAULT_INTEGRATION = "web-chat";

const DemoBusinessContext = createContext<DemoBusinessContextValue | null>(null);

const FALLBACK_SCENARIO = resolveScenarioForSelection(DEFAULT_INDUSTRY);

export function DemoBusinessProvider({ children }: { children: React.ReactNode }) {
  const [industryId, setIndustryIdState] = useState<string>(DEFAULT_INDUSTRY);
  const [channel, setChannelState] = useState<PlatformChannel>(DEFAULT_CHANNEL);
  const [objectives, setObjectives] = useState<readonly BusinessObjectiveId[]>(DEFAULT_OBJECTIVES);
  const [workflowStage, setWorkflowStage] = useState<number>(0);
  const [activeModule, setActiveModule] = useState<WorkspaceModuleId>(DEFAULT_MODULE);
  const [selectedIntegrationId, setSelectedIntegrationId] = useState<string>(DEFAULT_INTEGRATION);
  const [humanTakeover, setHumanTakeover] = useState<boolean>(false);

  const setIndustryId = useCallback((id: string) => {
    setIndustryIdState(id);
    setWorkflowStage(0);
    setHumanTakeover(false);
  }, []);

  const setChannel = useCallback((nextChannel: PlatformChannel) => {
    setChannelState(nextChannel);
  }, []);

  const toggleObjective = useCallback((obj: BusinessObjectiveId) => {
    setObjectives((prev) => {
      if (prev.includes(obj)) {
        return prev.length > 1 ? prev.filter((item) => item !== obj) : prev;
      }
      return [...prev, obj];
    });
  }, []);

  const resetDemo = useCallback(() => {
    setIndustryIdState(DEFAULT_INDUSTRY);
    setChannelState(DEFAULT_CHANNEL);
    setObjectives(DEFAULT_OBJECTIVES);
    setWorkflowStage(0);
    setActiveModule(DEFAULT_MODULE);
    setSelectedIntegrationId(DEFAULT_INTEGRATION);
    setHumanTakeover(false);
  }, []);

  const scenario = useMemo(() => resolveScenarioForSelection(industryId), [industryId]);

  const isCustomized =
    industryId !== DEFAULT_INDUSTRY ||
    channel !== DEFAULT_CHANNEL ||
    objectives.length !== DEFAULT_OBJECTIVES.length ||
    !DEFAULT_OBJECTIVES.every((o) => objectives.includes(o)) ||
    humanTakeover ||
    workflowStage !== 0 ||
    activeModule !== DEFAULT_MODULE;

  const value = useMemo<DemoBusinessContextValue>(
    () => ({
      industryId,
      channel,
      objectives,
      workflowStage,
      activeModule,
      selectedIntegrationId,
      humanTakeover,
      scenario,
      isCustomized,
      setIndustryId,
      setChannel,
      toggleObjective,
      setWorkflowStage,
      setActiveModule,
      setSelectedIntegrationId,
      setHumanTakeover,
      resetDemo,
    }),
    [
      industryId,
      channel,
      objectives,
      workflowStage,
      activeModule,
      selectedIntegrationId,
      humanTakeover,
      scenario,
      isCustomized,
      setIndustryId,
      setChannel,
      toggleObjective,
      resetDemo,
    ],
  );

  return <DemoBusinessContext.Provider value={value}>{children}</DemoBusinessContext.Provider>;
}

/**
 * Returns shared deterministic public demonstration context when inside DemoBusinessProvider,
 * or safe read-only fallback defaults on isolated sub-routes.
 */
export function useDemoBusiness(): DemoBusinessContextValue {
  const ctx = useContext(DemoBusinessContext);
  if (ctx) return ctx;
  return {
    industryId: DEFAULT_INDUSTRY,
    channel: DEFAULT_CHANNEL,
    objectives: DEFAULT_OBJECTIVES,
    workflowStage: 0,
    activeModule: DEFAULT_MODULE,
    selectedIntegrationId: DEFAULT_INTEGRATION,
    humanTakeover: false,
    scenario: FALLBACK_SCENARIO,
    isCustomized: false,
    setIndustryId: () => {},
    setChannel: () => {},
    toggleObjective: () => {},
    setWorkflowStage: () => {},
    setActiveModule: () => {},
    setSelectedIntegrationId: () => {},
    setHumanTakeover: () => {},
    resetDemo: () => {},
  };
}
