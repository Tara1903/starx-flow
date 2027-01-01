"use client";

import { useState, type PointerEvent } from "react";
import Link from "next/link";

const ANDROID_SCREENS = [
  { id: "overview", name: "Overview", file: "/android-dashboard.webp", detail: "See workspace activity and upcoming work." },
  { id: "calendar", name: "Calendar", file: "/android-calendar.webp", detail: "Review appointments from the Android companion." },
  { id: "leads", name: "Leads", file: "/android-leads.webp", detail: "Check customer opportunities and their latest status." },
] as const;

export function MobileShowcase3D() {
  const [active, setActive] = useState(0);
  const [inspect, setInspect] = useState(false);
  const screen = ANDROID_SCREENS[active];

  function turn(event: PointerEvent<HTMLDivElement>) {
    if (inspect || event.pointerType !== "mouse" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const box = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width - .5;
    const y = (event.clientY - box.top) / box.height - .5;
    event.currentTarget.style.setProperty("--phone-turn", `${-13 + x * 15}deg`);
    event.currentTarget.style.setProperty("--phone-tilt", `${4 - y * 11}deg`);
  }

  return (
    <section id="scene-mobile" className="bp-flagship-band bp-mobile-showcase" aria-labelledby="bp-mobile-title">
      <div className="bp-flagship-inner bp-flagship-split">
        <div>
          <p className="bp-sample-eyebrow">StarX Flow for Android</p>
          <h2 id="bp-mobile-title">Your business doesn’t stop <em>at your desk.</em></h2>
          <p>Run StarX Flow across Web/PWA, Windows Desktop, Android, Android TV (Beta), and Wear OS (Beta) with QR device pairing and FCM notifications.</p>
          <div className="bp-sample-choices" role="group" aria-label="Android screens">
            {ANDROID_SCREENS.map((item, i) => <button key={item.id} type="button" aria-pressed={i === active}
              onClick={() => { setActive(i); setInspect(true); }}>{item.name}</button>)}
          </div>
          <p aria-live="polite">{screen.detail}</p>
          <Link className="bp-flagship-link" href="/app">Explore the Android companion ↗</Link>
        </div>
        <div className="bp-device-stage" data-inspect={inspect} data-screen={screen.id} onPointerMove={turn} onPointerLeave={event => {
          event.currentTarget.style.removeProperty("--phone-turn");
          event.currentTarget.style.removeProperty("--phone-tilt");
        }}>
          <button type="button" className="bp-device-control" aria-pressed={inspect} onClick={() => setInspect(!inspect)}>
            {inspect ? "Return to 3D view" : "Inspect screen upright"}
          </button>
          <figure className="bp-device-phone">
            <img key={screen.id} src={screen.file} alt={`StarX Flow Android application, ${screen.name} screen`} loading="lazy" />
          </figure>
        </div>
      </div>
    </section>
  );
}
