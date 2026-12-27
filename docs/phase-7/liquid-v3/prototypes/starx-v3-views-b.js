/* =====================================================================
   STARX LIQUID V3 — VIEWS PART B (Pass 2 Audited & Remediated)
   Workstreams F (High-Fidelity 13 Device Categories w/ Split TV & Desktop Docks)
   & H (All 21 Major Modules + Complete 14-State Matrix)
   Consumes shared window.StarXShell (zero shell/dock drift!).
   ===================================================================== */
window.StarXViews = window.StarXViews || {};

(() => {
  const A = window.StarXAssets;
  const S = window.StarXShell;
  const isLight = S.isLight;
  const topbar = S.topbar;
  const dock = S.crystalDock;
  const minSvg = S.minSvg;
  const maxSvg = S.maxSvg;
  const closeSvg = S.closeSvg;
  const arrowR = () => `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6"/></svg>`;

  // ===================================================================
  // WORKSTREAM F — HIGH-FIDELITY 13 DEVICE CATEGORIES
  // ===================================================================
  window.StarXViews['dev-desktops'] = () => `<div class="stage"><div class="board-pad" style="padding:18px 26px 22px;gap:12px;">
    <div class="board-title-bar"><div><span class="eyebrow">Workstream F · High-Fidelity Desktop Categories (6–9 of 13)</span><h1 class="page-title" style="font-size:23px">Windows 11 · macOS · Linux · Chromebook</h1></div><span class="badge badge-info">Apple = Source-ready only (no macOS host)</span></div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;flex:1;">
      <!-- Win 11 -->
      <div style="background:#090A0D;color:#F2F4F8;border-radius:18px;border:1px solid rgba(148,163,184,0.28);padding:13px;display:flex;flex-direction:column;gap:8px;">
        <div style="display:flex;justify-content:space-between;align-items:center;font-size:11.5px;font-weight:500;"><span>Windows 11 · Snap &amp; Reveal Capsule</span><span style="display:flex;gap:8px;color:#A6B0BF">${minSvg()}${maxSvg()}${closeSvg()}</span></div>
        <div style="display:grid;grid-template-columns:0.42fr 0.58fr;gap:9px;flex:1;">
          <div style="background:#101217;border-radius:12px;padding:11px;border:0.75px solid rgba(255,255,255,0.08);display:flex;flex-direction:column;gap:6px;"><div style="font-size:10px;color:#A6B0BF">Morning brief · Thu 24</div><div style="font-size:12.5px;font-weight:600">2 approvals ready</div><div style="font-size:10px;padding:6px 8px;border-left:2px solid #4ADEA5;background:rgba(74,222,165,0.10);border-radius:6px">Pause IG night ads</div><div style="font-size:10px;padding:6px 8px;border-left:2px solid #F2C067;background:rgba(242,192,103,0.10);border-radius:6px">Export CRM segment</div></div>
          <div style="background:#101217;border-radius:12px;padding:11px;border:0.75px solid rgba(255,255,255,0.08);display:flex;flex-direction:column;justify-content:space-between;"><div style="display:flex;justify-content:space-between;align-items:baseline;"><span class="kpi-val" style="font-size:24px">€48,920</span><span style="font-size:10.5px;color:#4ADEA5">+12.4%</span></div>${A.areaChart({h:96,showYAxis:true})}</div>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;font-size:10px;color:#A6B0BF"><span>Win32 DWM · Alt+Shift+T</span><span style="display:inline-flex;gap:8px;padding:4px 12px;border-radius:999px;background:#151820;border:0.75px solid rgba(255,255,255,0.14)">${A.moduleIcon('home',13)}${A.moduleIcon('inbox',13)}${A.intelligenceCore(15,'prism','idle',false)}${A.moduleIcon('analytics',13)}</span><span>Bottom Dock</span></div>
      </div>
      <!-- macOS -->
      <div style="background:#F1F2F5;color:#11151C;border-radius:18px;border:1px solid rgba(17,24,39,0.18);padding:13px;display:flex;flex-direction:column;gap:8px;">
        <div style="display:flex;justify-content:space-between;align-items:center;font-size:11.5px;font-weight:500;"><span style="display:flex;align-items:center;gap:8px;"><span style="display:flex;gap:5px"><span style="width:9px;height:9px;border-radius:99px;background:#EF4444"></span><span style="width:9px;height:9px;border-radius:99px;background:#F59E0B"></span><span style="width:9px;height:9px;border-radius:99px;background:#22C55E"></span></span>macOS · Tahoe Glass</span><span style="font-size:10px;color:#0369A1">Source-ready only</span></div>
        <div style="display:grid;grid-template-columns:0.42fr 0.58fr;gap:9px;flex:1;">
          <div style="background:#FFFFFF;border-radius:12px;padding:11px;border:0.75px solid rgba(17,24,39,0.09);display:flex;flex-direction:column;gap:6px;"><div style="font-size:10px;color:#5B6575">Inbox · 3 channels</div><div style="font-size:12.5px;font-weight:600">Maya Patel · 16:00</div><div style="font-size:10px;padding:6px 8px;background:rgba(6,118,89,0.08);border-radius:6px;color:#066C51">AI Draft ready [1][2]</div><div style="font-size:10px;color:#5B6575;margin-top:auto">Global Cmd+K menu</div></div>
          <div style="background:#FFFFFF;border-radius:12px;padding:11px;border:0.75px solid rgba(17,24,39,0.09);display:flex;flex-direction:column;justify-content:space-between;"><div style="display:flex;justify-content:space-between;align-items:baseline;"><span class="kpi-val" style="font-size:24px">€48,920</span><span style="font-size:10.5px;color:#066C51">+12.4%</span></div>${A.areaChart({h:96,light:true,showYAxis:true})}</div>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;font-size:10px;color:#46505F"><span>SwiftUI Metal · Cmd+K</span><span style="display:inline-flex;gap:8px;padding:4px 12px;border-radius:999px;background:#FFF;border:0.75px solid rgba(17,24,39,0.14)">${A.moduleIcon('home',13,{variant:'color-light'})}${A.moduleIcon('inbox',13,{variant:'color-light'})}${A.intelligenceCore(15,'prism','idle',false,true)}${A.moduleIcon('analytics',13,{variant:'color-light'})}</span><span>Bottom Dock</span></div>
      </div>
      <!-- Linux Wayland/X11 -->
      <div style="background:#090A0D;color:#F2F4F8;border-radius:18px;border:1px solid rgba(148,163,184,0.28);padding:13px;display:flex;flex-direction:column;gap:8px;">
        <div style="display:flex;justify-content:space-between;align-items:center;font-size:11.5px;font-weight:500;"><span>Linux · Wayland / X11 CSD</span><span class="badge badge-neutral" style="font-size:10px;padding:1px 7px">CSD Safe</span></div>
        <div style="display:grid;grid-template-columns:40px 1fr 0.72fr;gap:9px;flex:1;">
          <div style="background:#151820;border-radius:10px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;border:0.75px solid rgba(255,255,255,0.10)">${A.moduleIcon('home',15)}${A.moduleIcon('inbox',15)}${A.moduleIcon('workforce',15)}${A.moduleIcon('settings',15)}</div>
          <div style="background:#101217;border-radius:12px;padding:11px;border:0.75px solid rgba(255,255,255,0.08);display:flex;flex-direction:column;justify-content:space-between;"><div style="display:flex;justify-content:space-between;align-items:baseline;"><span class="kpi-val" style="font-size:22px">€48,920</span><span style="font-size:10px;color:#4ADEA5">Healthy</span></div>${A.areaChart({h:96,showYAxis:true})}</div>
          <div style="background:#101217;border-radius:12px;padding:11px;border:0.75px solid rgba(255,255,255,0.08);display:flex;flex-direction:column;gap:6px;font-size:10.5px;"><strong>Left Rail Layout</strong><span style="color:#A6B0BF">Solid fallback border when compositor omits blur.</span><span style="margin-top:auto;color:#4ADEA5">2 / 3 agents online</span></div>
        </div>
        <div style="display:flex;justify-content:space-between;font-size:10px;color:#A6B0BF"><span>Zero shadow clipping</span><span>Left Navigation Rail</span></div>
      </div>
      <!-- Chromebook 1366x768 -->
      <div style="background:#F1F2F5;color:#11151C;border-radius:18px;border:1px solid rgba(17,24,39,0.18);padding:13px;display:flex;flex-direction:column;gap:8px;">
        <div style="display:flex;justify-content:space-between;align-items:center;font-size:11.5px;font-weight:500;"><span>Chromebook · 1366×768 Hybrid Touch</span><span class="badge badge-ok" style="font-size:10px;padding:1px 7px">48dp Touch</span></div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:9px;flex:1;">
          <div style="background:#FFFFFF;border-radius:12px;padding:11px;border:0.75px solid rgba(17,24,39,0.09);display:flex;flex-direction:column;gap:8px;"><div style="font-size:11px;font-weight:600">Compact Decision Deck</div><button type="button" style="height:36px;border-radius:99px;background:#067659;color:#FFF;border:none;font-size:11px;font-weight:600">Approve IG Pause (48dp)</button><button type="button" style="height:36px;border-radius:99px;background:#F7F8FA;color:#11151C;border:0.75px solid rgba(17,24,39,0.16);font-size:11px;font-weight:500">Review CRM Export</button></div>
          <div style="background:#FFFFFF;border-radius:12px;padding:11px;border:0.75px solid rgba(17,24,39,0.09);display:flex;flex-direction:column;justify-content:space-between;"><div style="display:flex;justify-content:space-between;align-items:baseline;"><span class="kpi-val" style="font-size:22px">€48,920</span><span style="font-size:10px;color:#066C51">+12.4%</span></div>${A.areaChart({h:96,light:true,showYAxis:true})}</div>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;font-size:10px;color:#46505F"><span>Keyboard + touchscreen</span><span style="display:inline-flex;gap:8px;padding:4px 12px;border-radius:999px;background:#FFF;border:0.75px solid rgba(17,24,39,0.14)">${A.moduleIcon('home',13,{variant:'color-light'})}${A.moduleIcon('inbox',13,{variant:'color-light'})}${A.intelligenceCore(15,'prism','idle',false,true)}${A.moduleIcon('settings',13,{variant:'color-light'})}</span><span>Bottom Dock</span></div>
      </div>
    </div>
  </div></div>`;

  window.StarXViews['dev-phones-tablets'] = () => `<div class="stage"><div class="board-pad" style="padding:18px 28px 24px;gap:14px;justify-content:center;">
    <div class="board-title-bar"><div><span class="eyebrow">Workstream F · High-Fidelity Mobile, Tablet &amp; Foldable (1–5 of 13)</span><h1 class="page-title" style="font-size:23px">Android · iPhone · Tablet · iPad · Foldable Book &amp; Tabletop</h1></div><span class="badge badge-info">Apple = Source-ready only</span></div>
    <div style="display:grid;grid-template-columns:224px 224px 1fr;gap:16px;align-items:center;">
      <div class="mat-content" style="border-radius:18px;padding:12px;display:flex;flex-direction:column;gap:8px;align-items:center;">
        <div style="width:186px;height:368px;border-radius:26px;background:#08090C;border:2px solid var(--line-strong);padding:12px;display:flex;flex-direction:column;gap:8px;color:#F2F4F8;">
          <div style="width:10px;height:10px;border-radius:99px;background:#1A1D24;margin:0 auto"></div>
          <div style="font-size:10px;color:#4ADEA5">Apex · 1 escalation</div>
          <div style="font-size:14px;font-weight:500">Needs decision</div>
          <div style="background:#101217;border-radius:11px;padding:9px;border-left:2px solid #4ADEA5;font-size:10px">Pause IG night campaign<div style="margin-top:6px"><span style="background:#4ADEA5;color:#04110B;padding:3px 9px;border-radius:99px;font-weight:600">Approve</span></div></div>
          <div style="background:#101217;border-radius:11px;padding:9px;border-left:2px solid #F2C067;font-size:10px">Export CRM segment</div>
          <div style="background:#151820;border-radius:11px;padding:9px;display:flex;justify-content:space-between;font-size:11px"><span class="tnum">€48.9k</span><span style="color:#4ADEA5">142</span></div>
          <div style="font-size:10px;color:#8490A2;text-align:center;margin-top:4px">Thu 24 Dec · 2 pending</div>
          <div style="margin-top:auto;height:30px;border-radius:99px;background:#151820;border:0.75px solid rgba(255,255,255,0.16);display:flex;align-items:center;justify-content:center;gap:14px">${A.moduleIcon('home',13)}${A.intelligenceCore(18,'prism','idle',false,false)}${A.moduleIcon('inbox',13)}</div>
        </div>
        <div style="font-size:11.5px;font-weight:500">1. Android Phone (9:18)</div>
      </div>
      <div class="mat-content" style="border-radius:18px;padding:12px;display:flex;flex-direction:column;gap:8px;align-items:center;">
        <div style="width:186px;height:368px;border-radius:30px;background:#F1F2F5;border:2px solid var(--line-strong);padding:12px;display:flex;flex-direction:column;gap:8px;color:#11151C;">
          <div style="width:52px;height:12px;border-radius:99px;background:#000;margin:0 auto"></div>
          <div style="font-size:10px;color:#066C51">Source-ready only</div>
          <div style="font-size:14px;font-weight:500">Needs decision</div>
          <div style="background:#FFF;border-radius:11px;padding:9px;border-left:2px solid #067659;font-size:10px">Pause IG night campaign<div style="margin-top:6px"><span style="background:#067659;color:#FFF;padding:3px 9px;border-radius:99px;font-weight:600">Approve</span></div></div>
          <div style="background:#FFF;border-radius:11px;padding:9px;border-left:2px solid #A16207;font-size:10px">Export CRM segment</div>
          <div style="background:#FFF;border-radius:11px;padding:9px;display:flex;justify-content:space-between;font-size:11px"><span class="tnum">€48.9k</span><span style="color:#066C51">142</span></div>
          <div style="font-size:10px;color:#5B6575;text-align:center;margin-top:4px">Porcelain · Safe Area</div>
          <div style="margin-top:auto;display:flex;flex-direction:column;gap:5px;align-items:center;"><div style="width:100%;height:28px;border-radius:99px;background:rgba(255,255,255,0.9);border:0.75px solid rgba(17,24,39,0.14);display:flex;align-items:center;justify-content:center;gap:14px">${A.moduleIcon('home',13,{variant:'color-light'})}${A.intelligenceCore(18,'prism','idle',false,true)}${A.moduleIcon('inbox',13,{variant:'color-light'})}</div><div style="width:46px;height:3px;border-radius:99px;background:#64748B"></div></div>
        </div>
        <div style="font-size:11.5px;font-weight:500">4. iPhone Light (9:18)</div>
      </div>
      <div class="mat-content" style="border-radius:18px;padding:14px;display:flex;flex-direction:column;gap:10px;align-items:center;">
        <div style="width:100%;height:368px;border-radius:20px;background:#08090C;border:2px solid var(--line-strong);padding:14px;display:grid;grid-template-columns:46px 0.85fr 1.15fr;gap:12px;">
          <div style="border-radius:12px;background:#151820;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px">${A.moduleIcon('home',18)}${A.moduleIcon('inbox',18)}${A.moduleIcon('crm',18)}${A.moduleIcon('calendar',18)}${A.moduleIcon('settings',18)}</div>
          <div style="display:flex;flex-direction:column;gap:8px;">
            <div style="font-size:11px;color:#4ADEA5;font-weight:600">Today · Thu 24 Dec</div>
            <div style="border-radius:11px;background:#101217;padding:10px;font-size:11px;border-left:2px solid #4ADEA5"><strong>Maya Patel · 16:00</strong><div style="font-size:10px;color:#A6B0BF;margin-top:3px">Implant reschedule · WhatsApp</div></div>
            <div style="border-radius:11px;background:#101217;padding:10px;font-size:11px"><strong>Lukas Weber · Thu 10:30</strong><div style="font-size:10px;color:#A6B0BF;margin-top:3px">Preventive cleaning</div></div>
            <div style="border-radius:11px;background:#101217;padding:10px;font-size:11px"><strong>Noah Berg · Mon 28</strong><div style="font-size:10px;color:#A6B0BF;margin-top:3px">Aligner scan · 14:00</div></div>
            <div style="margin-top:auto;border-radius:11px;background:#151820;padding:10px;font-size:10.5px;display:flex;justify-content:space-between;"><span>Pending Approvals</span><span style="color:#F2C067;font-weight:600">2</span></div>
          </div>
          <div style="border-radius:14px;background:#101217;padding:16px;display:flex;flex-direction:column;justify-content:space-between;">
            <div style="display:flex;justify-content:space-between;align-items:baseline;"><div class="kpi-val" style="font-size:32px">€48,920</div><span style="color:#4ADEA5;font-size:12px">+12.4%</span></div>
            ${A.areaChart({h:180,showYAxis:true})}
            <div style="display:flex;justify-content:space-between;font-size:10px;color:#8490A2;padding-left:46px"><span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span><span>Sun</span></div>
          </div>
        </div>
        <div style="font-size:11.5px;font-weight:500">2. Android Tablet Split (Landscape 16:10 · Navigation Rail)</div>
      </div>
    </div>
    <div style="display:grid;grid-template-columns:1.25fr 1fr 1fr;gap:16px;align-items:center;">
      <div class="mat-content" style="border-radius:18px;padding:12px;display:flex;flex-direction:column;gap:8px;">
        <div style="height:268px;border-radius:18px;background:#F1F2F5;border:2px solid var(--line-strong);padding:12px;display:grid;grid-template-columns:0.44fr 6px 0.56fr;gap:6px;color:#11151C;">
          <div style="border-radius:12px;background:#FFF;padding:11px;font-size:11px;display:flex;flex-direction:column;gap:7px;"><strong>Inbox · 3 Channels</strong><div style="padding:7px;border-radius:8px;background:rgba(6,118,89,0.08)">Maya Patel · Thu 16:00</div><div style="padding:7px;opacity:.75">Lukas Weber · Confirmed</div><div style="padding:7px;opacity:.75">Aisha Khan · Allianz</div></div>
          <div style="align-self:center;height:44px;border-radius:99px;background:#64748B"></div>
          <div style="border-radius:12px;background:#FFF;padding:11px;font-size:11px;display:flex;flex-direction:column;gap:7px;"><div style="display:flex;justify-content:space-between;"><strong>AI Draft Preview</strong><span style="font-size:10px;color:#066C51">Source-ready</span></div><div style="font-size:10.5px;line-height:1.45;color:#46505F">Thu 16:00 CET is open with Dr. Alvarez. Implant consult starts at €1,850 incl. diagnostics [1].</div><div style="margin-top:auto;display:flex;gap:6px;"><span style="background:#067659;color:#FFF;padding:4px 10px;border-radius:99px;font-size:10px;font-weight:600">Send</span><span style="border:0.75px solid rgba(17,24,39,0.2);padding:4px 10px;border-radius:99px;font-size:10px">Edit</span></div></div>
        </div>
        <div style="font-size:11.5px;font-weight:500;text-align:center">5. iPad Split View Multitasking (4:3)</div>
      </div>
      <div class="mat-content" style="border-radius:18px;padding:12px;display:flex;flex-direction:column;gap:8px;">
        <div style="height:268px;border-radius:18px;background:#08090C;border:2px solid var(--line-strong);padding:12px;display:grid;grid-template-columns:1fr 8px 1fr;gap:5px;">
          <div style="border-radius:11px;background:#101217;padding:11px;font-size:11px;display:flex;flex-direction:column;gap:7px;"><strong>Threads</strong><div style="padding:7px;border-radius:8px;background:rgba(74,222,165,0.11)">Maya Patel</div><div style="padding:7px;color:#A6B0BF">Lukas Weber</div><div style="padding:7px;color:#A6B0BF">Noah Berg</div></div>
          <div style="background:rgba(242,192,103,0.52);border-radius:99px" title="Physical hinge"></div>
          <div style="border-radius:11px;background:#101217;padding:11px;font-size:11px;display:flex;flex-direction:column;gap:7px;"><strong>Active Thread</strong><div style="font-size:10.5px;color:#A6B0BF">Reschedule to Thu 16:00?</div><div style="margin-top:auto;font-size:10px;color:#4ADEA5">Zero text on hinge seam</div></div>
        </div>
        <div style="font-size:11.5px;font-weight:500;text-align:center">3a. Foldable Book Mode (Unfolded)</div>
      </div>
      <div class="mat-content" style="border-radius:18px;padding:12px;display:flex;flex-direction:column;gap:8px;">
        <div style="height:268px;border-radius:18px;background:#08090C;border:2px solid var(--line-strong);padding:12px;display:grid;grid-template-rows:1.2fr 8px 0.85fr;gap:5px;">
          <div style="border-radius:11px;background:#101217;padding:10px 12px;display:flex;flex-direction:column;justify-content:space-between;"><div style="display:flex;justify-content:space-between;align-items:baseline;"><span class="kpi-val" style="font-size:20px">€48.9k</span><span style="font-size:10px;color:#4ADEA5">+12.4%</span></div>${A.areaChart({h:76})}</div>
          <div style="background:rgba(242,192,103,0.52);border-radius:99px"></div>
          <div style="border-radius:11px;background:#151820;padding:10px 12px;font-size:10.5px;display:flex;flex-direction:column;justify-content:space-between;"><strong>Quick Approve Deck · Pause IG Ads</strong><div style="display:flex;gap:6px"><span style="background:#4ADEA5;color:#04110B;padding:4px 12px;border-radius:99px;font-weight:600">Approve</span><span style="border:0.75px solid rgba(255,255,255,0.2);padding:4px 12px;border-radius:99px">Inspect</span></div></div>
        </div>
        <div style="font-size:11.5px;font-weight:500;text-align:center">3b. Foldable Tabletop Mode (90° Flex)</div>
      </div>
    </div>
  </div></div>`;

  // Split TV showcase: distinct Android TV Leanback + Apple TV Focus Engine (10ft-readable 20px Y-axis!)
  window.StarXViews['dev-tv'] = () => `<div class="stage" style="background:#000000;background-image:none;padding:44px 58px;display:flex;flex-direction:column;justify-content:space-between;border:10px solid #090A0D;">
    <div style="display:flex;justify-content:space-between;align-items:center;">
      <div style="display:flex;align-items:center;gap:14px;">${A.brandMark(32)}<span class="display" style="font-size:28px;font-weight:500">StarX TV Wallboards · 10ft Void OLED</span></div>
      <span class="badge badge-info" style="font-size:15px;padding:7px 14px">Monitoring-only · Approve on Phone</span>
    </div>
    <div style="display:grid;grid-template-columns:1.08fr 0.92fr;gap:30px;flex:1;margin:28px 0;">
      <!-- 10. Android TV Leanback -->
      <div style="border-radius:28px;padding:28px;background:#090A0D;border:2px solid rgba(74,222,165,0.38);display:flex;flex-direction:column;gap:20px;">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <span style="font-size:18px;font-weight:600;color:#4ADEA5">10. Android TV · Leanback D-Pad</span>
          <div class="seg" style="padding:4px;"><button type="button" class="active" style="font-size:14px;padding:6px 14px;box-shadow:0 0 0 2px #4ADEA5">Overview</button><button type="button" style="font-size:14px;padding:6px 14px">Fleet</button></div>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:baseline;"><div class="kpi-val" style="font-size:76px;line-height:1">€48,920</div><span class="badge badge-ok" style="font-size:18px;padding:7px 15px"><span class="badge-dot"></span>+12.4%</span></div>
        ${A.areaChart({ h: 280, showYAxis: true, axisFontSize: 20 })}
        <div style="display:flex;justify-content:space-between;font-size:18px;color:#A6B0BF;padding-left:72px;" class="tnum"><span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span><span>Sun</span></div>
        <div style="margin-top:auto;font-size:16px;color:#8490A2">2px / 5m burn-in drift · Safe overscan 5%</div>
      </div>
      <!-- 11. Apple TV tvOS Focus Engine (Source-Ready Only) -->
      <div style="border-radius:28px;padding:28px;background:#090A0D;border:1px solid rgba(255,255,255,0.16);display:flex;flex-direction:column;gap:22px;">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <span style="font-size:18px;font-weight:600;color:#F2F4F8">11. Apple TV · tvOS Focus</span>
          <span class="badge badge-info" style="font-size:14px;padding:5px 12px">Source-ready only</span>
        </div>
        <!-- Elevated parallax-focused hero tile -->
        <div style="border-radius:24px;padding:28px;background:#12161E;border:2px solid #FFFFFF;transform:scale(1.02);box-shadow:0 24px 48px rgba(0,0,0,0.75);display:flex;flex-direction:column;gap:8px;">
          <span style="font-size:17px;color:#F2C067;font-weight:500">Focused Card · Siri Remote</span>
          <div class="kpi-val" style="font-size:64px">2 Pending</div>
          <span style="font-size:17px;color:#A6B0BF">Open StarX on iPhone to approve or dismiss</span>
        </div>
        <div style="border-radius:24px;padding:24px;background:#0E1117;border:1px solid rgba(255,255,255,0.12);display:flex;align-items:center;gap:22px;">${A.healthGauge(88,108)}<div><div style="font-size:24px;font-weight:500">2 / 3 Agents Online</div><div style="font-size:17px;color:#A6B0BF">Clara active · Atlas waiting</div></div></div>
        <div style="margin-top:auto;font-size:16px;color:#8490A2">No macOS / Xcode runtime validation yet</div>
      </div>
    </div>
    <div style="display:flex;justify-content:space-between;font-size:16px;color:#8490A2;"><span>StarX Void OLED · Zero pure-white glare</span><span>Hardware D-Pad &amp; Siri Remote Focus Graph</span></div>
  </div>`;

  window.StarXViews['dev-wear'] = () => `<div class="stage"><div class="board-pad" style="padding:36px;align-items:center;justify-content:center;gap:28px;">
    <div style="text-align:center;"><span class="eyebrow">Categories 12–13 · Companion Watches</span><h1 class="page-title" style="margin-top:4px">Wear OS (Circular) &amp; Apple Watch (Rectangular)</h1><p style="font-size:13px;color:var(--ink-secondary);margin-top:6px">Glanceable KPI + accidental-tap guard on both platforms · Apple Watch source-ready only</p></div>
    <div style="display:flex;gap:56px;align-items:center;">
      <div style="width:320px;height:320px;border-radius:999px;background:#000;border:10px solid #1E232B;padding:34px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:10px;box-shadow:0 28px 60px rgba(0,0,0,0.6);">
        ${A.intelligenceCore(44,'prism','awaiting_approval',true,false)}
        <span class="badge badge-warn" style="font-size:10px;padding:2px 8px"><span class="badge-dot"></span>Medium risk · 1 of 2</span>
        <div style="font-size:14.5px;font-weight:500;line-height:1.25">Pause IG night campaign?</div>
        <button type="button" class="btn btn-primary btn-sm" style="padding:8px 18px">Hold to review</button>
        <span style="font-size:10.5px;color:#8490A2">Open Phone to approve or dismiss</span>
      </div>
      <div style="width:288px;height:348px;border-radius:64px;background:#000;border:10px solid #1E232B;padding:28px 28px 30px;display:flex;flex-direction:column;justify-content:space-between;box-shadow:0 28px 60px rgba(0,0,0,0.6);">
        <div style="display:flex;justify-content:space-between;align-items:center;"><span style="font-size:11px;color:#4ADEA5;font-weight:600">StarX · Source-ready</span><span class="mono tnum" style="font-size:12px;color:#A6B0BF">14:22</span></div>
        <div><span style="font-size:11px;color:#A6B0BF">Health 88 · Revenue (7d)</span><div class="kpi-val" style="font-size:38px">€48.9k</div><span style="font-size:11.5px;color:#F2C067">Medium risk · 2 pending</span></div>
        <div style="display:flex;flex-direction:column;gap:5px;align-items:center;">
          <button type="button" class="btn btn-primary" style="width:92%">Hold to review (2)</button>
          <span style="font-size:10px;color:#8490A2">Open iPhone to approve</span>
        </div>
      </div>
    </div>
  </div></div>`;

  // ===================================================================
  // WORKSTREAM H — ALL 21 MAJOR MODULES (RICH DATA + SHARED SHELL!)
  // ===================================================================
  window.StarXViews['mod-approvals'] = () => `<div class="stage">${topbar('Approval Centre')}
    <div class="board-pad">
      <div class="board-title-bar"><div><span class="eyebrow">Governed Human-in-the-Loop Gate</span><h1 class="page-title">Approval Centre (2 Pending)</h1></div><span class="badge badge-warn"><span class="badge-dot"></span>Zero irreversible auto-exec</span></div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;">
        ${[['Pause Instagram night campaign','Medium risk · Atlas · 15m ago','Stops ad spend during clinic closure Fri 25 Dec – Sun 27 Dec CET.','accent','Approve','Inspect'],
           ['Export patient CRM segment','High risk · Owner requested · 42m ago','Prepares CSV download of 142 patient contacts. Requires explicit confirmation.','warn','Review','Reject']].map(([t,m,d,c,p,s])=>`
          <div class="mat-content" style="border-radius:20px;padding:20px;border-left:3px solid var(--${c});display:flex;flex-direction:column;gap:12px;">
            <div><div class="sec-title" style="font-size:17px">${t}</div><div class="label-sm" style="margin-top:2px">${m}</div></div>
            <p style="font-size:13px;color:var(--ink-secondary);line-height:1.5">${d}</p>
            <div style="display:flex;gap:8px;"><button type="button" class="btn btn-${c==='accent'?'primary':'warn'}">${p}</button><button type="button" class="btn btn-quiet">${s}</button></div>
          </div>`).join('')}
      </div>
      <div class="mat-content" style="border-radius:20px;padding:18px;display:flex;flex-direction:column;gap:8px;">
        <span class="eyebrow">Recent Resolved Decisions (Audit Trail)</span>
        ${[['Confirm Lukas Weber cleaning (Thu 10:30)','Clara · Approved by Elena','Today 10:02','ok'],['Send invoice reminder SX-4092 (€380)','Nova · Auto under L2 rule','Yesterday 17:40','ok'],['Pause duplicate IG carousel ad','Atlas · Rejected by owner','Mon 21 Dec','neutral']].map(([t,w,d,c])=>`<div style="display:grid;grid-template-columns:1fr 220px 120px auto;gap:12px;padding:10px 0;border-bottom:0.75px solid var(--line-hairline);font-size:12.5px;align-items:center;"><span style="font-weight:500">${t}</span><span style="color:var(--ink-muted)">${w}</span><span class="mono" style="font-size:11px;color:var(--ink-muted)">${d}</span><span class="badge badge-${c}">${c==='ok'?'Logged':'Closed'}</span></div>`).join('')}
      </div>
    </div>${dock('apps')}</div>`;

  window.StarXViews['mod-billing'] = () => `<div class="stage">${topbar('Subscription & Plan · Creem MoR')}
    <div class="board-pad">
      <div class="board-title-bar"><div><span class="eyebrow">Active Billing Provider: Creem (Sole Merchant of Record)</span><h1 class="page-title">Growth Plan · Active</h1></div><span class="badge badge-ok"><span class="badge-dot"></span>Managed via Creem</span></div>
      <div style="display:grid;grid-template-columns:1.1fr 0.9fr;gap:16px;">
        <div class="mat-content" style="border-radius:20px;padding:22px;display:flex;flex-direction:column;gap:14px;">
          <div style="display:flex;justify-content:space-between;align-items:baseline;"><span class="sec-title" style="font-size:20px">StarX Growth</span><span class="kpi-val" style="font-size:32px">€79 <span style="font-size:13px;color:var(--ink-muted)">/ mo</span></span></div>
          <div class="hairline-h"></div>
          ${[['Workspaces','2 of 5 used',40],['Team Seats','4 of 10 used',40],['Monthly AI Credits','642 of 2,000 used',32]].map(([l,v,p])=>`<div><div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:5px"><span>${l}</span><span class="mono tnum">${v}</span></div><div style="height:6px;border-radius:99px;background:var(--surface-hover)"><div style="width:${p}%;height:100%;border-radius:99px;background:var(--accent)"></div></div></div>`).join('')}
          <div style="display:flex;gap:8px;margin-top:auto;"><button type="button" class="btn btn-primary">Manage in Creem portal</button><button type="button" class="btn btn-quiet">Compare plans</button></div>
        </div>
        <div class="mat-raised" style="border-radius:20px;padding:22px;display:flex;flex-direction:column;gap:10px;">
          <span class="eyebrow">Recent Invoices</span>
          ${[['INV-2026-12','Dec 1, 2026','€79.00','Paid'],['INV-2026-11','Nov 1, 2026','€79.00','Paid'],['INV-2026-10','Oct 1, 2026','€79.00','Paid'],['INV-2026-09','Sep 1, 2026','€79.00','Paid']].map(([id,d,a,s])=>`<div style="display:grid;grid-template-columns:1fr 1fr auto auto;gap:12px;padding:10px 0;border-bottom:0.75px solid var(--line-hairline);font-size:12.5px;align-items:center;"><span class="mono">${id}</span><span style="color:var(--ink-muted)">${d}</span><span class="mono tnum">${a}</span><span class="badge badge-ok"><span class="badge-dot"></span>${s}</span></div>`).join('')}
        </div>
      </div>
    </div>${dock('settings')}</div>`;

  window.StarXViews['mod-autopilot'] = () => `<div class="stage">${topbar('Autopilot · Autonomy Levels & Limits')}
    <div class="board-pad">
      <div class="board-title-bar"><div><span class="eyebrow">Governed Proactive Execution · Default L2</span><h1 class="page-title">Autopilot Policies</h1></div><span class="badge badge-info">Active level: L2 · Human-Gated</span></div>
      <div style="display:grid;grid-template-columns:repeat(5,1fr);gap:12px;">
        ${[['L1','Draft only','Zero actions',false],['L2','Supervised','Default · Gate all',true],['L3','Bounded','Safe replies auto',false],['L4','Assisted','Workflows w/ undo',false],['L5','Proactive','Explicit opt-in only',false]].map(([l,n,d,a])=>`<div class="mat-content" style="border-radius:16px;padding:16px;border-color:${a?'var(--accent-line)':'var(--line-hairline)'};background:${a?'var(--accent-soft)':'var(--surface-content)'};"><div class="kpi-val" style="font-size:26px">${l}</div><div style="font-size:13px;font-weight:500;margin-top:4px">${n}</div><div style="font-size:11px;color:var(--ink-muted);margin-top:3px">${d}</div></div>`).join('')}
      </div>
      <div class="mat-content" style="border-radius:18px;padding:18px;display:grid;grid-template-columns:repeat(3,1fr);gap:18px;">
        <div><div class="label-sm">Daily Investigation Cap</div><div class="kpi-val" style="font-size:24px;margin-top:4px">3 / 20</div></div>
        <div><div class="label-sm">Monthly Proactive Budget</div><div class="kpi-val" style="font-size:24px;margin-top:4px">18% used</div></div>
        <div><div class="label-sm">Active Cooldown Guard</div><div class="kpi-val" style="font-size:24px;margin-top:4px">Healthy</div></div>
      </div>
      <div class="mat-content" style="border-radius:18px;padding:18px;display:flex;flex-direction:column;gap:10px;">
        <span class="eyebrow">Safety Guardrails</span>
        ${[['Require owner approval before ad spend changes',true],['Block bulk CRM CSV exports without 2-step review',true],['Allow non-billable after-hours lead summaries',true]].map(([l,on],i)=>`<div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:0.75px solid var(--line-hairline);font-size:12.5px;"><label for="ap-g-${i}">${l}</label><button id="ap-g-${i}" type="button" role="switch" aria-checked="${on}" class="toggle-btn"></button></div>`).join('')}
      </div>
    </div>${dock('apps')}</div>`;

  window.StarXViews['mod-knowledge'] = () => `<div class="stage">${topbar('Knowledge Base')}
    <div class="board-pad">
      <div class="board-title-bar"><div><span class="eyebrow">Permission-Aware Grounding Library · Showing 6 of 14</span><h1 class="page-title">Knowledge Sources (14)</h1></div><button type="button" class="btn btn-primary btn-sm">+ Add source</button></div>
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:14px;">
        ${[['Implant Pricing Guide 2027','Updated Thu 24 Dec','Verified','ok'],['Clinic Holiday Hours (Dec 2026)','Updated Wed 23 Dec','Verified','ok'],['Allianz Insurance FAQ','Conflict check pending','Review','warn'],['Post-Op Care Checklist','Updated Mon 21 Dec','Verified','ok'],['Installment Financing Policy','Updated Fri 18 Dec','Verified','ok'],['Emergency Triage Escalation','Updated Thu 17 Dec','Verified','ok']].map(([t,s,b,c])=>`<div class="mat-content" style="border-radius:18px;padding:18px;display:flex;flex-direction:column;gap:8px;">${A.moduleIcon('knowledge',26,{variant:isLight()?'color-light':'color-dark'})}<div class="sec-title">${t}</div><div class="label-sm">${s}</div><span class="badge badge-${c}" style="align-self:flex-start;margin-top:auto"><span class="badge-dot"></span>${b}</span></div>`).join('')}
      </div>
    </div>${dock('apps')}</div>`;

  window.StarXViews['mod-alerts'] = () => `<div class="stage">${topbar('Alerts & Notification Centre')}
    <div class="board-pad">
      <div class="board-title-bar"><div><span class="eyebrow">Prioritized Operational Triage</span><h1 class="page-title">Alerts (2 Unread)</h1></div><div style="display:flex;gap:8px;"><div class="seg"><button type="button" class="active">All</button><button type="button">Escalations</button><button type="button">Sync</button></div><button type="button" class="btn btn-quiet btn-sm">Mark all read</button></div></div>
      <div class="mat-content" style="border-radius:20px;overflow:hidden;">
        ${[['err','Escalation','Maya Patel requested installment schedule & reschedule','2m ago'],['warn','Approval','Atlas paused Instagram night campaign for review','15m ago'],['info','Sync','2 offline drafts waiting reconnection','22m ago'],['ok','Booking','Clara confirmed Lukas Weber (Thu 10:30 CET)','1h ago'],['ok','Billing','Creem settled invoice SX-4092 (€380.00)','3h ago'],['info','Health','Business Health score steady at 88 / 100','5h ago']].map(([c,k,d,t])=>`<div style="display:grid;grid-template-columns:108px 1fr 80px;align-items:center;padding:15px 18px;border-bottom:0.75px solid var(--line-hairline);gap:12px;"><span class="badge badge-${c}"><span class="badge-dot"></span>${k}</span><span style="font-size:13px">${d}</span><span class="mono" style="font-size:11px;color:var(--ink-muted);text-align:right">${t}</span></div>`).join('')}
      </div>
    </div>${dock('apps')}</div>`;

  window.StarXViews['mod-onboarding'] = () => `<div class="stage" style="align-items:center;justify-content:center;">
    <div class="mat-frost" style="width:680px;border-radius:28px;padding:34px;display:flex;flex-direction:column;gap:20px;">
      <div style="display:flex;justify-content:space-between;align-items:center;">${A.brandMark(24)}<span class="mono" style="font-size:11px;color:var(--ink-muted)">Step 2 of 3 · Welcome</span></div>
      <div><h1 class="page-title">Connect your first channel</h1><p style="font-size:13.5px;color:var(--ink-secondary);margin-top:6px">Choose how customers reach Apex Dental Studio. You can add or pause channels anytime.</p></div>
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:12px;">
        ${[['WhatsApp','Connected',true],['Instagram DM','Ready to link',false],['Web Chat','Ready to embed',false]].map(([n,s,a])=>`<div class="mat-content" style="border-radius:16px;padding:16px;border-color:${a?'var(--accent-line)':'var(--line-hairline)'};background:${a?'var(--accent-soft)':'var(--surface-content)'};"><strong>${n}</strong><div class="label-sm" style="margin-top:4px">${s}</div></div>`).join('')}
      </div>
      <div style="display:flex;justify-content:space-between;"><button type="button" class="btn btn-ghost">Back</button><button type="button" class="btn btn-primary">Continue to AI Setup</button></div>
    </div>
  </div>`;

  window.StarXViews['mod-pairing'] = () => `<div class="stage">${topbar('Device Pairing & Trusted Devices')}
    <div class="board-pad">
      <div class="board-title-bar"><div><span class="eyebrow">Secure 8-Character Pairing Code</span><h1 class="page-title">Linked Devices (3)</h1></div><button type="button" class="btn btn-primary btn-sm">+ Pair new device</button></div>
      <div style="display:grid;grid-template-columns:0.9fr 1.1fr;gap:16px;">
        <div class="mat-frost" style="border-radius:22px;padding:24px;display:flex;flex-direction:column;align-items:center;gap:14px;text-align:center;">
          ${A.intelligenceCore(48,'prism','listening',true,isLight())}
          <div class="sec-title">Pair TV, Watch, or Phone</div>
          <div class="mono" style="font-size:28px;letter-spacing:0.12em;padding:12px 22px;border-radius:14px;background:var(--surface-raised);border:1px solid var(--accent-line)">R8H3-V5N9</div>
          <div style="font-size:11.5px;color:var(--ink-muted)">Expires in 04:42 · Single-use code</div>
        </div>
        <div class="mat-content" style="border-radius:22px;padding:18px;display:flex;flex-direction:column;gap:8px;">
          ${[['Windows 11 Desktop · This device','Active now','ok','Active'],['Pixel 10 Pro XL · Companion','Synced 4m ago','ok','Active'],['Living Room Android TV · Read-only','Wallboard mode','info','Monitoring']].map(([n,s,c,lbl])=>`<div style="display:flex;justify-content:space-between;align-items:center;padding:12px;border-bottom:0.75px solid var(--line-hairline);"><div><div style="font-size:13px;font-weight:500">${n}</div><div class="label-sm">${s}</div></div><div style="display:flex;gap:8px;align-items:center;"><span class="badge badge-${c}"><span class="badge-dot"></span>${lbl}</span><button type="button" class="btn btn-ghost btn-sm" style="color:var(--err)">Revoke</button></div></div>`).join('')}
        </div>
      </div>
    </div>${dock('settings')}</div>`;

  window.StarXViews['mod-states-14'] = () => `<div class="stage"><div class="board-pad" style="padding:26px 28px 34px;gap:18px;justify-content:center;">
    <div class="board-title-bar"><div><span class="eyebrow">Workstream H · Complete Interaction State Grammar</span><h1 class="page-title" style="font-size:24px">All 14 Required States</h1></div><span class="badge badge-ok">Color + label + shape</span></div>
    <div style="display:grid;grid-template-columns:repeat(7,1fr);gap:12px;">
      ${[['1. Loading','<div style="width:100%;display:flex;flex-direction:column;gap:5px"><div style="height:8px;width:85%;border-radius:99px;background:var(--surface-hover)"></div><div style="height:8px;width:62%;border-radius:99px;background:var(--surface-hover)"></div></div>','neutral','Skeleton'],
         ['2. Empty',`${A.stateIllustration('empty',38)}<span style="font-size:10px;color:var(--ink-muted)">No bookings</span>`,'info','Empty'],
         ['3. Active',`${A.intelligenceCore(34,'prism','executing',false,isLight())}<span style="font-size:10px;color:var(--ok)">Clara live</span>`,'ok','Live'],
         ['4. Hover','<div class="btn btn-quiet btn-sm" style="background:var(--surface-hover);transform:translateY(-2px);box-shadow:0 8px 18px rgba(0,0,0,0.35)">Inspect</div>','neutral','+1px lift'],
         ['5. Focus','<div class="btn btn-quiet btn-sm" style="box-shadow:0 0 0 2px var(--accent)">Approve</div>','info','2px ring'],
         ['6. Selected','<div style="padding:6px 10px;border-radius:8px;background:var(--accent-soft);border:1px solid var(--accent-line);font-size:10px;color:var(--accent-text)">Maya Patel ✓</div>','ok','Selected'],
         ['7. Disabled','<div title="Role permission required" class="btn btn-quiet btn-sm" style="opacity:0.42">Export CSV</div><span style="font-size:10px;color:var(--ink-muted)">Owner only</span>','neutral','Blocked'],
         ['8. Gated',`${A.stateIllustration('gated',34)}<span style="font-size:10px;color:var(--ink-muted)">Not enabled</span>`,'neutral','Tier C'],
         ['9. Offline',`${A.stateIllustration('offline',34)}<span style="font-size:10px;color:var(--warn)">2 drafts safe</span>`,'warn','Queued'],
         ['10. Syncing','<span class="sync-chip" style="font-size:10px">Uploading…</span>','info','Cursor'],
         ['11. Error',`${A.stateIllustration('error',34)}<button type="button" class="btn btn-quiet btn-sm" style="color:var(--err);padding:3px 8px;font-size:10px">Retry sync</button>`,'err','Error'],
         ['12. Success',`${A.stateIllustration('success',34)}<span style="font-size:10px;color:var(--ok)">Confirmed</span>`,'ok','Done'],
         ['13. Confirm','<div style="display:flex;gap:4px"><span class="btn btn-warn btn-sm" style="padding:4px 7px;font-size:10px">Pause</span><span class="btn btn-quiet btn-sm" style="padding:4px 7px;font-size:10px">Keep</span></div>','warn','Review'],
         ['14. Destructive','<button type="button" class="btn btn-err btn-sm" style="padding:4px 8px;font-size:10px">Revoke device</button>','err','Danger']].map(([t,body,c,lbl],i)=>`
        <div class="mat-content" style="border-radius:16px;padding:14px;height:186px;display:flex;flex-direction:column;justify-content:space-between;align-items:center;text-align:center;${i===4?'box-shadow:0 0 0 2px var(--accent)':''}${i===5?'background:var(--accent-soft);border-color:var(--accent-line)':''}">
          <span style="font-size:11.5px;font-weight:600;align-self:flex-start">${t}</span>
          <div style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;flex:1;width:100%">${body}</div>
          <span class="badge badge-${c}" style="font-size:10px;width:100%;justify-content:center">${lbl}</span>
        </div>`).join('')}
    </div>
  </div></div>`;

  // Reconciled Calendar: Thu 24 Dec 2026 (Lukas 10:30, Maya 16:00), Fri 25 Holiday, Mon 28 Noah 14:00!
  window.StarXViews['mod-calendar'] = () => `<div class="stage">${topbar('Calendar & Bookings')}
    <div style="display:grid;grid-template-columns:1fr 280px;gap:16px;flex:1;padding:10px 28px 82px;max-width:1440px;width:100%;margin:0 auto;">
      <div class="mat-content" style="border-radius:20px;padding:18px;display:flex;flex-direction:column;gap:12px;">
        <div style="display:flex;justify-content:space-between;align-items:center;"><h1 class="page-title" style="font-size:21px">Dec 24–28, 2026 · Holiday Week</h1><div class="seg"><button type="button">Day</button><button type="button" class="active">5-Day</button><button type="button">Agenda</button></div></div>
        <div style="display:grid;grid-template-columns:56px repeat(5,1fr);gap:8px;flex:1;">
          <div></div>${['Thu 24 (Today)','Fri 25 (Holiday)','Sat 26','Sun 27','Mon 28'].map((d,i)=>`<div style="font-size:11px;font-weight:500;color:${i===0?'var(--accent-text)':i===1?'var(--warn)':'var(--ink-muted)'};border-bottom:1.5px solid ${i===0?'var(--accent)':'var(--line-hairline)'};padding-bottom:5px">${d}</div>`).join('')}
          ${['10:30','12:00','14:00','16:00'].map((hr,ri)=>`<div class="mono" style="font-size:10px;color:var(--ink-muted);padding-top:6px">${hr}</div>${[0,1,2,3,4].map(ci=>`<div style="border-radius:11px;border:0.75px solid var(--line-hairline);min-height:84px;padding:5px;background:${ci===1?'rgba(242,192,103,0.04)':'var(--surface-subtle)'};">${ri===0&&ci===0?`<div style="border-radius:8px;padding:7px;background:var(--ok-soft);border-left:2px solid var(--ok);font-size:11px"><strong>Lukas Weber</strong><div style="font-size:10px;color:var(--ink-muted)">Cleaning · 10:30</div></div>`:''}${ri===3&&ci===0?`<div style="border-radius:8px;padding:7px;background:var(--warn-soft);border-left:2px solid var(--warn);font-size:11px"><strong>Maya Patel</strong><div style="font-size:10px;color:var(--ink-muted)">Hold · 16:00</div></div>`:''}${ri===1&&ci===1?`<div style="font-size:10px;color:var(--ink-muted);text-align:center;padding-top:20px">Clinic Closed<br>(Christmas)</div>`:''}${ri===2&&ci===4?`<div style="border-radius:8px;padding:7px;background:var(--info-soft);border-left:2px solid var(--info);font-size:11px"><strong>Noah Berg</strong><div style="font-size:10px;color:var(--ink-muted)">Aligner Scan</div></div>`:''}</div>`).join('')}`).join('')}
        </div>
      </div>
      <aside class="mat-raised" style="border-radius:20px;padding:16px;display:flex;flex-direction:column;gap:10px;">
        <span class="eyebrow">Day-Chip Agenda</span>
        ${[['THU 24','10:30','Lukas Weber','Preventive Cleaning'],['THU 24','16:00','Maya Patel','Implant Hold'],['MON 28','14:00','Noah Berg','Aligner Scan']].map(([d,t,p,s])=>`<div class="mat-content" style="border-radius:12px;padding:10px;display:flex;gap:10px;align-items:center;"><div style="width:56px;border-right:0.75px solid var(--line-hairline);padding-right:6px"><div class="mono" style="font-size:10px;color:var(--accent-text)">${d}</div><div class="tnum" style="font-size:11px;font-weight:500">${t}</div></div><div><div style="font-size:12px;font-weight:500">${p}</div><div style="font-size:10px;color:var(--ink-muted)">${s}</div></div></div>`).join('')}
      </aside>
    </div>${dock('calendar')}</div>`;

  window.StarXViews['mod-auth-flow'] = () => `<div class="stage" style="display:grid;grid-template-columns:1fr 1fr;gap:0;align-items:stretch;">
    <div style="padding:44px;display:flex;flex-direction:column;justify-content:center;align-items:center;border-right:0.75px solid var(--line-hairline);background:radial-gradient(circle at 30% 30%, var(--accent-soft), transparent 60%), var(--bg-canvas);">
      <div class="mat-frost" style="width:390px;border-radius:26px;padding:30px;display:flex;flex-direction:column;gap:16px;">
        <span class="eyebrow">Step 1 · Human-Language Sign-In</span>
        <h2 class="page-title" style="font-size:24px">Sign in to StarX</h2>
        <p style="font-size:13px;color:var(--ink-secondary)">Enter your work email and we’ll send an 8-character sign-in code.</p>
        <label for="auth-email" class="eyebrow" style="position:absolute;left:-9999px">Work email</label>
        <input id="auth-email" readonly value="elena@apexdental.example" style="height:42px;border-radius:12px;padding:0 14px;background:var(--surface-raised);border:0.75px solid var(--line-strong);color:var(--ink-primary);font-family:var(--font-ui);font-size:13px"/>
        <button type="button" class="btn btn-primary" style="height:42px">Send sign-in code</button>
      </div>
    </div>
    <div style="padding:44px;display:flex;flex-direction:column;justify-content:center;align-items:center;">
      <div class="mat-frost" style="width:410px;border-radius:26px;padding:30px;display:flex;flex-direction:column;gap:16px;text-align:center;">
        <span class="eyebrow">Step 2 · 8-Character Alphanumeric OTP</span>
        <h2 class="page-title" style="font-size:24px">Enter your code</h2>
        <div style="display:flex;justify-content:center;gap:5px;">${['K','7','M','4','-','P','9','Q','2'].map(ch=>ch==='-'?`<span class="mono" style="padding:8px 2px;color:var(--ink-muted)">-</span>`:`<div class="mono" style="width:34px;height:44px;border-radius:10px;background:var(--surface-raised);border:1px solid ${ch==='2'?'var(--accent)':'var(--line-strong)'};display:flex;align-items:center;justify-content:center;font-size:17px">${ch}</div>`).join('')}</div>
        <button type="button" class="btn btn-primary" style="height:42px">Verify &amp; sign in</button>
        <span style="font-size:11px;color:var(--ink-muted)">Expires in 10 minutes · Resend code in 0:42</span>
      </div>
    </div>
  </div>`;

  window.StarXViews['mod-orders'] = () => `<div class="stage">${topbar('Orders · Creem MoR')}
    <div class="board-pad">
      <div class="mat-raised" style="border-radius:16px;padding:14px 20px;display:flex;justify-content:space-between;align-items:center;">
        <span style="font-size:12.5px;font-weight:500">Order SX-4093 · Maya Patel · Implant Deposit</span>
        <div style="display:flex;align-items:center;gap:10px;font-size:11px;"><span class="badge badge-ok"><span class="badge-dot"></span>Created</span>${arrowR()}<span class="badge badge-warn"><span class="badge-dot"></span>Pending</span>${arrowR()}<span class="badge badge-neutral">Confirmed</span>${arrowR()}<span class="badge badge-neutral">Fulfilled</span></div>
      </div>
      <div class="mat-content" style="border-radius:20px;overflow:hidden;"><table style="width:100%;border-collapse:collapse;font-size:13px;">
        <thead><tr style="border-bottom:0.75px solid var(--line-strong);color:var(--ink-muted);font-size:11px;text-align:left;"><th style="padding:13px 18px">ORDER</th><th>CUSTOMER</th><th>METHOD</th><th style="text-align:right;padding-right:24px">AMOUNT</th><th style="padding-right:18px;text-align:right">STATUS</th></tr></thead>
        <tbody>${[['SX-4093','Maya Patel','Creem Checkout','€1,250.00','warn','Unpaid'],['SX-4092','Lukas Weber','Creem Invoice','€380.00','ok','Paid'],['SX-4091','Noah Berg','Creem Checkout','€3,200.00','ok','Paid'],['SX-4090','Sofia Rossi','Creem Checkout','€950.00','ok','Paid'],['SX-4089','Daniel Kim','Creem Invoice','€1,850.00','info','Fulfilled'],['SX-4088','Aisha Khan','Creem Checkout','€420.00','ok','Paid']].map(([id,c,m,a,t,s])=>`<tr style="border-bottom:0.75px solid var(--line-hairline);"><td class="mono" style="padding:13px 18px">${id}</td><td>${c}</td><td style="color:var(--ink-muted)">${m}</td><td class="mono tnum" style="text-align:right;padding-right:24px">${a}</td><td style="padding-right:18px;text-align:right"><span class="badge badge-${t}"><span class="badge-dot"></span>${s}</span></td></tr>`).join('')}</tbody>
      </table>
      <div style="display:flex;justify-content:space-between;padding:12px 18px;font-size:11px;color:var(--ink-muted);"><span>Showing 6 of 42 orders · Sole MoR: Creem</span><span class="mono">Total visible: €8,050.00</span></div></div>
    </div>${dock('apps')}</div>`;

  window.StarXViews['mod-inbox'] = () => `<div class="stage">${topbar('Unified Inbox · 3 Channels')}
    <div style="display:grid;grid-template-columns:290px 1fr 310px;gap:14px;flex:1;padding:10px 26px 84px;max-width:1440px;width:100%;margin:0 auto;">
      <aside class="mat-content" style="border-radius:20px;padding:14px;display:flex;flex-direction:column;gap:8px;">
        <div style="display:flex;justify-content:space-between;align-items:center;"><span class="sec-title">Threads</span><span class="badge badge-warn"><span class="badge-dot"></span>2 SLA</span></div>
        <div class="seg" style="width:100%;justify-content:space-between;"><button type="button" class="active">All</button><button type="button">WhatsApp</button><button type="button">IG</button></div>
        ${[['Maya Patel','WhatsApp · 2m','Reschedule Thu 16:00?','err',true],['Lukas Weber','Web Chat · 14m','Cleaning confirmed','ok',false],['Aisha Khan','Instagram · 28m','Allianz coverage check','warn',false],['Noah Berg','WhatsApp · 1h','Aligner scan follow-up','neutral',false]].map(([n,ch,m,c,a])=>`
          <div style="padding:11px;border-radius:13px;background:${a?'var(--accent-soft)':'var(--surface-subtle)'};border:0.75px solid ${a?'var(--accent-line)':'var(--line-hairline)'};display:flex;flex-direction:column;gap:3px;">
            <div style="display:flex;justify-content:space-between;align-items:center;font-size:12.5px;font-weight:500;"><span>${n}</span><span class="badge badge-${c}" style="font-size:10px;padding:1px 6px">${ch.split(' · ')[1]}</span></div>
            <div style="font-size:11px;color:var(--ink-muted)">${ch.split(' · ')[0]} · ${m}</div>
          </div>`).join('')}
      </aside>
      <main class="mat-content" style="border-radius:20px;padding:18px;display:flex;flex-direction:column;gap:12px;">
        <div style="display:flex;justify-content:space-between;align-items:center;padding-bottom:10px;border-bottom:0.75px solid var(--line-hairline);">
          <div><div class="sec-title" style="font-size:16px">Maya Patel · WhatsApp Business</div><div class="label-sm">Order SX-4093 · Implant deposit pending</div></div>
          <span class="badge badge-warn"><span class="badge-dot"></span>SLA 04:18 left</span>
        </div>
        <div style="display:flex;flex-direction:column;gap:10px;flex:1;">
          <div style="align-self:flex-start;max-width:74%;padding:11px 14px;border-radius:16px 16px 16px 4px;background:var(--surface-raised);font-size:13px;line-height:1.45;">Hi Elena — could we shift my implant consult to Thursday 16:00 CET and split the €1,250 deposit?<div style="font-size:10px;color:var(--ink-muted);margin-top:4px">Maya Patel · 14:16 CET</div></div>
          <div style="align-self:flex-start;max-width:68%;padding:10px 14px;border-radius:16px 16px 16px 4px;background:var(--surface-raised);font-size:13px;line-height:1.45;">Also checking if Dr. Alvarez accepts 6-month installments.<div style="font-size:10px;color:var(--ink-muted);margin-top:4px">Maya Patel · 14:17 CET</div></div>
          <div style="align-self:flex-end;max-width:78%;padding:12px 14px;border-radius:16px 16px 4px 16px;background:var(--accent-soft);border:0.75px dashed var(--accent-line);font-size:13px;line-height:1.45;">
            <div style="display:flex;justify-content:space-between;margin-bottom:5px;font-size:10px;color:var(--accent-text);font-weight:600;"><span>AI Draft Preview · Not sent yet</span><span>Clara [1][2]</span></div>
            Thursday 16:00 CET is open with Dr. Alvarez. 6-month installments are available upon approval — I can hold the slot and send your Creem deposit link once confirmed.
          </div>
        </div>
        <div style="display:flex;flex-direction:column;gap:8px;padding-top:10px;border-top:0.75px solid var(--line-hairline);">
          <div class="mat-raised" style="border-radius:12px;padding:10px 13px;font-size:12.5px;color:var(--ink-muted)">Review or refine reply before sending…</div>
          <div style="display:flex;gap:8px;align-items:center;"><button type="button" class="btn btn-primary">Send reply</button><button type="button" class="btn btn-quiet">Edit draft</button><button type="button" class="btn btn-ghost">Assign human</button><span style="margin-left:auto;font-size:10.5px;color:var(--ink-muted)">File attach · Not enabled</span></div>
        </div>
      </main>
      <aside class="mat-raised" style="border-radius:20px;padding:16px;display:flex;flex-direction:column;gap:12px;">
        <span class="eyebrow">Customer &amp; Context</span>
        <div style="display:flex;align-items:center;gap:10px;"><span class="avatar" style="width:36px;height:36px;">MP</span><div><div style="font-size:13.5px;font-weight:500">Maya Patel</div><div class="label-sm">Lead score 92 · VIP</div></div></div>
        <div class="hairline-h"></div>
        <div style="font-size:12px;display:flex;flex-direction:column;gap:6px;"><div style="display:flex;justify-content:space-between;"><span style="color:var(--ink-muted)">Open Order</span><span class="mono">SX-4093</span></div><div style="display:flex;justify-content:space-between;"><span style="color:var(--ink-muted)">Balance Due</span><span class="mono tnum">€1,250</span></div><div style="display:flex;justify-content:space-between;"><span style="color:var(--ink-muted)">Next Slot</span><span>Thu 24 · 16:00</span></div></div>
        <div class="hairline-h"></div>
        <span class="eyebrow">Grounded Citations</span>
        <div style="font-size:11px;color:var(--ink-secondary);line-height:1.45">[1] Implant Pricing Guide 2027<br>[2] Dr. Alvarez Calendar (Dec 24)</div>
      </aside>
    </div>${dock('inbox')}</div>`;

  window.StarXViews['mod-crm'] = () => `<div class="stage">${topbar('CRM · Contacts & Leads')}
    <div style="display:grid;grid-template-columns:1fr 300px;gap:14px;flex:1;padding:10px 26px 84px;max-width:1440px;width:100%;margin:0 auto;">
      <div class="mat-content" style="border-radius:20px;overflow:hidden;display:flex;flex-direction:column;">
        <div style="display:flex;justify-content:space-between;align-items:center;padding:14px 18px;border-bottom:0.75px solid var(--line-hairline);">
          <div style="display:flex;align-items:center;gap:10px;"><h1 class="page-title" style="font-size:20px">Contacts (142)</h1><div class="seg"><button type="button" class="active">Ledger</button><button type="button">Pipeline</button></div></div>
          <button type="button" class="btn btn-primary btn-sm">+ New lead</button>
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:12.5px;">
          <thead><tr style="border-bottom:0.75px solid var(--line-strong);color:var(--ink-muted);font-size:10.5px;text-align:left;"><th style="padding:11px 18px">CONTACT</th><th>STAGE</th><th>SOURCE</th><th>SCORE</th><th style="text-align:right;padding-right:18px">EST. VALUE</th></tr></thead>
          <tbody>${[['Maya Patel','Qualified','WhatsApp',92,'€3,200','ok'],['Noah Berg','Proposal','Web Chat',84,'€1,850','info'],['Aisha Khan','Follow-up','Instagram',71,'€950','warn'],['Lukas Weber','Booked','Referral',96,'€380','ok'],['Sofia Rossi','New Lead','Instagram',63,'€1,250','neutral'],['Daniel Kim','Qualified','WhatsApp',88,'€2,400','ok'],['Elena Kovac','Booked','Referral',91,'€640','ok'],['Tomás Silva','Follow-up','Web Chat',69,'€1,100','warn']].map(([n,st,src,sc,v,c],i)=>`
            <tr style="border-bottom:0.75px solid var(--line-hairline);background:${i===0?'var(--accent-soft)':'transparent'};">
              <td style="padding:12px 18px;font-weight:500">${n}</td>
              <td><span class="badge badge-${c}"><span class="badge-dot"></span>${st}</span></td>
              <td style="color:var(--ink-muted)">${src}</td>
              <td><div style="display:flex;align-items:center;gap:6px;"><div style="width:58px;height:5px;border-radius:99px;background:var(--surface-hover)"><div style="width:${sc}%;height:100%;border-radius:99px;background:var(--accent)"></div></div><span class="mono tnum" style="font-size:11px">${sc}</span></div></td>
              <td class="mono tnum" style="text-align:right;padding-right:18px">${v}</td>
            </tr>`).join('')}</tbody>
        </table>
        <div style="margin-top:auto;padding:12px 18px;font-size:11px;color:var(--ink-muted);">Showing 8 of 142 contacts · Sorted by recent activity</div>
      </div>
      <aside class="mat-raised" style="border-radius:20px;padding:18px;display:flex;flex-direction:column;gap:12px;">
        <span class="eyebrow">Selected Record</span>
        <div class="sec-title" style="font-size:18px">Maya Patel</div>
        <span class="badge badge-ok" style="align-self:flex-start"><span class="badge-dot"></span>High intent · Implant</span>
        <div style="font-size:12px;color:var(--ink-secondary);line-height:1.5">Next best action: send Creem installment link after confirming Thu 24 Dec 16:00 CET hold.</div>
        <div class="hairline-h"></div>
        <div style="display:flex;gap:8px;"><button type="button" class="btn btn-primary btn-sm">Open thread</button><button type="button" class="btn btn-quiet btn-sm">Book slot</button></div>
      </aside>
    </div>${dock('crm')}</div>`;

  window.StarXViews['mod-tasks'] = () => `<div class="stage">${topbar('Tasks & Action Queue')}
    <div class="board-pad">
      <div class="board-title-bar"><div><span class="eyebrow">Priority SLA Action Queue</span><h1 class="page-title">Tasks (6 Open)</h1></div><div class="seg"><button type="button" class="active">Priority</button><button type="button">Owner</button><button type="button">Completed</button></div></div>
      <div class="mat-content" style="border-radius:20px;overflow:hidden;">
        ${[['err','Urgent','Confirm Maya Patel Thu 16:00 reschedule & deposit','Elena · SLA 14:30'],['warn','High','Review Atlas pause request for IG night campaign','Owner gate · 16:00'],['warn','High','Resolve Allianz Insurance FAQ conflict in Knowledge','Clara · Today'],['info','Normal','Follow up Noah Berg aligner scan (Mon 28)','Atlas · Mon 10:00'],['neutral','Normal','Export Q4 revenue reconciliation (Creem ledger)','Nova · Mon 28 Dec'],['info','Normal','Verify Google & Outlook holiday block rules','Elena · Tue 29 Dec']].map(([c,p,t,m])=>`
          <div style="display:grid;grid-template-columns:28px 92px 1fr 200px;align-items:center;padding:14px 18px;border-bottom:0.75px solid var(--line-hairline);gap:12px;">
            <span style="width:16px;height:16px;border-radius:5px;border:1.25px solid var(--line-strong);display:inline-block;"></span>
            <span class="badge badge-${c}" style="justify-content:center">${p}</span>
            <span style="font-size:13px;font-weight:500">${t}</span>
            <span class="mono" style="font-size:11px;color:var(--ink-muted);text-align:right">${m}</span>
          </div>`).join('')}
        <div style="padding:12px 18px;font-size:11px;color:var(--ink-muted);display:flex;justify-content:space-between;"><span>1 overdue SLA warning · 3 assigned to AI agents</span><span>12 completed this week</span></div>
      </div>
    </div>${dock('apps')}</div>`;

  window.StarXViews['mod-automations'] = () => `<div class="stage">${topbar('Automations · Workflow DAG')}
    <div class="board-pad">
      <div class="board-title-bar"><div><span class="eyebrow">Curved Bezier Execution Graph · Dry-Run Safe</span><h1 class="page-title">After-Hours Lead Recovery</h1></div><div style="display:flex;gap:8px;"><span class="badge badge-ok"><span class="badge-dot"></span>Active · L2 Supervised</span><button type="button" class="btn btn-quiet btn-sm">Run dry-run</button></div></div>
      <div class="mat-content" style="border-radius:22px;padding:34px 28px;position:relative;flex:1;min-height:360px;display:grid;grid-template-columns:repeat(4,1fr);gap:48px;align-items:center;">
        <svg data-wire-canvas data-wires="t1|g1|${isLight()?'#067659':'#4ADEA5'}|2;g1|a1|${isLight()?'#0369A1':'#38BDF8'}|2;g1|a2|${isLight()?'#A16207':'#F2C067'}|2|5 4;a1|o1|${isLight()?'#067659':'#4ADEA5'}|2;a2|o1|${isLight()?'#A16207':'#F2C067'}|2|5 4" style="position:absolute;inset:0;pointer-events:none;z-index:1;"></svg>
        <div data-node="t1" class="mat-raised" style="border-radius:16px;padding:16px;border-top:3px solid var(--accent);position:relative;z-index:2;"><span class="eyebrow" style="color:var(--accent-text)">Trigger</span><div class="sec-title" style="margin-top:4px">New WhatsApp Lead</div><div class="label-sm" style="margin-top:3px">Outside 08:00–18:00 CET</div></div>
        <div data-node="g1" class="mat-raised" style="border-radius:16px;padding:16px;border-top:3px solid var(--info);position:relative;z-index:2;"><span class="eyebrow" style="color:var(--info)">Guard</span><div class="sec-title" style="margin-top:4px">Consent &amp; L2 Gate</div><div class="label-sm" style="margin-top:3px">Rate limit · PII safe</div></div>
        <div style="display:flex;flex-direction:column;gap:26px;position:relative;z-index:2;">
          <div data-node="a1" class="mat-raised" style="border-radius:16px;padding:15px;border-top:3px solid var(--info);"><span class="eyebrow" style="color:var(--info)">Action</span><div class="sec-title" style="margin-top:4px">Draft Reply (Clara)</div><div class="label-sm" style="margin-top:3px">Grounded in FAQ</div></div>
          <div data-node="a2" class="mat-raised" style="border-radius:16px;padding:15px;border-top:3px solid var(--warn);"><span class="eyebrow" style="color:var(--warn)">Human Gate</span><div class="sec-title" style="margin-top:4px">Hold Deposit Link</div><div class="label-sm" style="margin-top:3px">Approval required</div></div>
        </div>
        <div data-node="o1" class="mat-raised" style="border-radius:16px;padding:16px;border-top:3px solid var(--ok);position:relative;z-index:2;"><span class="eyebrow" style="color:var(--ok)">Output</span><div class="sec-title" style="margin-top:4px">CRM + Audit Log</div><div class="label-sm" style="margin-top:3px">100% traceable</div></div>
      </div>
    </div>${dock('apps')}</div>`;

  window.StarXViews['mod-connect'] = () => `<div class="stage">${topbar('StarX Connect · MCP Hub')}
    <div class="board-pad">
      <div class="board-title-bar"><div><span class="eyebrow">Unified Tool Gateway · Authenticated Interoperability</span><h1 class="page-title">Connected Ecosystem (6)</h1></div><span class="badge badge-info">MCP Server · Production gated</span></div>
      <div class="mat-content" style="border-radius:22px;padding:28px;flex:1;position:relative;display:grid;grid-template-columns:1fr 220px 1fr;gap:40px;align-items:center;">
        <svg data-wire-canvas data-wires="c1|hub|${isLight()?'#067659':'#4ADEA5'}|2;c2|hub|${isLight()?'#067659':'#4ADEA5'}|2;c3|hub|${isLight()?'#0369A1':'#7CC4FA'}|2;hub|r1|${isLight()?'#067659':'#4ADEA5'}|2;hub|r2|${isLight()?'#067659':'#4ADEA5'}|2;hub|r3|${isLight()?'#067659':'#4ADEA5'}|2" style="position:absolute;inset:0;pointer-events:none;z-index:1;"></svg>
        <div style="display:flex;flex-direction:column;gap:14px;position:relative;z-index:2;">
          ${[['c1','WhatsApp Business','Meta published · Live','ok'],['c2','Instagram DM','Meta published · Live','ok'],['c3','Web Chat Widget','Embed active','ok']].map(([id,n,s,c])=>`<div data-node="${id}" class="mat-raised" style="border-radius:15px;padding:14px 16px;display:flex;justify-content:space-between;align-items:center;"><div><div style="font-size:13px;font-weight:500">${n}</div><div class="label-sm">${s}</div></div><span class="badge badge-${c}"><span class="badge-dot"></span>OK</span></div>`).join('')}
        </div>
        <div data-node="hub" class="mat-frost" style="border-radius:24px;padding:22px;text-align:center;display:flex;flex-direction:column;align-items:center;gap:8px;position:relative;z-index:2;border-color:var(--accent-line);">
          ${A.intelligenceCore(58,'lattice','collaborating',true,isLight())}
          <div class="sec-title">Unified Tool Gateway</div>
          <div class="mono" style="font-size:10px;color:var(--ink-muted)">RBAC · Rate Limit · Audit</div>
        </div>
        <div style="display:flex;flex-direction:column;gap:14px;position:relative;z-index:2;">
          ${[['r1','Google Calendar','Verified sync','ok'],['r2','Outlook Calendar','Verified sync','ok'],['r3','Creem Billing MoR','Active sole MoR','ok']].map(([id,n,s,c])=>`<div data-node="${id}" class="mat-raised" style="border-radius:15px;padding:14px 16px;display:flex;justify-content:space-between;align-items:center;"><div><div style="font-size:13px;font-weight:500">${n}</div><div class="label-sm">${s}</div></div><span class="badge badge-${c}"><span class="badge-dot"></span>OK</span></div>`).join('')}
        </div>
      </div>
    </div>${dock('apps')}</div>`;

  window.StarXViews['mod-analytics'] = () => `<div class="stage">${topbar('Analytics & Reports')}
    <div class="board-pad">
      <div class="board-title-bar"><div><span class="eyebrow">Multi-Format Operational Telemetry · Daily Sum = €48,920 Exact</span><h1 class="page-title">Revenue &amp; Funnel (7d)</h1></div><div style="display:flex;gap:8px;align-items:center;"><span class="badge badge-neutral">Predictive ML forecast · Not enabled</span><div class="seg"><button type="button" class="active">7d</button><button type="button">30d</button></div></div></div>
      <div style="display:grid;grid-template-columns:1.25fr 0.75fr;gap:14px;">
        <div class="mat-content" style="border-radius:20px;padding:20px;display:flex;flex-direction:column;gap:10px;">
          <div style="display:flex;justify-content:space-between;align-items:baseline;"><span class="kpi-val" style="font-size:34px">€48,920</span><span class="badge badge-ok"><span class="badge-dot"></span>+12.4% vs prior 7d</span></div>
          ${A.areaChart({ h: 168, light: isLight(), showYAxis: true })}
          <div style="display:flex;justify-content:space-between;font-size:10px;color:var(--ink-muted);padding-left:46px;" class="tnum"><span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span><span>Sun</span></div>
        </div>
        <div class="mat-content" style="border-radius:20px;padding:20px;display:flex;flex-direction:column;gap:14px;">
          <span class="sec-title">Conversion Funnel</span>
          ${[['Inquiries','142',100,'var(--info)'],['Qualified','96',68,'var(--accent)'],['Booked','48',34,'var(--accent)'],['Paid Orders','31',22,'var(--ok)']].map(([l,v,p,c])=>`<div><div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px;"><span>${l}</span><span class="mono tnum">${v}</span></div><div style="height:10px;border-radius:99px;background:var(--surface-hover)"><div style="width:${p}%;height:100%;border-radius:99px;background:${c}"></div></div></div>`).join('')}
        </div>
      </div>
      <div class="mat-content" style="border-radius:20px;padding:18px;display:grid;grid-template-columns:repeat(3,1fr);gap:18px;">
        ${[['WhatsApp Business','€24,600','50% share',50],['Instagram DM','€14,120','29% share',29],['Web Chat Widget','€10,200','21% share',21]].map(([n,v,s,p])=>`<div><div style="display:flex;justify-content:space-between;font-size:12.5px;"><span style="font-weight:500">${n}</span><span class="mono tnum">${v}</span></div><div style="height:6px;border-radius:99px;background:var(--surface-hover);margin:7px 0 4px;"><div style="width:${p}%;height:100%;border-radius:99px;background:var(--accent)"></div></div><span class="label-sm">${s}</span></div>`).join('')}
      </div>
    </div>${dock('analytics')}</div>`;

  window.StarXViews['mod-settings'] = () => `<div class="stage">${topbar('Settings · Workspace & Preferences')}
    <div style="display:grid;grid-template-columns:230px 1fr;gap:16px;flex:1;padding:10px 26px 84px;max-width:1440px;width:100%;margin:0 auto;">
      <aside class="mat-content" style="border-radius:20px;padding:12px;display:flex;flex-direction:column;gap:4px;">
        ${[['Workspace & Brand',true],['Optical & Theme',false],['AI Autonomy (L2)',false],['Billing (Creem)',false],['Paired Devices',false],['Privacy & Audit',false]].map(([l,a])=>`<button type="button" class="btn ${a?'btn-quiet':'btn-ghost'}" style="justify-content:flex-start;width:100%;border-radius:11px;${a?'border-color:var(--accent-line);background:var(--accent-soft);color:var(--ink-primary)':''}">${l}</button>`).join('')}
      </aside>
      <main class="mat-content" style="border-radius:20px;padding:22px;display:flex;flex-direction:column;gap:16px;">
        <div><h1 class="page-title" style="font-size:22px">Workspace &amp; Optical Defaults</h1><p class="label-sm" style="margin-top:4px">Apex Dental Studio · Owner preferences synced per workspace</p></div>
        <div class="hairline-h"></div>
        ${[['Default Material','Frosted glass · 100% transparency intensity'],['Optical Refraction','57% thickness · 70% refraction · 35% reflection'],['Motion Profile','Speed 65 · Elasticity 25 · Depth 75 · Morph 85'],['Merchant of Record','Creem (sole active billing provider)'],['Accessibility','Semantic status colors locked · Reduced-transparency ready']].map(([k,v])=>`<div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:0.75px solid var(--line-hairline);font-size:13px;"><span style="font-weight:500">${k}</span><span class="mono" style="font-size:11.5px;color:var(--ink-secondary)">${v}</span></div>`).join('')}
        <div style="display:flex;gap:8px;margin-top:auto;"><button type="button" class="btn btn-primary">Open Personalization Studio</button><button type="button" class="btn btn-quiet">Reset defaults</button></div>
      </main>
    </div>${dock('settings')}</div>`;
})();
