/**
 * Re-export canonical sandboxed MCP App UI widgets from src/lib/connect/uiWidgets.ts.
 * Zero privileged credentials embedded inside any iframe resource.
 */
export { CONNECT_UI_RESOURCES, renderConnectUiHtml } from '../../../src/lib/connect/uiWidgets';
export type { ConnectUiResource } from '../../../src/lib/connect/uiWidgets';
