"use client";

import { integrationItems, type IntegrationItem } from "@/lib/flagship/integrationsCatalog";

interface ProviderArchitectureProps {
  activeId?: string | null;
  onSelect: (item: IntegrationItem) => void;
  inFilter?: readonly IntegrationItem[];
}

const providerGroups = ["Channels", "Calendars", "AI & Billing"] as const;

export function ProviderArchitecture({ activeId, onSelect, inFilter }: ProviderArchitectureProps) {
  const active = integrationItems.find(item => item.id === activeId);
  return (
    <div className="bp-provider-architecture" data-group={active?.category}>
      <div className="bp-provider-map-grid" aria-hidden="true" />
      <svg viewBox="0 0 520 326" preserveAspectRatio="none" aria-hidden="true" className="bp-provider-map-paths">
        <ellipse cx="260" cy="167" rx="124" ry="98" />
        <ellipse cx="260" cy="167" rx="153" ry="120" />
        {integrationItems.map(item => {
          const isLeft = item.nodeCoords.x < 260;
          const start = item.nodeCoords.x + (isLeft ? 22 : -22);
          const end = isLeft ? 215 : 305;
          const y = item.nodeCoords.y;
          const path = `M${start} ${y} C${start + (isLeft ? 72 : -72)} ${y},${end + (isLeft ? -72 : 72)} 163,${end} 163`;
          return <g key={item.id} data-active={item.id === activeId} data-pending={!item.live}>
            <path className="bp-provider-path-depth" d={path} transform="translate(0 5)" />
            <path className="bp-provider-path-main" d={path} pathLength="100" />
            {item.id === activeId && item.live && <path className="bp-provider-path-signal" d={path} pathLength="100" />}
          </g>;
        })}
      </svg>
      <div className="bp-provider-optic">
        <div aria-hidden="true" /><div aria-hidden="true" />
        <div><img src="/logo.svg" alt="" width="44" height="44" /><strong>StarX Flow</strong></div>
      </div>
      {providerGroups.map(group => <div className="bp-provider-node-group" role="group" aria-label={group} key={group} data-current={active?.category === group}>
        <span>{group}</span>
        {integrationItems.filter(item => item.category === group).map(item =>
          <button type="button" key={item.id} aria-pressed={item.id === activeId} data-pending={!item.live}
            data-filtered={Boolean(inFilter && !inFilter.includes(item))}
            style={{ left: `${item.nodeCoords.x / 5.2}%`, top: `${item.nodeCoords.y / 3.26}%` }}
            onClick={() => onSelect(item)}>
            {item.shortName}<small>{item.live ? item.status : "Setup required"}</small>
          </button>)}
      </div>)}
    </div>
  );
}
