import type { AgentRole } from '@/lib/ai/types';
import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';
import type { ExecutionPlanRecord, PlanStepSpec } from '@/lib/sxie/types';
import { ActionRegistry, type SupportedActionName, type GovernedActionInput } from './actionRegistry';

const HARD_MAX_PLAN_STEPS = 6;

/**
 * Bounded Multi-Step Execution Planner with durable checkpoints, approval pausing,
 * budget tracking, interrupted execution recovery, and clean cancellation.
 */
export class PlanningEngine {
  private static plansByOrg = new Map<string, ExecutionPlanRecord[]>();

  static clearMemoryForTests(organizationId?: string): void {
    if (organizationId) {
      this.plansByOrg.delete(organizationId);
      return;
    }
    this.plansByOrg.clear();
  }

  static listPlans(organizationId: string): ExecutionPlanRecord[] {
    return [...(this.plansByOrg.get(organizationId) || [])];
  }

  static async createPlan(input: {
    organizationId: string;
    correlationId: string;
    agentId?: string | null;
    role: AgentRole;
    conversationId?: string | null;
    leadId?: string | null;
    objective: string;
    steps: Array<{
      id: string;
      title: string;
      actionName?: SupportedActionName;
      input?: Record<string, unknown>;
      dependsOn?: string[];
    }>;
    maxTokens?: number;
    maxCostUsd?: number;
  }): Promise<ExecutionPlanRecord> {
    if (input.steps.length === 0 || input.steps.length > HARD_MAX_PLAN_STEPS) {
      throw new Error(`Plan step count must be between 1 and ${HARD_MAX_PLAN_STEPS}.`);
    }

    const now = new Date().toISOString();
    const plan: ExecutionPlanRecord = {
      id: globalThis.crypto.randomUUID(),
      organizationId: input.organizationId,
      correlationId: input.correlationId,
      agentId: input.agentId ?? null,
      role: input.role,
      conversationId: input.conversationId ?? null,
      leadId: input.leadId ?? null,
      objective: input.objective,
      steps: input.steps.map((s): PlanStepSpec => ({
        id: s.id,
        title: s.title,
        actionName: s.actionName,
        input: s.input ?? {},
        dependsOn: s.dependsOn ?? [],
        status: 'pending',
      })),
      status: 'pending',
      currentStepIndex: 0,
      budgetState: {
        maxSteps: input.steps.length,
        stepsUsed: 0,
        maxTokens: input.maxTokens ?? 4000,
        tokensUsed: 0,
        maxCostUsd: input.maxCostUsd ?? 0.05,
        costUsdUsed: 0,
      },
      checkpoints: [],
      errorSummary: null,
      createdAt: now,
      updatedAt: now,
    };

    const list = this.plansByOrg.get(input.organizationId) || [];
    list.push(plan);
    this.plansByOrg.set(input.organizationId, list);
    await this.persistPlanBestEffort(plan);
    return plan;
  }

  static async runPlan(
    organizationId: string,
    planId: string,
    runtimeContext: Omit<GovernedActionInput, 'organizationId' | 'planId' | 'idempotencyKey' | 'actionName' | 'params'> & {
      stopAfterSteps?: number;
    }
  ): Promise<ExecutionPlanRecord> {
    const list = this.plansByOrg.get(organizationId) || [];
    const plan = list.find((p) => p.id === planId && p.organizationId === organizationId);
    if (!plan) throw new Error('Execution plan not found in selected workspace.');
    if (plan.status === 'cancelled' || plan.status === 'completed') return plan;

    plan.status = 'running';
    let stepsExecutedThisRun = 0;

    for (let idx = plan.currentStepIndex; idx < plan.steps.length; idx++) {
      const step = plan.steps[idx];
      if (step.status === 'completed' || step.status === 'skipped') {
        plan.currentStepIndex = idx + 1;
        continue;
      }

      if (
        runtimeContext.stopAfterSteps !== undefined &&
        stepsExecutedThisRun >= runtimeContext.stopAfterSteps
      ) {
        plan.updatedAt = new Date().toISOString();
        await this.persistPlanBestEffort(plan);
        return plan;
      }

      if (plan.budgetState.stepsUsed >= plan.budgetState.maxSteps) {
        plan.status = 'failed';
        plan.errorSummary = 'Execution step budget exhausted.';
        break;
      }

      // Dependency check
      const depsMet = (step.dependsOn || []).every(
        (depId) => plan.steps.find((s) => s.id === depId)?.status === 'completed'
      );
      if (!depsMet) {
        plan.status = 'failed';
        plan.errorSummary = `Step "${step.id}" dependencies not satisfied.`;
        step.status = 'failed';
        break;
      }

      step.status = 'running';
      plan.currentStepIndex = idx;

      if (!step.actionName) {
        step.status = 'completed';
        step.resultSummary = 'Analytical/reasoning checkpoint recorded.';
      } else {
        const res = await ActionRegistry.execute({
          ...runtimeContext,
          organizationId,
          planId: plan.id,
          idempotencyKey: `plan:${plan.id}:step:${step.id}`,
          actionName: step.actionName as SupportedActionName,
          params: step.input ?? {},
        });

        if (res.record.status === 'awaiting_approval') {
          step.status = 'awaiting_approval';
          step.resultSummary = 'Paused pending administrator approval.';
          plan.status = 'awaiting_approval';
          plan.checkpoints.push({
            stepId: step.id,
            at: new Date().toISOString(),
            note: 'awaiting_approval',
          });
          plan.updatedAt = new Date().toISOString();
          await this.persistPlanBestEffort(plan);
          return plan;
        }

        if (res.record.status !== 'succeeded') {
          step.status = 'failed';
          step.error = res.error || String(res.record.resultSummary?.error || 'Step failed');
          plan.status = 'failed';
          plan.errorSummary = step.error;
          plan.updatedAt = new Date().toISOString();
          await this.persistPlanBestEffort(plan);
          return plan;
        }

        step.status = 'completed';
        step.resultSummary = 'Executed via governed ActionRegistry.';
      }

      plan.budgetState.stepsUsed += 1;
      plan.checkpoints.push({
        stepId: step.id,
        at: new Date().toISOString(),
        note: 'completed',
      });
      plan.currentStepIndex = idx + 1;
      stepsExecutedThisRun += 1;
    }

    if (plan.steps.every((s) => s.status === 'completed' || s.status === 'skipped')) {
      plan.status = 'completed';
    }
    plan.updatedAt = new Date().toISOString();
    await this.persistPlanBestEffort(plan);
    return plan;
  }

  static async cancelPlan(organizationId: string, planId: string, reason = 'cancelled_by_user'): Promise<ExecutionPlanRecord | null> {
    const list = this.plansByOrg.get(organizationId) || [];
    const plan = list.find((p) => p.id === planId && p.organizationId === organizationId);
    if (!plan) return null;
    if (plan.status === 'completed') return plan;

    plan.status = 'cancelled';
    plan.errorSummary = reason;
    for (const step of plan.steps) {
      if (step.status === 'pending' || step.status === 'running' || step.status === 'awaiting_approval') {
        step.status = 'skipped';
      }
    }
    plan.updatedAt = new Date().toISOString();
    await this.persistPlanBestEffort(plan);
    return plan;
  }

  private static async persistPlanBestEffort(plan: ExecutionPlanRecord): Promise<void> {
    if (!isSupabaseAdminConfigured) return;
    try {
      await supabaseAdmin.from('sxie_execution_plans').upsert({
        id: plan.id,
        organization_id: plan.organizationId,
        correlation_id: plan.correlationId,
        agent_id: plan.agentId ?? null,
        role: plan.role,
        conversation_id: plan.conversationId ?? null,
        lead_id: plan.leadId ?? null,
        objective: plan.objective,
        steps_json: plan.steps,
        status: plan.status,
        current_step_index: plan.currentStepIndex,
        budget_state: plan.budgetState,
        checkpoints: plan.checkpoints,
        error_summary: plan.errorSummary ?? null,
        created_at: plan.createdAt,
        updated_at: plan.updatedAt,
      });
    } catch {
      // Offline tolerance
    }
  }
}
