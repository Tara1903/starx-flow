/* =====================================================================
   STARX LIQUID V3 — EXPANDED ORIGINAL VISUAL ASSET SYSTEM
   - 17 bespoke freeform optical module icons (Dark/Light/Mono/Tint/HC/Active)
   - 6 volumetric layered app/launcher icons (original StarX bevel lighting)
   - 5 distinct AI agent avatars + 5 Intelligence Core forms x 10 observable states
   - 6 optical system-state illustrations + animated spinner
   - Exact Mon-Sun aligned area chart, radial Business Health gauge, sparklines
   ===================================================================== */

window.StarXAssets = (() => {
  function brandMark(size = 20, color = 'var(--accent-text)') {
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" aria-label="StarX Flow">
      <path d="M12 1.8C13.1 7.6 16.4 10.9 22.2 12C16.4 13.1 13.1 16.4 12 22.2C10.9 16.4 7.6 13.1 1.8 12C7.6 10.9 10.9 7.6 12 1.8Z" fill="${color}"/>
    </svg>`;
  }

  const ICON_DEFS = {
    home: { accent: '#4ADEA5', lightAccent: '#067659', svg: (a, s) => `<rect x="4" y="5" width="9.5" height="19" rx="3" fill="${a}" fill-opacity=".22" stroke="${a}" stroke-width="1.4"/><rect x="16" y="5" width="9" height="8.5" rx="2.6" fill="${a}" fill-opacity=".86"/><rect x="16" y="16" width="9" height="8" rx="2.6" fill="${s}" fill-opacity=".42" stroke="${a}" stroke-width="1.1"/><line x1="6.5" y1="8.5" x2="10.5" y2="8.5" stroke="${a}" stroke-width="1.2" stroke-linecap="round"/>` },
    inbox: { accent: '#56CCF2', lightAccent: '#0284C7', svg: (a, s) => `<rect x="9" y="4.5" width="16" height="11.5" rx="3.4" fill="${s}" fill-opacity=".35" stroke="${a}" stroke-width="1.15"/><path d="M4 11.5C4 9.57 5.57 8 7.5 8H20C21.93 8 23.5 9.57 23.5 11.5V19C23.5 20.93 21.93 22.5 20 22.5H10.5L5.2 25.5V22.5C4.5 22 4 21 4 19V11.5Z" fill="${a}" fill-opacity=".22" stroke="${a}" stroke-width="1.4"/><line x1="8.5" y1="13.5" x2="19" y2="13.5" stroke="${a}" stroke-width="1.5" stroke-linecap="round"/><line x1="8.5" y1="17.5" x2="14.8" y2="17.5" stroke="${a}" stroke-width="1.5" stroke-linecap="round" stroke-opacity=".75"/>` },
    crm: { accent: '#22D3EE', lightAccent: '#0E7490', svg: (a, s) => `<path d="M14.5 6.8L22.2 20.2H6.8L14.5 6.8Z" fill="${a}" fill-opacity=".11" stroke="${a}" stroke-width="1.25" stroke-linejoin="round"/><circle cx="14.5" cy="7.2" r="3.4" fill="${a}" fill-opacity=".9"/><circle cx="7.2" cy="20" r="2.9" fill="${s}" fill-opacity=".55" stroke="${a}" stroke-width="1.3"/><circle cx="21.8" cy="20" r="2.9" fill="${a}" fill-opacity=".42" stroke="${a}" stroke-width="1.3"/>` },
    calendar: { accent: '#60A5FA', lightAccent: '#1D4ED8', svg: (a, s) => `<rect x="4.5" y="7" width="20" height="17.5" rx="4" fill="${a}" fill-opacity=".15" stroke="${a}" stroke-width="1.35"/><path d="M4.5 11C4.5 8.79 6.29 7 8.5 7H20.5C22.71 7 24.5 8.79 24.5 11V12.2H4.5V11Z" fill="${a}" fill-opacity=".78"/><rect x="9.2" y="4.2" width="2" height="4.8" rx="1" fill="${a}"/><rect x="17.8" y="4.2" width="2" height="4.8" rx="1" fill="${a}"/><circle cx="10.2" cy="17" r="1.6" fill="${a}"/><circle cx="14.5" cy="17" r="1.6" fill="${s}" fill-opacity=".6"/><rect x="17.2" y="15.4" width="3.4" height="3.2" rx="1" fill="${a}" fill-opacity=".85"/>` },
    orders: { accent: '#94A3B8', lightAccent: '#334155', svg: (a, s) => `<path d="M14.5 4L24.5 9.6L14.5 15.2L4.5 9.6L14.5 4Z" fill="${a}" fill-opacity=".75"/><path d="M4.5 9.6L14.5 15.2V25.2L4.5 19.6V9.6Z" fill="${a}" fill-opacity=".30" stroke="${a}" stroke-width="1.15" stroke-linejoin="round"/><path d="M24.5 9.6L14.5 15.2V25.2L24.5 19.6V9.6Z" fill="${s}" fill-opacity=".22" stroke="${a}" stroke-width="1.15" stroke-linejoin="round"/><path d="M9.6 6.8L19.5 12.4" stroke="#fff" stroke-opacity=".55" stroke-width="1.1"/>` },
    tasks: { accent: '#A3B8CC', lightAccent: '#334155', svg: (a, s) => `<rect x="5" y="5" width="19" height="19" rx="6" transform="rotate(6 14.5 14.5)" fill="${a}" fill-opacity=".14" stroke="${a}" stroke-width="1.35"/><path d="M9.6 14.8L13 18.2L19.8 11" stroke="${a}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="21" cy="7.5" r="2" fill="${s}" fill-opacity=".7"/>` },
    workforce: { accent: '#7DD3FC', lightAccent: '#0369A1', svg: (a, s) => `<polygon points="10.5,6.5 16.2,9.8 16.2,16.4 10.5,19.7 4.8,16.4 4.8,9.8" fill="${s}" fill-opacity=".28" stroke="${a}" stroke-width="1.3" stroke-linejoin="round"/><polygon points="19.2,9.5 24.4,12.5 24.4,18.5 19.2,21.5 14,18.5 14,12.5" fill="${a}" fill-opacity=".30" stroke="${a}" stroke-width="1.35" stroke-linejoin="round"/><circle cx="10.5" cy="13.1" r="1.9" fill="${a}"/><circle cx="19.2" cy="15.5" r="2.2" fill="${a}"/>` },
    autopilot: { accent: '#4ADEA5', lightAccent: '#067659', svg: (a, s) => `<circle cx="14.5" cy="14.5" r="9.6" fill="${a}" fill-opacity=".10" stroke="${a}" stroke-width="1.1" stroke-dasharray="3.2 2.4"/><path d="M14.5 4.9A9.6 9.6 0 0 1 24.1 14.5" stroke="${a}" stroke-width="2" stroke-linecap="round"/><g transform="rotate(34 14.5 14.5)"><path d="M14.5 7.4L17 14.5L14.5 21.6L12 14.5Z" fill="${a}" fill-opacity=".86"/><path d="M14.5 14.5L17 14.5L14.5 21.6Z" fill="${s}" fill-opacity=".5"/></g>` },
    sxie: { accent: '#38BDF8', lightAccent: '#0284C7', svg: (a, s) => `<polygon points="14.5,3.8 24,9.2 24,19.8 14.5,25.2 5,19.8 5,9.2" fill="${a}" fill-opacity=".13" stroke="${a}" stroke-width="1.3" stroke-linejoin="round"/><polygon points="14.5,8.2 20.1,11.4 20.1,17.6 14.5,20.8 8.9,17.6 8.9,11.4" fill="${s}" fill-opacity=".35" stroke="${a}" stroke-width="1"/><circle cx="14.5" cy="14.5" r="2.5" fill="${a}"/>` },
    knowledge: { accent: '#2DD4BF', lightAccent: '#0F766E', svg: (a, s) => `<rect x="8.5" y="4" width="15" height="17.5" rx="2.6" fill="${s}" fill-opacity=".28" stroke="${a}" stroke-width="1.15"/><rect x="5.5" y="7.5" width="15" height="17.5" rx="2.8" fill="${a}" fill-opacity=".22" stroke="${a}" stroke-width="1.4"/><line x1="9" y1="13" x2="17" y2="13" stroke="${a}" stroke-width="1.4" stroke-linecap="round"/><line x1="9" y1="17" x2="14.5" y2="17" stroke="${a}" stroke-width="1.4" stroke-linecap="round" stroke-opacity=".72"/>` },
    intelligence: { accent: '#6EE7B7', lightAccent: '#067659', svg: (a, s) => `<circle cx="14.5" cy="14.5" r="9" fill="${a}" fill-opacity=".08" stroke="${a}" stroke-width="1.1" stroke-opacity=".6"/><polygon points="14.5,6.8 20.6,14.5 14.5,22.2 8.4,14.5" fill="${a}" fill-opacity=".32" stroke="${a}" stroke-width="1.35" stroke-linejoin="round"/><circle cx="14.5" cy="14.5" r="2.6" fill="${a}"/><ellipse cx="14.5" cy="14.5" rx="10.4" ry="4.2" fill="none" stroke="${s}" stroke-width="1.05" stroke-opacity=".7"/>` },
    automation: { accent: '#F2C067', lightAccent: '#B45309', svg: (a, s) => `<path d="M7.5 8.5C15.5 8.5 13.5 20.5 21.5 20.5" stroke="${a}" stroke-width="1.8" stroke-linecap="round" fill="none"/><circle cx="7.5" cy="8.5" r="3" fill="${a}" fill-opacity=".9"/><circle cx="21.5" cy="20.5" r="3" fill="${a}" fill-opacity=".32" stroke="${a}" stroke-width="1.4"/><circle cx="14.5" cy="14.5" r="2.2" fill="${s}"/>` },
    connect: { accent: '#818CF8', lightAccent: '#4338CA', svg: (a, s) => `<circle cx="10.6" cy="14.5" r="5.8" fill="${a}" fill-opacity=".14" stroke="${a}" stroke-width="1.5"/><circle cx="18.4" cy="14.5" r="5.8" fill="${s}" fill-opacity=".18" stroke="${a}" stroke-width="1.5" stroke-opacity=".78"/><circle cx="14.5" cy="14.5" r="1.9" fill="${a}"/>` },
    analytics: { accent: '#38BDF8', lightAccent: '#0369A1', svg: (a, s) => `<rect x="4.5" y="16" width="4.8" height="8.5" rx="1.8" fill="${s}" fill-opacity=".42"/><rect x="12.1" y="10.5" width="4.8" height="14" rx="1.8" fill="${a}" fill-opacity=".55"/><rect x="19.7" y="4.8" width="4.8" height="19.7" rx="1.8" fill="${a}" fill-opacity=".92"/><path d="M6.8 12.2L14.5 7.4L22.1 2.9" stroke="${a}" stroke-width="1.2" stroke-linecap="round" stroke-dasharray="2 2"/>` },
    alerts: { accent: '#F2C067', lightAccent: '#B45309', svg: (a, s) => `<path d="M14.5 5.2C10.2 5.2 8 8.7 8 12.8C8 16.5 6.8 18.6 5.5 20.2H23.5C22.2 18.6 21 16.5 21 12.8C21 8.7 18.8 5.2 14.5 5.2Z" fill="${a}" fill-opacity=".22" stroke="${a}" stroke-width="1.4" stroke-linejoin="round"/><circle cx="14.5" cy="23.2" r="2" fill="${a}"/><circle cx="20.6" cy="7.5" r="2.8" fill="${s}"/>` },
    settings: { accent: '#CBD5E1', lightAccent: '#334155', svg: (a, s) => `<circle cx="14.5" cy="14.5" r="8.6" fill="${a}" fill-opacity=".10" stroke="${a}" stroke-width="1.35"/><circle cx="14.5" cy="14.5" r="3.4" fill="${a}" fill-opacity=".86"/><line x1="14.5" y1="3.4" x2="14.5" y2="7.2" stroke="${a}" stroke-width="1.5" stroke-linecap="round"/><line x1="14.5" y1="21.8" x2="14.5" y2="25.6" stroke="${a}" stroke-width="1.5" stroke-linecap="round"/><line x1="3.4" y1="14.5" x2="7.2" y2="14.5" stroke="${s}" stroke-width="1.5" stroke-linecap="round"/><line x1="21.8" y1="14.5" x2="25.6" y2="14.5" stroke="${s}" stroke-width="1.5" stroke-linecap="round"/>` },
    design_lab: { accent: '#A78BFA', lightAccent: '#6D28D9', svg: (a, s) => `<polygon points="14.5,4.2 24.4,23.2 4.6,23.2" fill="${a}" fill-opacity=".16" stroke="${a}" stroke-width="1.35" stroke-linejoin="round"/><line x1="3" y1="14.8" x2="12.6" y2="13" stroke="${a}" stroke-width="1.3" stroke-linecap="round"/><line x1="16.4" y1="12.4" x2="25.6" y2="10.2" stroke="#4ADEA5" stroke-width="1.2" stroke-linecap="round"/><line x1="16.8" y1="14.2" x2="26" y2="15.4" stroke="${s}" stroke-width="1.2" stroke-linecap="round"/>` }
  };

  function moduleIcon(id, size = 24, opts = {}) {
    const def = ICON_DEFS[id] || ICON_DEFS.home;
    const { variant = 'color-dark', active = false, tint = null } = opts;
    let a = def.accent, s = '#94A3B8';
    if (variant === 'color-light') { a = def.lightAccent; s = '#64748B'; }
    if (variant === 'mono') { a = 'currentColor'; s = 'currentColor'; }
    if (variant === 'hc') { a = '#FFFFFF'; s = '#FFFFFF'; }
    if (variant === 'hc-light') { a = '#000000'; s = '#000000'; }
    if (tint) { a = tint; s = tint; }
    const glow = active ? `filter: drop-shadow(0 0 10px ${a}99);` : '';
    return `<svg width="${size}" height="${size}" viewBox="0 0 29 29" fill="none" style="${glow}" aria-hidden="true">${active ? `<circle cx="14.5" cy="14.5" r="12.5" fill="${a}" fill-opacity="0.16" stroke="${a}" stroke-opacity="0.45" stroke-width="0.9"/>` : ''}${def.svg(a, s)}</svg>`;
  }

  let _uid = 0;
  const nextUid = (p) => `${p}${++_uid}`;

  // Original Volumetric Layered App / Launcher Icons (sculpted glass-bevel lighting)
  function volumetricAppIcon(id, size = 64) {
    const defs = {
      starx: ['#0E1B18', '#4ADEA5', '#7CC4FA', 'brand'],
      inbox: ['#0A1924', '#56CCF2', '#A5F3FC', 'inbox'],
      intelligence: ['#0D1D1E', '#4ADEA5', '#A78BFA', 'prism'],
      workforce: ['#0E1722', '#7DD3FC', '#4ADEA5', 'workforce'],
      analytics: ['#0B1726', '#38BDF8', '#22D3EE', 'analytics'],
      settings: ['#161A22', '#CBD5E1', '#64748B', 'settings']
    };
    const [bg, c1, c2, sym] = defs[id] || defs.starx;
    const uid = nextUid('vi');
    const inner = sym === 'brand'
      ? `<path d="M32 13C34.2 24.4 39.6 29.8 51 32C39.6 34.2 34.2 39.6 32 51C29.8 39.6 24.4 34.2 13 32C24.4 29.8 29.8 24.4 32 13Z" fill="url(#${uid}fg)"/>`
      : sym === 'prism'
        ? `<polygon points="32,12 49,32 32,52 15,32" fill="url(#${uid}fg)" stroke="rgba(255,255,255,0.72)" stroke-width="1"/><polygon points="32,12 41,32 32,27" fill="#FFFFFF" fill-opacity="0.34"/><circle cx="32" cy="32" r="4.5" fill="#FFF"/>`
        : `<g transform="translate(13,13) scale(1.31)">${ICON_DEFS[sym].svg(c1, '#E2E8F0')}</g>`;
    return `<svg width="${size}" height="${size}" viewBox="0 0 64 64" fill="none">
      <defs>
        <linearGradient id="${uid}bg" gradientUnits="userSpaceOnUse" x1="8" y1="4" x2="56" y2="60"><stop offset="0%" stop-color="${c1}" stop-opacity="0.36"/><stop offset="48%" stop-color="${bg}"/><stop offset="100%" stop-color="#050608"/></linearGradient>
        <linearGradient id="${uid}rim" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="64"><stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.68"/><stop offset="45%" stop-color="${c1}" stop-opacity="0.30"/><stop offset="100%" stop-color="${c2}" stop-opacity="0.45"/></linearGradient>
        <linearGradient id="${uid}fg" gradientUnits="userSpaceOnUse" x1="16" y1="12" x2="48" y2="52"><stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.96"/><stop offset="45%" stop-color="${c1}"/><stop offset="100%" stop-color="${c2}"/></linearGradient>
      </defs>
      <rect x="2" y="2" width="60" height="60" rx="16" fill="url(#${uid}bg)" stroke="url(#${uid}rim)" stroke-width="1.2"/>
      <rect x="6" y="5" width="52" height="22" rx="11" fill="#FFFFFF" fill-opacity="0.09"/>
      ${inner}
    </svg>`;
  }

  const STATE_COLORS = {
    idle: ['#4ADEA5', '#7CC4FA'],
    listening: ['#38BDF8', '#93C5FD'],
    processing: ['#34D399', '#38BDF8'],
    executing: ['#4ADEA5', '#10B981'],
    collaborating: ['#22D3EE', '#7DD3FC'],
    awaiting_approval: ['#4ADEA5', '#7CC4FA'],
    completed: ['#4ADEA5', '#A7F3D0'],
    interrupted: ['#94A3B8', '#CBD5E1'],
    error: ['#F87171', '#FCA5A5'],
    speaking: ['#A78BFA', '#7DD3FC']
  };
  const STATE_COLORS_LIGHT = {
    idle: ['#066C51', '#0369A1'],
    listening: ['#0369A1', '#0E7490'],
    processing: ['#066C51', '#0369A1'],
    executing: ['#066C51', '#047857'],
    collaborating: ['#0E7490', '#0369A1'],
    awaiting_approval: ['#066C51', '#A16207'],
    completed: ['#066C51', '#059669'],
    interrupted: ['#475569', '#64748B'],
    error: ['#B91C1C', '#DC2626'],
    speaking: ['#6D28D9', '#0369A1']
  };

  function intelligenceCore(size = 44, form = 'prism', state = 'idle', animated = true, light = false) {
    const palette = light ? STATE_COLORS_LIGHT : STATE_COLORS;
    const [c1, c2] = palette[state] || palette.idle;
    const ringCol = state === 'awaiting_approval' ? (light ? '#A16207' : '#F2C067') : c1;
    const uid = nextUid('sx');
    const spin = animated && state !== 'idle' && state !== 'interrupted' ? 'anim-spin' : '';
    const rev = animated && (state === 'processing' || state === 'collaborating' || state === 'executing') ? 'anim-rev' : '';
    const br = animated ? 'anim-breath' : '';
    const stateMarker = {
      idle: `<circle cx="50" cy="50" r="40" fill="none" stroke="${c1}" stroke-width="1.2" opacity="0.48"/>`,
      listening: `<circle cx="50" cy="50" r="41" fill="none" stroke="${c1}" stroke-width="1.6" stroke-dasharray="10 10" opacity="0.85"/><circle cx="50" cy="9" r="3" fill="${c1}"/>`,
      processing: `<circle cx="50" cy="50" r="40" fill="none" stroke="${c1}" stroke-width="1.8" stroke-dasharray="60 66" transform="rotate(-90 50 50)" opacity="0.95"/><circle cx="50" cy="50" r="45" fill="none" stroke="${c2}" stroke-width="1" stroke-dasharray="28 110" transform="rotate(60 50 50)" opacity="0.72"/>`,
      executing: `<circle cx="50" cy="50" r="40" fill="none" stroke="${c1}" stroke-width="2.1" stroke-dasharray="140 112" transform="rotate(-90 50 50)"/><circle cx="50" cy="10" r="2.6" fill="#FFFFFF"/><circle cx="90" cy="50" r="2.6" fill="${c1}"/>`,
      collaborating: `<circle cx="50" cy="50" r="40" fill="none" stroke="${c2}" stroke-width="1.4" stroke-dasharray="44 19" opacity="0.9"/><circle cx="24" cy="24" r="3" fill="${c1}"/><circle cx="76" cy="24" r="3" fill="${c2}"/><circle cx="50" cy="90" r="3" fill="${c1}"/>`,
      awaiting_approval: `<circle cx="50" cy="50" r="41" fill="none" stroke="${ringCol}" stroke-width="2" stroke-dasharray="6 5" opacity="0.95"/>`,
      completed: `<circle cx="50" cy="50" r="40" fill="none" stroke="${c1}" stroke-width="2.2" opacity="0.95"/><circle cx="50" cy="50" r="44.5" fill="none" stroke="${c1}" stroke-width="0.9" opacity="0.45"/>`,
      interrupted: `<circle cx="50" cy="50" r="40" fill="none" stroke="#94A3B8" stroke-width="1.5" stroke-dasharray="20 12" opacity="0.68"/><line x1="22" y1="78" x2="78" y2="22" stroke="#CBD5E1" stroke-width="1.8" stroke-linecap="round" opacity="0.7"/>`,
      error: `<circle cx="50" cy="50" r="40" fill="none" stroke="#F87171" stroke-width="2.2" opacity="0.95"/><line x1="50" y1="10" x2="50" y2="18" stroke="#F87171" stroke-width="2.2" stroke-linecap="round"/>`,
      speaking: `<circle cx="50" cy="50" r="39" fill="none" stroke="#A78BFA" stroke-width="1.7" opacity="0.9"/><circle cx="50" cy="50" r="44.5" fill="none" stroke="#7DD3FC" stroke-width="1.2" stroke-dasharray="14 14" opacity="0.82"/>`
    }[state] || '';

    let inner = '';
    if (form === 'prism') {
      inner = `<circle cx="50" cy="50" r="42" fill="url(#${uid}halo)" opacity="0.72"/><circle cx="50" cy="50" r="34" fill="url(#${uid}glass)" stroke="${c1}" stroke-opacity="0.45" stroke-width="0.9"/><g class="${spin}"><polygon points="50,18 76,34 76,66 50,82 24,66 24,34" fill="none" stroke="${c2}" stroke-opacity="0.38" stroke-width="0.9"/></g><g class="${br}"><polygon points="50,22 72,50 50,78 28,50" fill="url(#${uid}core)" stroke="rgba(255,255,255,0.68)" stroke-width="0.9" stroke-linejoin="round"/><path d="M50 22L50 78M28 50L72 50" stroke="rgba(255,255,255,0.34)" stroke-width="0.7"/><polygon points="50,22 61,50 50,41" fill="rgba(255,255,255,0.42)"/><circle cx="50" cy="50" r="5.5" fill="#FFFFFF" fill-opacity="0.92"/></g>${stateMarker}`;
    } else if (form === 'lattice') {
      const discFill = light ? 'rgba(241,245,249,0.85)' : 'rgba(12,16,22,0.55)';
      const nodeDot = light ? '#0F172A' : '#FFFFFF';
      inner = `<circle cx="50" cy="50" r="40" fill="url(#${uid}halo)" opacity="0.6"/><circle cx="50" cy="50" r="33" fill="${discFill}" stroke="${c1}" stroke-opacity="${light?'0.52':'0.28'}" stroke-width="1"/><g class="${spin}" stroke="${c2}" stroke-opacity="${light?'0.72':'0.48'}" stroke-width="1"><line x1="50" y1="22" x2="74" y2="36"/><line x1="74" y1="36" x2="74" y2="64"/><line x1="74" y1="64" x2="50" y2="78"/><line x1="50" y1="78" x2="26" y2="64"/><line x1="26" y1="64" x2="26" y2="36"/><line x1="26" y1="36" x2="50" y2="22"/><line x1="50" y1="22" x2="50" y2="78"/><line x1="26" y1="36" x2="74" y2="64"/></g><g class="${br}"><circle cx="50" cy="22" r="3.2" fill="${c1}"/><circle cx="74" cy="36" r="2.6" fill="${nodeDot}"/><circle cx="74" cy="64" r="3" fill="${c2}"/><circle cx="50" cy="78" r="2.6" fill="${nodeDot}"/><circle cx="26" cy="64" r="3" fill="${c1}"/><circle cx="26" cy="36" r="2.6" fill="${nodeDot}"/><circle cx="50" cy="50" r="7.5" fill="url(#${uid}core)" stroke="${light?c1:'#fff'}" stroke-width="1"/></g>${stateMarker}`;
    } else if (form === 'field') {
      inner = `<circle cx="50" cy="50" r="42" fill="url(#${uid}halo)" opacity="0.68"/><g class="${spin}"><circle cx="50" cy="50" r="34" fill="none" stroke="${c2}" stroke-opacity="0.45" stroke-width="1.2" stroke-dasharray="28 14"/></g><g class="${rev}"><circle cx="50" cy="50" r="26" fill="none" stroke="${c1}" stroke-opacity="0.72" stroke-width="1.6" stroke-dasharray="40 12"/></g><circle cx="50" cy="50" r="18" fill="url(#${uid}glass)" stroke="rgba(255,255,255,0.45)" stroke-width="0.9"/><circle cx="50" cy="50" r="9.5" fill="url(#${uid}core)" class="${br}"/>${stateMarker}`;
    } else if (form === 'symbol') {
      inner = `<circle cx="50" cy="50" r="35" fill="url(#${uid}glass)" stroke="${c1}" stroke-opacity="0.55" stroke-width="1.1"/><path d="M50 24C52.6 39 61 47.4 76 50C61 52.6 52.6 61 50 76C47.4 61 39 52.6 24 50C39 47.4 47.4 39 50 24Z" fill="url(#${uid}core)" stroke="rgba(255,255,255,0.65)" stroke-width="0.7"/><circle cx="50" cy="50" r="4.5" fill="#FFFFFF"/>${stateMarker}`;
    } else {
      inner = `<polygon points="50,14 82,32 82,68 50,86 18,68 18,32" fill="url(#${uid}glass)" stroke="${ringCol}" stroke-width="1.8" stroke-linejoin="round" ${state==='awaiting_approval'?'stroke-dasharray="6 4"':''}/><polygon points="50,26 70,38 70,62 50,74 30,62 30,38" fill="${c1}" fill-opacity="0.16" stroke="rgba(255,255,255,0.35)" stroke-width="0.8"/><circle cx="50" cy="50" r="7" fill="${c1}" class="${br}"/><circle cx="50" cy="50" r="2.8" fill="#FFFFFF"/>`;
    }
    return `<svg width="${size}" height="${size}" viewBox="0 0 100 100" fill="none" aria-label="StarX Intelligence ${form} ${state}">
      <defs>
        <radialGradient id="${uid}halo" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="${c1}" stop-opacity="0.34"/><stop offset="58%" stop-color="${c2}" stop-opacity="0.08"/><stop offset="100%" stop-color="${c2}" stop-opacity="0"/></radialGradient>
        <linearGradient id="${uid}glass" x1="15%" y1="10%" x2="85%" y2="90%"><stop offset="0%" stop-color="rgba(255,255,255,0.22)"/><stop offset="50%" stop-color="${c1}" stop-opacity="0.14"/><stop offset="100%" stop-color="${c2}" stop-opacity="0.06"/></linearGradient>
        <linearGradient id="${uid}core" x1="20%" y1="15%" x2="85%" y2="85%"><stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.95"/><stop offset="42%" stop-color="${c1}" stop-opacity="0.85"/><stop offset="100%" stop-color="${c2}" stop-opacity="0.72"/></linearGradient>
      </defs>${inner}</svg>`;
  }

  function agentAvatar(name, size = 34, state = 'executing', light = false) {
    const darkMap = { clara: ['#4ADEA5','C'], atlas: ['#F2C067','A'], nova: ['#94A3B8','N'], iris: ['#38BDF8','I'], router: ['#22D3EE','R'] };
    const lightMap = { clara: ['#066C51','C'], atlas: ['#A16207','A'], nova: ['#334155','N'], iris: ['#0369A1','I'], router: ['#0E7490','R'] };
    const map = light ? lightMap : darkMap;
    const [col, init] = map[(name || 'clara').toLowerCase()] || map.clara;
    const stroke = state === 'awaiting_approval' ? (light ? '#A16207' : '#F2C067') : state === 'interrupted' ? (light ? '#475569' : '#64748B') : col;
    return `<svg width="${size}" height="${size}" viewBox="0 0 40 40" fill="none" aria-hidden="true">
      <polygon points="20,2 36,11 36,29 20,38 4,29 4,11" fill="${col}" fill-opacity="${light?'0.11':'0.14'}" stroke="${stroke}" stroke-width="1.65" ${state==='awaiting_approval'?'stroke-dasharray="4 3"':''}/>
      <text x="20" y="25" text-anchor="middle" fill="${col}" font-family="Space Grotesk, sans-serif" font-size="14" font-weight="600">${init}</text>
    </svg>`;
  }

  function stateIllustration(kind = 'empty', size = 76) {
    const col = { empty: '#7CC4FA', error: '#F87171', success: '#4ADEA5', offline: '#F2C067', gated: '#4ADEA5', maintenance: '#94A3B8' }[kind] || '#7CC4FA';
    const body = {
      empty: `<rect x="20" y="28" width="60" height="48" rx="10" fill="${col}" fill-opacity=".09" stroke="${col}" stroke-opacity=".6" stroke-width="1.5"/><path d="M20 42H80" stroke="${col}" stroke-opacity=".55" stroke-width="1.4"/><rect x="34" y="19" width="5" height="14" rx="2.5" fill="${col}"/><rect x="61" y="19" width="5" height="14" rx="2.5" fill="${col}"/><circle cx="50" cy="58" r="5" fill="none" stroke="${col}" stroke-opacity=".5" stroke-width="1.5" stroke-dasharray="3 3"/>`,
      error: `<circle cx="50" cy="50" r="28" fill="${col}" fill-opacity=".10" stroke="${col}" stroke-opacity=".6" stroke-width="1.5"/><line x1="50" y1="36" x2="50" y2="54" stroke="${col}" stroke-width="3" stroke-linecap="round"/><circle cx="50" cy="64" r="2.6" fill="${col}"/>`,
      success: `<circle cx="50" cy="50" r="28" fill="${col}" fill-opacity=".12" stroke="${col}" stroke-opacity=".65" stroke-width="1.5"/><path d="M36 51L46 61L65 40" stroke="${col}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`,
      offline: `<path d="M26 42a34 34 0 0 1 48 0" stroke="${col}" stroke-opacity=".6" stroke-width="2.2" stroke-linecap="round"/><path d="M35 53a20 20 0 0 1 30 0" stroke="${col}" stroke-opacity=".85" stroke-width="2.2" stroke-linecap="round"/><line x1="28" y1="70" x2="72" y2="28" stroke="${col}" stroke-width="2" stroke-linecap="round"/>`,
      gated: `<rect x="33" y="46" width="34" height="26" rx="7" fill="${col}" fill-opacity=".18" stroke="${col}" stroke-width="1.5"/><path d="M40 46V38a10 10 0 0 1 20 0v8" stroke="${col}" stroke-width="2" stroke-linecap="round"/><circle cx="50" cy="59" r="3" fill="${col}"/>`,
      maintenance: `<circle cx="50" cy="50" r="22" fill="${col}" fill-opacity=".10" stroke="${col}" stroke-width="1.5" stroke-dasharray="6 4"/><circle cx="50" cy="50" r="6" fill="${col}"/>`
    }[kind];
    return `<svg width="${size}" height="${size}" viewBox="0 0 100 100" fill="none">${body}</svg>`;
  }

  function waveform(count = 28, color = 'var(--accent)') {
    const heights = [22,38,62,84,48,30,74,96,68,42,55,88,100,72,38,52,82,66,40,28,58,76,48,32,60,44,28,18];
    return `<div style="display:flex;align-items:center;justify-content:center;gap:4px;height:68px;" aria-label="Simulated voice waveform">
      ${heights.slice(0, count).map((h, i) => `<span class="eq-bar" style="width:4px;height:${h}%;border-radius:999px;background:${color};opacity:${0.45 + (h/200)};animation-delay:${(i * 0.06).toFixed(2)}s"></span>`).join('')}
    </div>`;
  }

  function healthGauge(score = 88, size = 112) {
    const r = 42, c = 2 * Math.PI * r, dash = (score / 100) * c;
    return `<svg width="${size}" height="${size}" viewBox="0 0 100 100" fill="none">
      <circle cx="50" cy="50" r="${r}" stroke="var(--surface-hover)" stroke-width="7"/>
      <circle cx="50" cy="50" r="${r}" stroke="var(--accent)" stroke-width="7" stroke-linecap="round" stroke-dasharray="${dash.toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 50 50)"/>
      <text x="50" y="49" text-anchor="middle" fill="var(--ink-primary)" font-family="Space Grotesk, sans-serif" font-size="24" font-weight="500">${score}</text>
      <text x="50" y="64" text-anchor="middle" fill="var(--ink-muted)" font-family="Geist Sans, sans-serif" font-size="9">HEALTH</text>
    </svg>`;
  }

  function areaChart(opts = {}) {
    // Reconciled rolling 7d revenue: 4.8k + 6.1k + 5.4k + 7.9k + 8.6k + 7.4k + 8.72k = €48,920 exact!
    const { h = 152, light = false, showYAxis = false, axisFontSize = 10 } = opts;
    const strokeCol = light ? '#067659' : '#4ADEA5';
    const uid = nextUid('ch');
    const vals = [4.8, 6.1, 5.4, 7.9, 8.6, 7.4, 8.72]; // €k, scale 0..10k -> y: 130..10
    const prevVals = [4.1, 5.3, 4.9, 6.8, 7.5, 6.6, 7.4];
    const toY = v => (130 - (v / 10) * 120).toFixed(1);
    const smooth = (arr) => {
      const p = arr.map((v, i) => [i * 100, parseFloat(toY(v))]);
      let s = `M${p[0][0]},${p[0][1]}`;
      for (let i = 1; i < p.length; i++) { const mx = (p[i-1][0] + p[i][0]) / 2; s += ` C${mx},${p[i-1][1]} ${mx},${p[i][1]} ${p[i][0]},${p[i][1]}`; }
      return s;
    };
    const d = smooth(vals);
    const prev = smooth(prevVals);
    const endY = parseFloat(toY(vals[6]));
    const axisW = axisFontSize >= 18 ? 64 : 38;
    const svg = `<svg viewBox="0 0 600 144" width="100%" height="${h}" fill="none" preserveAspectRatio="none" style="overflow:visible">
      <defs><linearGradient id="${uid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${strokeCol}" stop-opacity="${light ? 0.16 : 0.22}"/><stop offset="100%" stop-color="${strokeCol}" stop-opacity="0"/></linearGradient></defs>
      <line x1="0" y1="10" x2="600" y2="10" stroke="currentColor" stroke-opacity=".07" stroke-width="1"/>
      <line x1="0" y1="70" x2="600" y2="70" stroke="currentColor" stroke-opacity=".07" stroke-width="1"/>
      <line x1="0" y1="130" x2="600" y2="130" stroke="currentColor" stroke-opacity=".14" stroke-width="1"/>
      <path d="${prev}" stroke="currentColor" stroke-opacity=".28" stroke-width="1.35" stroke-dasharray="5 5" stroke-linecap="round" vector-effect="non-scaling-stroke"/>
      <path d="${d} L600,130 L0,130 Z" fill="url(#${uid})"/>
      <path d="${d}" stroke="${strokeCol}" stroke-width="2.1" stroke-linecap="round" vector-effect="non-scaling-stroke"/>
    </svg>`;
    if (!showYAxis) return svg;
    return `<div style="display:grid;grid-template-columns:${axisW}px 1fr;gap:8px;align-items:stretch;">
      <div style="display:flex;flex-direction:column;justify-content:space-between;padding:4px 0 6px;font:400 ${axisFontSize}px/1 var(--font-mono);color:var(--ink-muted);text-align:right;" class="tnum"><span>€10k</span><span>€5k</span><span>€0</span></div>
      <div style="position:relative;height:${h}px;">${svg}<span style="position:absolute;right:-4px;top:${(endY / 144) * 100}%;width:9px;height:9px;border-radius:999px;background:${strokeCol};border:2px solid var(--bg-canvas);transform:translateY(-50%);box-shadow:0 0 0 4px ${light?'rgba(6,118,89,0.16)':'rgba(74,222,165,0.2)'}"></span></div>
    </div>`;
  }

  function recoveryBarChart(light = false) {
    const items = [['Slot fills', '+€1.8k', 64, '#38BDF8'], ['Deposits', '+€2.4k', 86, light ? '#067659' : '#4ADEA5'], ['Reactivation', '+€2.2k', 78, '#22D3EE']];
    return `<div style="display:flex;flex-direction:column;gap:12px;margin-top:8px;">
      ${items.map(([l, v, p, c]) => `<div><div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:5px;"><span>${l}</span><span class="mono tnum" style="color:var(--ink-primary)">${v}</span></div><div style="height:14px;border-radius:999px;background:var(--surface-hover);overflow:hidden;"><div style="width:${p}%;height:100%;border-radius:999px;background:${c}"></div></div></div>`).join('')}
      <div style="display:flex;justify-content:space-between;font-size:11px;color:var(--ink-muted);padding-top:6px;border-top:0.75px solid var(--line-hairline);"><span>Estimated Q4 lift total</span><strong class="mono tnum" style="color:var(--accent-text)">+€6,400</strong></div>
    </div>`;
  }

  return { brandMark, moduleIcon, volumetricAppIcon, intelligenceCore, agentAvatar, stateIllustration, waveform, healthGauge, areaChart, recoveryBarChart, ICON_DEFS, STATE_COLORS };
})();
