"use client";

import { useState } from "react";
import Link from "next/link";
import { SecurityPlaneStack } from "./SecurityPlaneStack";
import { boundaryPlanes } from "@/lib/flagship/securityCatalog";

export function TrustBoundariesBand() {
  const [selected, setSelected] = useState(0);
  const active = boundaryPlanes[selected];
  return (
    <section id="scene-trust" className="bp-flagship-band bp-trust-architecture" aria-labelledby="bp-trust-title">
      <div className="bp-flagship-inner">
        <div className="bp-trust-top">
          <div>
            <p className="bp-sample-eyebrow">Human control and security</p>
            <h2 id="bp-trust-title">Intelligence. <em>With boundaries.</em></h2>
          </div>
          <p className="bp-trust-lead">Understand the controls that support workspace isolation, operational visibility and human oversight.</p>
        </div>
        <div className="bp-flagship-split">
          <SecurityPlaneStack selected={selected} />
          <div className="bp-trust-controls">
          <div className="bp-trust-planes" role="group" aria-label="Workspace protection layers">
            {boundaryPlanes.map((plane, i) => <button key={plane.code} type="button" aria-pressed={selected === i}
              onClick={() => setSelected(i)}><span aria-hidden="true">{String(i + 1).padStart(2, "0")}</span>{plane.label}</button>)}
          </div>
          <div className="bp-flagship-panel" aria-live="polite">
            <p className="bp-sample-eyebrow">{active.code}</p>
            <h3>{active.label}</h3><p>{active.summary}</p><p>{active.enforcement}</p>
            <Link className="bp-flagship-link" href="/security">Review security and privacy ↗</Link>
          </div>
          </div>
        </div>
        <div className="bp-company-note">
          <h3>Built around the work between teams.</h3>
          <p>StarX Flow brings conversations, follow-ups and bookings into one workspace so the next teammate can see where the work stands.</p>
          <Link className="bp-flagship-link" href="/about">About StarX Flow ↗</Link>
        </div>
      </div>
    </section>
  );
}
