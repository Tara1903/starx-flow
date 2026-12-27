/* =====================================================================
   STARX LIQUID V2 — VIEW RENDERERS (PART 2: FLAGSHIPS E–G, SYSTEM,
   ALL MODULE BLUEPRINTS & 13-DEVICE CONCEPTS) — POST-AUDIT REVISION
   - Pixel-exact dynamic Bezier wires (data-wire-canvas) — ZERO gaps!
   - Zero third-party competitor names leaked into UI chrome
   - Light-mode renders supported across core modules + Auth Step-2 OTP
   - Pure inline SVG glyphs (zero raw Unicode arrows/boxes)
   ===================================================================== */
window.StarXViews = window.StarXViews || {};

(() => {
  const A = window.StarXAssets;

  const arrowR = (sz = 12) => `<svg width="${sz}" height="${sz}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0"><path d="M5 12h14m-6-6 6 6-6 6"/></svg>`;
  const checkSvg = (sz = 12) => `<svg width="${sz}" height="${sz}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 13l4 4L19 7"/></svg>`;
  const minSvg = () => `<svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.4"><line x1="2" y1="6" x2="10" y2="6"/></svg>`;
  const maxSvg = () => `<svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.2"><rect x="2" y="2" width="8" height="8" rx="1.2"/></svg>`;
  const closeSvg = () => `<svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M2.5 2.5l7 7M9.5 2.5l-7 7"/></svg>`;
  const isLightTheme = () => document.documentElement.dataset.theme === 'light' || document.documentElement.dataset.theme === 'hc-light';

  function topbar(opts = {}) {
    const { workspace = 'Apex Dental Studio', sync = '2 pending sync', showWin = false, compact = false, title = null } = opts;
    return `
      <header class="topbar" style="${compact ? 'padding:0 16px;height:46px;' : ''}">
        <div class="topbar-l">
          ${A.brandMark(19)}
          <span class="brand-name">StarX Flow</span>
          <span class="sep-slash">/</span>
          <span class="ws-pill">${title || workspace}</span>
          ${sync ? `<span class="sync-chip"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 16h5v5"/></svg>${sync}</span>` : ''}
        </div>
        <div class="topbar-r">
          <div class="search-pill"><span>Search or ask</span><kbd>Ctrl+K</kbd></div>
          <button class="icon-btn" title="Notifications">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>
            <span class="notif-dot">2</span>
          </button>
          <span class="avatar">EL</span>
        </div>
      </header>
      <div class="win-reveal mat-crystal ${showWin ? 'open' : ''}">
        <span style="font-size:11px;font-weight:500;color:var(--ink-primary)">Apex Dental Studio</span>
        <span class="mono" style="font-size:10px;color:var(--ink-muted);margin-right:6px">Alt+Shift+T</span>
        <button class="win-btn" aria-label="Minimize">${minSvg()}</button>
        <button class="win-btn" aria-label="Maximize">${maxSvg()}</button>
        <button class="win-btn close" aria-label="Close">${closeSvg()}</button>
      </div>`;
  }

  function crystalDock(activeId = 'home', isLight = false, hoverLabel = null, aiState = 'idle', aiForm = 'prism') {
    const v = (isLight || isLightTheme()) ? 'color-light' : 'color-dark';
    const left = [['home','Home'],['inbox','Inbox'],['crm','CRM'],['calendar','Calendar']];
    const right = [['workforce','Workforce'],['analytics','Analytics'],['settings','Settings']];
    const item = ([id, lbl]) => `<button class="dock-item ${activeId === id ? 'active' : ''}" aria-label="${lbl}" data-label="${lbl}">
      ${A.moduleIcon(id, 24, { variant: v, active: activeId === id })}
      <span class="dock-pip"></span>
    </button>`;
    return `
      <div class="dock-wrap">
        <div class="dock-tooltip mat-frost ${hoverLabel ? 'show' : ''}">${hoverLabel || 'Home'}</div>
        <nav class="dock" aria-label="Primary dock">
          <div class="dock-capsule mat-crystal">${left.map(item).join('')}</div>
          <button class="dock-bridge mat-crystal" aria-label="Ask StarX Intelligence">
            ${A.intelligenceCore(40, aiForm, aiState, true)}
          </button>
          <div class="dock-capsule mat-crystal">${right.map(item).join('')}<div class="dock-divider"></div><button class="dock-item ${activeId === 'apps' ? 'active' : ''}" aria-label="All Modules">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--ink-secondary)" stroke-width="1.6">
              <rect x="4" y="4" width="6" height="6" rx="1.8"/><rect x="14" y="4" width="6" height="6" rx="1.8"/>
              <rect x="4" y="14" width="6" height="6" rx="1.8"/><rect x="14" y="14" width="6" height="6" rx="1.8"/>
            </svg>
            <span class="dock-pip"></span>
          </button></div>
        </nav>
      </div>`;
  }

  // Light-mode variant of Flagship D1 Intelligence Studio (uses light dock icons)
  window.StarXViews['flagship-d1-light'] = () => window.StarXViews['flagship-d1'](true);

  // ===================================================================
  // FLAGSHIP E — AI WORKFORCE MISSION CONTROL (Pixel-Exact Wires!)
  // ===================================================================
  window.StarXViews['flagship-e1'] = () => `<div class="stage">
    ${topbar({ title: 'AI Workforce' })}
    <div style="display:grid;grid-template-columns:1fr 318px;gap:22px;flex:1;padding:10px 32px 86px;max-width:1440px;width:100%;margin:0 auto;">
      <main style="display:flex;flex-direction:column;gap:16px;">
        <div style="display:flex;justify-content:space-between;align-items:flex-end;">
          <div>
            <span class="eyebrow">Flagship E1 · Winner — Curved Routing Map</span>
            <h1 class="page-title" style="margin-top:3px">Mission Control</h1>
          </div>
          <div style="display:flex;gap:8px;align-items:center;">
            <div class="seg"><button class="active">Map</button><button>Directory</button><button>Timeline</button></div>
            <button class="btn btn-primary btn-sm">+ Assign agent</button>
          </div>
        </div>

        <div class="mat-content" style="border-radius:22px;padding:18px;position:relative;height:470px;overflow:hidden;background-image:radial-gradient(rgba(148,163,184,0.12) 0.9px, transparent 0.9px);background-size:24px 24px;">
          <svg data-wire-canvas data-wires="wa|router|#4ADEA5|2||anim-dash;ig|router|#7CC4FA|2||;web|router|#64748B|1.5|4 4|;router|clara|#4ADEA5|2.2||;router|atlas|#F2C067|2.2|6 4|anim-dash;router|nova|#64748B|1.4|3 5|;atlas|gate|#F2C067|2|4 3|" style="position:absolute;inset:0;pointer-events:none;z-index:1"></svg>

          <!-- Channels -->
          ${[['wa','WhatsApp','14 active','ok',58],['ig','Instagram DM','6 active','info',198],['web','Web Chat','2 idle','neutral',338]].map(([id,n,s,t,top])=>`
            <div data-node="${id}" class="mat-raised" style="position:absolute;left:24px;top:${top}px;width:154px;border-radius:14px;padding:12px 14px;z-index:2;">
              <div style="font-size:12.5px;font-weight:500">${n}</div>
              <div style="display:flex;align-items:center;gap:5px;font-size:10.5px;color:var(--ink-muted);margin-top:3px"><span class="badge-dot" style="color:var(--${t==='neutral'?'ink-muted':t})"></span>${s}</div>
            </div>`).join('')}

          <!-- StarX Router Core -->
          <div data-node="router" class="mat-crystal" style="position:absolute;left:294px;top:162px;width:168px;border-radius:22px;padding:14px;display:flex;flex-direction:column;align-items:center;gap:6px;text-align:center;z-index:2;">
            ${A.intelligenceCore(52,'prism','collaborating',true)}
            <div style="font-size:12.5px;font-weight:500">StarX Router</div>
            <div style="font-size:10px;color:var(--accent-text)">Policy-checked routing</div>
          </div>

          <!-- AI Employees -->
          <div data-node="clara" class="mat-raised" style="position:absolute;left:594px;top:46px;width:214px;border-radius:16px;padding:12px 14px;border-left:2.5px solid var(--ok);z-index:2;">
            <div style="display:flex;align-items:center;gap:10px;">
              ${A.intelligenceCore(34,'agent','executing',true)}
              <div><div style="font-size:13px;font-weight:500">Clara · Reception</div><div style="font-size:10.5px;color:var(--ok)">Executing · 14 today</div></div>
            </div>
            <div style="font-size:10.5px;color:var(--ink-muted);margin-top:8px">Booked Lukas Weber · Fri 10:30</div>
          </div>

          <div data-node="atlas" class="mat-raised" style="position:absolute;left:594px;top:186px;width:214px;border-radius:16px;padding:12px 14px;border-left:2.5px solid var(--warn);z-index:2;">
            <div style="display:flex;align-items:center;gap:10px;">
              ${A.intelligenceCore(34,'agent','awaiting_approval',true)}
              <div><div style="font-size:13px;font-weight:500">Atlas · Follow-up</div><div style="font-size:10.5px;color:var(--warn)">Awaiting approval</div></div>
            </div>
            <div style="font-size:10.5px;color:var(--ink-muted);margin-top:8px">Paused campaign draft ready</div>
          </div>

          <div data-node="nova" class="mat-raised" style="position:absolute;left:594px;top:326px;width:214px;border-radius:16px;padding:12px 14px;border-left:2.5px solid var(--line-strong);opacity:0.88;z-index:2;">
            <div style="display:flex;align-items:center;gap:10px;">
              ${A.intelligenceCore(34,'agent','interrupted',false)}
              <div><div style="font-size:13px;font-weight:500">Nova · Billing</div><div style="font-size:10.5px;color:var(--ink-muted)">Paused by owner</div></div>
            </div>
            <div style="font-size:10.5px;color:var(--ink-muted);margin-top:8px">Awaiting Creem webhook replay</div>
          </div>

          <!-- Human Gate Terminal -->
          <div data-node="gate" style="position:absolute;right:24px;top:188px;width:68px;height:74px;border-radius:16px;border:1px solid rgba(242,192,103,0.52);background:var(--warn-soft);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;font:600 10px/1.1 var(--font-mono);color:var(--warn);text-align:center;z-index:2;">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>
            <span>GATE</span>
          </div>

          <div style="position:absolute;left:24px;bottom:14px;display:flex;gap:14px;font-size:10.5px;color:var(--ink-muted);z-index:2;">
            <span style="display:flex;align-items:center;gap:5px"><span style="width:14px;height:2px;background:var(--ok)"></span>Active flow</span>
            <span style="display:flex;align-items:center;gap:5px"><span style="width:14px;height:2px;background:var(--warn)"></span>Human approval gate</span>
            <span>Keyboard & Directory table accessible</span>
          </div>
        </div>

        <div class="mat-content" style="border-radius:16px;padding:12px 16px;display:flex;align-items:center;gap:22px;font-size:12px;">
          <span class="eyebrow">Live runs</span>
          <span class="tnum" style="color:var(--ink-secondary)"><strong style="color:var(--ink-primary)">10:14</strong> Atlas paused for approval</span>
          <span class="tnum" style="color:var(--ink-secondary)"><strong style="color:var(--ink-primary)">10:02</strong> Clara confirmed Lukas Weber</span>
          <span class="tnum" style="color:var(--ink-secondary)"><strong style="color:var(--ink-primary)">09:51</strong> Router escalated Maya Patel</span>
        </div>
      </main>

      <aside class="mat-frost" style="border-radius:22px;padding:18px;display:flex;flex-direction:column;gap:14px;">
        <div style="display:flex;align-items:center;gap:12px;">
          ${A.intelligenceCore(42,'agent','awaiting_approval',true)}
          <div><div class="sec-title">Atlas · Follow-up</div><span class="badge badge-warn" style="margin-top:3px">Human gate</span></div>
        </div>
        <div class="hairline-h"></div>
        <div>
          <span class="eyebrow">Pending action</span>
          <p style="font-size:12.5px;line-height:1.5;color:var(--ink-primary);margin-top:6px">Pause Instagram night ad campaign during Friday clinic closure to avoid unanswered leads.</p>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
          <div class="mat-content" style="border-radius:12px;padding:10px;"><div class="label-sm">Risk</div><div style="font-size:13px;font-weight:500;color:var(--warn);margin-top:2px">Medium</div></div>
          <div class="mat-content" style="border-radius:12px;padding:10px;"><div class="label-sm">Latency</div><div class="kpi-val" style="font-size:14px;margin-top:2px">1.2s</div></div>
        </div>
        <div class="mat-content" style="border-radius:12px;padding:11px;font-size:11.5px;color:var(--ink-secondary);line-height:1.5">
          <div class="eyebrow" style="margin-bottom:4px">Permissions</div>
          Read inbox threads · Draft campaigns · Pause ads <span style="color:var(--warn)">(requires owner)</span>
        </div>
        <div style="display:flex;gap:8px;margin-top:auto;">
          <button class="btn btn-primary" style="flex:1">Approve</button>
          <button class="btn btn-quiet" style="flex:1">Reject</button>
        </div>
      </aside>
    </div>
    ${crystalDock('workforce', false, 'Workforce', 'collaborating')}
  </div>`;

  window.StarXViews['flagship-e2'] = () => `<div class="stage">
    ${topbar({ title: 'AI Workforce · Directory Alt' })}
    <div class="board-pad">
      <div class="board-title-bar">
        <div><span class="eyebrow">Flagship E2 · Accessible Directory Table (Required Fallback)</span><h1 class="page-title" style="margin-top:3px">Agent Directory</h1></div>
        <div class="seg"><button>Map</button><button class="active">Directory</button><button>Timeline</button></div>
      </div>
      <div class="mat-content" style="border-radius:20px;overflow:hidden;">
        <table style="width:100%;border-collapse:collapse;font-size:13px;">
          <thead><tr style="border-bottom:0.75px solid var(--line-strong);color:var(--ink-muted);font-size:11px;text-transform:uppercase;letter-spacing:.06em;text-align:left;">
            <th style="padding:14px 18px">Agent</th><th>Role</th><th>Channels</th><th>State</th><th>Tasks Today</th><th>Autonomy</th><th style="padding-right:18px;text-align:right">Action</th>
          </tr></thead>
          <tbody>
            ${[['Clara','Receptionist','WhatsApp, Web','Active','ok','14','L3 · Supervised'],['Atlas','Follow-up','Instagram, Email','Waiting approval','warn','6','L2 · Gated'],['Nova','Billing Assistant','Orders, Creem','Paused','neutral','0','L1 · Draft only'],['Iris','Knowledge Triage','Docs, Inbox','Active','ok','22','L3 · Supervised']].map(([n,r,c,st,t,k,l])=>`
              <tr style="border-bottom:0.75px solid var(--line-hairline);">
                <td style="padding:15px 18px;display:flex;align-items:center;gap:10px;font-weight:500">${A.intelligenceCore(26,'agent',st==='Active'?'executing':st==='Paused'?'interrupted':'awaiting_approval',false)}${n}</td>
                <td style="color:var(--ink-secondary)">${r}</td><td style="color:var(--ink-muted)">${c}</td>
                <td><span class="badge badge-${t}"><span class="badge-dot"></span>${st}</span></td>
                <td class="tnum">${k}</td><td class="mono" style="font-size:11.5px;color:var(--ink-secondary)">${l}</td>
                <td style="padding-right:18px;text-align:right"><button class="btn btn-quiet btn-sm">Inspect</button></td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>
    </div>
    ${crystalDock('workforce', false)}
  </div>`;

  window.StarXViews['flagship-e3'] = () => `<div class="stage">
    ${topbar({ title: 'AI Workforce · Timeline Alt' })}
    <div class="board-pad">
      <div class="board-title-bar">
        <div><span class="eyebrow">Flagship E3 · Shift Timeline Operations Board</span><h1 class="page-title" style="margin-top:3px">Execution Schedule</h1></div>
        <div class="seg"><button>Map</button><button>Directory</button><button class="active">Timeline</button></div>
      </div>
      <div class="mat-content" style="border-radius:20px;padding:20px;display:flex;flex-direction:column;gap:16px;">
        <div style="display:grid;grid-template-columns:160px repeat(6,1fr);font-size:10.5px;color:var(--ink-muted);padding-bottom:8px;border-bottom:0.75px solid var(--line-hairline)" class="mono">
          <span>Agent</span><span>08:00</span><span>10:00</span><span>12:00</span><span>14:00</span><span>16:00</span><span>18:00</span>
        </div>
        ${[['Clara', '8%', '46%', 'ok', '14 patient bookings'],['Atlas', '22%', '28%', 'warn', 'Held at campaign gate'],['Iris', '4%', '66%', 'info', '22 KB grounded checks'],['Nova', '62%', '16%', 'neutral', 'Paused · awaiting replay']].map(([n,left,w,c,d])=>`
          <div style="display:grid;grid-template-columns:160px 1fr;align-items:center;gap:12px;">
            <div style="font-size:13px;font-weight:500">${n}</div>
            <div style="height:36px;border-radius:10px;background:var(--surface-subtle);position:relative;overflow:hidden;">
              <div style="position:absolute;left:${left};width:${w};top:4px;bottom:4px;border-radius:8px;background:var(--${c==='neutral'?'surface-hover':c+'-soft'});border:0.75px solid var(--${c==='neutral'?'line-strong':c});display:flex;align-items:center;padding:0 12px;font-size:11px;color:var(--ink-primary)">${d}</div>
            </div>
          </div>`).join('')}
      </div>
    </div>
    ${crystalDock('workforce', false)}
  </div>`;

  // ===================================================================
  // FLAGSHIP F — NAVIGATION & SHELL (1:1 17-icon match w/ SXIE!)
  // ===================================================================
  window.StarXViews['flagship-f1'] = () => `<div class="stage">
    ${topbar({ showWin: true, title: 'Navigation System · Winner F1' })}
    <div class="board-pad" style="position:relative;justify-content:center;align-items:center;">
      <div class="mat-frost" style="width:760px;border-radius:28px;padding:24px;display:flex;flex-direction:column;gap:18px;">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <div><span class="eyebrow">Categorized Launcher · StarX Frost</span><div class="sec-title" style="font-size:19px;margin-top:2px">All 17 Modules & Tools</div></div>
          <div class="search-pill" style="min-width:220px"><span>Jump to module…</span><kbd>Esc</kbd></div>
        </div>
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:18px;">
          ${[['Core Operations',[['home','Home'],['inbox','Inbox'],['crm','CRM'],['calendar','Calendar'],['orders','Orders'],['tasks','Tasks']]],
             ['Intelligence & Agents',[['workforce','Workforce'],['autopilot','Autopilot'],['sxie','SXIE'],['knowledge','Knowledge'],['intelligence','Intelligence']]],
             ['Platform & Controls',[['automation','Automations'],['connect','Connect'],['analytics','Analytics'],['alerts','Alerts'],['settings','Settings'],['design_lab','Design Lab']]]].map(([cat,items])=>`
            <div style="display:flex;flex-direction:column;gap:8px;">
              <span class="eyebrow">${cat}</span>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
                ${items.map(([id,lbl])=>`<div class="mat-content" style="border-radius:14px;padding:10px;display:flex;flex-direction:column;align-items:center;gap:6px;font-size:11.5px;color:var(--ink-secondary);">${A.moduleIcon(id,26)}<span>${lbl}</span></div>`).join('')}
              </div>
            </div>`).join('')}
        </div>
      </div>
    </div>
    ${crystalDock('apps', false, 'All Modules · Shift+A', 'idle')}
  </div>`;

  window.StarXViews['flagship-f2'] = () => `<div class="stage" style="display:grid;grid-template-columns:82px 1fr;">
    <nav class="mat-crystal" style="margin:14px 0 14px 14px;border-radius:26px;padding:18px 0;display:flex;flex-direction:column;align-items:center;justify-content:space-between;">
      ${A.brandMark(22)}
      <div style="display:flex;flex-direction:column;gap:14px;">
        ${['home','inbox','crm','calendar','workforce','analytics'].map((id,i)=>`<div style="padding:8px;border-radius:12px;background:${i===0?'var(--surface-hover)':'transparent'}">${A.moduleIcon(id,24,{active:i===0})}</div>`).join('')}
      </div>
      <div style="display:flex;flex-direction:column;gap:12px;align-items:center;">${A.intelligenceCore(36,'prism','idle',true)}${A.moduleIcon('settings',22)}</div>
    </nav>
    <div style="display:flex;flex-direction:column;">${topbar({ title: 'Alt F2 · Adaptive Vertical Edge Dock' })}<div class="board-pad" style="justify-content:center;align-items:center;text-align:center;">
      <div class="mat-content" style="border-radius:24px;padding:34px 48px;max-width:560px;"><span class="eyebrow">Best for 16:9 Short / Ultrawide</span><h2 class="page-title" style="margin:8px 0 10px">Vertical Edge Dock</h2><p style="font-size:13.5px;color:var(--ink-secondary);line-height:1.55">Preserves vertical canvas height on 1280×720 laptops and 21:9 ultrawide monitors. Available as a user shell layout preference alongside F1 Split Horizon Dock.</p></div>
    </div></div>
  </div>`;

  window.StarXViews['flagship-f3'] = () => `<div class="stage">
    ${topbar({ title: 'Alt F3 · Minimal Pill + Spotlight' })}
    <div class="board-pad" style="align-items:center;justify-content:center;">
      <div class="mat-frost" style="width:620px;border-radius:26px;padding:18px;display:flex;flex-direction:column;gap:12px;">
        <div style="display:flex;align-items:center;gap:12px;padding:4px 8px;">
          ${A.intelligenceCore(28,'symbol','listening',true)}
          <span style="font-size:16px;color:var(--ink-primary);flex:1">Pause Instagram night campaign…</span>
          <span class="badge badge-neutral mono">Ctrl+K</span>
        </div>
        <div class="hairline-h"></div>
        ${[['Action','Approve Atlas campaign pause','Workforce','ok'],['Jump','Open Maya Patel thread (WhatsApp)','Inbox','info'],['View','Switch theme to StarX Porcelain (Light)','Appearance','neutral'],['Check','Inspect Creem order SX-4093 (€1,250)','Orders','warn']].map(([k,t,m,c])=>`
          <div style="display:flex;align-items:center;justify-content:space-between;padding:10px 12px;border-radius:12px;background:var(--surface-subtle);">
            <div style="display:flex;align-items:center;gap:10px;"><span class="badge badge-${c}">${k}</span><span style="font-size:13px">${t}</span></div>
            <span style="font-size:11px;color:var(--ink-muted)">${m}</span>
          </div>`).join('')}
      </div>
      <div class="mat-crystal" style="position:absolute;bottom:22px;padding:9px 20px;border-radius:999px;display:flex;align-items:center;gap:14px;font-size:12.5px;">
        ${A.intelligenceCore(26,'prism','idle',false)}<span>Home</span><span style="color:var(--ink-muted)">Ctrl+K to navigate</span>
      </div>
    </div>
  </div>`;

  // ===================================================================
  // FLAGSHIP G — 6 SIGNATURE MATERIALS (Token-Exact Dark & Light!)
  // ===================================================================
  function materialsBoard(isLight = false) {
    const plate = isLight ? '../concept-artwork/starx-porcelain-light-study.jpg' : '../concept-artwork/starx-crystal-dark-study.jpg';
    const bars = [1,2,3,4,5,6,7,8,9,10].map(i=>`<div style="flex:1;background:${isLight?(i%2===0?'#DCE1E9':'#CBD5E1'):(i%2===0?'rgba(74,222,165,0.55)':'rgba(124,196,250,0.50)')};opacity:${isLight?(0.45+i*0.04):(0.20+i*0.06)};border-radius:5px"></div>`).join('');
    const swatches = isLight
      ? [['Crystal','rgba(255,255,255,0.72)','Top rim 96%'],['Frost','rgba(255,255,255,0.78)','Blur 28px'],['Porcelain','#FFFFFF','Light surface'],['Canvas','#F2F3F6','Neutral studio'],['Intelligence','#067659','Light prism core'],['Void (Dark)','#000000','OLED pairing']]
      : [['Crystal','linear-gradient(155deg,rgba(255,255,255,0.14),rgba(16,19,25,0.65))','Top rim 34%'],['Frost','#10131A','Blur 28px'],['Obsidian','#101217','Dark surface'],['Porcelain','#FFFFFF','Light pairing'],['Intelligence','#4ADEA5','Dark prism core'],['Void','#000000','True OLED']];
    return `<div class="stage"><div class="board-pad" style="padding:24px 34px;gap:16px;">
      <div class="board-title-bar">
        <div><span class="eyebrow">Flagship G · Six Signature Materials (${isLight?'Porcelain Light':'Obsidian Dark'})</span><h1 class="page-title" style="margin-top:3px">Crystal · Frost · Obsidian · Porcelain · Intelligence · Void</h1></div>
        <span class="badge badge-neutral">CSS backdrop-filter approximation</span>
      </div>

      <div style="position:relative;border-radius:22px;padding:24px;overflow:hidden;border:0.75px solid var(--line-hairline);display:flex;flex-direction:column;gap:12px;">
        <div style="position:absolute;inset:0;display:flex;gap:8px;padding:8px;">${bars}</div>
        <div style="position:relative;display:grid;grid-template-columns:repeat(4,1fr);gap:16px;">
          <div class="mat-content" style="border-radius:18px;padding:18px;"><div class="eyebrow">Opaque Reference</div><div class="sec-title" style="margin-top:6px">${isLight?'StarX Porcelain':'StarX Obsidian'}</div><p style="font-size:12px;color:var(--ink-secondary);margin-top:6px">Content plane. Maximum contrast & zero shimmer for CRM, Inbox, Tables.</p></div>
          <div class="mat-frost" style="border-radius:18px;padding:18px;"><div class="eyebrow">Material 2</div><div class="sec-title" style="margin-top:6px">StarX Frost</div><p style="font-size:12px;color:var(--ink-secondary);margin-top:6px">Soft translucent blur (28px). Menus, Launcher, Command Palette, Sheets.</p></div>
          <div class="mat-crystal" style="border-radius:18px;padding:18px;"><div class="eyebrow">Material 1</div><div class="sec-title" style="margin-top:6px">StarX Crystal</div><p style="font-size:12px;color:var(--ink-secondary);margin-top:6px">Dock lens + Fresnel rim. Native SDF refraction shader planned post-gate.</p></div>
          <div class="${isLight?'mat-content':'mat-crystal'}" style="border-radius:18px;padding:14px;display:flex;align-items:center;gap:12px;">${A.intelligenceCore(54,'prism','processing',true)}<div><div class="eyebrow">Material 5</div><div class="sec-title">Intelligence</div><div style="font-size:11px;color:var(--ink-secondary)">Zero golden planet</div></div></div>
        </div>
      </div>

      <div style="display:grid;grid-template-columns:1.15fr 1.15fr 0.7fr;gap:16px;flex:1;">
        <div class="mat-content" style="border-radius:20px;overflow:hidden;position:relative;min-height:240px;">
          <img src="${plate}" alt="Concept artwork macro study" style="width:100%;height:100%;object-fit:cover;display:block"/>
          <div style="position:absolute;left:12px;bottom:12px;" class="badge mat-frost">Concept artwork · ${isLight?'Porcelain mineral study':'Obsidian crystal study'}</div>
        </div>
        <div class="mat-content" style="border-radius:20px;padding:18px;display:flex;flex-direction:column;gap:10px;">
          <span class="eyebrow">Material Palette Matrix (${isLight?'Light':'Dark'} Token Exact)</span>
          <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;flex:1;">
            ${swatches.map(([n,h,s])=>`
              <div style="border-radius:12px;border:0.75px solid var(--line-hairline);padding:10px;display:flex;flex-direction:column;justify-content:space-between;background:var(--surface-raised);">
                <div style="flex:1;min-height:76px;border-radius:10px;background:${h};border:0.75px solid rgba(148,163,184,0.28);margin-bottom:8px;"></div>
                <div><div style="font-size:12px;font-weight:500">${n}</div><div class="mono" style="font-size:10px;color:var(--ink-muted)">${s}</div></div>
              </div>`).join('')}
          </div>
        </div>
        <div style="border-radius:20px;background:#000000;border:0.75px solid rgba(255,255,255,0.18);padding:18px;color:#F2F4F8;display:flex;flex-direction:column;justify-content:space-between;">
          <span class="eyebrow" style="color:#94A3B8">Material 6 · Void OLED</span>
          <div class="kpi-val" style="font-size:32px">#000000</div>
          <p style="font-size:12px;color:#A6B0BF;line-height:1.45">True pixel-off surface for OLED phones, high-contrast modes, and 10-ft TV mission control.</p>
        </div>
      </div>
    </div></div>`;
  }
  window.StarXViews['flagship-g-materials'] = () => materialsBoard(false);
  window.StarXViews['flagship-g-materials-light'] = () => materialsBoard(true);

  window.StarXViews['flagship-g-components'] = () => `<div class="stage"><div class="board-pad" style="padding:24px 34px;gap:16px;">
    <div class="board-title-bar"><div><span class="eyebrow">Flagship G · Core Component Library</span><h1 class="page-title" style="margin-top:3px">Controls, Forms, Feedback & Surfaces</h1></div><span class="badge badge-ok">Min 48dp touch · WCAG 2.2 AA</span></div>
    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:16px;flex:1;">
      <div class="mat-content" style="border-radius:20px;padding:18px;display:flex;flex-direction:column;gap:14px;">
        <span class="eyebrow">Buttons & Status Badges</span>
        <div style="display:flex;flex-wrap:wrap;gap:8px;">
          <button class="btn btn-primary">Primary</button><button class="btn btn-quiet">Quiet</button><button class="btn btn-warn">Review</button><button class="btn btn-ghost">Ghost</button><button class="btn btn-disabled">Disabled</button>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:6px;">
          <span class="badge badge-ok"><span class="badge-dot"></span>Synced</span>
          <span class="badge badge-warn"><span class="badge-dot"></span>Approval</span>
          <span class="badge badge-info"><span class="badge-dot"></span>Queued</span>
          <span class="badge badge-err"><span class="badge-dot"></span>Failed</span>
          <span class="badge badge-neutral">Not enabled</span>
        </div>
        <div class="hairline-h"></div>
        <span class="eyebrow">Segmented Control & Toggles</span>
        <div style="display:flex;align-items:center;justify-content:space-between;"><div class="seg"><button class="active">7d</button><button>30d</button><button>90d</button></div><div style="display:flex;gap:10px;"><span class="toggle on"></span><span class="toggle"></span></div></div>
      </div>

      <div class="mat-content" style="border-radius:20px;padding:18px;display:flex;flex-direction:column;gap:13px;">
        <span class="eyebrow">Inputs & Optical Sliders</span>
        <div class="search-pill" style="width:100%;height:38px;border-radius:12px;"><span>Search conversations, contacts…</span><kbd>Ctrl+K</kbd></div>
        <input readonly value="maya.patel@example.com" style="height:38px;border-radius:12px;padding:0 12px;background:var(--surface-raised);border:0.75px solid var(--accent-line);color:var(--ink-primary);font-family:var(--font-ui);font-size:12.5px"/>
        ${[['Apparent thickness','57%',57],['Refraction','70%',70],['Reflection','35%',35]].map(([l,v,p])=>`
          <div><div style="display:flex;justify-content:space-between;font-size:11.5px;margin-bottom:5px"><span style="color:var(--ink-secondary)">${l}</span><span class="mono tnum">${v}</span></div>
          <div style="height:6px;border-radius:999px;background:var(--surface-hover);position:relative;"><div style="width:${p}%;height:100%;border-radius:999px;background:var(--accent);"></div><div style="position:absolute;left:${p}%;top:-5px;width:16px;height:16px;border-radius:999px;background:#FFF;border:2px solid var(--accent);transform:translateX(-50%)"></div></div></div>`).join('')}
      </div>

      <div class="mat-content" style="border-radius:20px;padding:18px;display:flex;flex-direction:column;gap:12px;">
        <span class="eyebrow">Frost Dialog & Toast</span>
        <div class="mat-frost" style="border-radius:18px;padding:14px;display:flex;flex-direction:column;gap:9px;">
          <div style="font-size:13.5px;font-weight:500">Pause Instagram night ads?</div>
          <div style="font-size:12px;color:var(--ink-secondary)">Campaign pauses until Monday 08:00 CET.</div>
          <div style="display:flex;gap:8px;justify-content:flex-end;"><button class="btn btn-ghost btn-sm">Keep running</button><button class="btn btn-primary btn-sm">Pause campaign</button></div>
        </div>
        <div class="mat-crystal" style="border-radius:14px;padding:10px 14px;display:flex;align-items:center;gap:10px;font-size:12px;"><span class="badge-dot" style="color:var(--ok)"></span><span>Draft saved offline · queued for sync</span></div>
        <div style="display:inline-flex;align-self:flex-start;padding:5px 11px;border-radius:999px;font-size:11px;" class="mat-frost">Tooltip · Home (Ctrl+1)</div>
      </div>
    </div>

    <div style="display:grid;grid-template-columns:1.5fr 1fr;gap:16px;">
      <div class="mat-content" style="border-radius:18px;padding:14px 18px;display:flex;flex-direction:column;gap:8px;">
        <span class="eyebrow">Ledger Data Row Anatomy</span>
        <div style="display:grid;grid-template-columns:1.3fr 1fr 0.8fr 0.7fr;font-size:12.5px;padding:8px 0;border-bottom:0.75px solid var(--line-hairline);align-items:center;"><strong>SX-4093 · Maya Patel</strong><span class="label-sm">Creem Checkout</span><span class="tnum mono" style="text-align:right">€1,250.00</span><span class="badge badge-warn" style="justify-self:end"><span class="badge-dot"></span>Unpaid</span></div>
        <div style="display:grid;grid-template-columns:1.3fr 1fr 0.8fr 0.7fr;font-size:12.5px;padding:4px 0;align-items:center;"><strong>SX-4092 · Lukas Weber</strong><span class="label-sm">Creem Invoice</span><span class="tnum mono" style="text-align:right">€380.00</span><span class="badge badge-ok" style="justify-self:end"><span class="badge-dot"></span>Paid</span></div>
      </div>
      <div class="mat-content" style="border-radius:18px;padding:14px 18px;display:flex;flex-direction:column;gap:12px;justify-content:center;">
        <span class="eyebrow">Floating Window Controls & Skeleton</span>
        <div class="mat-crystal" style="border-radius:999px;padding:6px 14px;display:inline-flex;align-items:center;gap:10px;align-self:flex-start;font-size:11.5px;"><span>Apex Dental Studio</span><span class="mono" style="font-size:10px;color:var(--ink-muted)">Alt+Shift+T</span>${minSvg()}${maxSvg()}${closeSvg()}</div>
        <div style="height:10px;border-radius:999px;background:var(--surface-hover);width:84%"></div>
        <div style="height:10px;border-radius:999px;background:var(--surface-hover);width:58%"></div>
      </div>
    </div>
  </div></div>`;

  // ===================================================================
  // 17 SCULPTED ICONS × 7 VARIANTS MASTER SHEET
  // ===================================================================
  window.StarXViews['icons-sheet'] = () => {
    const ids = Object.keys(A.ICON_DEFS);
    const prettyName = id => ({ crm:'CRM', sxie:'SXIE', design_lab:'Design Lab' }[id] || id.replace('_',' ').replace(/\b\w/g, c => c.toUpperCase()));
    const cols = [['color-dark','Dark Color','#0E1015','#F2F4F8'],['color-light','Light Color','#FFFFFF','#11151C'],['mono','Monochrome','#151820','#CBD5E1'],['tint-sky','Tinted Sky','#0E1520','#7CC4FA'],['tint-violet','Tinted Violet','#171324','#C4B5FD'],['hc','High Contrast','#000000','#FFFFFF'],['active','Active / Selected','#101A16','#4ADEA5']];
    return `<div class="stage"><div class="board-pad" style="padding:20px 30px;gap:10px;">
      <div class="board-title-bar">
        <div><span class="eyebrow">Iconography V2 · 17 Unique Freeform Silhouettes</span><h1 class="page-title" style="font-size:24px;margin-top:2px">17 Sculpted Module Icons × 7 Variants</h1></div>
        <span class="badge badge-ok">Zero identical gradient squircles</span>
      </div>
      <div class="mat-content" style="border-radius:18px;overflow:hidden;flex:1;">
        <div style="display:grid;grid-template-columns:138px repeat(7,1fr);border-bottom:0.75px solid var(--line-strong);font-size:10.5px;color:var(--ink-muted);text-align:center;padding:8px 0;">
          <div style="text-align:left;padding-left:14px">Module</div>${cols.map(([,l])=>`<div>${l}</div>`).join('')}
        </div>
        <div style="display:grid;grid-template-columns:138px repeat(7,1fr);align-items:center;">
          ${ids.map(id=>`
            <div style="padding:5px 14px;font-size:11.5px;font-weight:500;border-bottom:0.75px solid var(--line-hairline);height:39px;display:flex;align-items:center;">${prettyName(id)}</div>
            ${cols.map(([v,,bg,fg])=>`<div style="height:39px;display:flex;align-items:center;justify-content:center;background:${bg};color:${fg};border-bottom:0.75px solid rgba(148,163,184,0.14)">
              ${A.moduleIcon(id, 22, { variant: v==='color-light'?'color-light':v==='mono'?'mono':v==='hc'?'hc':'color-dark', tint: v==='tint-sky'?'#7CC4FA':v==='tint-violet'?'#C4B5FD':null, active: v==='active' })}
            </div>`).join('')}
          `).join('')}
        </div>
      </div>
    </div></div>`;
  };

  // ===================================================================
  // TYPOGRAPHY & GLYPH SAFETY (EXERCISES ALL 10 STATIC WEIGHTS!)
  // ===================================================================
  window.StarXViews['typography-sheet'] = () => `<div class="stage"><div class="board-pad" style="padding:24px 36px;gap:14px;">
    <div class="board-title-bar">
      <div><span class="eyebrow">Typography V2 · Calm Optical Hierarchy</span><h1 class="page-title" style="margin-top:3px">Space Grotesk · Geist Sans · Geist Mono</h1></div>
      <span class="badge badge-warn">Subset note: arrows/icons use vector SVG</span>
    </div>
    <div class="mat-content" style="border-radius:22px;padding:22px 24px;display:flex;flex-direction:column;gap:11px;">
      ${[['Hero Display','40px / 500 · -0.028em','Your business, quietly in sync.','font-family:var(--font-display);font-size:36px;font-weight:500;letter-spacing:-0.028em'],
         ['KPI Monument','42px / 500 · tnum','€48,920.00   +12.4%','font-family:var(--font-display);font-size:36px;font-weight:500;letter-spacing:-0.028em;font-variant-numeric:tabular-nums'],
         ['Page Title','28px / 500 · -0.022em','Apex Dental Studio — Overview','font-family:var(--font-display);font-size:26px;font-weight:500;letter-spacing:-0.022em'],
         ['Section Title','15px / 500 · -0.012em','Requires your decision before 5 PM','font-family:var(--font-display);font-size:15px;font-weight:500;letter-spacing:-0.012em'],
         ['Body UI','13.5px / 400 · 1.50 lh','Maya Patel asked to reschedule Thursday’s implant consultation to 4:00 PM CET.','font-size:13.5px;line-height:1.5;font-weight:400;color:var(--ink-secondary)'],
         ['UI Control','12px / 500','Approve · Inspect · Open thread · Table','font-size:12px;font-weight:500;color:var(--ink-primary)'],
         ['Label / Micro','11.5px / 500','Open leads · 24.8% conversion','font-size:11.5px;font-weight:500;color:var(--ink-muted)'],
         ['Eyebrow','10px / 500 · +0.08em','OPERATIONAL PULSE · LIVE','font-size:10px;font-weight:500;letter-spacing:0.08em;text-transform:uppercase;color:var(--accent-text)'],
         ['Mono Technical','11.5px / 400–500','SX-4093 · Europe/Berlin · Code: K7M4-P9Q2','font-family:var(--font-mono);font-size:11.5px;font-weight:400']].map(([role,spec,sample,st])=>`
        <div style="display:grid;grid-template-columns:150px 175px 1fr;align-items:baseline;gap:18px;padding-bottom:9px;border-bottom:0.75px solid var(--line-hairline);">
          <span style="font-size:12px;font-weight:600">${role}</span>
          <span class="mono" style="font-size:10.5px;font-weight:500;color:var(--ink-muted)">${spec}</span>
          <span style="${st}">${sample}</span>
        </div>`).join('')}
    </div>
    <!-- Hidden-free proof strip exercising remaining static OFL weights (SG 400/600/700, Geist 700) -->
    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:14px;">
      <div class="mat-raised" style="border-radius:16px;padding:14px;"><div class="eyebrow">All 10 Static Weights</div><div style="font-size:12px;margin-top:6px;display:flex;flex-wrap:wrap;gap:8px;color:var(--ink-secondary)">
        <span style="font-family:var(--font-display);font-weight:400">SG400</span><span style="font-family:var(--font-display);font-weight:500">SG500</span><span style="font-family:var(--font-display);font-weight:600">SG600</span><span style="font-family:var(--font-display);font-weight:700">SG700</span>
        <span style="font-weight:400">GS400</span><span style="font-weight:500">GS500</span><span style="font-weight:600">GS600</span><span style="font-weight:700">GS700</span>
        <span class="mono" style="font-weight:400">GM400</span><span class="mono" style="font-weight:500">GM500</span>
      </div></div>
      <div class="mat-raised" style="border-radius:16px;padding:14px;"><div class="eyebrow">Bundled SIL OFL 1.1 TTFs</div><p style="font-size:12px;color:var(--ink-secondary);margin-top:6px;line-height:1.45">10 static weights (280 KB total) loaded offline from the Phase 7 repo — zero network font requests.</p></div>
      <div class="mat-raised" style="border-radius:16px;padding:14px;"><div class="eyebrow">Multilingual & Fallback</div><p style="font-size:12px;color:var(--ink-secondary);margin-top:6px;line-height:1.45">Devanagari/CJK/Arabic fall back to system UI; arrows and window glyphs render as vector SVG.</p></div>
    </div>
  </div></div>`;

  // Dynamic Type 2.0x Accessibility Proof Sheet
  window.StarXViews['dynamic-type-2x'] = () => `<div class="stage"><div class="board-pad" style="padding:26px 36px;gap:18px;">
    <div class="board-title-bar"><div><span class="eyebrow">Accessibility Proof · Dynamic Font Scale 2.0x</span><h1 class="page-title" style="margin-top:3px">Wrapping Card Layout at 200% Text Scale</h1></div><span class="badge badge-ok">Zero clipped decisions</span></div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:22px;flex:1;align-items:start;">
      <div class="mat-content" style="border-radius:20px;padding:24px;border-left:3px solid var(--accent);display:flex;flex-direction:column;gap:16px;">
        <div style="font-size:26px;font-weight:500;line-height:1.25">Pause Instagram night campaign during clinic closure</div>
        <div style="font-size:20px;color:var(--ink-muted);line-height:1.35">Medium risk · 15m ago · WhatsApp & Ads</div>
        <div style="display:flex;flex-wrap:wrap;gap:12px;">
          <button class="btn btn-primary" style="font-size:20px;padding:14px 24px">Approve</button>
          <button class="btn btn-quiet" style="font-size:20px;padding:14px 24px">Inspect</button>
        </div>
      </div>
      <div class="mat-content" style="border-radius:20px;padding:24px;border-left:3px solid var(--warn);display:flex;flex-direction:column;gap:16px;">
        <div style="font-size:26px;font-weight:500;line-height:1.25">Export patient CRM segment to archive</div>
        <div style="font-size:20px;color:var(--ink-muted);line-height:1.35">High risk · 142 contacts · 42m ago</div>
        <div style="display:flex;flex-wrap:wrap;gap:12px;">
          <button class="btn btn-warn" style="font-size:20px;padding:14px 24px">Review</button>
          <button class="btn btn-quiet" style="font-size:20px;padding:14px 24px">Reject</button>
        </div>
      </div>
    </div>
    <p style="font-size:13px;color:var(--ink-muted)">Interactive CSS prototype proof showing flexible wrapping cards & intrinsic heights with zero ellipsis truncation at 200% font size. Native TalkBack/VoiceOver/Narrator runtime checks remain scheduled post-approval.</p>
  </div></div>`;

  // ===================================================================
  // 8 THEME MODES + 5 ACCENT SWATCHES (Deepened Ocean + Clean System Auto)
  // ===================================================================
  window.StarXViews['themes-sheet'] = () => {
    const modes = [
      ['1. Obsidian (Dark Default)','#090A0D','#101217','#F2F4F8','#4ADEA5','Neutral carbon'],
      ['2. Porcelain (Light Default)','#F2F3F6','#FFFFFF','#11151C','#067659','Zero blue-green wash'],
      ['3. Void (True OLED)','#000000','#090A0D','#F2F4F8','#4ADEA5','Pixel-off savings'],
      ['4. High Contrast Dark','#000000','#070707','#FFFFFF','#72FFD3','WCAG AAA >=11:1'],
      ['5. High Contrast Light','#FFFFFF','#FFFFFF','#000000','#00553A','Solid 1px borders'],
      ['6. System Auto','auto','#151820','#F2F4F8','#4ADEA5','Follows OS schedule'],
      ['7. Reduced Transparency Dark','#090A0D','#151820','#F2F4F8','#4ADEA5','Solid fallback glass'],
      ['8. Reduced Transparency Light','#F2F3F6','#FFFFFF','#11151C','#067659','Solid crisp paper']
    ];
    const accents = [['Emerald (Brand)','#4ADEA5','#067659'],['Ocean (Cyan)','#22D3EE','#0E7490'],['Sky','#38BDF8','#0369A1'],['Violet','#A78BFA','#6D28D9'],['Titanium','#CBD5E1','#334155']];
    return `<div class="stage"><div class="board-pad" style="padding:26px 36px;gap:18px;">
      <div class="board-title-bar">
        <div><span class="eyebrow">Color System V2 · Verified Hover Contrast</span><h1 class="page-title" style="margin-top:3px">8 Theme Modes & 5 Accent Palettes</h1></div>
        <span class="badge badge-ok">All muted inks >= 4.9:1 on hover</span>
      </div>
      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:14px;">
        ${modes.map(([name,bg,surf,ink,acc,note])=> bg==='auto'
          ? `<div style="border-radius:18px;overflow:hidden;border:1px solid rgba(148,163,184,0.28);display:grid;grid-template-columns:1fr 1fr;min-height:172px;">
              <div style="background:#090A0D;padding:14px;display:flex;flex-direction:column;justify-content:space-between;color:#F2F4F8;"><span style="font-size:11.5px;font-weight:600">6. System</span><div class="tnum display" style="font-size:18px;font-weight:500">Dark</div></div>
              <div style="background:#F2F3F6;padding:14px;display:flex;flex-direction:column;justify-content:space-between;color:#11151C;"><span style="font-size:11.5px;font-weight:600;text-align:right">Auto</span><div class="tnum display" style="font-size:18px;font-weight:500;text-align:right">Light</div></div>
            </div>`
          : `<div style="background:${bg};border-radius:18px;padding:14px;border:1px solid ${name.includes('High Contrast')?ink:'rgba(148,163,184,0.22)'};display:flex;flex-direction:column;gap:10px;min-height:172px;">
              <div style="font-size:12px;font-weight:600;color:${ink}">${name}</div>
              <div style="background:${surf};border-radius:12px;padding:11px;border:0.75px solid rgba(148,163,184,0.25);flex:1;display:flex;flex-direction:column;justify-content:space-between;">
                <div style="font-family:var(--font-display);font-size:20px;font-weight:500;color:${ink}" class="tnum">€48,920</div>
                <div style="display:flex;justify-content:space-between;align-items:center;">
                  <span style="font-size:10px;color:${ink};opacity:0.78">${note}</span>
                  <span style="padding:3px 9px;border-radius:999px;background:${acc};color:${acc==='#4ADEA5'||acc==='#72FFD3'?'#04110B':'#FFF'};font-size:10px;font-weight:600">Action</span>
                </div>
              </div>
            </div>`).join('')}
      </div>
      <div class="hairline-h"></div>
      <span class="eyebrow">5 Approved Brand & Workspace Accents (Dark / Light Verified Pairs)</span>
      <div style="display:grid;grid-template-columns:repeat(5,1fr);gap:14px;">
        ${accents.map(([n,d,l])=>`
          <div class="mat-content" style="border-radius:16px;padding:14px;display:flex;flex-direction:column;gap:10px;">
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;height:44px;">
              <div style="border-radius:10px;background:${d};display:flex;align-items:flex-end;padding:4px 6px;font:500 10px var(--font-mono);color:#04110B">${d}</div>
              <div style="border-radius:10px;background:${l};display:flex;align-items:flex-end;padding:4px 6px;font:500 10px var(--font-mono);color:#FFF">${l}</div>
            </div>
            <div style="font-size:12.5px;font-weight:500">${n}</div>
          </div>`).join('')}
      </div>
    </div></div>`;
  };

  // ===================================================================
  // MODULE BLUEPRINTS (All 11 Distinct — Light/Dark Safe, Consistent Dates!)
  // ===================================================================
  window.StarXViews['mod-inbox'] = () => `<div class="stage">${topbar({ title: 'Unified Inbox' })}
    <div style="display:grid;grid-template-columns:280px 1fr 296px;gap:16px;flex:1;padding:8px 28px 86px;max-width:1440px;width:100%;margin:0 auto;">
      <aside class="mat-content" style="border-radius:20px;padding:14px;display:flex;flex-direction:column;gap:10px;">
        <div class="seg" style="align-self:stretch;justify-content:space-between;"><button class="active" style="flex:1">All (4)</button><button style="flex:1">Unread</button><button style="flex:1">Escalated</button></div>
        ${[['Maya Patel','WhatsApp · 2m','Move Thursday consult to 4 PM?',true,true],['Lukas Weber','Instagram · 18m','Confirmed Friday 10:30 cleaning.',false,false],['Aisha Khan','Web · 41m','Do you accept Allianz insurance?',true,false],['Noah Berg','WhatsApp · 2h','Sent aligner scan photos.',false,false]].map(([n,c,m,u,sel])=>`
          <div style="padding:11px;border-radius:14px;background:${sel?'var(--surface-hover)':'transparent'};border:0.75px solid ${sel?'var(--accent-line)':'transparent'};display:flex;flex-direction:column;gap:4px;">
            <div style="display:flex;justify-content:space-between;align-items:center;"><span style="font-size:12.5px;font-weight:500;display:flex;align-items:center;gap:6px">${u?`<span style="width:6px;height:6px;border-radius:999px;background:var(--accent)"></span>`:''}${n}</span><span style="font-size:10px;color:var(--ink-muted)">${c}</span></div>
            <div style="font-size:11.5px;color:var(--ink-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${m}</div>
          </div>`).join('')}
        <div style="margin-top:auto;font-size:11px;color:var(--ink-muted);padding-top:10px;border-top:0.75px solid var(--line-hairline)">Showing 4 active threads · Synced 2s ago</div>
      </aside>
      <main class="mat-content" style="border-radius:20px;padding:18px;display:flex;flex-direction:column;gap:12px;">
        <div style="display:flex;justify-content:space-between;align-items:center;padding-bottom:12px;border-bottom:0.75px solid var(--line-hairline);">
          <div><div class="sec-title">Maya Patel</div><div style="font-size:11px;color:var(--ink-muted)">WhatsApp · Escalated by Clara · SLA 14m left</div></div>
          <div style="display:flex;gap:8px;"><span class="badge badge-warn"><span class="badge-dot"></span>Needs human</span><button class="btn btn-quiet btn-sm">Assign</button></div>
        </div>
        <div style="flex:1;display:flex;flex-direction:column;gap:12px;">
          <div class="mat-raised" style="align-self:flex-start;max-width:74%;border-radius:16px 16px 16px 4px;padding:12px 14px;font-size:13px;line-height:1.45;">Hi! Can we move Thursday’s implant consultation to 4 PM? Also wondering if you offer installment plans.</div>
          <div style="align-self:flex-end;max-width:74%;border-radius:16px 16px 4px 16px;padding:12px 14px;background:var(--accent-soft);border:0.75px solid var(--accent-line);font-size:13px;line-height:1.45;">
            <div style="font-size:10px;color:var(--accent-text);margin-bottom:4px;font-weight:500">AI Draft Preview · Not sent yet</div>
            Thursday at 4:00 PM CET is open with Dr. Alvarez. Single implants start at €1,850 with 6- or 12-month interest-free installments. Would you like me to lock in the slot?
          </div>
        </div>
        <div class="mat-raised" style="border-radius:16px;padding:10px 12px;display:flex;align-items:center;gap:10px;">
          <input readonly value="Reply to Maya or edit AI draft…" style="flex:1;background:transparent;border:none;color:var(--ink-muted);font-family:var(--font-ui);font-size:13px"/>
          <button class="btn btn-quiet btn-sm">Edit draft</button><button class="btn btn-primary btn-sm">Approve & send</button>
        </div>
      </main>
      <aside class="mat-content" style="border-radius:20px;padding:16px;display:flex;flex-direction:column;gap:14px;">
        <span class="eyebrow">Customer Context</span>
        <div><div style="font-size:14px;font-weight:500">Maya Patel</div><div style="font-size:11.5px;color:var(--ink-muted)">Lead score 92 · Berlin</div></div>
        <div class="hairline-h"></div>
        <div style="display:flex;justify-content:space-between;font-size:12px;"><span class="label-sm">Open order</span><span class="mono">SX-4093 · €1,250</span></div>
        <div style="display:flex;justify-content:space-between;font-size:12px;"><span class="label-sm">Current slot</span><span>Thu 14:30 CET</span></div>
        <div style="display:flex;justify-content:space-between;font-size:12px;"><span class="label-sm">Citations</span><span class="badge badge-ok"><span class="badge-dot"></span>2 verified</span></div>
        <div class="hairline-h"></div>
        <span class="eyebrow">Recent Activity</span>
        <div style="font-size:11.5px;color:var(--ink-secondary);line-height:1.65">10:14 Escalated to owner<br>10:12 Clara drafted reply<br>10:10 Inbound WhatsApp message</div>
      </aside>
    </div>${crystalDock('inbox')}</div>`;

  window.StarXViews['mod-crm'] = () => `<div class="stage">${topbar({ title: 'CRM · Customers & Leads' })}
    <div style="display:grid;grid-template-columns:1fr 310px;gap:18px;flex:1;padding:10px 30px 86px;max-width:1440px;width:100%;margin:0 auto;">
      <main style="display:flex;flex-direction:column;gap:14px;">
        <div style="display:flex;justify-content:space-between;align-items:flex-end;">
          <div><span class="eyebrow">Module · Dense Record Workspace</span><h1 class="page-title" style="margin-top:2px">142 Active Leads</h1></div>
          <div style="display:flex;gap:8px;"><div class="seg"><button class="active">Table</button><button>Pipeline</button></div><button class="btn btn-primary btn-sm">+ Contact</button></div>
        </div>
        <div class="mat-content" style="border-radius:20px;overflow:hidden;flex:1;display:flex;flex-direction:column;">
          <table style="width:100%;border-collapse:collapse;font-size:13px;">
            <thead><tr style="border-bottom:0.75px solid var(--line-strong);color:var(--ink-muted);font-size:11px;text-transform:uppercase;letter-spacing:.06em;text-align:left;"><th style="padding:13px 16px">Contact</th><th>Stage</th><th>Source</th><th style="text-align:right;padding-right:20px">Value</th><th>Score</th><th style="padding-right:16px">Last Touch</th></tr></thead>
            <tbody>
              ${[['Maya Patel','Proposal','WhatsApp','€1,850',92,'2m ago',true],['Lukas Weber','Booked','Instagram','€380',84,'18m ago',false],['Aisha Khan','Qualified','Web Chat','€2,400',78,'41m ago',false],['Noah Berg','Follow-up','WhatsApp','€3,200',71,'2h ago',false],['Sofia Rossi','New','Instagram','€950',64,'1d ago',false],['Liam Chen','Booked','Web Chat','€620',88,'1d ago',false]].map(([n,st,src,v,sc,t,sel])=>{
                const barCol = sc >= 85 ? 'var(--ok)' : sc >= 70 ? 'var(--info)' : 'var(--ink-muted)';
                return `<tr style="border-bottom:0.75px solid var(--line-hairline);background:${sel?'var(--surface-hover)':'transparent'}">
                  <td style="padding:14px 16px;font-weight:500">${n}</td><td><span class="badge badge-${st==='Booked'?'ok':st==='Proposal'?'warn':'info'}"><span class="badge-dot"></span>${st}</span></td>
                  <td style="color:var(--ink-secondary)">${src}</td><td class="tnum mono" style="text-align:right;padding-right:20px">${v}</td>
                  <td><div style="display:flex;align-items:center;gap:6px;"><div style="width:52px;height:5px;border-radius:999px;background:var(--surface-hover)"><div style="width:${sc}%;height:100%;border-radius:999px;background:${barCol}"></div></div><span class="tnum" style="font-size:11px">${sc}</span></div></td>
                  <td style="padding-right:16px;color:var(--ink-muted);font-size:12px">${t}</td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>
          <div style="margin-top:auto;padding:12px 16px;border-top:0.75px solid var(--line-hairline);display:flex;justify-content:space-between;font-size:11.5px;color:var(--ink-muted);"><span>Showing 1–6 of 142 leads</span><span>Filter: Active · Sort: Last touch</span></div>
        </div>
      </main>
      <aside class="mat-raised" style="border-radius:20px;padding:18px;display:flex;flex-direction:column;gap:14px;">
        <span class="eyebrow">Selected Record</span>
        <div><div style="font-size:18px;font-weight:500">Maya Patel</div><div style="font-size:12px;color:var(--ink-muted)">Implant consultation · €1,850</div></div>
        <div class="hairline-h"></div>
        <div class="label-sm">Deal Stage</div><div class="badge badge-warn" style="align-self:flex-start"><span class="badge-dot"></span>Proposal · waiting reply</div>
        <div class="label-sm">Next Best Action (Grounded)</div>
        <p style="font-size:12.5px;color:var(--ink-secondary);line-height:1.5">Approve Clara’s reschedule draft for Thursday 16:00 CET and attach Creem payment link for €1,250 open deposit.</p>
        <button class="btn btn-primary" style="margin-top:auto">Open Inbox thread</button>
      </aside>
    </div>${crystalDock('crm')}</div>`;

  window.StarXViews['mod-calendar'] = () => `<div class="stage">${topbar({ title: 'Calendar & Bookings' })}
    <div style="display:grid;grid-template-columns:1fr 290px;gap:18px;flex:1;padding:10px 30px 86px;max-width:1440px;width:100%;margin:0 auto;">
      <div class="mat-content" style="border-radius:20px;padding:18px;display:flex;flex-direction:column;gap:14px;">
        <div style="display:flex;justify-content:space-between;align-items:center;"><h1 class="page-title" style="font-size:22px">December 2026 · Week 52</h1><div class="seg"><button>Day</button><button class="active">Week</button><button>Agenda</button></div></div>
        <div style="display:grid;grid-template-columns:64px repeat(5,1fr);gap:8px;flex:1;">
          <div></div>${['Mon 21','Tue 22','Wed 23','Thu 24 (Today)','Fri 25'].map((d,i)=>`<div style="font-size:11.5px;font-weight:500;color:${i===3?'var(--accent-text)':'var(--ink-muted)'};padding-bottom:6px;border-bottom:1.5px solid ${i===3?'var(--accent)':'var(--line-hairline)'}">${d}</div>`).join('')}
          ${['10:00','12:00','14:00','16:00'].map((hr,ri)=>`<div class="mono" style="font-size:10.5px;color:var(--ink-muted);padding-top:6px">${hr}</div>
            ${[0,1,2,3,4].map(ci=>`<div style="border-radius:12px;border:0.75px solid var(--line-hairline);min-height:92px;padding:6px;background:var(--surface-subtle);">
              ${ri===0&&ci===4?`<div style="border-radius:9px;padding:8px;background:var(--ok-soft);border-left:2px solid var(--ok);font-size:11.5px"><strong>Lukas Weber</strong><div style="font-size:10px;color:var(--ink-muted)">Cleaning · 45m</div></div>`:''}
              ${ri===3&&ci===3?`<div style="border-radius:9px;padding:8px;background:var(--warn-soft);border-left:2px solid var(--warn);font-size:11.5px"><strong>Maya Patel</strong><div style="font-size:10px;color:var(--ink-muted)">Proposed hold</div></div>`:''}
              ${ri===2&&ci===0?`<div style="border-radius:9px;padding:8px;background:var(--info-soft);border-left:2px solid var(--info);font-size:11.5px"><strong>Noah Berg</strong><div style="font-size:10px;color:var(--ink-muted)">Aligner scan</div></div>`:''}
            </div>`).join('')}`).join('')}
        </div>
      </div>
      <aside class="mat-raised" style="border-radius:20px;padding:18px;display:flex;flex-direction:column;gap:12px;">
        <span class="eyebrow">Day-Chip Agenda</span>
        ${[['THU','16:00','Maya Patel','Implant Consult · Hold'],['FRI','10:30','Lukas Weber','Preventive Cleaning'],['MON','14:00','Noah Berg','Aligner Scan (Dec 28)']].map(([d,t,p,s])=>`
          <div class="mat-content" style="border-radius:14px;padding:11px;display:flex;gap:10px;align-items:center;">
            <div style="width:46px;text-align:center;border-right:0.75px solid var(--line-hairline);padding-right:8px;"><div class="mono" style="font-size:10px;color:var(--accent-text)">${d}</div><div class="tnum" style="font-size:11px;font-weight:500">${t}</div></div>
            <div><div style="font-size:12.5px;font-weight:500">${p}</div><div style="font-size:10.5px;color:var(--ink-muted)">${s}</div></div>
          </div>`).join('')}
        <button class="btn btn-primary" style="margin-top:auto">+ Book appointment</button>
      </aside>
    </div>${crystalDock('calendar')}</div>`;

  window.StarXViews['mod-automation'] = () => `<div class="stage">${topbar({ title: 'Automations · Workflow Studio' })}
    <div class="board-pad">
      <div class="board-title-bar"><div><span class="eyebrow">Module · Curved Bezier Visual Workflow DAG</span><h1 class="page-title" style="margin-top:2px">Instant WhatsApp Greeting & Reschedule</h1></div><div style="display:flex;gap:8px;"><span class="badge badge-ok"><span class="badge-dot"></span>99.4% success</span><button class="btn btn-primary btn-sm">Dry run</button></div></div>
      <div class="mat-content" style="border-radius:22px;height:470px;position:relative;overflow:hidden;background-image:radial-gradient(rgba(148,163,184,0.12) 0.9px, transparent 0.9px);background-size:24px 24px;">
        <svg data-wire-canvas data-wires="trig|guard|#4ADEA5|2||;guard|action|#4ADEA5|2||;guard|gate|#F2C067|2|5 4|;action|out|#7CC4FA|2||;gate|out|#F2C067|1.8|5 4|" style="position:absolute;inset:0;pointer-events:none;z-index:1"></svg>
        ${[['trig','TRIGGER','Inbound WhatsApp','New message received',48,186,'info'],['guard','GUARD','Business Hours Check','CET Mon–Sat 08–19',368,186,'ok'],['action','ACTION','Draft Grounded Reply','Uses Pricing KB + Calendar',708,82,'ok'],['gate','GATE','Pricing Approval','Owner review if > €500 quoted',708,290,'warn'],['out','OUTPUT','Queue Send / Notify','Zero send without gate',1068,186,'info']].map(([id,k,t,s,x,y,c])=>`
          <div data-node="${id}" class="mat-raised" style="position:absolute;left:${x}px;top:${y}px;width:222px;border-radius:16px;padding:15px;border-top:2px solid var(--${c});z-index:2;">
            <span class="eyebrow" style="color:var(--${c})">${k}</span>
            <div style="font-size:13.5px;font-weight:500;margin-top:4px">${t}</div>
            <div style="font-size:11px;color:var(--ink-muted);margin-top:4px">${s}</div>
          </div>`).join('')}
      </div>
    </div>${crystalDock('apps')}</div>`;

  window.StarXViews['mod-connect'] = () => `<div class="stage">${topbar({ title: 'StarX Connect · MCP Hub' })}
    <div class="board-pad">
      <div class="board-title-bar"><div><span class="eyebrow">Module · External AI & Channel Interoperability</span><h1 class="page-title" style="margin-top:2px">Connected Ecosystem</h1></div><button class="btn btn-primary btn-sm">+ Connect tool</button></div>
      <div class="mat-content" style="border-radius:22px;height:470px;position:relative;overflow:hidden;">
        <svg data-wire-canvas data-wires="wa|hub|var(--accent-line)|1.7||;ig|hub|var(--accent-line)|1.7||;web|hub|var(--accent-line)|1.7||;hub|gcal|var(--accent-line)|1.7||;hub|ocal|var(--accent-line)|1.7||;hub|creem|var(--accent-line)|1.7||" style="position:absolute;inset:0;pointer-events:none;z-index:1"></svg>
        <div data-node="hub" class="mat-crystal" style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:220px;border-radius:28px;padding:22px;text-align:center;display:flex;flex-direction:column;align-items:center;gap:8px;z-index:2;">
          ${A.intelligenceCore(64,'field','collaborating',true)}
          <div class="sec-title">StarX Connect</div>
          <div style="font-size:11px;color:var(--accent-text)">Unified Tool Gateway</div>
        </div>
        ${[['wa','WhatsApp Business','Channel','Live',58,64],['ig','Instagram DM','Channel','Live',58,196],['web','Web Chat Widget','Channel','Live',58,328],['gcal','Google Calendar','Sync','Verified',1042,64],['ocal','Outlook Calendar','Sync','Verified',1042,196],['creem','Creem Billing (MoR)','Merchant of Record','Active',1042,328]].map(([id,n,s,lbl,x,y])=>`
          <div data-node="${id}" class="mat-raised" style="position:absolute;left:${x}px;top:${y}px;width:274px;border-radius:16px;padding:14px 16px;display:flex;justify-content:space-between;align-items:center;gap:12px;z-index:2;">
            <div><div style="font-size:13px;font-weight:500">${n}</div><div style="font-size:10.5px;color:var(--ink-muted)">${s}</div></div>
            <span class="badge badge-ok"><span class="badge-dot"></span>${lbl}</span>
          </div>`).join('')}
      </div>
    </div>${crystalDock('apps')}</div>`;

  window.StarXViews['mod-tasks'] = () => `<div class="stage">${topbar({ title: 'Tasks & Cases' })}
    <div class="board-pad">
      <div class="board-title-bar"><div><span class="eyebrow">Module · Priority Action Queue</span><h1 class="page-title" style="margin-top:2px">Action Queue</h1></div><div class="seg"><button class="active">All (5)</button><button>Urgent</button><button>Waiting</button></div></div>
      <div class="mat-content" style="border-radius:20px;overflow:hidden;">
        ${[['Urgent','err','Call Maya Patel about installment schedule','Elena · Inbox','Due 16:00'],['High','warn','Approve Atlas pause for night ad campaign','Owner · Autopilot','Due 17:00'],['High','warn','Confirm Creem invoice SX-4093 (€1,250)','Billing','Due Fri 25 Dec'],['Normal','info','Review Allianz insurance FAQ update','Knowledge','Mon 28 Dec'],['Normal','ok','Archive resolved dental cleaning check-ins','Clara · Auto','Completed']].map(([p,c,t,m,d])=>`
          <div style="display:grid;grid-template-columns:28px 86px 1fr 180px 136px;align-items:center;padding:16px 18px;border-bottom:0.75px solid var(--line-hairline);gap:12px;">
            <span style="width:16px;height:16px;border-radius:5px;border:1.5px solid ${c==='ok'?'var(--ok)':'var(--line-strong)'};background:${c==='ok'?'var(--ok-soft)':'transparent'};display:inline-flex;align-items:center;justify-content:center;color:var(--ok)">${c==='ok'?checkSvg(10):''}</span>
            <span class="badge badge-${c}" style="justify-self:start"><span class="badge-dot"></span>${p}</span>
            <span style="font-size:13.5px;font-weight:500;${c==='ok'?'text-decoration:line-through;color:var(--ink-muted)':''}">${t}</span>
            <span style="font-size:12px;color:var(--ink-muted)">${m}</span>
            <span class="mono tnum" style="font-size:11.5px;color:var(--ink-secondary);text-align:right">${d}</span>
          </div>`).join('')}
        <div style="padding:12px 18px;font-size:11.5px;color:var(--ink-muted);display:flex;justify-content:space-between;"><span>4 open · 1 completed today</span><span>Press N to create action</span></div>
      </div>
    </div>${crystalDock('apps')}</div>`;

  window.StarXViews['mod-orders'] = () => `<div class="stage">${topbar({ title: 'Orders & Billing · Creem MoR' })}
    <div class="board-pad">
      <div class="board-title-bar"><div><span class="eyebrow">Module · Creem Sole Merchant of Record</span><h1 class="page-title" style="margin-top:2px">Orders & Invoices</h1></div><span class="badge badge-ok"><span class="badge-dot"></span>Creem verified</span></div>
      <div class="mat-raised" style="border-radius:18px;padding:16px 22px;display:flex;align-items:center;justify-content:space-between;">
        <span style="font-size:12.5px;font-weight:500">Order SX-4093 · Maya Patel · Implant Deposit</span>
        <div style="display:flex;align-items:center;gap:14px;font-size:11.5px;">
          <span class="badge badge-ok"><span class="badge-dot"></span>1. Created</span>${arrowR(12)}<span class="badge badge-warn"><span class="badge-dot"></span>2. Payment pending</span>${arrowR(12)}<span class="badge badge-neutral">3. Confirmed</span>${arrowR(12)}<span class="badge badge-neutral">4. Fulfilled</span>
        </div>
      </div>
      <div class="mat-content" style="border-radius:20px;overflow:hidden;">
        <table style="width:100%;border-collapse:collapse;font-size:13px;">
          <thead><tr style="border-bottom:0.75px solid var(--line-strong);color:var(--ink-muted);font-size:11px;text-transform:uppercase;letter-spacing:.06em;text-align:left;"><th style="padding:13px 18px">Order</th><th>Customer</th><th>Method</th><th style="text-align:right;padding-right:26px">Amount</th><th style="padding-right:18px;text-align:right">Status</th></tr></thead>
          <tbody>
            ${[['SX-4093','Maya Patel','Creem Checkout','€1,250.00','warn','Unpaid'],['SX-4092','Lukas Weber','Creem Invoice','€380.00','ok','Paid'],['SX-4091','Noah Berg','Creem Checkout','€3,200.00','ok','Paid'],['SX-4090','Aisha Khan','Creem Link','€220.00','info','Processing']].map(([id,c,m,a,t,st])=>`
              <tr style="border-bottom:0.75px solid var(--line-hairline);"><td class="mono" style="padding:15px 18px">${id}</td><td style="font-weight:500">${c}</td><td style="color:var(--ink-secondary)">${m}</td><td class="tnum mono" style="text-align:right;padding-right:26px">${a}</td><td style="padding-right:18px;text-align:right"><span class="badge badge-${t}"><span class="badge-dot"></span>${st}</span></td></tr>`).join('')}
          </tbody>
        </table>
      </div>
    </div>${crystalDock('apps')}</div>`;

  window.StarXViews['mod-analytics'] = () => `<div class="stage">${topbar({ title: 'Analytics & Insights' })}
    <div class="board-pad">
      <div class="board-title-bar">
        <div><span class="eyebrow">Module · Multi-Format Visual Analytics</span><h1 class="page-title" style="margin-top:2px">Performance Overview</h1></div>
        <div style="display:flex;gap:8px;align-items:center;"><span class="badge badge-neutral">Predictive ML forecast · Not enabled</span><div class="seg"><button class="active">7d</button><button>30d</button><button>90d</button></div><button class="btn btn-quiet btn-sm">Table</button></div>
      </div>
      <div style="display:grid;grid-template-columns:1.35fr 0.65fr;gap:18px;flex:1;">
        <div class="mat-content" style="border-radius:20px;padding:20px;display:flex;flex-direction:column;gap:10px;">
          <div style="display:flex;justify-content:space-between;align-items:baseline;"><span class="label-sm">Revenue (7d rolling)</span><span class="kpi-val" style="font-size:32px">€48,920</span></div>
          ${A.areaChart({ h: 205, light: isLightTheme(), showYAxis: true })}
          <div style="display:flex;justify-content:space-between;font-size:10.5px;color:var(--ink-muted);padding:0 0 0 48px;" class="tnum"><span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span><span>Sun</span></div>
        </div>
        <div class="mat-content" style="border-radius:20px;padding:20px;display:flex;flex-direction:column;gap:14px;">
          <span class="sec-title">Channel Mix</span>
          ${[['WhatsApp','58%',58,'var(--ok)'],['Instagram','27%',27,'var(--info)'],['Web Chat','15%',15,'var(--violet)']].map(([n,p,w,c])=>`<div><div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:5px"><span>${n}</span><span class="tnum mono">${p}</span></div><div style="height:10px;border-radius:999px;background:var(--surface-hover)"><div style="width:${w}%;height:100%;border-radius:999px;background:${c}"></div></div></div>`).join('')}
          <div class="hairline-h" style="margin-top:auto"></div>
          <div style="font-size:11.5px;color:var(--ink-muted)">Median reply time: <strong style="color:var(--ink-primary)" class="tnum">1m 42s</strong></div>
        </div>
      </div>
      <div class="mat-content" style="border-radius:20px;padding:20px;display:grid;grid-template-columns:repeat(4,1fr);gap:18px;">
        ${[['1. Inbound Leads','142',100],['2. Qualified','86',61],['3. Proposed','44',31],['4. Booked','28',20]].map(([l,v,w])=>`<div><div class="label-sm">${l}</div><div class="kpi-val" style="font-size:26px;margin:4px 0">${v}</div><div style="height:6px;border-radius:999px;background:var(--surface-hover)"><div style="width:${w}%;height:100%;border-radius:999px;background:var(--accent)"></div></div></div>`).join('')}
      </div>
    </div>${crystalDock('analytics')}</div>`;

  window.StarXViews['mod-settings'] = () => `<div class="stage">${topbar({ title: 'Settings & Optical Lab' })}
    <div style="display:grid;grid-template-columns:230px 1fr 310px;gap:18px;flex:1;padding:10px 30px 86px;max-width:1440px;width:100%;margin:0 auto;">
      <aside class="mat-content" style="border-radius:20px;padding:14px;display:flex;flex-direction:column;gap:4px;">
        ${[['Appearance & Glass',true],['Navigation Shell',false],['AI Core Identity',false],['Density & Motion',false],['Paired Devices',false],['Security & Account',false],['Accessibility',false]].map(([l,a])=>`<div style="padding:10px 12px;border-radius:11px;font-size:12.5px;font-weight:${a?500:400};background:${a?'var(--surface-hover)':'transparent'};color:${a?'var(--ink-primary)':'var(--ink-secondary)'}">${l}</div>`).join('')}
      </aside>
      <main class="mat-content" style="border-radius:20px;padding:22px;display:flex;flex-direction:column;gap:14px;">
        <div><span class="eyebrow">OS Settings Window</span><h1 class="page-title" style="font-size:24px;margin-top:2px">Appearance & Optical Glass</h1></div>
        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;">
          ${[['Obsidian Dark',!isLightTheme()],['Porcelain Light',isLightTheme()],['Void OLED',false],['System Auto',false]].map(([t,a])=>`<div class="mat-raised" style="border-radius:12px;padding:10px;border-color:${a?'var(--accent-line)':'var(--line-hairline)'};font-size:12px;font-weight:500">${t}</div>`).join('')}
        </div>
        <div style="display:flex;align-items:center;gap:10px;"><span class="label-sm">Accent:</span>${['#4ADEA5','#22D3EE','#38BDF8','#A78BFA','#CBD5E1'].map((c,i)=>`<span style="width:20px;height:20px;border-radius:999px;background:${c};box-shadow:${i===0?'0 0 0 2px var(--bg-canvas), 0 0 0 3.5px var(--accent)':''}"></span>`).join('')}</div>
        <div class="hairline-h"></div>
        ${[['Apparent thickness','57%',57],['Refraction strength','70%',70],['Specular reflection','35%',35],['Transparency','100%',100],['Motion speed','65%',65]].map(([l,v,p])=>`<div><div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:5px"><span>${l}</span><span class="mono tnum">${v}</span></div><div style="height:6px;border-radius:999px;background:var(--surface-hover);position:relative;"><div style="width:${p}%;height:100%;border-radius:999px;background:var(--accent)"></div><div style="position:absolute;left:${p}%;top:-5px;width:16px;height:16px;border-radius:999px;background:#FFF;border:2px solid var(--accent);transform:translateX(-50%);box-shadow:0 2px 6px rgba(0,0,0,0.3)"></div></div></div>`).join('')}
        <div style="display:flex;justify-content:space-between;align-items:center;padding-top:4px;"><div><div style="font-size:13px;font-weight:500">Reduced transparency fallback</div><div style="font-size:11px;color:var(--ink-muted)">Replaces refraction with solid matte Obsidian/Porcelain.</div></div><span class="toggle"></span></div>
      </main>
      <aside class="mat-raised" style="border-radius:20px;padding:18px;display:flex;flex-direction:column;gap:14px;">
        <span class="eyebrow">Live Material Preview</span>
        <div style="flex:1;border-radius:16px;padding:18px;position:relative;overflow:hidden;background:radial-gradient(circle at 22% 24%, rgba(74,222,165,0.28), transparent 55%), radial-gradient(circle at 78% 76%, rgba(124,196,250,0.26), transparent 58%), repeating-linear-gradient(90deg, rgba(255,255,255,0.04) 0 18px, transparent 18px 36px), var(--bg-canvas);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;">
          <div class="mat-crystal" style="border-radius:22px;padding:16px 20px;display:flex;align-items:center;gap:12px;">${A.intelligenceCore(40,'prism','idle',true)}<div><div style="font-size:13px;font-weight:500">StarX Crystal</div><div style="font-size:10.5px;color:var(--ink-secondary)">Frosted · Adaptive curvature</div></div></div>
          <div style="font-size:11px;color:var(--ink-secondary);text-align:center;max-width:220px;line-height:1.45">Preview responds live to thickness, refraction, reflection, and theme.</div>
        </div>
      </aside>
    </div>${crystalDock('settings')}</div>`;

  // Auth Step 1 (Human-Language — Dark & Light Safe!)
  window.StarXViews['mod-auth'] = () => {
    const light = isLightTheme();
    const plate = light ? '../concept-artwork/starx-porcelain-light-study.jpg' : '../concept-artwork/starx-crystal-dark-study.jpg';
    const scrim = light
      ? 'linear-gradient(120deg, rgba(242,243,246,0.92) 0%, rgba(242,243,246,0.52) 60%, rgba(242,243,246,0.88) 100%)'
      : 'linear-gradient(120deg, rgba(9,10,13,0.92) 0%, rgba(9,10,13,0.52) 60%, rgba(9,10,13,0.88) 100%)';
    return `<div class="stage" style="display:grid;grid-template-columns:1.08fr 0.92fr;height:100vh;">
      <div style="position:relative;overflow:hidden;display:flex;flex-direction:column;justify-content:space-between;padding:44px 52px;">
        <img src="${plate}" alt="Concept artwork crystal study" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:${light?0.62:0.46};"/>
        <div style="position:absolute;inset:0;background:${scrim};"></div>
        <div style="position:relative;display:flex;align-items:center;gap:10px;">${A.brandMark(24)}<span style="font-family:var(--font-display);font-size:17px;font-weight:500">StarX Flow</span></div>
        <div style="position:relative;display:flex;flex-direction:column;gap:18px;max-width:460px;">
          ${A.intelligenceCore(82,'prism','idle',true)}
          <h1 class="hero-title" style="font-size:42px">Your business,<br>quietly in sync.</h1>
          <p style="font-size:14.5px;line-height:1.58;color:var(--ink-secondary)">Conversations, bookings, customers, and supervised AI teammates — unified inside one calm operating system.</p>
        </div>
        <div style="position:relative;font-size:11.5px;color:var(--ink-muted)">Concept artwork backdrop · Zero tracking banners</div>
      </div>
      <div style="display:flex;align-items:center;justify-content:center;padding:44px;background:radial-gradient(circle at 60% 45%, var(--accent-soft), transparent 62%), var(--bg-canvas);">
        <div class="mat-frost" style="width:100%;max-width:404px;border-radius:28px;padding:34px;display:flex;flex-direction:column;gap:18px;">
          <div><h2 class="page-title" style="font-size:25px">Sign in</h2><p style="font-size:13px;color:var(--ink-secondary);margin-top:6px">Enter your work email and we’ll send an 8-character sign-in code.</p></div>
          <div style="display:flex;flex-direction:column;gap:6px;">
            <label class="label-sm">Work email</label>
            <input readonly value="elena@apexdental.example" style="height:44px;border-radius:13px;padding:0 14px;background:var(--surface-raised);border:0.75px solid var(--line-strong);color:var(--ink-primary);font-family:var(--font-ui);font-size:13.5px"/>
          </div>
          <button class="btn btn-primary" style="height:44px;font-size:13.5px">Send sign-in code</button>
          <div class="hairline-h"></div>
          <div style="display:flex;flex-direction:column;gap:8px;text-align:center;">
            <button class="btn btn-quiet" style="height:42px">Continue in browser</button>
            <span style="font-size:11px;color:var(--ink-muted)">Use SSO or passkey in your system browser</span>
            <button class="btn btn-ghost" style="height:36px;margin-top:2px">Link this device with a code</button>
          </div>
        </div>
      </div>
    </div>`;
  };

  // Auth Step 2 — 8-Character Unambiguous Sign-In Code Entry!
  window.StarXViews['mod-auth-otp'] = () => `<div class="stage" style="align-items:center;justify-content:center;background-image:radial-gradient(circle at 50% 42%, var(--accent-soft), transparent 55%), var(--bg-ambient);">
    <div class="mat-frost" style="width:440px;border-radius:28px;padding:36px;display:flex;flex-direction:column;gap:20px;text-align:center;">
      <div style="display:flex;justify-content:center">${A.intelligenceCore(58,'prism','listening',true)}</div>
      <div>
        <h1 class="page-title" style="font-size:24px">Enter your code</h1>
        <p style="font-size:13px;color:var(--ink-secondary);margin-top:6px;line-height:1.5">We sent an 8-character sign-in code to <strong style="color:var(--ink-primary)">elena@apexdental.example</strong>. Expires in 10 minutes.</p>
      </div>
      <div style="display:flex;align-items:center;justify-content:center;gap:6px;">
        ${['K','7','M','4','-','P','9','Q','2'].map(ch => ch === '-'
          ? `<span class="mono" style="color:var(--ink-muted);font-size:18px;padding:0 2px">-</span>`
          : `<div class="mono" style="width:38px;height:48px;border-radius:11px;background:var(--surface-raised);border:1px solid ${ch==='2'?'var(--accent)':'var(--line-strong)'};display:flex;align-items:center;justify-content:center;font-size:19px;font-weight:500">${ch}</div>`).join('')}
      </div>
      <button class="btn btn-primary" style="height:44px;font-size:13.5px">Verify & sign in</button>
      <div style="display:flex;justify-content:space-between;font-size:12px;color:var(--ink-muted);"><span>Use another email</span><span>Resend in 42s</span></div>
    </div>
  </div>`;

  // All System States Showcase (Calendar icon on Empty + honest Tier C copy + labeled Loading!)
  window.StarXViews['mod-states'] = () => `<div class="stage"><div class="board-pad" style="padding:26px 36px;gap:16px;">
    <div class="board-title-bar"><div><span class="eyebrow">System & Edge States</span><h1 class="page-title" style="margin-top:3px">Empty · Error · Offline · Gated · Maintenance · Loading</h1></div><span class="badge badge-ok">Honest copy & recovery CTAs</span></div>
    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:16px;flex:1;">
      ${[['empty','No bookings today','Your calendar is clear. Invite customers or share your booking link.','Share link'],
         ['error','Couldn’t reach server','Check your connection and retry. Draft messages are kept safe locally.','Retry sync'],
         ['offline','Working offline','2 drafts queued locally. Changes send automatically when reconnected.','View queue'],
         ['gated','Voice input · Not enabled','Not enabled in this build. Continue working with typed drafts.','Learn more'],
         ['maintenance','Scheduled update','StarX is refreshing workspace indexes. Back shortly (~2 min).','Status'],
         ['loading','Loading workspace…','Preserving layout stability while data loads locally.','']].map(([k,t,d,cta])=>`
        <div class="mat-content" style="border-radius:20px;padding:24px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:10px;">
          ${k==='loading'
            ? `<div style="width:160px;height:14px;border-radius:999px;background:var(--surface-hover)"></div><div style="width:210px;height:10px;border-radius:999px;background:var(--surface-hover)"></div><div style="width:120px;height:28px;border-radius:999px;background:var(--surface-hover);margin-top:4px"></div><div class="sec-title" style="margin-top:8px">${t}</div><p style="font-size:11.5px;color:var(--ink-muted)">${d}</p>`
            : `${A.stateIllustration(k, 78)}<div class="sec-title">${t}</div><p style="font-size:12px;color:var(--ink-secondary);line-height:1.45;max-width:250px">${d}</p>${cta?`<button class="btn btn-quiet btn-sm" style="margin-top:4px">${cta}</button>`:''}`}
        </div>`).join('')}
    </div>
  </div></div>`;

  // ===================================================================
  // 13-DEVICE ECOSYSTEM CONCEPTS (OS-Distinct Chrome + Honest Label!)
  // ===================================================================
  window.StarXViews['devices-all'] = () => `<div class="stage"><div class="board-pad" style="padding:24px 32px;gap:14px;">
    <div class="board-title-bar"><div><span class="eyebrow">Device Design Matrix · Categories 1–10</span><h1 class="page-title" style="font-size:24px;margin-top:2px">Desktop, Mobile, Tablet & Foldable Hinge Concepts</h1></div><span class="badge badge-neutral">3 high-fi + 10 structural concepts</span></div>
    <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:14px;">
      ${[['1. Windows 11 Desktop','Win32 DWM · Snap layouts · right controls',`<div style="display:flex;justify-content:space-between;align-items:center;font-size:10px;color:var(--ink-muted)"><span>${A.brandMark(10)} StarX</span><span style="display:flex;gap:5px">${minSvg()}${maxSvg()}${closeSvg()}</span></div>`],
         ['2. macOS Desktop','Left traffic lights · native menu bar',`<div style="display:flex;justify-content:space-between;align-items:center;font-size:10px;color:var(--ink-muted)"><span style="display:flex;gap:4px"><span style="width:7px;height:7px;border-radius:99px;background:#EF4444"></span><span style="width:7px;height:7px;border-radius:99px;background:#F59E0B"></span><span style="width:7px;height:7px;border-radius:99px;background:#22C55E"></span></span><span>StarX</span></div>`],
         ['3. Linux Desktop','Wayland/X11 CSD · solid shadow border',`<div style="display:flex;justify-content:space-between;align-items:center;font-size:10px;color:var(--ink-muted)"><span>${A.brandMark(10)} StarX</span><span style="padding:1px 5px;border-radius:99px;border:0.5px solid var(--line-strong)">CSD</span></div>`],
         ['4. Chromebook','1366×768 adaptive dock · touch + pointer',`<div style="display:flex;justify-content:space-between;align-items:center;font-size:10px;color:var(--ink-muted)"><span>${A.brandMark(10)} ChromeOS</span><span>Touch</span></div>`]].map(([t,d,hdr],idx)=>`
        <div class="mat-content" style="border-radius:18px;padding:12px;display:flex;flex-direction:column;gap:8px;">
          <div style="height:108px;border-radius:11px;background:var(--bg-canvas);border:${idx===2?'1.5px solid var(--line-strong)':'0.75px solid var(--line-hairline)'};padding:9px;display:flex;flex-direction:column;justify-content:space-between;">
            ${hdr}
            <div style="display:grid;grid-template-columns:0.35fr 0.65fr;gap:6px;flex:1;margin:6px 0;"><div style="border-radius:5px;background:var(--surface-raised)"></div><div style="border-radius:5px;background:var(--accent-soft)"></div></div>
            <div style="height:10px;width:${idx===3?'72%':'56%'};margin:0 auto;border-radius:999px;background:var(--surface-hover);border:0.5px solid var(--line-strong)"></div>
          </div>
          <div style="font-size:12.5px;font-weight:500">${t}</div><div style="font-size:10.5px;color:var(--ink-muted)">${d}</div>
        </div>`).join('')}
    </div>
    <div style="display:grid;grid-template-columns:0.85fr 0.85fr 1.15fr 1.15fr 1.2fr 1.2fr;gap:14px;flex:1;align-items:stretch;">
      ${[['5. Android Phone','390×844 · Priority stack · gesture pill',false],['6. iPhone','Dynamic Island · Home Indicator',true]].map(([t,d,isIos])=>`
        <div class="mat-content" style="border-radius:18px;padding:18px 12px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;">
          <div style="width:128px;height:270px;border-radius:${isIos?'28px':'20px'};background:var(--bg-canvas);border:2px solid var(--line-strong);padding:10px;display:flex;flex-direction:column;gap:8px;">
            <div style="width:${isIos?'42px':'10px'};height:${isIos?'11px':'10px'};border-radius:99px;background:#000;border:1px solid var(--line-strong);margin:0 auto"></div>
            <div style="height:48px;border-radius:9px;background:var(--accent-soft);border-left:2px solid var(--accent);padding:6px;font-size:10px;color:var(--ink-primary)">Urgent</div>
            <div style="height:36px;border-radius:9px;background:var(--warn-soft);border-left:2px solid var(--warn);padding:6px;font-size:10px;color:var(--ink-secondary)">CRM gate</div>
            <div style="height:28px;border-radius:9px;background:var(--surface-raised);padding:5px;font-size:10px;color:var(--ink-muted)">Brief</div>
            <div style="margin-top:auto;display:flex;flex-direction:column;gap:5px;align-items:center;"><div style="width:100%;height:18px;border-radius:99px;background:var(--surface-hover);border:0.5px solid var(--line-strong)"></div><div style="width:${isIos?'46px':'36px'};height:3px;border-radius:99px;background:var(--ink-muted)"></div></div>
          </div>
          <div style="font-size:12.5px;font-weight:500;text-align:center">${t}</div><div style="font-size:10.5px;color:var(--ink-muted);text-align:center">${d}</div>
        </div>`).join('')}
      ${[['7. Android Tablet','Slim rail + master-detail panes',false],['8. iPad','Pointer hover + Split View divider',true]].map(([t,d,isIpad])=>`
        <div class="mat-content" style="border-radius:18px;padding:18px 14px;display:flex;flex-direction:column;justify-content:center;gap:14px;">
          <div style="height:270px;border-radius:16px;background:var(--bg-canvas);border:2px solid var(--line-strong);padding:10px;display:grid;grid-template-columns:24px 0.42fr ${isIpad?'6px ':''}0.58fr;gap:6px;">
            <div style="border-radius:6px;background:var(--surface-hover)"></div>
            <div style="border-radius:8px;background:var(--surface-raised);padding:8px;display:flex;flex-direction:column;gap:6px;"><div style="height:18px;border-radius:5px;background:var(--surface-hover)"></div><div style="height:18px;border-radius:5px;background:var(--surface-hover);opacity:.6"></div></div>
            ${isIpad?`<div style="align-self:center;height:36px;border-radius:99px;background:var(--ink-muted)"></div>`:''}
            <div style="border-radius:8px;background:var(--accent-soft);padding:8px;font-size:10px;color:var(--ink-secondary)">${isIpad?'Split View':'Detail Pane'}</div>
          </div>
          <div style="font-size:12.5px;font-weight:500">${t}</div><div style="font-size:10.5px;color:var(--ink-muted)">${d}</div>
        </div>`).join('')}
      <div class="mat-content" style="border-radius:18px;padding:18px 14px;display:flex;flex-direction:column;justify-content:center;gap:14px;">
        <div style="height:270px;border-radius:16px;background:var(--bg-canvas);border:2px solid var(--line-strong);padding:10px;display:grid;grid-template-columns:1fr 9px 1fr;gap:5px;">
          <div style="border-radius:8px;background:var(--surface-raised);padding:10px;font-size:10px;color:var(--ink-muted)">Inbox List<br><br>Maya Patel<br>Lukas Weber</div>
          <div style="background:rgba(242,192,103,0.42);border-radius:99px" title="Hinge keep-out"></div>
          <div style="border-radius:8px;background:var(--accent-soft);padding:10px;font-size:10px;color:var(--ink-secondary)">Active Thread<br><br>AI draft ready</div>
        </div>
        <div style="font-size:12.5px;font-weight:500">9. Foldable Book Mode</div><div style="font-size:10.5px;color:var(--ink-muted)">Zero content across physical hinge seam</div>
      </div>
      <div class="mat-content" style="border-radius:18px;padding:18px 14px;display:flex;flex-direction:column;justify-content:center;gap:14px;">
        <div style="height:270px;border-radius:16px;background:var(--bg-canvas);border:2px solid var(--line-strong);padding:10px;display:grid;grid-template-rows:1fr 9px 0.85fr;gap:5px;">
          <div style="border-radius:8px;background:var(--accent-soft);padding:10px;font-size:10px;color:var(--ink-secondary)">Horizon Chart / Brief</div>
          <div style="background:rgba(242,192,103,0.42);border-radius:99px"></div>
          <div style="border-radius:8px;background:var(--surface-raised);padding:10px;font-size:10px;color:var(--ink-muted)">Quick Approve Deck<br><br>[Approve] [Inspect]</div>
        </div>
        <div style="font-size:12.5px;font-weight:500">10. Foldable Tabletop Mode</div><div style="font-size:10.5px;color:var(--ink-muted)">Controls below fold, monitor above</div>
      </div>
    </div>
  </div></div>`;

  // 11–12. Android TV & Apple TV (Monitoring-Only + D-Pad Focused View Switcher!)
  window.StarXViews['device-tv'] = () => `<div class="stage" style="background:#000000;background-image:none;padding:48px 64px;display:flex;flex-direction:column;justify-content:space-between;border:12px solid #090A0D;">
    <div style="display:flex;justify-content:space-between;align-items:center;">
      <div style="display:flex;align-items:center;gap:14px;">${A.brandMark(32)}<span class="display" style="font-size:28px;font-weight:500">StarX Mission Control · TV</span></div>
      <div style="display:flex;align-items:center;gap:14px;">
        <div class="seg" style="padding:5px;border-color:rgba(74,222,165,0.45)"><button class="active" style="font-size:14px;padding:8px 16px;box-shadow:0 0 0 2px #4ADEA5">Overview</button><button style="font-size:14px;padding:8px 16px">Approvals</button><button style="font-size:14px;padding:8px 16px">Fleet</button></div>
        <span class="badge badge-info" style="font-size:14px;padding:7px 14px">Monitoring-only</span>
        <span class="mono tnum" style="font-size:22px;color:var(--ink-secondary)">14:22 CET</span>
      </div>
    </div>
    <div style="display:grid;grid-template-columns:1.35fr 0.65fr;gap:32px;flex:1;margin:34px 0;">
      <div style="border-radius:28px;padding:34px;background:#090A0D;border:1px solid rgba(255,255,255,0.16);display:flex;flex-direction:column;justify-content:space-between;">
        <div style="font-size:20px;color:#A6B0BF">Revenue (7 days) · Read-only Wallboard</div>
        <div style="display:flex;align-items:baseline;gap:24px;"><div class="kpi-val" style="font-size:96px;line-height:1">€48,920</div><span class="badge badge-ok" style="font-size:18px;padding:8px 16px"><span class="badge-dot"></span>+12.4% vs prior week</span></div>
        <div style="width:100%">${A.areaChart({ h: 290, showYAxis: true })}</div>
      </div>
      <div style="display:flex;flex-direction:column;gap:22px;">
        <div style="border-radius:24px;padding:28px;background:#090A0D;border:1px solid rgba(255,255,255,0.16);flex:1;display:flex;flex-direction:column;justify-content:center;gap:10px;"><span style="font-size:16px;color:#F2C067">Pending Approvals</span><div class="kpi-val" style="font-size:64px">2</div><span style="font-size:16px;color:#A6B0BF">Approve on Phone or Desktop</span></div>
        <div style="border-radius:24px;padding:28px;background:#090A0D;border:1px solid rgba(255,255,255,0.16);flex:1;display:flex;align-items:center;gap:22px;">${A.intelligenceCore(82,'prism','executing',true)}<div><div style="font-size:22px;font-weight:500">2 / 3 Agents Online</div><div style="font-size:16px;color:#A6B0BF">Clara active · Atlas waiting</div></div></div>
      </div>
    </div>
    <div style="display:flex;justify-content:space-between;font-size:15px;color:#8490A2;"><span>Android TV & Apple TV Concept · 5% safe overscan · Zero edits on TV</span><span>Burn-in drift: 2px / 5m</span></div>
  </div>`;

  // 13. Wear OS (Circular) + Apple Watch (Rectangular) w/ Risk Badge & Safe Inset!
  window.StarXViews['device-wear'] = () => `<div class="stage"><div class="board-pad" style="padding:36px;align-items:center;justify-content:center;gap:28px;">
    <div style="text-align:center;"><span class="eyebrow">Category 13 · Companion Watch Surfaces</span><h1 class="page-title" style="margin-top:4px">Wear OS (Circular) & Apple Watch (Rectangular)</h1><p style="font-size:13px;color:var(--ink-secondary);margin-top:6px">Glanceable single-metric + confirmed action guard · rotary/crown safe-area compliance</p></div>
    <div style="display:flex;gap:56px;align-items:center;">
      <div style="width:320px;height:320px;border-radius:999px;background:#000000;border:10px solid #1E232B;padding:34px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:10px;box-shadow:0 28px 60px rgba(0,0,0,0.6);">
        ${A.intelligenceCore(44,'prism','awaiting_approval',true)}
        <span class="badge badge-warn" style="font-size:10px;padding:2px 8px"><span class="badge-dot"></span>Medium risk · 1 of 2</span>
        <div style="font-size:14.5px;font-weight:500;line-height:1.25">Pause IG night campaign?</div>
        <button class="btn btn-primary btn-sm" style="padding:8px 18px;margin-top:2px">Hold to review</button>
        <span style="font-size:10.5px;color:#8490A2">Tap Skip or open Phone</span>
      </div>
      <div style="width:280px;height:336px;border-radius:64px;background:#000000;border:10px solid #1E232B;padding:30px 28px 34px;display:flex;flex-direction:column;justify-content:space-between;box-shadow:0 28px 60px rgba(0,0,0,0.6);">
        <div style="display:flex;justify-content:space-between;align-items:center;"><span style="font-size:11px;color:#4ADEA5;font-weight:600">StarX</span><span class="mono tnum" style="font-size:12px;color:#A6B0BF">14:22</span></div>
        <div style="display:flex;flex-direction:column;gap:4px;"><span style="font-size:11px;color:#A6B0BF">Revenue (7d)</span><div class="kpi-val" style="font-size:40px">€48.9k</div><span style="font-size:11.5px;color:#4ADEA5">+12.4% · 2 pending</span></div>
        <button class="btn btn-primary" style="width:88%;margin:0 auto">Review (2)</button>
      </div>
    </div>
  </div></div>`;
})();
