/**
 * StarX Connect V1 — Fail-Closed Feature Flag & Emergency Kill-Switch Evaluator
 *
 * Requires BOTH env gate AND DB public.feature_flags gate (when Supabase configured).
 * Default in production is strictly FALSE (HTTP 503) until authorized M27 activation!
 */
import { isSupabaseAdminConfigured, supabaseAdmin } from '@/lib/supabaseAdmin';

export interface ConnectGateState {
  globalEnabled: boolean;
  mcpEnabled: boolean;
  devApiEnabled: boolean;
  salesMcpEnabled: boolean;
  source: 'env_and_db' | 'env_only_test' | 'fail_closed';
}

export async function getConnectGateState(): Promise<ConnectGateState> {
  const salesMcpEnabled = process.env.SALES_MCP_ENABLED === 'true';

  // Isolated test opt-in strictly under NODE_ENV=test
  if (process.env.NODE_ENV === 'test' && !isSupabaseAdminConfigured) {
    const mcp = process.env.CONNECT_MCP_ENABLED === 'true';
    const dev = process.env.CONNECT_DEV_API_ENABLED === 'true';
    const global = process.env.CONNECT_ENABLED === 'true' || mcp || dev;
    return { globalEnabled: global, mcpEnabled: mcp, devApiEnabled: dev, salesMcpEnabled, source: 'env_only_test' };
  }

  const envGlobal = process.env.CONNECT_ENABLED === 'true';
  const envMcp = process.env.CONNECT_MCP_ENABLED === 'true';
  const envDev = process.env.CONNECT_DEV_API_ENABLED === 'true';

  if (!envGlobal) {
    return {
      globalEnabled: false,
      mcpEnabled: false,
      devApiEnabled: false,
      salesMcpEnabled,
      source: 'env_and_db',
    };
  }

  if (!isSupabaseAdminConfigured) {
    return {
      globalEnabled: false,
      mcpEnabled: false,
      devApiEnabled: false,
      salesMcpEnabled,
      source: 'fail_closed',
    };
  }

  try {
    const { data, error } = await supabaseAdmin
      .from('feature_flags')
      .select('flag_key, enabled')
      .in('flag_key', ['connect.global_enabled', 'connect.mcp_enabled', 'connect.dev_api_enabled']);

    if (error || !data) {
      return {
        globalEnabled: false,
        mcpEnabled: false,
        devApiEnabled: false,
        salesMcpEnabled,
        source: 'fail_closed',
      };
    }

    const map = new Map<string, boolean>();
    for (const row of data) {
      map.set(String(row.flag_key), Boolean(row.enabled));
    }

    const dbGlobal = map.get('connect.global_enabled') === true;
    return {
      globalEnabled: envGlobal && dbGlobal,
      mcpEnabled: envGlobal && envMcp && dbGlobal && map.get('connect.mcp_enabled') === true,
      devApiEnabled: envGlobal && envDev && dbGlobal && map.get('connect.dev_api_enabled') === true,
      salesMcpEnabled,
      source: 'env_and_db',
    };
  } catch {
    return {
      globalEnabled: false,
      mcpEnabled: false,
      devApiEnabled: false,
      salesMcpEnabled,
      source: 'fail_closed',
    };
  }
}

export async function isConnectMcpActive(): Promise<boolean> {
  return (await getConnectGateState()).mcpEnabled;
}

export async function isConnectDevApiActive(): Promise<boolean> {
  return (await getConnectGateState()).devApiEnabled;
}
