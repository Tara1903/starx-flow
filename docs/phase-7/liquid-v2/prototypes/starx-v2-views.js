/* =====================================================================
   STARX LIQUID V2 — VIEW RENDERERS (PART 1: CHROME & FLAGSHIPS A–D)
   ===================================================================== */
window.StarXViews = window.StarXViews || {};

(() => {
  const A = window.StarXAssets;

  function topbar(opts = {}) {
    const { workspace = 'Apex Dental Studio', sync = '2 pending sync', isLight = false, showWin = false, compact = false } = opts;
    return `
      <header class="topbar" style="${compact ? 'padding:0 16px;height:46px;' : ''}">
        <div class="topbar-l">
          ${A.brandMark(19)}
          <span class="brand-name">StarX Flow</span>
          ${compact ? '' : `<span class="sep-slash">/</span><span class="ws-pill">${workspace}</span>`}
          ${sync ? `<span class="sync-chip"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 16h5v5"/></svg>${sync}</span>` : ''}
        </div>
        <div class="topbar-r">
          ${compact ? `<button class="icon-btn" title="Search"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg></button>` : `<div class="search-pill"><span>Search or ask</span><kbd>Ctrl+K</kbd></div>`}
          <button class="icon-btn" title="Notifications">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>
            <span class="notif-dot">2</span>
          </button>
          <button class="icon-btn" title="Appearance">
            ${isLight
              ? `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`
              : `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>`}
          </button>
          <span class="avatar">EL</span>
        </div>
      </header>
      <div class="win-reveal mat-crystal ${showWin ? 'open' : ''}">
        <span style="font-size:11px;font-weight:500;color:var(--ink-primary)">Apex Dental Studio</span>
        <span class="mono" style="font-size:9.5px;color:var(--ink-muted);margin-right:6px">Alt+Shift+T</span>
        <button class="win-btn" aria-label="Minimize"><svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.4"><line x1="2" y1="6" x2="10" y2="6"/></svg></button>
        <button class="win-btn" aria-label="Maximize"><svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.2"><rect x="2" y="2" width="8" height="8" rx="1.2"/></svg></button>
        <button class="win-btn close" aria-label="Close"><svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M2.5 2.5l7 7M9.5 2.5l-7 7"/></svg></button>
      </div>`;
  }

  function crystalDock(activeId = 'home', isLight = false, hoverLabel = null, aiState = 'idle', aiForm = 'prism') {
    const v = isLight ? 'color-light' : 'color-dark';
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
          <button class="dock-bridge mat-crystal" aria-label="Ask StarX Intelligence" title="Ask StarX">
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

  function phoneDock(activeId = 'home', isLight = false, aiState = 'awaiting_approval') {
    const v = isLight ? 'color-light' : 'color-dark';
    const b = (id, lbl) => `<button style="display:flex;flex-direction:column;align-items:center;gap:2px;border:none;background:${activeId === id ? 'var(--surface-hover)' : 'transparent'};border-radius:14px;padding:6px 12px;color:${activeId === id ? 'var(--ink-primary)' : 'var(--ink-muted)'};font:500 10px/1 var(--font-ui)">
      ${A.moduleIcon(id, 21, { variant: v, active: activeId === id })}<span>${lbl}</span>
    </button>`;
    return `<div style="position:absolute;bottom:14px;left:12px;right:12px;height:62px;border-radius:999px;padding:0 8px;display:flex;align-items:center;justify-content:space-around" class="mat-crystal">
      ${b('home','Home')}${b('inbox','Inbox')}
      <div style="margin-top:-12px;width:48px;height:48px;border-radius:999px;display:flex;align-items:center;justify-content:center" class="mat-crystal">${A.intelligenceCore(38, 'prism', aiState, true)}</div>
      ${b('crm','CRM')}
      <button style="display:flex;flex-direction:column;align-items:center;gap:2px;border:none;background:transparent;padding:6px 10px;color:var(--ink-muted);font:500 10px/1 var(--font-ui)">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="4" y="4" width="6" height="6" rx="1.5"/><rect x="14" y="4" width="6" height="6" rx="1.5"/><rect x="4" y="14" width="6" height="6" rx="1.5"/><rect x="14" y="14" width="6" height="6" rx="1.5"/></svg><span>Apps</span>
      </button>
    </div>`;
  }

  // Shared Home Content: Winner A1 / B1 ("Command Stream + Open Horizon Stage")
  function homeWinnerBody(isLight = false) {
    return `
      <div style="display:grid;grid-template-columns:340px 1fr;gap:34px;flex:1;padding:12px 32px 86px;max-width:1440px;width:100%;margin:0 auto;align-items:start;">
        <!-- LEFT COLUMN: Living Command Stream (AI Brief + Decisions + Pulse Timeline) -->
        <aside style="display:flex;flex-direction:column;gap:20px;">
          <div style="display:flex;flex-direction:column;gap:6px;">
            <span class="eyebrow" style="color:var(--accent-text);display:flex;align-items:center;gap:6px;">
              <span style="width:6px;height:6px;border-radius:999px;background:var(--accent)"></span>Thursday, 24 Dec 2026 · Live
            </span>
            <h1 style="font-family:var(--font-display);font-weight:500;font-size:29px;line-height:1.12;letter-spacing:-0.024em">Good afternoon, Elena.</h1>
            <p style="font-size:13px;line-height:1.5;color:var(--ink-secondary)">1 customer escalation and 2 approval requests need you before 5 PM.</p>
          </div>

          <!-- StarX Intelligence Brief Strip (subtle tonal depth — NOT boxed neon!) -->
          <div class="mat-raised" style="border-radius:18px;padding:14px;display:flex;flex-direction:column;gap:12px;">
            <div style="display:flex;align-items:center;gap:12px;">
              ${A.intelligenceCore(42, 'prism', 'awaiting_approval', true)}
              <div style="min-width:0;flex:1;">
                <div style="font-size:11.5px;font-weight:600;color:var(--ink-primary)">Morning intelligence brief</div>
                <div style="font-size:11px;color:var(--ink-muted)">Grounded in 3 channels · 2 workflows</div>
              </div>
            </div>
            <p style="font-size:12.5px;line-height:1.5;color:var(--ink-secondary)">Maya Patel requested Thursday 4 PM reschedule and installment pricing on WhatsApp. Unpaid order <span class="mono" style="color:var(--ink-primary)">SX-4093</span> is open (€1,250).</p>
            <div style="display:flex;gap:8px;">
              <button class="btn btn-primary btn-sm">Ask StarX</button>
              <button class="btn btn-quiet btn-sm">Open thread</button>
            </div>
          </div>

          <!-- Needs Decision (Crisp vertical accent hairline — zero loud rainbow!) -->
          <div style="display:flex;flex-direction:column;gap:10px;">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <span class="eyebrow">Requires decision</span>
              <span style="font-size:11.5px;color:var(--ink-muted)">Queue (2)</span>
            </div>
            <div class="mat-content" style="border-radius:14px;padding:12px 13px;display:flex;flex-direction:column;gap:9px;border-left:2px solid var(--accent)">
              <div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start;">
                <div>
                  <div style="font-size:12.5px;font-weight:500;line-height:1.35">Pause Instagram night campaign</div>
                  <div style="font-size:11px;color:var(--ink-muted);margin-top:2px">Medium risk · clinic closure · 15m ago</div>
                </div>
              </div>
              <div style="display:flex;gap:6px;"><button class="btn btn-primary btn-sm">Approve</button><button class="btn btn-ghost btn-sm">Inspect</button></div>
            </div>
            <div class="mat-content" style="border-radius:14px;padding:12px 13px;display:flex;flex-direction:column;gap:9px;border-left:2px solid var(--warn)">
              <div>
                <div style="font-size:12.5px;font-weight:500;line-height:1.35">Export patient CRM segment to archive</div>
                <div style="font-size:11px;color:var(--ink-muted);margin-top:2px">High risk · 142 contacts · 42m ago</div>
              </div>
              <div style="display:flex;gap:6px;"><button class="btn btn-warn btn-sm">Review</button><button class="btn btn-ghost btn-sm">Reject</button></div>
            </div>
          </div>

          <!-- Minimal Live Timeline -->
          <div style="display:flex;flex-direction:column;gap:9px;">
            <span class="eyebrow">Operational pulse</span>
            <div style="display:flex;flex-direction:column;gap:10px;padding-left:2px;">
              ${[['10:14','Maya escalation flagged','var(--warn)'],['10:02','Clara confirmed Lukas Weber','var(--ok)'],['09:48','Follow-up paused outside hours','var(--info)']].map(([t,d,c]) => `
                <div style="display:flex;align-items:center;gap:10px;font-size:12px;">
                  <span style="width:5.5px;height:5.5px;border-radius:999px;background:${c};flex-shrink:0"></span>
                  <span class="mono tnum" style="font-size:10.5px;color:var(--ink-muted);width:36px">${t}</span>
                  <span style="color:var(--ink-secondary)">${d}</span>
                </div>`).join('')}
            </div>
          </div>
        </aside>

        <!-- RIGHT COLUMN: Open Borderless Horizon Stage (NO SaaS box soup!) -->
        <main style="display:flex;flex-direction:column;gap:24px;padding-top:4px;">
          <!-- Revenue Open Horizon (floating directly on studio canvas!) -->
          <section style="display:flex;flex-direction:column;gap:14px;">
            <div style="display:flex;justify-content:space-between;align-items:flex-end;">
              <div>
                <div style="font-size:12px;color:var(--ink-muted);margin-bottom:4px">Revenue · rolling 7 days</div>
                <div style="display:flex;align-items:baseline;gap:14px;">
                  <span class="kpi-val" style="font-size:48px;line-height:1">€48,920</span>
                  <span class="badge badge-ok">+12.4% vs prior week</span>
                </div>
              </div>
              <div style="display:flex;align-items:center;gap:10px;">
                <div class="seg"><button class="active">7d</button><button>30d</button><button>90d</button></div>
                <button class="btn btn-quiet btn-sm">Table</button>
              </div>
            </div>
            <div style="color:var(--ink-primary)">${A.areaChart({ h: 176, light: isLight, showYAxis: true })}</div>
            <div style="display:flex;justify-content:space-between;font-size:11px;color:var(--ink-muted);padding:0 0 0 48px;" class="tnum">
              <span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span><span>Sun</span>
            </div>
          </section>

          <div class="hairline-h"></div>

          <!-- Open Hairline Metric Ledger -->
          <section style="display:grid;grid-template-columns:repeat(4,1fr);gap:24px;padding:2px 0;">
            ${[['Open leads','142','24.8% conversion'],['Upcoming bookings','28','next 7 days'],['Inbox threads','4','3 unread · WhatsApp lead'],['Automation success','99.4%','1,562 runs · 7d']].map(([l,v,s], i) => `
              <div style="${i > 0 ? 'border-left:0.75px solid var(--line-hairline);padding-left:20px;' : ''}">
                <div class="label-sm">${l}</div>
                <div class="kpi-val" style="font-size:26px;margin:4px 0 2px">${v}</div>
                <div style="font-size:11px;color:var(--ink-muted)">${s}</div>
              </div>`).join('')}
          </section>

          <div class="hairline-h"></div>

          <!-- Three Distinct Bottom Zones (Zero Cloned Rounded Boxes!) -->
          <section style="display:grid;grid-template-columns:1fr 1.25fr 0.9fr;gap:28px;">
            <!-- Zone 1: AI Workforce Micro-Fleet -->
            <div style="display:flex;flex-direction:column;gap:12px;">
              <div style="display:flex;justify-content:space-between;align-items:center;"><span class="sec-title">AI Workforce</span><span style="font-size:11.5px;color:var(--ink-muted)">Mission Control</span></div>
              ${[['Clara','Receptionist · 14 today','executing','Active','ok'],['Atlas','Follow-up · gated','awaiting_approval','Waiting','warn'],['Nova','Billing helper','interrupted','Paused','neutral']].map(([n,r,st,b,t]) => `
                <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
                  <div style="display:flex;align-items:center;gap:10px;">
                    ${A.intelligenceCore(28, 'agent', st, false)}
                    <div><div style="font-size:12.5px;font-weight:500">${n}</div><div style="font-size:10.5px;color:var(--ink-muted)">${r}</div></div>
                  </div>
                  <span class="badge badge-${t}"><span class="badge-dot"></span>${b}</span>
                </div>`).join('')}
            </div>

            <!-- Zone 2: Hairline Inbox Conversations -->
            <div style="display:flex;flex-direction:column;gap:10px;">
              <div style="display:flex;justify-content:space-between;align-items:center;"><span class="sec-title">Conversations</span><span style="font-size:11.5px;color:var(--ink-muted)">Open Inbox</span></div>
              ${[['Maya Patel','Can we move Thursday’s consult to 4 PM?','WhatsApp',true],['Lukas Weber','Confirmed cleaning appointment for Friday.','Instagram',false],['Aisha Khan','Do you accept Allianz insurance plans?','Web',true]].map(([n,m,c,u], i) => `
                <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:${i>0?'9px 0 0':'0'};${i>0?'border-top:0.75px solid var(--line-hairline)':''}">
                  <div style="min-width:0;flex:1;">
                    <div style="display:flex;align-items:center;gap:6px;font-size:12.5px;font-weight:500">${u?`<span style="width:5.5px;height:5.5px;border-radius:999px;background:var(--accent)"></span>`:''}${n}</div>
                    <div style="font-size:11.5px;color:var(--ink-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${m}</div>
                  </div>
                  <span style="font-size:10.5px;color:var(--ink-muted)">${c}</span>
                </div>`).join('')}
            </div>

            <!-- Zone 3: Fantastical Day-Chip Schedule -->
            <div style="display:flex;flex-direction:column;gap:11px;">
              <div style="display:flex;justify-content:space-between;align-items:center;"><span class="sec-title">Upcoming</span><span style="font-size:11.5px;color:var(--ink-muted)">Calendar</span></div>
              ${[['THU','16:00','Implant Consultation','Maya Patel'],['FRI','10:30','Preventive Cleaning','Lukas Weber'],['MON','14:00','Aligner Scan','Noah Berg']].map(([d,t,s,p]) => `
                <div style="display:flex;align-items:center;gap:10px;">
                  <div class="mat-content" style="width:44px;border-radius:10px;padding:4px 0;text-align:center;flex-shrink:0;">
                    <div style="font:600 8.5px/1.1 var(--font-mono);color:var(--accent-text)">${d}</div>
                    <div class="tnum" style="font-size:10.5px;font-weight:500;margin-top:1px">${t}</div>
                  </div>
                  <div style="min-width:0;"><div style="font-size:12.5px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${s}</div><div style="font-size:10.5px;color:var(--ink-muted)">${p}</div></div>
                </div>`).join('')}
            </div>
          </section>
        </main>
      </div>`;
  }

  // Alternative A2 / B2: Executive Split + Right Floating Crystal Inspector Drawer
  function homeAltSplit(isLight = false) {
    return `
      <div style="display:grid;grid-template-columns:1fr 360px;gap:22px;flex:1;padding:10px 32px 86px;max-width:1440px;width:100%;margin:0 auto;">
        <div style="display:flex;flex-direction:column;gap:20px;">
          <div style="display:flex;justify-content:space-between;align-items:flex-end;">
            <div>
              <div class="eyebrow">Executive Workspace · Alt 2</div>
              <div class="hero-title" style="margin-top:4px">Apex Dental Studio</div>
            </div>
            <div style="text-align:right"><div class="label-sm">7-day revenue</div><div class="kpi-val" style="font-size:34px">€48,920</div></div>
          </div>
          <div class="mat-content" style="border-radius:20px;padding:20px;">
            ${A.areaChart({ h: 220, light: isLight })}
            <div class="hairline-h" style="margin:14px 0"></div>
            <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:18px;">
              <div><div class="label-sm">Qualified pipeline</div><div class="kpi-val" style="font-size:24px">€14.2k</div></div>
              <div><div class="label-sm">Bookings this week</div><div class="kpi-val" style="font-size:24px">28 slots</div></div>
              <div><div class="label-sm">Median reply speed</div><div class="kpi-val" style="font-size:24px">1m 42s</div></div>
            </div>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:18px;">
            <div class="mat-content" style="border-radius:16px;padding:16px;"><div class="sec-title" style="margin-bottom:10px">Top threads</div><div style="font-size:12.5px;color:var(--ink-secondary);line-height:2">Maya Patel · Reschedule to 4 PM<br>Lukas Weber · Confirmed Friday<br>Aisha Khan · Allianz coverage</div></div>
            <div class="mat-content" style="border-radius:16px;padding:16px;"><div class="sec-title" style="margin-bottom:10px">Active automations</div><div style="font-size:12.5px;color:var(--ink-secondary);line-height:2">Instant WhatsApp Greeting · 99.4%<br>Missed Call Recovery · 97.1%</div></div>
          </div>
        </div>
        <aside class="mat-frost" style="border-radius:24px;padding:20px;display:flex;flex-direction:column;gap:16px;">
          <div style="display:flex;align-items:center;gap:12px;">${A.intelligenceCore(40,'lattice','collaborating',true)}<div><div class="sec-title">StarX Inspector</div><div style="font-size:11px;color:var(--ink-muted)">Contextual drawer · 2 approvals</div></div></div>
          <div class="hairline-h"></div>
          <div style="font-size:12.5px;line-height:1.5;color:var(--ink-secondary)">Focus shifted from open horizon to a floating right Crystal/Frost copilot drawer alongside dense central analytics.</div>
          <div class="mat-content" style="border-radius:14px;padding:12px;"><div style="font-size:12px;font-weight:500">Pause Instagram night campaign</div><div style="display:flex;gap:6px;margin-top:8px"><button class="btn btn-primary btn-sm">Approve</button><button class="btn btn-ghost btn-sm">Later</button></div></div>
          <div class="mat-content" style="border-radius:14px;padding:12px;"><div style="font-size:12px;font-weight:500">Export patient CRM segment</div><div style="display:flex;gap:6px;margin-top:8px"><button class="btn btn-warn btn-sm">Review</button><button class="btn btn-ghost btn-sm">Reject</button></div></div>
          <div style="margin-top:auto;border-radius:12px;padding:10px" class="mat-content"><input readonly value="Ask about today’s bookings…" style="width:100%;background:var(--surface-raised);border:0.75px solid var(--line-hairline);border-radius:12px;padding:10px 12px;color:var(--ink-muted);font-family:var(--font-ui);font-size:12px"/></div>
        </aside>
      </div>`;
  }

  // Alternative A3 / B3: Modular Spatial Studio Grid
  function homeAltBento(isLight = false) {
    return `
      <div style="padding:12px 32px 86px;max-width:1440px;width:100%;margin:0 auto;display:flex;flex-direction:column;gap:14px;flex:1;">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <div><span class="eyebrow">Modular Spatial Grid · Alt 3</span><div class="page-title" style="margin-top:2px">Your Workspace Studio</div></div>
          <button class="btn btn-quiet btn-sm">Reorder tiles (demo)</button>
        </div>
        <div style="display:grid;grid-template-columns:repeat(12,1fr);gap:14px;flex:1;">
          <div class="mat-raised" style="grid-column:span 4;border-radius:20px;padding:20px;display:flex;flex-direction:column;justify-content:space-between;">
            ${A.intelligenceCore(54,'field','idle',true)}
            <div><div class="kpi-val" style="font-size:24px;margin-top:14px">3 signals ready</div><p style="font-size:12px;color:var(--ink-secondary);margin-top:6px">User-resizable studio tiles — higher customization, more card edges than Winner A1.</p></div>
          </div>
          <div class="mat-content" style="grid-column:span 8;border-radius:20px;padding:20px;">
            <div style="display:flex;justify-content:space-between"><span class="label-sm">Revenue pulse</span><span class="kpi-val" style="font-size:28px">€48,920</span></div>
            ${A.areaChart({ h: 165, light: isLight })}
          </div>
          <div class="mat-content" style="grid-column:span 5;border-radius:20px;padding:18px;"><div class="sec-title">Priority Approvals</div><div style="font-size:12.5px;color:var(--ink-secondary);margin-top:10px">1. Pause Instagram campaign<br>2. Archive CRM patient export</div></div>
          <div class="mat-content" style="grid-column:span 4;border-radius:20px;padding:18px;"><div class="sec-title">Fleet Health</div><div class="kpi-val" style="font-size:32px;margin-top:8px">2 / 3 online</div></div>
          <div class="mat-content" style="grid-column:span 3;border-radius:20px;padding:18px;"><div class="sec-title">Next Booking</div><div style="font-size:14px;font-weight:500;margin-top:10px">Thu 16:00</div><div style="font-size:12px;color:var(--ink-muted)">Maya Patel</div></div>
        </div>
      </div>`;
  }

  // Flagships A (Dark) & B (Light)
  window.StarXViews['flagship-a1'] = () => `<div class="stage">${topbar({ showWin: false })}${homeWinnerBody(false)}${crystalDock('home', false, null, 'awaiting_approval')}</div>`;
  window.StarXViews['flagship-a2'] = () => `<div class="stage">${topbar({})}${homeAltSplit(false)}${crystalDock('home', false, null, 'collaborating', 'lattice')}</div>`;
  window.StarXViews['flagship-a3'] = () => `<div class="stage">${topbar({})}${homeAltBento(false)}${crystalDock('home', false, null, 'idle', 'field')}</div>`;
  window.StarXViews['flagship-b1'] = () => `<div class="stage">${topbar({ isLight: true })}${homeWinnerBody(true)}${crystalDock('home', true, null, 'awaiting_approval')}</div>`;
  window.StarXViews['flagship-b2'] = () => `<div class="stage">${topbar({ isLight: true })}${homeAltSplit(true)}${crystalDock('home', true, null, 'collaborating', 'lattice')}</div>`;
  window.StarXViews['flagship-b3'] = () => `<div class="stage">${topbar({ isLight: true })}${homeAltBento(true)}${crystalDock('home', true, null, 'idle', 'field')}</div>`;

  // Flagship C: Mobile Home (390×844) — Priority-First Stack!
  function mobileC1(isLight = false) {
    return `<div class="stage" style="width:390px;height:844px;min-height:844px;margin:0 auto;">
      ${topbar({ compact: true, sync: '2', isLight })}
      <div style="padding:6px 16px 94px;display:flex;flex-direction:column;gap:14px;flex:1;">
        <div>
          <div style="font-size:11px;color:var(--accent-text);font-weight:500;">Apex Dental · 1 escalation</div>
          <h1 style="font-family:var(--font-display);font-weight:500;font-size:24px;letter-spacing:-0.022em;margin-top:2px">Needs your decision</h1>
        </div>
        <!-- 1. URGENT DECISIONS FIRST (NO giant chart burying actions!) -->
        <div class="mat-content" style="border-radius:16px;padding:13px;border-left:2.5px solid var(--accent);display:flex;flex-direction:column;gap:10px;">
          <div>
            <div style="font-size:13.5px;font-weight:500;line-height:1.35">Pause Instagram night campaign during clinic closure</div>
            <div style="font-size:11.5px;color:var(--ink-muted);margin-top:3px">Medium risk · 15m ago · WhatsApp & Ads</div>
          </div>
          <div style="display:flex;gap:8px;"><button class="btn btn-primary" style="flex:1;padding:10px">Approve</button><button class="btn btn-quiet" style="flex:1;padding:10px">Inspect</button></div>
        </div>
        <div class="mat-content" style="border-radius:16px;padding:13px;border-left:2.5px solid var(--warn);display:flex;flex-direction:column;gap:10px;">
          <div>
            <div style="font-size:13.5px;font-weight:500;line-height:1.35">Export patient CRM segment to archive</div>
            <div style="font-size:11.5px;color:var(--ink-muted);margin-top:3px">High risk · 142 contacts · 42m ago</div>
          </div>
          <div style="display:flex;gap:8px;"><button class="btn btn-warn" style="flex:1;padding:10px">Review</button><button class="btn btn-quiet" style="flex:0.8;padding:10px">Reject</button></div>
        </div>
        <!-- 2. Compact AI Brief -->
        <div class="mat-raised" style="border-radius:16px;padding:12px;display:flex;align-items:center;gap:11px;">
          ${A.intelligenceCore(38,'prism','awaiting_approval',true)}
          <div style="flex:1;min-width:0;">
            <div style="font-size:12px;font-weight:500">StarX brief · <span class="mono" style="font-size:10.5px;color:var(--accent-text)">SX-4093</span></div>
            <div style="font-size:11.5px;color:var(--ink-secondary);line-height:1.35">Maya Patel asked to move Thursday to 4 PM.</div>
          </div>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--ink-muted)" stroke-width="2"><path d="m9 18 6-6-6-6"/></svg>
        </div>
        <!-- 3. Compact Metric Ribbon -->
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;">
          ${[['Revenue','€48.9k','+12%'],['Leads','142','24.8%'],['Bookings','28','7 days']].map(([l,v,s]) => `
            <div class="mat-content" style="border-radius:14px;padding:11px 10px;">
              <div style="font-size:10px;color:var(--ink-muted)">${l}</div>
              <div class="kpi-val" style="font-size:18px;margin-top:3px">${v}</div>
              <div style="font-size:10px;color:var(--accent-text)">${s}</div>
            </div>`).join('')}
        </div>
        <!-- 4. Peek of Expandable Revenue Spark-Panel (never pushes urgent actions below fold!) -->
        <div class="mat-content" style="border-radius:16px;padding:12px 14px;flex:1;overflow:hidden;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;"><span style="font-size:12px;font-weight:500">Revenue trend (7d)</span><span style="font-size:10.5px;color:var(--accent-text)">Expand</span></div>
          ${A.areaChart({ h: 86, light: isLight })}
        </div>
      </div>
      ${phoneDock('home', isLight)}
    </div>`;
  }
  window.StarXViews['flagship-c1'] = () => mobileC1(false);
  window.StarXViews['flagship-c1-light'] = () => mobileC1(true);

  window.StarXViews['flagship-c2'] = () => `<div class="stage" style="width:390px;height:844px;min-height:844px;margin:0 auto;">
    ${topbar({ compact: true, sync: '2' })}
    <div style="padding:18px 18px 94px;display:flex;flex-direction:column;align-items:center;gap:18px;text-align:center;">
      <span class="eyebrow">Alt 2 · AI Brief First</span>
      ${A.intelligenceCore(92,'lattice','listening',true)}
      <h1 style="font-family:var(--font-display);font-weight:500;font-size:24px;line-height:1.18">3 items need you today.</h1>
      <p style="font-size:13px;color:var(--ink-secondary);line-height:1.5">Maya’s reschedule on WhatsApp, 1 campaign pause, and 1 CRM export review.</p>
      <div class="mat-content" style="width:100%;border-radius:16px;padding:14px;text-align:left;display:flex;flex-direction:column;gap:8px;">
        <div style="font-size:13px;font-weight:500">Pause Instagram night campaign</div>
        <button class="btn btn-primary" style="width:100%">Review queue (2)</button>
      </div>
      <div class="mat-raised" style="width:100%;border-radius:999px;padding:11px 16px;display:flex;justify-content:space-between;align-items:center;color:var(--ink-muted);font-size:12.5px"><span>Ask StarX anything…</span><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M7 17 17 7M9 7h8v8"/></svg></div>
    </div>
    ${phoneDock('home', false, 'listening')}
  </div>`;

  window.StarXViews['flagship-c3'] = () => `<div class="stage" style="width:390px;height:844px;min-height:844px;margin:0 auto;">
    ${topbar({ compact: true, sync: '2' })}
    <div style="padding:10px 16px 94px;display:flex;flex-direction:column;gap:12px;">
      <span class="eyebrow">Alt 3 · Metrics First (Rejected — buries actions)</span>
      <div class="kpi-val" style="font-size:38px">€48,920</div>
      <div class="mat-content" style="border-radius:16px;padding:12px">${A.areaChart({ h: 170 })}</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
        <div class="mat-content" style="border-radius:14px;padding:12px"><div class="label-sm">Leads</div><div class="kpi-val" style="font-size:22px">142</div></div>
        <div class="mat-content" style="border-radius:14px;padding:12px"><div class="label-sm">Bookings</div><div class="kpi-val" style="font-size:22px">28</div></div>
      </div>
      <div class="mat-content" style="border-radius:14px;padding:12px;color:var(--ink-muted);font-size:12px">Urgent approvals pushed toward bottom edge — rejected in favor of C1.</div>
    </div>
    ${phoneDock('home')}
  </div>`;

  // Medium 700px Foldable/Tablet — ZERO truncated approvals!
  window.StarXViews['medium-700'] = () => `<div class="stage" style="width:700px;height:900px;min-height:900px;margin:0 auto;display:grid;grid-template-columns:64px 1fr;">
    <nav class="mat-crystal" style="margin:12px 0 12px 10px;border-radius:22px;display:flex;flex-direction:column;align-items:center;justify-content:space-between;padding:14px 0;">
      <div style="display:flex;flex-direction:column;gap:14px;">
        ${['home','inbox','crm','calendar','workforce','analytics'].map((id,i)=>`<div style="padding:6px;border-radius:10px;background:${i===0?'var(--surface-hover)':'transparent'}">${A.moduleIcon(id,22,{active:i===0})}</div>`).join('')}
      </div>
      <div style="display:flex;flex-direction:column;gap:12px;align-items:center;">
        ${A.intelligenceCore(32,'prism','awaiting_approval',true)}
        ${A.moduleIcon('settings',22)}
      </div>
    </nav>
    <div style="display:flex;flex-direction:column;">
      ${topbar({ workspace: 'Apex Dental Studio', sync: '2', compact: true })}
      <div style="padding:10px 22px 24px;display:flex;flex-direction:column;gap:14px;">
        <h1 class="page-title">Apex Dental Studio</h1>
        <!-- Decisions ALWAYS wrap cleanly on medium widths (zero truncation!) -->
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
          <div class="mat-content" style="border-radius:16px;padding:14px;border-left:2px solid var(--accent);display:flex;flex-direction:column;gap:10px;">
            <div style="font-size:13px;font-weight:500;line-height:1.4">Pause Instagram night campaign during clinic closure</div>
            <div style="font-size:11px;color:var(--ink-muted)">Medium risk · 15m ago</div>
            <div style="display:flex;gap:8px;margin-top:auto"><button class="btn btn-primary btn-sm">Approve</button><button class="btn btn-quiet btn-sm">Inspect</button></div>
          </div>
          <div class="mat-content" style="border-radius:16px;padding:14px;border-left:2px solid var(--warn);display:flex;flex-direction:column;gap:10px;">
            <div style="font-size:13px;font-weight:500;line-height:1.4">Export patient CRM segment to archive</div>
            <div style="font-size:11px;color:var(--ink-muted)">High risk · 142 contacts · 42m ago</div>
            <div style="display:flex;gap:8px;margin-top:auto"><button class="btn btn-warn btn-sm">Review</button><button class="btn btn-quiet btn-sm">Reject</button></div>
          </div>
        </div>
        <div class="mat-content" style="border-radius:18px;padding:18px;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
            <div><span class="label-sm">Revenue (7 days)</span><div class="kpi-val" style="font-size:30px">€48,920</div></div>
            <div style="display:flex;gap:6px;"><div class="seg"><button class="active">7d</button><button>30d</button></div><button class="btn btn-quiet btn-sm">Table</button></div>
          </div>
          ${A.areaChart({ h: 158, showYAxis: true })}
          <div style="display:flex;justify-content:space-between;font-size:10.5px;color:var(--ink-muted);padding:6px 0 0 48px;" class="tnum"><span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span><span>Sun</span></div>
        </div>
        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:12px;">
          ${[['Leads','142'],['Bookings','28'],['Threads','4'],['AI active','2']].map(([l,v])=>`<div class="mat-content" style="border-radius:14px;padding:13px"><div class="label-sm">${l}</div><div class="kpi-val" style="font-size:22px;margin-top:3px">${v}</div></div>`).join('')}
        </div>
        <!-- Fill bottom band cleanly on 700×900 tablet/foldable -->
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
          <div class="mat-raised" style="border-radius:16px;padding:14px;display:flex;flex-direction:column;gap:8px;">
            <div style="display:flex;align-items:center;gap:9px;">${A.intelligenceCore(30,'prism','idle',false)}<span class="sec-title">Morning brief</span></div>
            <p style="font-size:12px;color:var(--ink-secondary);line-height:1.45">Maya Patel requested Thu 4 PM reschedule on WhatsApp. Unpaid order <span class="mono">SX-4093</span> (€1,250).</p>
            <button class="btn btn-quiet btn-sm" style="align-self:flex-start;margin-top:auto">Open thread</button>
          </div>
          <div class="mat-content" style="border-radius:16px;padding:14px;display:flex;flex-direction:column;gap:8px;">
            <span class="sec-title">Recent conversations</span>
            ${[['Maya Patel','Reschedule to 4 PM?','WhatsApp'],['Lukas Weber','Confirmed Fri 10:30','Instagram'],['Aisha Khan','Allianz coverage?','Web']].map(([n,m,c])=>`<div style="display:flex;justify-content:space-between;font-size:12px;padding:4px 0;border-bottom:0.75px solid var(--line-hairline);"><span><strong>${n}</strong> · <span style="color:var(--ink-muted)">${m}</span></span><span style="font-size:10px;color:var(--ink-muted)">${c}</span></div>`).join('')}
          </div>
        </div>
      </div>
    </div>
  </div>`;

  // Mobile Density Trio
  window.StarXViews['flagship-c-density'] = () => `<div class="stage" style="padding:28px 36px;gap:18px;">
    <div style="display:flex;justify-content:space-between;align-items:flex-end;"><div><span class="eyebrow">Flagship C · Density System</span><h1 class="page-title" style="margin-top:4px">Mobile Home — Compact / Comfortable / Spacious</h1></div><span class="badge badge-neutral">390×844 archetypes</span></div>
    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:24px;flex:1;align-items:center;">
      ${[['Compact (0.88x)', 'Dense triage · 3 approvals visible', '10px', '9px'],['Comfortable (1.0x — Default)', 'Balanced touch ergonomics · 48dp min', '14px', '13px'],['Spacious (1.14x)', 'Relaxed executive reading rhythm', '20px', '17px']].map(([t,d,g,p]) => `
        <div class="mat-content" style="border-radius:26px;padding:16px;display:flex;flex-direction:column;gap:${g};height:620px;">
          <div style="display:flex;justify-content:space-between;align-items:center;"><span style="font-weight:600;font-size:12.5px">${t}</span><span class="badge badge-ok">Touch ≥48dp</span></div>
          <div style="font-size:11px;color:var(--ink-muted)">${d}</div>
          <div class="mat-raised" style="border-radius:14px;padding:${p};border-left:2px solid var(--accent)"><div style="font-size:12.5px;font-weight:500">Pause Instagram night campaign</div><div style="display:flex;gap:6px;margin-top:8px"><button class="btn btn-primary btn-sm">Approve</button><button class="btn btn-quiet btn-sm">Inspect</button></div></div>
          <div class="mat-raised" style="border-radius:14px;padding:${p};border-left:2px solid var(--warn)"><div style="font-size:12.5px;font-weight:500">Export patient CRM segment</div><div style="display:flex;gap:6px;margin-top:8px"><button class="btn btn-warn btn-sm">Review</button></div></div>
          <div class="mat-raised" style="border-radius:14px;padding:${p};display:flex;align-items:center;gap:10px">${A.intelligenceCore(30,'prism','idle',false)}<div style="font-size:12px">Morning brief ready</div></div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:${g}"><div class="mat-raised" style="border-radius:12px;padding:${p}"><div class="label-sm">Revenue</div><div class="kpi-val" style="font-size:20px">€48.9k</div></div><div class="mat-raised" style="border-radius:12px;padding:${p}"><div class="label-sm">Bookings</div><div class="kpi-val" style="font-size:20px">28</div></div></div>
        </div>`).join('')}
    </div>
  </div>`;

  // Flagship D: StarX Intelligence Workspace (NOT a bare simulation form!)
  window.StarXViews['flagship-d1'] = (isLight = false) => `<div class="stage">
    ${topbar({ isLight })}
    <div style="display:grid;grid-template-columns:250px 1fr 310px;gap:20px;flex:1;padding:10px 32px 86px;max-width:1440px;width:100%;margin:0 auto;">
      <!-- Left: Context Threads & Observable Run History -->
      <aside class="mat-content" style="border-radius:20px;padding:16px;display:flex;flex-direction:column;gap:12px;">
        <div style="display:flex;justify-content:space-between;align-items:center;"><span class="sec-title">Threads</span><button class="btn btn-quiet btn-sm">+ New</button></div>
        ${[['Implant pricing reply','Active · 2 citations',true],['Thursday reschedule check','Completed · 10:12',false],['Allianz coverage summary','Completed · yesterday',false]].map(([t,s,a])=>`
          <div style="padding:10px;border-radius:12px;background:${a?'var(--surface-hover)':'transparent'};border:0.75px solid ${a?'var(--line-strong)':'transparent'}">
            <div style="font-size:12.5px;font-weight:500">${t}</div>
            <div style="font-size:10.5px;color:var(--ink-muted);margin-top:2px">${s}</div>
          </div>`).join('')}
        <div class="hairline-h" style="margin-top:auto"></div>
        <div class="eyebrow">Capability boundaries</div>
        <div style="display:flex;flex-direction:column;gap:5px;font-size:11px;color:var(--ink-muted);">
          <span>Voice input · Not enabled</span>
          <span>Image / file attach · Not enabled</span>
          <span>Memory editing · Not enabled</span>
        </div>
      </aside>

      <!-- Center: Conversational Evidence Studio -->
      <main style="display:flex;flex-direction:column;gap:14px;">
        <div style="display:flex;align-items:center;justify-content:space-between;">
          <div style="display:flex;align-items:center;gap:12px;">
            ${A.intelligenceCore(46,'prism','processing',true)}
            <div>
              <h1 style="font-family:var(--font-display);font-weight:500;font-size:21px;letter-spacing:-0.02em">StarX Intelligence</h1>
              <div style="font-size:11.5px;color:var(--accent-text)">Simulation preview · zero customer messages sent</div>
            </div>
          </div>
          <div class="seg"><button class="active">Prism</button><button>Lattice</button><button>Field</button><button>Aperture</button></div>
        </div>

        <div style="flex:1;display:flex;flex-direction:column;gap:14px;overflow:hidden;">
          <!-- User prompt bubble -->
          <div style="align-self:flex-end;max-width:74%;padding:12px 15px;border-radius:16px 16px 4px 16px;" class="mat-raised">
            <div style="font-size:10px;color:var(--ink-muted);margin-bottom:4px">Simulated customer message · WhatsApp</div>
            <div style="font-size:13px;line-height:1.45">Can you share pricing and installment options for dental implants, and confirm if Thursday 4 PM is open?</div>
          </div>

          <!-- Observable Execution Step Rail (NOT hidden chain-of-thought!) -->
          <div class="mat-content" style="border-radius:16px;padding:12px 14px;display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
            <span class="badge badge-ok"><span class="badge-dot"></span>1. Grounded (2 docs)</span>
            <span class="badge badge-ok"><span class="badge-dot"></span>2. Calendar checked</span>
            <span class="badge badge-warn"><span class="badge-dot"></span>3. Policy gate: pricing</span>
            <span class="badge badge-info"><span class="badge-dot"></span>4. Draft ready</span>
            <button class="btn btn-ghost btn-sm" style="margin-left:auto">Retry</button>
          </div>

          <!-- Structured Cited Assistant Response -->
          <div class="mat-content" style="border-radius:20px;padding:18px;display:flex;flex-direction:column;gap:12px;border-left:2px solid var(--accent)">
            <div style="display:flex;justify-content:space-between;align-items:center;"><span style="font-size:12px;font-weight:500">Draft reply preview</span><span class="badge badge-info">Human approval required</span></div>
            <p style="font-size:13.5px;line-height:1.6;color:var(--ink-primary)">Single dental implants start at <strong>€1,850</strong> including diagnostics<span class="badge badge-neutral mono" style="padding:1px 6px;font-size:10px;margin-left:3px">[1]</span>. Interest-free installments are available over 6 or 12 months upon clinic approval<span class="badge badge-neutral mono" style="padding:1px 6px;font-size:10px;margin-left:3px">[1]</span>. Thursday at <strong>4:00 PM CET</strong> is available with Dr. Alvarez<span class="badge badge-neutral mono" style="padding:1px 6px;font-size:10px;margin-left:3px">[2]</span>.</p>
            <div style="display:flex;gap:8px;padding-top:4px;">
              <button class="btn btn-primary btn-sm">Send to Maya draft</button>
              <button class="btn btn-quiet btn-sm">Shorten tone</button>
              <button class="btn btn-ghost btn-sm">Copy</button>
            </div>
          </div>
        </div>

        <!-- Rich Composer -->
        <div class="mat-frost" style="border-radius:20px;padding:12px 14px;display:flex;align-items:center;gap:10px;">
          <input readonly value="Try another message, ask about policies, or preview an agent reply…" style="flex:1;background:transparent;border:none;color:var(--ink-muted);font-family:var(--font-ui);font-size:13px;outline:none"/>
          <button class="btn btn-quiet btn-sm" style="gap:5px"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>Sources (2)</button>
          <button class="btn btn-primary btn-sm">Preview</button>
        </div>
      </main>

      <!-- Right: Sources & Linked Records Drawer -->
      <aside class="mat-content" style="border-radius:20px;padding:16px;display:flex;flex-direction:column;gap:14px;">
        <span class="eyebrow">Cited sources</span>
        ${[['[1]','Implant Pricing Guide 2027','Customer policy · updated 24 Dec','Verified'],['[2]','Dr. Alvarez Calendar','Europe/Berlin · Thu 16:00 open','Live slot']].map(([n,t,s,b])=>`
          <div class="mat-raised" style="border-radius:14px;padding:12px;display:flex;flex-direction:column;gap:4px;">
            <div style="display:flex;justify-content:space-between"><span class="mono" style="font-size:10.5px;color:var(--accent-text)">${n}</span><span class="badge badge-ok" style="padding:1px 6px;font-size:9.5px">${b}</span></div>
            <div style="font-size:12.5px;font-weight:500">${t}</div>
            <div style="font-size:11px;color:var(--ink-muted)">${s}</div>
          </div>`).join('')}
        <div class="hairline-h"></div>
        <span class="eyebrow">Linked customer context</span>
        <div class="mat-raised" style="border-radius:14px;padding:12px;">
          <div style="font-size:12.5px;font-weight:500">Maya Patel · Lead score 92</div>
          <div style="font-size:11px;color:var(--ink-muted);margin-top:3px">Open order SX-4093 · €1,250 unpaid</div>
        </div>
      </aside>
    </div>
    ${crystalDock('apps', isLight, null, 'processing', 'prism')}
  </div>`;

  // Flagship D Alt 2 & 3
  window.StarXViews['flagship-d2'] = () => `<div class="stage">${topbar({})}<div class="board-pad" style="align-items:center;justify-content:center;text-align:center;gap:20px;">
    <span class="eyebrow">Alt 2 · Spatial Canvas Focus</span>
    ${A.intelligenceCore(148,'field','processing',true)}
    <h1 class="hero-title" style="max-width:560px">Ask across inbox, CRM, calendar, and knowledge.</h1>
    <div style="display:flex;gap:10px;"><span class="btn btn-quiet">Implant pricing</span><span class="btn btn-quiet">Reschedule Thu 4 PM</span><span class="btn btn-quiet">Summarize escalations</span></div>
    <div class="mat-frost" style="width:100%;max-width:680px;border-radius:999px;padding:14px 20px;display:flex;justify-content:space-between;align-items:center;"><span style="color:var(--ink-muted);font-size:13.5px">Start a grounded simulation…</span><button class="btn btn-primary btn-sm">Run</button></div>
  </div>${crystalDock('apps',false,null,'processing','field')}</div>`;

  window.StarXViews['flagship-d3'] = () => `<div class="stage">${topbar({})}<div class="board-pad" style="display:grid;grid-template-columns:1fr 1fr;gap:24px;">
    <div style="display:flex;flex-direction:column;gap:14px;"><span class="eyebrow">Alt 3 · Split Command Stream</span><h1 class="page-title">Prompt & live execution</h1><div class="mat-content" style="border-radius:16px;padding:18px;flex:1;color:var(--ink-secondary);font-size:13px">Side-by-side developer-style split between input prompts on left and structured JSON/text output on right.</div></div>
    <div style="display:flex;flex-direction:column;gap:14px;"><span class="eyebrow">Structured Output</span><div class="mat-content mono" style="border-radius:16px;padding:18px;flex:1;font-size:12px;color:var(--accent-text);line-height:1.7">{<br>&nbsp;&nbsp;"status": "grounded",<br>&nbsp;&nbsp;"sources": ["Implant Pricing 2027", "Calendar"],<br>&nbsp;&nbsp;"requiresApproval": true<br>}</div></div>
  </div>${crystalDock('apps',false,null,'executing','lattice')}</div>`;

  // StarX Intelligence Identity Sheet (5 Original Forms × 10 Observable States — ZERO golden Saturn!)
  window.StarXViews['intelligence-identities'] = () => {
    const forms = [
      ['prism','Crystal Prism (Default)','Primary OS companion'],
      ['lattice','Harmonic Lattice','Multi-source reasoning'],
      ['field','Harmonic Field','Co-planar ambient presence'],
      ['symbol','Aperture Mark','Minimal compact launcher'],
      ['agent','Agent Polyhedron','Digital employee identity']
    ];
    const states = [['idle','Idle'],['listening','Listening'],['processing','Processing'],['executing','Executing'],['collaborating','Collaborating'],['awaiting_approval','Awaiting approval'],['completed','Completed'],['interrupted','Interrupted'],['error','Error'],['speaking','Speaking']];
    return `<div class="stage"><div class="board-pad" style="padding:28px 36px;">
      <div class="board-title-bar">
        <div><span class="eyebrow">Material 5 · StarX Intelligence Identity</span><h1 class="page-title" style="margin-top:4px">5 Architectural Forms × 10 Observable States</h1></div>
        <span class="badge badge-ok">Zero golden planet · zero hidden CoT</span>
      </div>
      <div style="display:grid;grid-template-columns:repeat(5,1fr);gap:14px;">
        ${forms.map(([f,lbl,role], idx)=>`<div class="mat-content" style="border-radius:20px;padding:20px;display:flex;flex-direction:column;align-items:center;gap:12px;${idx===0?'border-color:var(--accent-line)':''}">
          ${A.intelligenceCore(92, f, idx===0?'processing':'idle', true)}
          <div style="font-size:13px;font-weight:500">${lbl}</div>
          <div style="font-size:10.5px;color:var(--ink-muted)">${role}</div>
        </div>`).join('')}
      </div>
      <div class="hairline-h"></div>
      <span class="eyebrow">All 10 Observable Execution States (Prism flagship form)</span>
      <div style="display:grid;grid-template-columns:repeat(5,1fr);gap:12px;">
        ${states.map(([st,lbl])=>`<div class="mat-raised" style="border-radius:16px;padding:16px;display:flex;flex-direction:column;align-items:center;gap:8px;">
          ${A.intelligenceCore(58, 'prism', st, true)}
          <span style="font-size:12px;font-weight:500">${lbl}</span>
        </div>`).join('')}
      </div>
    </div></div>`;
  };
})();
