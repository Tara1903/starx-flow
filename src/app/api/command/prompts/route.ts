import { NextRequest } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { commandError, commandOk, verifyCommandPermission } from '@/lib/command/auth';
import { recordCommandAudit } from '@/lib/command/audit';
import {
  invalidatePromptCache,
  renderPromptTemplate,
  validatePromptTemplate,
} from '@/lib/command/promptRegistry';
import { enforceActionContract } from '@/lib/command/enforceActionContract';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(req: NextRequest) {
  const auth = await verifyCommandPermission(req, 'ai.read', { auditDenied: false });
  if (!auth.ok) return auth.res;
  const { actor } = auth;

  const [defsRes, versRes, evalsRes] = await Promise.all([
    supabaseAdmin
      .from('platform_prompt_definitions')
      .select('id, prompt_key, title, category, runtime_consumer, description, active_version_number, status, updated_at')
      .order('prompt_key', { ascending: true })
      .limit(50),
    supabaseAdmin
      .from('platform_prompt_versions')
      .select('id, definition_id, version_number, template_text, variables_schema, change_note, status, published_at, created_at')
      .order('version_number', { ascending: false })
      .limit(120),
    supabaseAdmin
      .from('platform_prompt_evaluations')
      .select('id, definition_id, version_number, dataset_name, eval_mode, cases_total, cases_passed, avg_latency_ms, created_at')
      .order('created_at', { ascending: false })
      .limit(40),
  ]);

  if (defsRes.error) {
    return commandOk(
      { definitions: [], versions: [], evaluations: [], unavailable: true },
      { correlationId: actor.correlationId, freshness: 'unavailable' }
    );
  }

  return commandOk(
    {
      definitions: defsRes.data || [],
      versions: versRes.error ? [] : versRes.data || [],
      evaluations: evalsRes.error ? [] : evalsRes.data || [],
      unavailable: false,
    },
    { correlationId: actor.correlationId, freshness: 'realtime' }
  );
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const action = typeof body?.action === 'string' ? body.action.trim() : '';

  if (action === 'preview') {
    const auth = await verifyCommandPermission(req, 'ai.read', { auditDenied: false });
    if (!auth.ok) return auth.res;
    const templateText = typeof body?.templateText === 'string' ? body.templateText : '';
    const allowedVars = Array.isArray(body?.variablesSchema)
      ? body.variablesSchema.filter((v): v is string => typeof v === 'string')
      : [];
    const sampleVars =
      body?.sampleVars && typeof body.sampleVars === 'object'
        ? (body.sampleVars as Record<string, string | number>)
        : {};
    const validation = validatePromptTemplate(templateText, allowedVars);
    return commandOk(
      {
        ...validation,
        renderedPreview: validation.valid ? renderPromptTemplate(templateText, sampleVars) : null,
      },
      { correlationId: auth.actor.correlationId }
    );
  }

  if (action === 'create_draft') {
    const auth = await verifyCommandPermission(req, 'ai.configure');
    if (!auth.ok) return auth.res;
    const { actor } = auth;

    const definitionId = typeof body?.definitionId === 'string' ? body.definitionId.trim() : '';
    const templateText = typeof body?.templateText === 'string' ? body.templateText : '';
    const changeNote = typeof body?.changeNote === 'string' ? body.changeNote.trim().slice(0, 300) : 'Draft update';
    const variablesSchema = Array.isArray(body?.variablesSchema)
      ? body.variablesSchema.filter((v): v is string => typeof v === 'string').slice(0, 20)
      : [];

    if (!UUID_RE.test(definitionId)) {
      return commandError(400, 'INVALID_DEFINITION_ID', 'Valid prompt definition UUID required.', actor.correlationId);
    }
    const validation = validatePromptTemplate(templateText, variablesSchema);
    if (!validation.valid) {
      return commandError(400, 'INVALID_PROMPT_TEMPLATE', validation.errors.join(' '), actor.correlationId);
    }

    const latestRes = await supabaseAdmin
      .from('platform_prompt_versions')
      .select('version_number')
      .eq('definition_id', definitionId)
      .order('version_number', { ascending: false })
      .limit(1)
      .maybeSingle();

    const nextVersion = (latestRes.data?.version_number ?? 0) + 1;
    const { data, error } = await supabaseAdmin
      .from('platform_prompt_versions')
      .insert({
        definition_id: definitionId,
        version_number: nextVersion,
        template_text: templateText.trim(),
        variables_schema: variablesSchema,
        change_note: changeNote,
        status: 'validated',
        created_by: actor.userId,
      })
      .select('id, definition_id, version_number, status, change_note, created_at')
      .single();

    if (error || !data) {
      return commandError(500, 'PROMPT_DRAFT_FAILED', 'Failed to create prompt draft version.', actor.correlationId);
    }

    await recordCommandAudit({
      actorUserId: actor.userId,
      actorType: 'human',
      actorRoles: actor.roles,
      action: 'intelligence.prompt.draft_created',
      targetType: 'platform_prompt_version',
      targetId: data.id,
      outcome: 'succeeded',
      after: { definitionId, versionNumber: nextVersion, detectedVariables: validation.detectedVariables },
      correlationId: actor.correlationId,
    });
    return commandOk({ version: data, detectedVariables: validation.detectedVariables }, { correlationId: actor.correlationId, status: 201 });
  }

  if (action === 'evaluate') {
    const auth = await verifyCommandPermission(req, 'ai.execute');
    if (!auth.ok) return auth.res;
    const { actor } = auth;

    const definitionId = typeof body?.definitionId === 'string' ? body.definitionId.trim() : '';
    const versionNumber = Number(body?.versionNumber);
    if (!UUID_RE.test(definitionId) || !Number.isInteger(versionNumber)) {
      return commandError(400, 'INVALID_EVAL_REQUEST', 'Provide valid definitionId and versionNumber.', actor.correlationId);
    }

    const { data: ver } = await supabaseAdmin
      .from('platform_prompt_versions')
      .select('template_text, variables_schema')
      .eq('definition_id', definitionId)
      .eq('version_number', versionNumber)
      .maybeSingle();

    if (!ver) return commandError(404, 'PROMPT_VERSION_NOT_FOUND', 'Prompt version not found.', actor.correlationId);

    const started = Date.now();
    const vars = Array.isArray(ver.variables_schema) ? (ver.variables_schema as string[]) : [];
    const sampleObj: Record<string, string> = {};
    for (const v of vars) sampleObj[v] = `synth_${v}`;
    const rendered = renderPromptTemplate(ver.template_text, sampleObj);
    const val = validatePromptTemplate(ver.template_text, vars);
    const cases = [
      { name: 'no_code_or_script_tokens', passed: val.valid },
      { name: 'variables_resolved_cleanly', passed: !/\{\{/.test(rendered) },
      { name: 'bounded_length_under_16k', passed: ver.template_text.length <= 16_000 },
      { name: 'non_empty_instruction', passed: ver.template_text.trim().length >= 20 },
    ];
    const casesPassed = cases.filter((c) => c.passed).length;
    const latencyMs = Date.now() - started;

    const { data: ev, error } = await supabaseAdmin
      .from('platform_prompt_evaluations')
      .insert({
        definition_id: definitionId,
        version_number: versionNumber,
        dataset_name: 'deterministic_safety_suite_v1',
        eval_mode: 'deterministic',
        cases_total: cases.length,
        cases_passed: casesPassed,
        avg_latency_ms: latencyMs,
        results_json: cases,
        run_by: actor.userId,
      })
      .select('id, version_number, eval_mode, cases_total, cases_passed, avg_latency_ms, results_json, created_at')
      .single();

    if (error) return commandError(500, 'EVAL_SAVE_FAILED', 'Could not persist evaluation result.', actor.correlationId);
    return commandOk({ evaluation: ev }, { correlationId: actor.correlationId });
  }

  if (action === 'publish' || action === 'restore') {
    const auth = await enforceActionContract(req, 'intelligence.prompt.publish');
    if (!auth.ok) return auth.res;
    const { actor } = auth;

    const definitionId = typeof body?.definitionId === 'string' ? body.definitionId.trim() : '';
    const versionNumber = Number(body?.versionNumber);
    if (!UUID_RE.test(definitionId) || !Number.isInteger(versionNumber)) {
      return commandError(400, 'INVALID_PUBLISH_REQUEST', 'Provide valid definitionId and versionNumber.', actor.correlationId);
    }

    const { data: def } = await supabaseAdmin
      .from('platform_prompt_definitions')
      .select('id, prompt_key, active_version_number')
      .eq('id', definitionId)
      .maybeSingle();

    const { data: targetVer } = await supabaseAdmin
      .from('platform_prompt_versions')
      .select('id, template_text, variables_schema')
      .eq('definition_id', definitionId)
      .eq('version_number', versionNumber)
      .maybeSingle();

    if (!def || !targetVer) {
      return commandError(404, 'PROMPT_NOT_FOUND', 'Prompt definition or target version not found.', actor.correlationId);
    }

    const vars = Array.isArray(targetVer.variables_schema) ? (targetVer.variables_schema as string[]) : [];
    const check = validatePromptTemplate(targetVer.template_text, vars);
    if (!check.valid) {
      return commandError(400, 'INVALID_PROMPT_TEMPLATE', check.errors.join(' '), actor.correlationId);
    }

    // Demote current active version cleanly to 'archived' / 'rolled_back'
    if (typeof def.active_version_number === 'number' && def.active_version_number !== versionNumber) {
      await supabaseAdmin
        .from('platform_prompt_versions')
        .update({ status: action === 'restore' ? 'rolled_back' : 'archived' })
        .eq('definition_id', definitionId)
        .eq('version_number', def.active_version_number);
    }

    await supabaseAdmin
      .from('platform_prompt_versions')
      .update({ status: 'published', published_by: actor.userId, published_at: new Date().toISOString() })
      .eq('id', targetVer.id);

    await supabaseAdmin
      .from('platform_prompt_definitions')
      .update({ active_version_number: versionNumber, updated_by: actor.userId, updated_at: new Date().toISOString() })
      .eq('id', definitionId);

    // Immediate runtime consumer cache invalidation
    invalidatePromptCache(def.prompt_key);

    await recordCommandAudit({
      actorUserId: actor.userId,
      actorType: 'human',
      actorRoles: actor.roles,
      action: action === 'restore' ? 'intelligence.prompt.restored' : 'intelligence.prompt.published',
      targetType: 'platform_prompt_definition',
      targetId: definitionId,
      outcome: action === 'restore' ? 'rolled_back' : 'succeeded',
      before: { activeVersionNumber: def.active_version_number },
      after: { activeVersionNumber: versionNumber, promptKey: def.prompt_key },
      correlationId: actor.correlationId,
    });

    return commandOk({ promptKey: def.prompt_key, activeVersionNumber: versionNumber, action }, { correlationId: actor.correlationId });
  }

  return commandError(400, 'INVALID_ACTION', 'Unsupported action (preview, create_draft, evaluate, publish, restore).', req.headers.get('x-correlation-id') || 'unknown');
}
