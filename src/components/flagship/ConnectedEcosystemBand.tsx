"use client";

import Link from "next/link";
import { integrationItems } from "@/lib/flagship/integrationsCatalog";
import { ProviderArchitecture } from "./ProviderArchitecture";
import { useDemoBusiness } from "./DemoBusinessContext";

export function ConnectedEcosystemBand() {
  const { selectedIntegrationId, setSelectedIntegrationId } = useDemoBusiness();
  const active = integrationItems.find(item => item.id === selectedIntegrationId) ?? integrationItems[0];
  return (
    <section id="scene-ecosystem" className="bp-flagship-band bp-ecosystem" aria-labelledby="bp-ecosystem-title">
      <div className="bp-flagship-inner">
        <p className="bp-sample-eyebrow">Connected ecosystem</p>
        <h2 id="bp-ecosystem-title">Your tools. <em>Working together.</em></h2>
        <div className="bp-flagship-split">
          <ProviderArchitecture activeId={active.id} onSelect={item => setSelectedIntegrationId(item.id)} />
          <div className="bp-flagship-panel" aria-live="polite">
            <p className="bp-sample-eyebrow">{active.category} · {active.status}</p>
            <h3>{active.name}</h3><p>{active.summary}</p>
            <p>Connect your authorized account in Workspace Settings.</p>
            <p><strong>Connection requirements</strong></p><p>{active.authModel}</p><p>{active.details}</p>
            <p>Also supports Remote MCP (51 tools, OAuth 2.1 + PKCE S256), Developer REST API v1, and opt-in FCM Web Push.</p>
            <Link className="bp-flagship-link" href="/integrations">Explore integrations ↗</Link>
          </div>
        </div>
      </div>
    </section>
  );
}
