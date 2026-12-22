import { StarXConnectClient } from '../src/index.js';

// Node.js server-side example (never commit real credentials)
export async function main() {
  const token = process.env.STARX_CONNECT_API_KEY;
  if (!token) throw new Error('Set STARX_CONNECT_API_KEY in your environment.');

  const starx = new StarXConnectClient({ apiKey: token });
  const capabilities = await starx.getCapabilities();
  const widget = await starx.getWidgetConfig();
  return { capabilities: capabilities.data, widget: widget.data };
}
