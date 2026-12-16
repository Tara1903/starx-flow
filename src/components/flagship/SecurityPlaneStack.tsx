"use client";

import { useId, type CSSProperties, type PointerEvent } from "react";
import { boundaryPlanes } from "@/lib/flagship/securityCatalog";

const colours = ["#08859B", "#5756B2", "#16836C", "#814AB8", "#987038"];
const details = ["Session and membership", "Row policies", "Encrypted credential vault", "Staff control", "Export and erasure"];

export function SecurityPlaneStack({ selected }: { selected: number }) {
  const grid = useId();
  function movePlanes(event: PointerEvent<SVGSVGElement>) {
    if (event.pointerType !== "mouse" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    event.currentTarget.style.setProperty("--plane-yaw", `${6 * ((event.clientX - bounds.left) / bounds.width - .5)}deg`);
  }
  return (
    <svg viewBox="0 0 600 458" className="bp-security-stack" role="img"
      aria-label={`Explanatory workspace control layers. Selected: ${boundaryPlanes[selected].label}.`}
      onPointerMove={movePlanes} onPointerLeave={event => event.currentTarget.style.removeProperty("--plane-yaw")}>
      <defs>
        <pattern id={grid} width="14" height="14" patternUnits="userSpaceOnUse">
          <path d="M0 14V0H14" fill="none" stroke="currentColor" strokeWidth=".55" opacity=".17" />
        </pattern>
      </defs>
      <path className="bp-security-anchor" d="M86 117V378M338 25V303M503 96V356M244 188V444" />
      {[...boundaryPlanes].reverse().map((plane, position) => {
        const index = boundaryPlanes.length - 1 - position;
        return (
          <g key={plane.code} transform={`translate(0 ${index * 62})`} style={{ "--plane-ink": colours[index] } as CSSProperties}>
            <g data-selected={index === selected} className="bp-security-plane">
              <path className="bp-security-plane-edge" d="M80 112L337 24L508 96L508 107L245 202L80 123Z" />
              <path className="bp-security-plane-face" d="M80 112L337 24L508 96L245 190Z" />
              <path d="M80 112L337 24L508 96L245 190Z" fill={`url(#${grid})`} />
              <path className="bp-security-plane-circuit" d="M133 111L233 78L302 109L410 73M182 142L292 104L354 132" />
              <circle cx="300" cy="108" r="7" fill="currentColor" />
              <circle cx="410" cy="73" r="4" fill="currentColor" />
              <text x="330" y="93" className="bp-security-plane-label">{details[index]}</text>
              <path d="M508 96L547 106" fill="none" stroke="currentColor" />
              <text x="552" y="110" className="bp-security-plane-index">{String(index + 1).padStart(2, "0")}</text>
            </g>
          </g>
        );
      })}
    </svg>
  );
}
