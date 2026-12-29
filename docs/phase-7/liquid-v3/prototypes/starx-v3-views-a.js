/* =====================================================================
   STARX LIQUID V3 — VIEWS PART A (Pass 2 Audited & Remediated)
   Workstreams A (3 Desktop Concepts + Shell), C (6 AI Modes),
   E (Personalization Studio), G (Asset System + 5×10 Core Matrix)
   Consumes shared window.StarXShell (zero shell drift!).
   ===================================================================== */
window.StarXViews = window.StarXViews || {};

(() => {
  const A = window.StarXAssets;
  const S = window.StarXShell;
  const isLight = S.isLight;
  const topbar = S.topbar;
  const crystalDock = S.crystalDock;

  // Helper: populated CRM background reused by c1 Ambient & c6 PiP (no empty stubs!)
  function crmTableRows(light) {
    const rows = [
      ['Maya Patel','Qualified','WhatsApp',92,'€3,200','ok'],
      ['Noah Berg','Proposal','Web Chat',84,'€1,850','info'],
      ['Aisha Khan','Follow-up','Instagram',71,'€950','warn'],
      ['Lukas Weber','Booked','Referral',96,'€380','ok'],
      ['Sofia Rossi','New Lead','Instagram',63,'€1,250','neutral'],
      ['Daniel Kim','Qualified','WhatsApp',88,'€2,400','ok']
    ];
    return rows.map(([n,st,src,sc,v,c],i) => `<tr style="border-bottom:0.75px solid var(--line-hairline);background:${i===0?'var(--accent-soft)':'transparent'};">
      <td style="padding:12px 16px;font-weight:500">${n}</td>
      <td><span class="badge badge-${c}"><span class="badge-dot"></span>${st}</span></td>
      <td style="color:var(--ink-muted)">${src}</td>
      <td><div style="display:flex;align-items:center;gap:6px;"><div style="width:54px;height:5px;border-radius:99px;background:var(--surface-hover)"><div style="width:${sc}%;height:100%;border-radius:99px;background:var(--accent)"></div></div><span class="mono tnum" style="font-size:11px">${sc}</span></div></td>
      <td class="mono tnum" style="text-align:right;padding-right:16px">${v}</td>
    </tr>`).join('');
  }

  // ===================================================================
  // WORKSTREAM A — 3 DISTINCT DESKTOP DASHBOARD CONCEPTS (Dark & Light)
  // ===================================================================
  window.StarXViews['home-bento'] = () => {
    const l = isLight();
    return `<div class="stage">
    ${topbar('Apex Dental Studio', { sync: '2 pending sync' })}
    <div class="bento-grid">
      <section class="mat-raised span-4" style="border-radius:22px;padding:18px;display:flex;flex-direction:column;justify-content:space-between;gap:12px;">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;">
          <div>
            <span class="eyebrow display-light" style="color:var(--accent-text)">Thursday, 24 Dec 2026</span>
            <h1 class="page-title" style="font-size:25px;margin-top:3px">Good afternoon, Elena.</h1>
          </div>
          ${A.intelligenceCore(48,'prism','awaiting_approval',true,l)}
        </div>
        <p style="font-size:12.5px;line-height:1.5;color:var(--ink-secondary)">Maya Patel requested Thu 16:00 CET reschedule on WhatsApp. Unpaid order <span class="mono" style="color:var(--ink-primary)">SX-4093</span> (€1,250) awaits deposit link.</p>
        <div style="padding:10px 12px;border-radius:12px;background:var(--surface-content);border:0.75px solid var(--line-hairline);display:flex;justify-content:space-between;font-size:10.5px;">
          <span style="display:flex;align-items:center;gap:5px;"><span style="width:6px;height:6px;border-radius:99px;background:var(--ok)"></span>WhatsApp</span>
          <span style="display:flex;align-items:center;gap:5px;"><span style="width:6px;height:6px;border-radius:99px;background:var(--ok)"></span>Instagram</span>
          <span style="display:flex;align-items:center;gap:5px;"><span style="width:6px;height:6px;border-radius:99px;background:var(--info)"></span>Web Chat</span>
        </div>
        <div style="display:flex;gap:8px;align-items:center;">
          <button type="button" class="btn btn-primary btn-sm">Ask StarX</button>
          <button type="button" class="btn btn-quiet btn-sm">Open brief</button>
          <span style="margin-left:auto;font-size:10px;color:var(--ink-muted)">3 channels · 2 workflows</span>
        </div>
      </section>

      <section class="mat-content span-5" style="border-radius:22px;padding:18px;display:flex;flex-direction:column;gap:8px;">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;">
          <div>
            <span class="label-sm">Revenue · rolling 7 days (exact daily sum)</span>
            <div style="display:flex;align-items:baseline;gap:10px;margin-top:2px;">
              <span class="kpi-val kpi-strong" style="font-size:38px;line-height:1">€48,920</span>
              <span class="badge badge-ok"><span class="badge-dot"></span>+12.4%</span>
            </div>
          </div>
          <div style="display:flex;gap:5px;"><div class="seg"><button type="button" class="active">7d</button><button type="button">30d</button></div><button type="button" class="btn btn-quiet btn-sm">Table</button></div>
        </div>
        ${A.areaChart({ h: 120, light: l, showYAxis: true })}
        <div style="display:flex;justify-content:space-between;font-size:10px;color:var(--ink-muted);padding-left:46px;" class="tnum"><span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span><span>Sun</span></div>
      </section>

      <section class="mat-content span-3" style="border-radius:22px;padding:16px 18px;display:flex;flex-direction:column;align-items:center;justify-content:space-between;text-align:center;">
        <div style="width:100%;display:flex;justify-content:space-between;align-items:center;"><span class="sec-title">Business Health</span><span class="badge badge-ok">Strong</span></div>
        ${A.healthGauge(88, 108)}
        <div style="width:100%;display:grid;grid-template-columns:1fr 1fr;gap:6px;font-size:10.5px;color:var(--ink-muted);">
          <div style="text-align:left">SLA reply: <strong class="tnum" style="color:var(--ink-primary)">1m 42s</strong></div>
          <div style="text-align:right">Uptime: <strong class="tnum" style="color:var(--ink-primary)">99.4%</strong></div>
        </div>
      </section>

      <section class="mat-content span-5" style="border-radius:22px;padding:16px 18px;display:flex;flex-direction:column;gap:10px;">
        <div style="display:flex;justify-content:space-between;align-items:center;"><span class="sec-title">Decision Centre</span><span class="badge badge-warn"><span class="badge-dot"></span>2 pending</span></div>
        <div style="padding:11px 13px;border-radius:14px;background:var(--surface-raised);border-left:2.5px solid var(--accent);display:flex;justify-content:space-between;align-items:center;gap:10px;">
          <div><div style="font-size:12.5px;font-weight:500">Pause Instagram night campaign</div><div style="font-size:10.5px;color:var(--ink-muted)">Medium risk · clinic closure · 15m ago</div></div>
          <div style="display:flex;gap:6px;"><button type="button" class="btn btn-primary btn-sm">Approve</button><button type="button" class="btn btn-quiet btn-sm">Inspect</button></div>
        </div>
        <div style="padding:11px 13px;border-radius:14px;background:var(--surface-raised);border-left:2.5px solid var(--warn);display:flex;justify-content:space-between;align-items:center;gap:10px;">
          <div><div style="font-size:12.5px;font-weight:500">Export patient CRM segment</div><div style="font-size:10.5px;color:var(--ink-muted)">High risk · 142 contacts · 42m ago</div></div>
          <div style="display:flex;gap:6px;"><button type="button" class="btn btn-warn btn-sm">Review</button><button type="button" class="btn btn-quiet btn-sm">Reject</button></div>
        </div>
      </section>

      <section class="mat-content span-4" style="border-radius:22px;padding:16px 18px;display:flex;flex-direction:column;gap:11px;">
        <div style="display:flex;justify-content:space-between;align-items:center;"><span class="sec-title">AI Workforce</span><span style="font-size:11px;color:var(--ink-muted)">2 active · 1 waiting</span></div>
        ${[['clara','Clara · Reception','14 bookings today','executing','Active','ok'],['atlas','Atlas · Follow-up','Campaign gate','awaiting_approval','Waiting','warn'],['nova','Nova · Billing','Paused by owner','interrupted','Paused','neutral']].map(([k,n,s,st,b,t])=>`
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <div style="display:flex;align-items:center;gap:9px;">${A.agentAvatar(k,30,st,l)}<div><div style="font-size:12.5px;font-weight:500">${n}</div><div style="font-size:10.5px;color:var(--ink-muted)">${s}</div></div></div>
            <span class="badge badge-${t}"><span class="badge-dot"></span>${b}</span>
          </div>`).join('')}
      </section>

      <section class="mat-content span-3" style="border-radius:22px;padding:16px 18px;display:flex;flex-direction:column;justify-content:space-between;gap:10px;">
        <span class="sec-title">Operational Pulse</span>
        <div style="display:flex;flex-direction:column;gap:9px;font-size:11.5px;">
          ${[['10:14','Maya escalation flagged','var(--warn)'],['10:02','Clara confirmed Lukas','var(--ok)'],['09:48','Night rule paused ads','var(--info)']].map(([t,d,c])=>`<div style="display:flex;align-items:center;gap:8px;"><span style="width:5.5px;height:5.5px;border-radius:99px;background:${c}"></span><span class="mono tnum" style="font-size:10px;color:var(--ink-muted)">${t}</span><span style="color:var(--ink-secondary)">${d}</span></div>`).join('')}
        </div>
        <div style="padding:8px 10px;border-radius:11px;background:var(--surface-raised);display:flex;justify-content:space-between;align-items:center;font-size:10.5px;">
          <span style="color:var(--ink-muted)">Predictive Forecast</span>
          <span class="badge badge-neutral" style="font-size:10px;padding:1px 6px">Not enabled</span>
        </div>
      </section>

      <section class="mat-content span-5" style="border-radius:20px;padding:14px 18px;display:flex;flex-direction:column;gap:8px;">
        <div style="display:flex;justify-content:space-between;align-items:center;"><span class="sec-title">Priority Conversations</span><span style="font-size:11px;color:var(--accent-text)">Open Inbox</span></div>
        <div style="display:grid;grid-template-columns:1fr auto;gap:5px 10px;font-size:12px;">
          <span><strong style="color:var(--ink-primary)">Maya Patel</strong> · Reschedule to 4 PM?</span><span style="color:var(--ink-muted);font-size:10.5px">WhatsApp</span>
          <span><strong style="color:var(--ink-primary)">Lukas Weber</strong> · Confirmed Thu 10:30</span><span style="color:var(--ink-muted);font-size:10.5px">Instagram</span>
          <span><strong style="color:var(--ink-primary)">Aisha Khan</strong> · Allianz coverage?</span><span style="color:var(--ink-muted);font-size:10.5px">Web Chat</span>
        </div>
      </section>
      <section class="mat-content span-4" style="border-radius:20px;padding:14px 18px;display:flex;flex-direction:column;gap:8px;">
        <div style="display:flex;justify-content:space-between;align-items:center;"><span class="sec-title">Upcoming Schedule</span><span style="font-size:11px;color:var(--ink-muted)">Dec 24–28</span></div>
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;">
          ${[['THU 24','10:30','Lukas W.'],['THU 24','16:00','Maya P.'],['MON 28','14:00','Noah B.']].map(([d,t,p])=>`<div class="mat-raised" style="border-radius:11px;padding:8px 9px;"><div class="mono" style="font-size:10px;color:var(--accent-text)">${d}</div><div class="tnum" style="font-size:10.5px;color:var(--ink-muted)">${t}</div><div style="font-size:11.5px;font-weight:500;margin-top:2px">${p}</div></div>`).join('')}
        </div>
      </section>
      <section class="mat-raised span-3" style="border-radius:20px;padding:14px 18px;display:flex;flex-direction:column;justify-content:space-between;">
        <div style="display:flex;justify-content:space-between;font-size:11px;color:var(--ink-muted);"><span>Quick Metrics</span><span class="mono">Owner Layout</span></div>
        <div style="display:flex;gap:16px;align-items:baseline;">
          <div><div class="kpi-val" style="font-size:22px">142</div><div style="font-size:10px;color:var(--ink-muted)">Leads</div></div>
          <div><div class="kpi-val" style="font-size:22px">28</div><div style="font-size:10px;color:var(--ink-muted)">Bookings</div></div>
          <div><div class="kpi-val" style="font-size:22px">4</div><div style="font-size:10px;color:var(--ink-muted)">Threads</div></div>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;"><span style="font-size:10.5px;color:var(--ink-muted)">Drag / resize ready</span><button type="button" class="btn btn-quiet btn-sm">Customize</button></div>
      </section>
    </div>
    ${crystalDock('home', null, 'awaiting_approval', 'prism')}
  </div>`;
  };

  window.StarXViews['home-command'] = () => {
    const l = isLight();
    return `<div class="stage">
    ${topbar('Adaptive Command Workspace', { sync: '2 pending' })}
    <div style="display:grid;grid-template-columns:300px 1fr 290px;gap:18px;flex:1;padding:10px 28px 82px;max-width:1440px;width:100%;margin:0 auto;">
      <aside style="display:flex;flex-direction:column;gap:14px;">
        <span class="eyebrow">Alt 2 · Command Stream</span>
        <div class="mat-raised" style="border-radius:18px;padding:14px;display:flex;flex-direction:column;gap:10px;">
          <div style="display:flex;align-items:center;gap:10px;">${A.intelligenceCore(36,'lattice','processing',true,l)}<strong>Live Command Brief</strong></div>
          <p style="font-size:12.5px;color:var(--ink-secondary);line-height:1.45">2 decisions pending, 1 WhatsApp escalation, revenue €48,920 (+12.4%).</p>
        </div>
        <div class="mat-content" style="border-radius:16px;padding:13px;border-left:2.5px solid var(--accent)"><div style="font-size:12.5px;font-weight:500">Pause IG night campaign</div><div style="display:flex;gap:6px;margin-top:8px"><button type="button" class="btn btn-primary btn-sm">Approve</button><button type="button" class="btn btn-quiet btn-sm">Inspect</button></div></div>
        <div class="mat-content" style="border-radius:16px;padding:13px;border-left:2.5px solid var(--warn)"><div style="font-size:12.5px;font-weight:500">Export CRM segment</div><div style="display:flex;gap:6px;margin-top:8px"><button type="button" class="btn btn-warn btn-sm">Review</button><button type="button" class="btn btn-quiet btn-sm">Reject</button></div></div>
      </aside>
      <main class="mat-content" style="border-radius:22px;padding:22px;display:flex;flex-direction:column;gap:16px;">
        <div style="display:flex;justify-content:space-between;align-items:flex-end;"><div><span class="eyebrow">Expandable Focus Stage</span><div class="kpi-val" style="font-size:44px">€48,920</div></div><span class="badge badge-ok">+12.4% · 7 days</span></div>
        ${A.areaChart({ h: 290, light: l, showYAxis: true })}
        <div style="display:flex;justify-content:space-between;font-size:10.5px;color:var(--ink-muted);padding-left:46px"><span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span><span>Sun</span></div>
        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-top:auto;padding-top:14px;border-top:0.75px solid var(--line-hairline);">
          ${[['Open Leads','142','+18%'],['Bookings','28','next 7d'],['Active Threads','4','1 SLA'],['Uptime','99.4%','healthy']].map(([lb,v,s])=>`<div class="mat-raised" style="border-radius:14px;padding:12px 14px;"><div class="label-sm">${lb}</div><div class="kpi-val" style="font-size:24px;margin-top:2px">${v}</div><div class="mono" style="font-size:10px;color:var(--accent-text);margin-top:2px">${s}</div></div>`).join('')}
        </div>
      </main>
      <aside class="mat-frost" style="border-radius:22px;padding:18px;display:flex;flex-direction:column;gap:12px;">
        <div style="display:flex;justify-content:space-between;align-items:center;"><span class="sec-title">Detachable Inspector</span><span class="mono" style="font-size:10px;color:var(--ink-muted)">Pop out</span></div>
        ${A.healthGauge(88, 96)}
        <div style="font-size:12px;color:var(--ink-secondary);line-height:1.5">High focus on a single active chart or document; trades away multi-widget density of Concept 1 Bento.</div>
        <div class="hairline-h"></div>
        <span class="eyebrow">Active Context</span>
        <div style="font-size:11.5px;color:var(--ink-secondary);line-height:1.5">• Maya Patel (WhatsApp)<br>• Order <span class="mono">SX-4093</span> · €1,250<br>• Dr. Alvarez · Thu 16:00</div>
      </aside>
    </div>
    ${crystalDock('home', null, 'processing', 'lattice')}
  </div>`;
  };

  window.StarXViews['home-canvas'] = () => {
    const l = isLight();
    return `<div class="stage">
    ${topbar('Living Business Canvas · Spatial Field', { sync: '2 pending' })}
    <div style="position:relative;flex:1;margin:8px 28px 82px;border-radius:24px;border:0.75px solid var(--line-hairline);background-color:var(--surface-content);background-image:radial-gradient(rgba(148,163,184,0.14) 0.9px, transparent 0.9px);background-size:26px 26px;overflow:hidden;">
      <svg data-wire-canvas data-wires="hub|rev|${l?'#067659':'#4ADEA5'}|1.8||;hub|maya|${l?'#0369A1':'#7CC4FA'}|1.8||;hub|atlas|${l?'#A16207':'#F2C067'}|1.8|5 4|;hub|order|${l?'#0E7490':'#22D3EE'}|1.8||" style="position:absolute;inset:0;pointer-events:none;z-index:1"></svg>
      <div data-node="hub" class="mat-crystal" style="position:absolute;left:50%;top:48%;transform:translate(-50%,-50%);width:210px;border-radius:28px;padding:18px;text-align:center;z-index:2;display:flex;flex-direction:column;align-items:center;gap:6px;">
        ${A.intelligenceCore(60,'field','collaborating',true,l)}<div class="sec-title">Apex Dental OS</div><span class="badge badge-ok">Health 88 / 100</span>
      </div>
      <div data-node="rev" class="mat-raised" style="position:absolute;left:64px;top:64px;width:300px;border-radius:20px;padding:18px;z-index:2;"><span class="eyebrow">Revenue Signal</span><div class="kpi-val" style="font-size:32px;margin:4px 0">€48,920</div>${A.areaChart({ h: 86, light: l })}</div>
      <div data-node="maya" class="mat-raised" style="position:absolute;left:84px;bottom:84px;width:270px;border-radius:18px;padding:14px;z-index:2;"><span class="eyebrow" style="color:var(--info)">WhatsApp Thread</span><div style="font-size:13px;font-weight:500;margin-top:4px">Maya Patel · Thu 16:00</div><div style="font-size:11px;color:var(--ink-muted)">Asking for installment schedule</div></div>
      <div data-node="atlas" class="mat-raised" style="position:absolute;right:78px;top:76px;width:260px;border-radius:18px;padding:14px;border-left:2.5px solid var(--warn);z-index:2;"><span class="eyebrow" style="color:var(--warn)">Approval Gate</span><div style="font-size:13px;font-weight:500;margin-top:4px">Pause IG night campaign</div><div style="display:flex;gap:6px;margin-top:8px"><button type="button" class="btn btn-primary btn-sm">Approve</button><button type="button" class="btn btn-quiet btn-sm">Inspect</button></div></div>
      <div data-node="order" class="mat-raised" style="position:absolute;right:96px;bottom:100px;width:240px;border-radius:18px;padding:14px;z-index:2;"><span class="eyebrow">Creem Order</span><div class="mono" style="font-size:15px;font-weight:500;margin-top:4px">SX-4093 · €1,250</div><span class="badge badge-warn" style="margin-top:6px"><span class="badge-dot"></span>Unpaid</span></div>
      <span style="position:absolute;left:24px;bottom:14px;font-size:11px;color:var(--ink-muted);z-index:2">Alt 3 · Spatial entity graph — expressive for investigation, higher cognitive load than Concept 1 Bento for daily triage.</span>
    </div>
    ${crystalDock('home', null, 'collaborating', 'field')}
  </div>`;
  };

  window.StarXViews['shell-immersive'] = () => {
    const l = isLight();
    return `<div class="stage">
    ${topbar('Immersive Desktop Shell · Fullscreen First', { showWin: true })}
    <div class="board-pad">
      <div class="board-title-bar">
        <div><span class="eyebrow">Workstream A · Zero Classic Title Bar</span><h1 class="page-title" style="margin-top:2px">Revealed Controls, Snap, Multi-Window &amp; Dock Positions</h1></div>
        <span class="badge badge-info">Alt+Shift+T · Esc exits fullscreen</span>
      </div>
      <div style="display:grid;grid-template-columns:1.28fr 0.72fr;gap:16px;align-items:start;">
        <div class="mat-content" style="border-radius:22px;padding:18px;display:flex;flex-direction:column;gap:14px;">
          <div style="display:flex;justify-content:space-between;align-items:center;"><span class="sec-title">Multi-Monitor &amp; Detachable Inspector</span><span class="mono" style="font-size:10.5px;color:var(--ink-muted)">Win11 Snap preserved</span></div>
          <div style="display:grid;grid-template-columns:1.42fr 0.58fr;gap:12px;">
            <div class="mat-raised" style="border-radius:16px;padding:14px;position:relative;aspect-ratio:16/10;display:flex;flex-direction:column;gap:10px;border:1px solid var(--line-strong);">
              <div style="display:flex;justify-content:space-between;font-size:10.5px;color:var(--ink-muted);"><span>Monitor 1 · Primary (2560×1440)</span><span class="mono" style="color:var(--accent-text)">Borderless Max</span></div>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;flex:1;">
                <div style="border-radius:11px;background:var(--accent-soft);border:0.75px solid var(--accent-line);padding:11px;display:flex;flex-direction:column;gap:6px;">
                  <strong style="font-size:11.5px">Split Pane A · Inbox</strong>
                  <div style="padding:7px 9px;border-radius:8px;background:var(--surface-content);font-size:10.5px">Maya Patel · Thu 16:00?</div>
                  <div style="padding:7px 9px;border-radius:8px;background:var(--surface-content);font-size:10.5px;color:var(--ink-muted)">Lukas Weber · Confirmed</div>
                  <div style="padding:7px 9px;border-radius:8px;background:var(--surface-content);font-size:10.5px;color:var(--ink-muted)">Aisha Khan · Allianz FAQ</div>
                </div>
                <div style="border-radius:11px;background:var(--surface-content);border:0.75px solid var(--line-hairline);padding:11px;display:flex;flex-direction:column;gap:6px;">
                  <strong style="font-size:11.5px">Split Pane B · CRM</strong>
                  <div style="font-size:10.5px;color:var(--ink-secondary)">Lead score <strong>92</strong> · VIP</div>
                  <div style="font-size:10.5px;color:var(--ink-muted)">Order <span class="mono">SX-4093</span> · €1,250</div>
                  <div style="margin-top:auto;font-size:10px;color:var(--accent-text)">Next: Send Creem link</div>
                </div>
              </div>
              <div class="mat-crystal" style="position:absolute;right:14px;bottom:14px;padding:7px 11px;border-radius:999px;display:flex;align-items:center;gap:7px;font-size:10.5px;">${A.intelligenceCore(20,'prism','idle',false,l)}<span>PiP Companion</span></div>
            </div>
            <div class="mat-raised" style="border-radius:16px;padding:14px;display:flex;flex-direction:column;gap:10px;border:1px solid var(--line-strong);">
              <span style="font-size:10.5px;color:var(--ink-muted)">Monitor 2 · Detached</span>
              <div style="border-radius:11px;background:var(--surface-content);border:0.75px solid var(--line-hairline);padding:11px;display:flex;flex-direction:column;gap:8px;flex:1;">
                <strong style="font-size:11.5px">AI Workforce Inspector</strong>
                <div style="display:flex;align-items:center;gap:6px;font-size:10.5px;">${A.agentAvatar('clara',20,'executing',l)}<span>Clara · 14 booked</span></div>
                <div style="display:flex;align-items:center;gap:6px;font-size:10.5px;">${A.agentAvatar('atlas',20,'awaiting_approval',l)}<span>Atlas · Waiting gate</span></div>
                <span style="margin-top:auto;font-size:10px;color:var(--ink-muted)">Remembers monitor coords</span>
              </div>
            </div>
          </div>
          <div style="display:flex;gap:10px;flex-wrap:wrap;font-size:11px;color:var(--ink-secondary);padding-top:4px;">
            <span class="badge badge-ok"><span class="badge-dot"></span>Top-edge reveal pill</span>
            <span class="badge badge-info"><span class="badge-dot"></span>Win11 Snap Zones (½ · ⅓ · ¼)</span>
            <span class="badge badge-neutral">Alt+Shift+T toggles chrome</span>
            <span class="badge badge-neutral">Esc exits fullscreen</span>
          </div>
        </div>
        <div class="mat-content" style="border-radius:22px;padding:18px;display:flex;flex-direction:column;gap:14px;">
          <span class="sec-title">Configurable Dock Positions</span>
          <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;">
            ${[['Bottom (Default)','bottom'],['Left Rail','left'],['Right Rail','right']].map(([lbl,p])=>`
              <div class="mat-raised" style="border-radius:14px;padding:10px;display:flex;flex-direction:column;gap:8px;">
                <div style="aspect-ratio:16/11;border-radius:9px;background:var(--bg-canvas);position:relative;border:0.75px solid var(--line-strong);overflow:hidden;">
                  <div style="position:absolute;inset:10px;border-radius:4px;border:0.75px dashed var(--line-hairline);${p==='bottom'?'bottom:18px':p==='left'?'left:18px':'right:18px'}"></div>
                  <div style="position:absolute;${p==='bottom'?'bottom:5px;left:50%;transform:translateX(-50%);width:58%;height:7px':p==='left'?'left:5px;top:50%;transform:translateY(-50%);width:7px;height:58%':'right:5px;top:50%;transform:translateY(-50%);width:7px;height:58%'};border-radius:99px;background:var(--accent);"></div>
                </div>
                <span style="font-size:11px;text-align:center;font-weight:500">${lbl}</span>
              </div>`).join('')}
          </div>
          <div class="mat-raised" style="border-radius:14px;padding:14px;display:flex;flex-direction:column;gap:6px;font-size:11.5px;color:var(--ink-secondary);line-height:1.5;">
            <strong style="color:var(--ink-primary);font-size:12px">Remembered Workspace Presets</strong>
            <span>Each monitor stores its last snap zone, dock edge, inspector attachment state, and density independently. Escape always restores chrome.</span>
          </div>
        </div>
      </div>
    </div>
    ${crystalDock('home', 'Window Controls Revealed · Alt+Shift+T')}
  </div>`;
  };

  // ===================================================================
  // WORKSTREAM C — ALL 6 STARX INTELLIGENCE MODES (ZERO STUBS!)
  // ===================================================================
  window.StarXViews['ai-ambient'] = () => {
    const l = isLight();
    return `<div class="stage">${topbar('AI Mode 1 · Ambient Intelligence')}
    <div style="position:relative;flex:1;padding:10px 28px 84px;max-width:1440px;width:100%;margin:0 auto;display:grid;grid-template-columns:1fr 340px;gap:16px;">
      <div class="mat-content" style="border-radius:22px;padding:22px;display:flex;flex-direction:column;gap:14px;">
        <div style="display:flex;justify-content:space-between;align-items:center;"><div><span class="eyebrow">CRM Record · Active Background Workspace</span><h1 class="page-title" style="font-size:24px;margin-top:2px">Maya Patel · VIP Implant Lead</h1></div><span class="badge badge-ok"><span class="badge-dot"></span>Score 92</span></div>
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:12px;">
          <div class="mat-raised" style="border-radius:14px;padding:12px;"><div class="label-sm">Open Order</div><div class="mono" style="font-size:15px;margin-top:4px">SX-4093</div><div class="label-sm">Creem Checkout · Unpaid</div></div>
          <div class="mat-raised" style="border-radius:14px;padding:12px;"><div class="label-sm">Balance Due</div><div class="kpi-val" style="font-size:22px;margin-top:2px">€1,250</div><div class="label-sm">Deposit requested</div></div>
          <div class="mat-raised" style="border-radius:14px;padding:12px;"><div class="label-sm">Preferred Slot</div><div style="font-size:14px;font-weight:500;margin-top:4px">Thu 24 · 16:00</div><div class="label-sm">Dr. Alvarez · CET</div></div>
        </div>
        <div class="mat-raised" style="border-radius:16px;padding:16px;display:flex;flex-direction:column;gap:8px;flex:1;">
          <span class="eyebrow">Recent Activity &amp; Notes</span>
          <div style="padding:10px 0;border-bottom:0.75px solid var(--line-hairline);font-size:12.5px"><strong>14:16 WhatsApp:</strong> “Could we shift my implant consult to Thursday 16:00 CET and split the €1,250 deposit?”</div>
          <div style="padding:10px 0;border-bottom:0.75px solid var(--line-hairline);font-size:12.5px"><strong>14:17 WhatsApp:</strong> “Also checking if Dr. Alvarez accepts 6-month installments.”</div>
          <div style="padding:10px 0;font-size:12.5px;color:var(--ink-muted)"><strong>Wed 23 Dec:</strong> Completed intake form · Allianz insurance attached to policy review queue.</div>
        </div>
      </div>
      <aside class="mat-frost" style="border-radius:24px;padding:20px;display:flex;flex-direction:column;gap:14px;align-self:start;border-color:var(--accent-line);">
        <div style="display:flex;align-items:center;gap:10px;">${A.intelligenceCore(40,'prism','collaborating',true,l)}<div><div class="sec-title">Ambient Suggestion</div><span class="badge badge-info">Context: CRM + Inbox</span></div></div>
        <p style="font-size:12.5px;color:var(--ink-secondary);line-height:1.5">Maya has unpaid order <span class="mono">SX-4093</span> (€1,250) and requested Thu 16:00 CET. Prepare combined reschedule &amp; Creem payment reply grounded in <span class="mono">[1][2]</span>?</p>
        <div style="display:flex;flex-direction:column;gap:6px;font-size:11px;color:var(--ink-muted);padding:10px;border-radius:12px;background:var(--surface-subtle);">
          <span>[1] Implant Pricing Guide 2027 · Verified</span>
          <span>[2] Dr. Alvarez Calendar · Open Thu 16:00</span>
        </div>
        <div style="display:flex;gap:8px;"><button type="button" class="btn btn-primary btn-sm" style="flex:1">Draft reply</button><button type="button" class="btn btn-quiet btn-sm">Dismiss</button></div>
      </aside>
    </div>${crystalDock('crm', null, 'collaborating')}</div>`;
  };

  window.StarXViews['ai-canvas'] = () => {
    const l = isLight();
    return `<div class="stage">${topbar('AI Mode 2 · Intelligence Canvas')}
    <div class="board-pad">
      <div class="board-title-bar"><div><span class="eyebrow">Spatial AI Task Canvas · Simulated Preview</span><h1 class="page-title">Implant Q4 Revenue Recovery Plan</h1></div><span class="badge badge-neutral">Memory controls · Not enabled</span></div>
      <div style="display:grid;grid-template-columns:1.1fr 0.9fr 0.9fr;gap:16px;">
        <div class="mat-content" style="border-radius:20px;padding:18px;display:flex;flex-direction:column;gap:10px;">
          <span class="eyebrow">Estimated Lift Breakdown (Dedicated Recovery Model)</span>
          <div class="kpi-val" style="font-size:30px">+€6,400 est.</div>
          ${A.recoveryBarChart(l)}
          <div style="font-size:11px;color:var(--ink-muted)">Confidence: Medium (range €4.1k–€7.9k)</div>
        </div>
        <div class="mat-content" style="border-radius:20px;padding:18px;display:flex;flex-direction:column;gap:10px;">
          <span class="eyebrow">Schema-Backed Action Form</span>
          <label class="label-sm" for="slot-inp">Target slot</label>
          <input id="slot-inp" readonly value="Thu 24 Dec · 16:00 CET · Dr. Alvarez" class="mat-raised" style="border-radius:10px;padding:9px 12px;font-size:12.5px;color:var(--ink-primary);font-family:var(--font-ui)"/>
          <label class="label-sm" for="dep-inp">Deposit link (Creem)</label>
          <input id="dep-inp" readonly value="SX-4093 · €1,250.00" class="mat-raised mono" style="border-radius:10px;padding:9px 12px;font-size:12.5px;color:var(--ink-primary)"/>
          <button type="button" class="btn btn-primary btn-sm" style="margin-top:auto">Queue for approval</button>
        </div>
        <div class="mat-raised" style="border-radius:20px;padding:18px;display:flex;flex-direction:column;gap:10px;">
          <span class="eyebrow">Evidence &amp; Execution Log</span>
          <div class="mat-content" style="border-radius:12px;padding:10px;font-size:12px">[1] Implant Pricing Guide 2027 · Verified</div>
          <div class="mat-content" style="border-radius:12px;padding:10px;font-size:12px">[2] Dr. Alvarez live calendar · Open</div>
          <div class="mat-content" style="border-radius:12px;padding:10px;font-size:12px">[3] Creem checkout link draft · Ready</div>
          <span class="badge badge-warn" style="align-self:flex-start;margin-top:auto"><span class="badge-dot"></span>No live model forecast</span>
        </div>
      </div>
    </div>${crystalDock('apps', null, 'processing', 'lattice')}</div>`;
  };

  window.StarXViews['ai-studio'] = () => {
    const l = isLight();
    return `<div class="stage">${topbar('AI Mode 3 · Professional Studio')}
    <div style="display:grid;grid-template-columns:240px 1fr 296px;gap:16px;flex:1;padding:8px 28px 82px;max-width:1440px;width:100%;margin:0 auto;">
      <aside class="mat-content" style="border-radius:20px;padding:14px;display:flex;flex-direction:column;gap:10px;">
        <div style="display:flex;justify-content:space-between;align-items:center;"><span class="sec-title">Sessions</span><button type="button" class="btn btn-quiet btn-sm">+ New</button></div>
        <div class="mat-raised" style="border-radius:12px;padding:10px;border-color:var(--accent-line)"><div style="font-size:12.5px;font-weight:500">Implant pricing reply</div><div style="font-size:10.5px;color:var(--ink-muted)">Streaming · 2 citations</div></div>
        <div style="padding:10px;font-size:12px;color:var(--ink-secondary)">Thursday reschedule check</div>
        <div style="padding:10px;font-size:12px;color:var(--ink-secondary)">Holiday closure ad pause</div>
        <div style="margin-top:auto;border-top:0.75px solid var(--line-hairline);padding-top:10px;font-size:10.5px;color:var(--ink-muted);line-height:1.55">Voice input · Not enabled<br>File/image attach · Not enabled<br>AI memory edit · Not enabled</div>
      </aside>
      <main style="display:flex;flex-direction:column;gap:12px;">
        <div style="display:flex;align-items:center;justify-content:space-between;"><div style="display:flex;align-items:center;gap:10px;">${A.intelligenceCore(42,'prism','executing',true,l)}<div><div class="sec-title" style="font-size:18px">Streaming Evidence Studio</div><span style="font-size:11px;color:var(--accent-text)">Simulated · zero customer messages sent</span></div></div><div style="display:flex;gap:6px;"><button type="button" class="btn btn-quiet btn-sm">Pause</button><button type="button" class="btn btn-ghost btn-sm">Interrupt</button></div></div>
        <div class="mat-content" style="border-radius:14px;padding:10px 14px;display:flex;gap:8px;flex-wrap:wrap;align-items:center;"><span class="badge badge-ok"><span class="badge-dot"></span>1. Grounded</span><span class="badge badge-ok"><span class="badge-dot"></span>2. Calendar</span><span class="badge badge-warn"><span class="badge-dot"></span>3. Policy Gate</span><span class="badge badge-info"><span class="badge-dot"></span>4. Streaming draft</span></div>
        <div class="mat-content" style="border-radius:20px;padding:18px;border-left:2.5px solid var(--accent);display:flex;flex-direction:column;gap:10px;">
          <p style="font-size:13.5px;line-height:1.6">Single dental implants start at <strong>€1,850</strong><span class="badge badge-neutral mono" style="padding:1px 4px;font-size:10px">[1]</span>. 6- or 12-month installments available upon approval<span class="badge badge-neutral mono" style="padding:1px 4px;font-size:10px">[1]</span>. Thursday <strong>4:00 PM CET</strong> is open<span class="badge badge-neutral mono" style="padding:1px 4px;font-size:10px">[2]</span>.<span style="display:inline-block;width:2px;height:14px;background:var(--accent);vertical-align:middle;margin-left:3px"></span></p>
          <div style="display:flex;gap:8px;"><span class="badge badge-ok">Confidence: High (grounded)</span><span class="badge badge-info">Human approval required</span></div>
        </div>
        <div class="mat-frost" style="margin-top:auto;border-radius:18px;padding:10px 14px;display:flex;align-items:center;gap:10px;"><label for="studio-prompt" class="eyebrow" style="position:absolute;left:-9999px">Redirect prompt</label><input id="studio-prompt" readonly value="Redirect prompt or ask another question…" style="flex:1;background:transparent;border:none;color:var(--ink-muted);font-family:var(--font-ui);font-size:13px"/><button type="button" class="btn btn-primary btn-sm">Run</button></div>
      </main>
      <aside class="mat-content" style="border-radius:20px;padding:16px;display:flex;flex-direction:column;gap:12px;">
        <span class="eyebrow">Cited Sources</span>
        <div class="mat-raised" style="border-radius:12px;padding:11px"><div class="mono" style="font-size:10px;color:var(--accent-text)">[1] Verified · Thu 24 Dec</div><div style="font-size:12.5px;font-weight:500">Implant Pricing Guide 2027</div><div class="label-sm" style="margin-top:3px">Page 4 · Installment terms</div></div>
        <div class="mat-raised" style="border-radius:12px;padding:11px"><div class="mono" style="font-size:10px;color:var(--accent-text)">[2] Live Slot · CET</div><div style="font-size:12.5px;font-weight:500">Dr. Alvarez · Thu 16:00</div><div class="label-sm" style="margin-top:3px">45 min · Consult room 2</div></div>
        <div class="mat-raised" style="border-radius:12px;padding:11px;margin-top:auto;font-size:11px;color:var(--ink-muted)">Credit guard: 1 interactive turn billed · Zero auto-send</div>
      </aside>
    </div>${crystalDock('apps', null, 'executing')}</div>`;
  };

  window.StarXViews['ai-voice'] = () => {
    const l = isLight();
    return `<div class="stage" style="align-items:center;justify-content:center;gap:22px;background-image:radial-gradient(circle at 50% 42%, rgba(167,139,250,0.12), transparent 55%), var(--bg-ambient);">
    <span class="badge badge-info"><span class="badge-dot"></span>AI Mode 4 · Voice Concept Preview — Real-time voice backend NOT enabled</span>
    ${A.intelligenceCore(154,'prism','speaking',true,l)}
    ${A.waveform(28, 'var(--violet)')}
    <div style="text-align:center;max-width:520px;">
      <div class="page-title" style="font-size:26px">“Thursday at 4 PM is open with Dr. Alvarez. Want me to draft the reply?”</div>
      <p style="font-size:12.5px;color:var(--ink-muted);margin-top:8px">Original StarX harmonic waveform · Reduced-motion displays calm static bars</p>
    </div>
    <div class="mat-crystal" style="border-radius:999px;padding:8px 16px;display:flex;gap:10px;align-items:center;">
      <button type="button" class="btn btn-quiet btn-sm">Back to Studio</button>
      <button type="button" class="btn btn-quiet btn-sm">Mute</button>
      <button type="button" class="btn btn-primary btn-sm">Pause</button>
      <button type="button" class="btn btn-ghost btn-sm">End</button>
    </div>
  </div>`;
  };

  window.StarXViews['ai-mission'] = () => {
    const l = isLight();
    return `<div class="stage">${topbar('AI Mode 5 · Multi-Agent Mission Control')}
    <div style="display:grid;grid-template-columns:1fr 320px;gap:18px;flex:1;padding:8px 28px 82px;max-width:1440px;width:100%;margin:0 auto;">
      <div class="mat-content" style="border-radius:22px;position:relative;min-height:490px;overflow:hidden;background-image:radial-gradient(rgba(148,163,184,0.12) 0.9px, transparent 0.9px);background-size:24px 24px;">
        <svg data-wire-canvas data-wires="wa|r|${l?'#067659':'#4ADEA5'}|2||anim-dash;ig|r|${l?'#0369A1':'#7CC4FA'}|2||;r|c|${l?'#067659':'#4ADEA5'}|2.2||;r|a|${l?'#A16207':'#F2C067'}|2.2|6 4|anim-dash;c|a|${l?'#0E7490':'#22D3EE'}|1.8|4 4|;a|g|${l?'#A16207':'#F2C067'}|2|4 3|" style="position:absolute;inset:0;pointer-events:none;z-index:1"></svg>
        <div data-node="wa" class="mat-raised" style="position:absolute;left:28px;top:96px;width:150px;border-radius:14px;padding:12px;z-index:2"><strong>WhatsApp</strong><div class="label-sm">14 active</div></div>
        <div data-node="ig" class="mat-raised" style="position:absolute;left:28px;top:300px;width:150px;border-radius:14px;padding:12px;z-index:2"><strong>Instagram</strong><div class="label-sm">6 active</div></div>
        <div data-node="r" class="mat-crystal" style="position:absolute;left:280px;top:178px;width:160px;border-radius:22px;padding:14px;text-align:center;z-index:2">${A.intelligenceCore(46,'prism','collaborating',true,l)}<div style="font-size:12.5px;font-weight:500">StarX Router</div></div>
        <div data-node="c" class="mat-raised" style="position:absolute;left:560px;top:76px;width:210px;border-radius:16px;padding:12px;border-left:2.5px solid var(--ok);z-index:2;display:flex;gap:9px;align-items:center">${A.agentAvatar('clara',32,'executing',l)}<div><strong style="font-size:13px">Clara</strong><div class="label-sm">Booked Lukas Thu 10:30</div></div></div>
        <div data-node="a" class="mat-raised" style="position:absolute;left:560px;top:292px;width:210px;border-radius:16px;padding:12px;border-left:2.5px solid var(--warn);z-index:2;display:flex;gap:9px;align-items:center">${A.agentAvatar('atlas',32,'awaiting_approval',l)}<div><strong style="font-size:13px">Atlas</strong><div class="label-sm">Awaiting approval</div></div></div>
        <div data-node="g" style="position:absolute;right:24px;top:288px;width:68px;height:68px;border-radius:16px;border:1px solid rgba(242,192,103,0.52);background:var(--warn-soft);display:flex;align-items:center;justify-content:center;font:600 10px var(--font-mono);color:var(--warn);z-index:2">GATE</div>
      </div>
      <aside class="mat-frost" style="border-radius:22px;padding:18px;display:flex;flex-direction:column;gap:12px;">
        <span class="eyebrow">Agent-to-Agent Handoffs</span>
        <div class="mat-content" style="border-radius:12px;padding:11px;font-size:12px"><strong>Clara → Atlas:</strong> Clinic closing Fri 25 Dec; draft campaign pause.</div>
        <div class="mat-content" style="border-radius:12px;padding:11px;font-size:12px"><strong>Atlas → Owner Gate:</strong> Pause request queued (Medium risk).</div>
        <div class="mat-content" style="border-radius:12px;padding:11px;font-size:11.5px;color:var(--ink-muted)">Nova · Billing paused by owner<br>Policy: Level 2 Supervised</div>
        <div style="display:flex;gap:8px;margin-top:auto"><button type="button" class="btn btn-primary" style="flex:1">Approve</button><button type="button" class="btn btn-quiet" style="flex:1">Reject</button></div>
      </aside>
    </div>${crystalDock('workforce', null, 'collaborating')}</div>`;
  };

  window.StarXViews['ai-pip'] = () => {
    const l = isLight();
    return `<div class="stage">${topbar('AI Mode 6 · Floating Companion (PiP)')}
    <div style="position:relative;flex:1;padding:10px 28px 84px;max-width:1440px;width:100%;margin:0 auto;display:flex;flex-direction:column;">
      <div class="mat-content" style="border-radius:22px;overflow:hidden;flex:1;">
        <div style="display:flex;justify-content:space-between;align-items:center;padding:14px 18px;border-bottom:0.75px solid var(--line-hairline);">
          <div style="display:flex;align-items:center;gap:10px;"><h1 class="page-title" style="font-size:20px">CRM · 142 Active Leads</h1><div class="seg"><button type="button" class="active">Ledger</button><button type="button">Pipeline</button></div></div>
          <button type="button" class="btn btn-primary btn-sm">+ New lead</button>
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:12.5px;">
          <thead><tr style="border-bottom:0.75px solid var(--line-strong);color:var(--ink-muted);font-size:10.5px;text-align:left;"><th style="padding:11px 16px">CONTACT</th><th>STAGE</th><th>SOURCE</th><th>SCORE</th><th style="text-align:right;padding-right:16px">EST. VALUE</th></tr></thead>
          <tbody>${crmTableRows(l)}</tbody>
        </table>
      </div>
      <div class="mat-crystal" style="position:absolute;right:48px;bottom:108px;width:308px;border-radius:24px;padding:16px;display:flex;flex-direction:column;gap:10px;border-color:var(--accent-line);">
        <div style="display:flex;align-items:center;justify-content:space-between;"><div style="display:flex;align-items:center;gap:9px;">${A.intelligenceCore(30,'prism','listening',true,l)}<strong style="font-size:13px">StarX Companion</strong></div><span class="mono" style="font-size:10px;color:var(--ink-muted)">Pin · ×</span></div>
        <div style="font-size:12px;color:var(--ink-secondary);line-height:1.45">3 leads went quiet past 48h (Sofia Rossi, Aisha Khan, Noah Berg). Summarize follow-ups?</div>
        <div style="display:flex;gap:6px;"><button type="button" class="btn btn-primary btn-sm">Summarize</button><button type="button" class="btn btn-quiet btn-sm">Expand</button></div>
      </div>
    </div>${crystalDock('crm', null, 'listening')}</div>`;
  };

  // ===================================================================
  // WORKSTREAM E — COMPLETE PERSONALIZATION STUDIO (ALL 15 FEATURES)
  // ===================================================================
  window.StarXViews['personalization-studio'] = () => {
    const l = isLight();
    const activeThemeIdx = l ? 0 : 1;
    const sliders = [
      ['s-p-refract','Snell Refraction (Transp. 100% / Thick 57%)',70,'70%'],
      ['s-p-speed','Animation Speed',65,'65%'],
      ['s-p-elast','Elasticity / Bounce',25,'25%'],
      ['s-p-depth','Spatial Depth',75,'75%'],
      ['s-p-morph','Liquid Morph',85,'85%'],
      ['s-p-font','Font Scale',50,'100%']
    ];
    return `<div class="stage">${topbar('Appearance & Personalization Studio')}
    <div style="display:grid;grid-template-columns:1.15fr 0.85fr;gap:18px;flex:1;padding:10px 28px 82px;max-width:1440px;width:100%;margin:0 auto;">
      <main class="mat-content" style="border-radius:22px;padding:20px;display:flex;flex-direction:column;gap:13px;">
        <div style="display:flex;justify-content:space-between;align-items:center;"><h1 class="page-title" style="font-size:22px">Theme, Glass &amp; Density Controls</h1><span class="badge badge-ok">Per-workspace: Apex Dental</span></div>
        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:7px;">
          ${['Light Porcelain','Dark Obsidian','System Auto','True OLED','HC Dark','HC Light','Reduced Transp.','Custom Theme'].map((m,i)=>`<button type="button" class="mat-raised" style="border-radius:11px;padding:8px 10px;font-size:11px;font-weight:500;color:var(--ink-primary);cursor:pointer;text-align:left;border-color:${i===activeThemeIdx?'var(--accent-line)':'var(--line-hairline)'};background:${i===activeThemeIdx?'var(--accent-soft)':'var(--surface-raised)'}">${m}</button>`).join('')}
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;font-size:12px;">
          <label for="sw-sched">Scheduled switch (19:00 → Dark)</label>
          <button id="sw-sched" type="button" role="switch" aria-checked="true" class="toggle-btn"></button>
        </div>
        <div style="display:flex;align-items:center;justify-content:space-between;font-size:12px;">
          <span>Personal accent <em style="color:var(--ink-muted);font-style:normal">(never overrides OK/Warn/Err)</em></span>
          <div style="display:flex;gap:7px;">${[['Emerald','#4ADEA5'],['Ocean','#22D3EE'],['Sky','#38BDF8'],['Amber','#F59E0B'],['Titanium','#CBD5E1']].map(([n,c],i)=>`<button type="button" aria-label="${n} accent" style="width:20px;height:20px;border-radius:99px;border:none;cursor:pointer;background:${c};box-shadow:${i===0?'0 0 0 2px var(--bg-canvas), 0 0 0 3.5px var(--accent)':''}"></button>`).join('')}</div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;">
          <div><div class="label-sm" style="margin-bottom:5px">Density</div><div class="seg"><button type="button">Compact</button><button type="button" class="active">Comfortable</button><button type="button">Spacious</button></div></div>
          <div><div class="label-sm" style="margin-bottom:5px">Icon Theme</div><div class="seg"><button type="button" class="active">Color</button><button type="button">Mono</button><button type="button">Tinted</button></div></div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px 16px;">
          ${sliders.map(([id,lbl,val,txt])=>`<div><label for="${id}" style="display:flex;justify-content:space-between;font-size:11px;margin-bottom:4px"><span>${lbl}</span><span class="mono tnum">${txt}</span></label><input id="${id}" type="range" min="0" max="100" value="${val}" class="studio-range"/></div>`).join('')}
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;">
          <div><div class="label-sm" style="margin-bottom:5px">Dock Position</div><div class="seg"><button type="button" class="active">Bottom</button><button type="button">Left</button><button type="button">Right</button></div></div>
          <div><div class="label-sm" style="margin-bottom:5px">Wallpaper Source</div><div class="seg"><button type="button" class="active">Mineral</button><button type="button">Solid</button><button type="button">Upload</button></div></div>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;padding-top:10px;border-top:0.75px solid var(--line-hairline);margin-top:auto;">
          <span style="font-size:11px;color:var(--ink-muted)">Preset sync: Per-workspace · Accessible contrast lock active</span>
          <div style="display:flex;gap:8px;"><button type="button" class="btn btn-quiet btn-sm">Export JSON</button><button type="button" class="btn btn-ghost btn-sm">Reset defaults</button></div>
        </div>
      </main>
      <aside class="mat-raised" style="border-radius:22px;padding:18px;display:flex;flex-direction:column;gap:12px;">
        <span class="eyebrow">Live Workspace Backdrop &amp; Glass Preview</span>
        <div style="position:relative;border-radius:18px;overflow:hidden;flex:1;min-height:240px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;">
          <img src="../assets/artwork/${l?'starx-porcelain-light-study.jpg':'starx-crystal-dark-study.jpg'}" alt="Concept artwork custom wallpaper" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:${l?'0.82':'0.68'}"/>
          <div class="mat-crystal" style="position:relative;border-radius:20px;padding:14px 18px;display:flex;align-items:center;gap:11px;">${A.intelligenceCore(36,'prism','idle',true,l)}<div><strong style="font-size:13px">StarX Volumetric Glass</strong><div style="font-size:10.5px;color:var(--ink-secondary)">Live scrim protects contrast</div></div></div>
          <div class="mat-frost" style="position:relative;display:flex;gap:7px;padding:7px 11px;border-radius:999px;"><span class="badge badge-ok"><span class="badge-dot"></span>OK locked</span><span class="badge badge-warn"><span class="badge-dot"></span>Warn locked</span><span class="badge badge-err"><span class="badge-dot"></span>Err locked</span></div>
        </div>
      </aside>
    </div>${crystalDock('settings')}</div>`;
  };

  // ===================================================================
  // WORKSTREAM G — EXPANDED ASSET SYSTEM (4 Variants + Type Specimen + 5×10 Matrix!)
  // ===================================================================
  window.StarXViews['assets-master'] = () => {
    const names = {home:'Home',inbox:'Inbox',crm:'CRM',calendar:'Cal',orders:'Orders',tasks:'Tasks',workforce:'Fleet',autopilot:'Auto',sxie:'SXIE',knowledge:'Docs',intelligence:'Intel',automation:'Flows',connect:'Link',analytics:'Data',alerts:'Alerts',settings:'Prefs',design_lab:'Lab'};
    return `<div class="stage"><div class="board-pad" style="padding:18px 28px;gap:12px;">
    <div class="board-title-bar"><div><span class="eyebrow">Workstream G · Original StarX Visual Asset System</span><h1 class="page-title" style="font-size:23px">Volumetric App Icons · 17 Module Icons (4 Variants) · Type Specimen</h1></div><span class="badge badge-ok">Zero emojis · Zero copied icons</span></div>
    <div style="display:grid;grid-template-columns:1.1fr 0.9fr;gap:12px;">
      <div class="mat-content" style="border-radius:18px;padding:14px 16px;display:flex;flex-direction:column;gap:8px;">
        <span class="eyebrow">6 Volumetric Layered App Icons (Fixed userSpaceOnUse Gradients)</span>
        <div style="display:flex;justify-content:space-around;align-items:center;flex:1;">
          ${[['starx','StarX'],['inbox','Inbox'],['intelligence','Intel'],['workforce','Fleet'],['analytics','Analytics'],['settings','Settings']].map(([id,l])=>`<div style="display:flex;flex-direction:column;align-items:center;gap:5px;font-size:11px;color:var(--ink-secondary)">${A.volumetricAppIcon(id,56)}<span>${l}</span></div>`).join('')}
        </div>
      </div>
      <div class="mat-content" style="border-radius:18px;padding:14px 16px;display:flex;flex-direction:column;gap:8px;">
        <span class="eyebrow">5 AI Agent Hexagonal Avatars + 10-Weight OFL Specimen</span>
        <div style="display:flex;justify-content:space-around;align-items:center;">
          ${[['clara','Clara','executing'],['atlas','Atlas','awaiting_approval'],['nova','Nova','interrupted'],['iris','Iris','processing'],['router','Router','collaborating']].map(([k,l,s])=>`<div style="display:flex;flex-direction:column;align-items:center;gap:4px;font-size:10.5px;color:var(--ink-secondary)">${A.agentAvatar(k,42,s,false)}<span>${l}</span></div>`).join('')}
        </div>
        <div style="display:flex;justify-content:space-between;font-size:11px;padding-top:6px;border-top:0.75px solid var(--line-hairline);">
          <span class="display-light">SG 400</span><span class="display">SG 500</span><span class="kpi-strong">SG 700</span>
          <span style="font-weight:400">Geist 400</span><span style="font-weight:600">600</span><span style="font-weight:700">700</span>
          <span class="mono">Mono 400/500</span>
        </div>
      </div>
    </div>
    <div class="mat-content" style="border-radius:18px;padding:14px 16px;display:flex;flex-direction:column;gap:8px;">
      <span class="eyebrow">17 Bespoke Module Icons · Rows: Dark · Light (on Porcelain chip) · Mono · High-Contrast</span>
      <div style="display:grid;grid-template-columns:repeat(17,1fr);gap:4px;text-align:center;">
        ${Object.keys(A.ICON_DEFS).map(id=>`<div style="display:flex;flex-direction:column;align-items:center;gap:6px;padding:4px 0;">
          ${A.moduleIcon(id,22,{variant:'color-dark'})}
          <span style="width:28px;height:28px;border-radius:8px;background:#F2F3F6;display:flex;align-items:center;justify-content:center;">${A.moduleIcon(id,18,{variant:'color-light'})}</span>
          ${A.moduleIcon(id,18,{variant:'mono'})}
          ${A.moduleIcon(id,18,{variant:'hc'})}
          <span style="font-size:10px;color:var(--ink-muted)">${names[id]||id}</span>
        </div>`).join('')}
      </div>
    </div>
    <div class="mat-content" style="border-radius:18px;padding:14px 16px;display:flex;flex-direction:column;gap:8px;">
      <span class="eyebrow">6 Original Optical State Illustrations</span>
      <div style="display:grid;grid-template-columns:repeat(6,1fr);gap:10px;text-align:center;">
        ${[['empty','Empty'],['error','Error'],['success','Success'],['offline','Offline'],['gated','Gated'],['maintenance','Maintenance']].map(([k,l])=>`<div class="mat-raised" style="border-radius:14px;padding:8px;display:flex;flex-direction:column;align-items:center;gap:3px;">${A.stateIllustration(k,52)}<span style="font-size:11px">${l}</span></div>`).join('')}
      </div>
    </div>
  </div></div>`;
  };

  window.StarXViews['intel-5x10-matrix'] = () => {
    const forms = [['prism','Prism'],['lattice','Lattice'],['field','Field'],['symbol','Symbol'],['agent','Agent']];
    const states = ['idle','listening','processing','executing','collaborating','awaiting_approval','completed','interrupted','error','speaking'];
    const labels = ['Idle','Listen','Process','Exec','Collab','Approve','Done','Pause','Error','Speak'];
    return `<div class="stage"><div class="board-pad" style="padding:18px 24px;gap:12px;">
      <div class="board-title-bar"><div><span class="eyebrow">Workstream G · Complete Intelligence Core System</span><h1 class="page-title" style="font-size:23px">5 Forms × 10 Observable States = 50 Distinct Cores</h1></div><span class="badge badge-info">Static-readable without animation</span></div>
      <div class="mat-content" style="border-radius:20px;padding:16px 18px;display:flex;flex-direction:column;gap:10px;flex:1;justify-content:center;">
        <div style="display:grid;grid-template-columns:92px repeat(10,1fr);gap:8px;align-items:center;text-align:center;">
          <span></span>${labels.map(lb=>`<span class="mono" style="font-size:10px;color:var(--ink-muted)">${lb}</span>`).join('')}
          ${forms.map(([f,fn])=>`<span class="sec-title" style="text-align:left;font-size:13px">${fn}</span>${states.map(s=>`<div style="display:flex;align-items:center;justify-content:center;padding:8px 0;border-radius:12px;background:var(--surface-raised);border:0.75px solid var(--line-hairline);">${A.intelligenceCore(54,f,s,false,isLight())}</div>`).join('')}`).join('')}
        </div>
      </div>
    </div></div>`;
  };
})();
