/* =====================================================================
   STARX LIQUID V3 — SHARED SHELL (SINGLE SOURCE OF TRUTH)
   Consumed identically by views-a.js and views-b.js so topbar, sync-chip,
   notifications bell, dock-divider, tooltip, and All Modules icon stay
   100% consistent across every screen.
   ===================================================================== */
window.StarXShell = (() => {
  const isLight = () => {
    const t = document.documentElement.dataset.theme;
    return t === 'light' || t === 'hc-light' || t === 'rt-light';
  };
  const minSvg = () => `<svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><line x1="2" y1="6" x2="10" y2="6"/></svg>`;
  const maxSvg = () => `<svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.2" aria-hidden="true"><rect x="2" y="2" width="8" height="8" rx="1.2"/></svg>`;
  const closeSvg = () => `<svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M2.5 2.5l7 7M9.5 2.5l-7 7"/></svg>`;

  function topbar(title = 'Apex Dental Studio', opts = {}) {
    const A = window.StarXAssets;
    const { showWin = false, sync = '2 pending sync', compact = false } = opts;
    return `<header class="topbar" style="${compact ? 'padding:0 16px;height:44px;' : ''}">
      <div class="topbar-l">
        ${A.brandMark(19)}<span class="brand-name">StarX Flow</span><span class="sep-slash">/</span>
        <span class="ws-pill">${title}</span>
        ${sync ? `<span class="sync-chip"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/></svg>${sync}</span>` : ''}
      </div>
      <div class="topbar-r">
        ${compact ? '' : `<button type="button" class="search-pill" aria-label="Search or ask StarX"><span>Search or ask</span><kbd>Ctrl+K</kbd></button>`}
        <button type="button" class="icon-btn" aria-label="Notifications (2 unread)"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg><span class="notif-dot">2</span></button>
        <span class="avatar" aria-label="Elena Alvarez">EL</span>
      </div>
    </header>
    <div class="win-reveal mat-crystal ${showWin ? 'open' : ''}" role="region" aria-label="Window controls">
      <span style="font-size:11px;font-weight:500">Apex Dental Studio</span>
      <span class="mono" style="font-size:10px;color:var(--ink-muted);margin-right:4px">Alt+Shift+T</span>
      <button type="button" class="win-btn" aria-label="Minimize window">${minSvg()}</button>
      <button type="button" class="win-btn" aria-label="Maximize window">${maxSvg()}</button>
      <button type="button" class="win-btn close" aria-label="Close window">${closeSvg()}</button>
    </div>`;
  }

  function crystalDock(active = 'home', hover = null, aiState = 'idle', aiForm = 'prism') {
    const A = window.StarXAssets;
    const light = isLight();
    const t = document.documentElement.dataset.theme;
    const v = t === 'hc-dark' ? 'hc' : t === 'hc-light' ? 'hc-light' : light ? 'color-light' : 'color-dark';
    const item = ([id, lbl]) => `<button type="button" class="dock-item ${active === id ? 'active' : ''}" aria-label="${lbl}" aria-current="${active === id ? 'page' : 'false'}" data-label="${lbl}">${A.moduleIcon(id, 22, { variant: v, active: active === id })}<span class="dock-pip"></span></button>`;
    const appsActive = active === 'apps';
    const appsStroke = t === 'hc-dark' ? '#FFFFFF' : t === 'hc-light' ? '#000000' : appsActive ? 'var(--accent-text)' : 'var(--ink-secondary)';
    return `<div class="dock-wrap">
      <div class="dock-tooltip mat-frost ${hover ? 'show' : ''}" role="status">${hover || 'Home'}</div>
      <nav class="dock" aria-label="Primary dock">
        <div class="dock-capsule mat-crystal">${[['home','Home'],['inbox','Inbox'],['crm','CRM'],['calendar','Calendar']].map(item).join('')}</div>
        <button type="button" class="dock-bridge mat-crystal" aria-label="Ask StarX Intelligence">${A.intelligenceCore(40, aiForm, aiState, true, light)}</button>
        <div class="dock-capsule mat-crystal">${[['workforce','Workforce'],['analytics','Analytics'],['settings','Settings']].map(item).join('')}<div class="dock-divider" aria-hidden="true"></div><button type="button" class="dock-item ${appsActive ? 'active' : ''}" aria-label="All Modules" aria-current="${appsActive ? 'page' : 'false'}" data-label="All Modules"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="${appsStroke}" stroke-width="1.65" aria-hidden="true"><rect x="4" y="4" width="6" height="6" rx="1.8"/><rect x="14" y="4" width="6" height="6" rx="1.8"/><rect x="4" y="14" width="6" height="6" rx="1.8"/><rect x="14" y="14" width="6" height="6" rx="1.8"/></svg><span class="dock-pip"></span></button></div>
      </nav>
    </div>`;
  }

  return { isLight, topbar, crystalDock, minSvg, maxSvg, closeSvg };
})();
