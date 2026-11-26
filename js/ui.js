// Componentes de interfaz compartidos
import { esc, $, acts, db, S } from './core.js';

const P = {
  home: 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10',
  scan: 'M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M7 12h10',
  asset: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1',
  ot: 'M9 4h6v3H9zM7 5H5v16h14V5h-2M8 12h8M8 16h5',
  sync: 'M20 11a8 8 0 0 0-14-4L4 9M4 4v5h5M4 13a8 8 0 0 0 14 4l2-2M20 20v-5h-5',
  bell: 'M6 16v-5a6 6 0 0 1 12 0v5l2 2H4zM10 21h4',
  box: 'M3 7l9-4 9 4-9 4zM3 7v10l9 4 9-4V7M12 11v10',
  report: 'M12 3l10 18H2zM12 10v5M12 18v.5',
  chart: 'M4 20V4M4 20h16M8 16v-5M12 16V8M16 16v-3',
  shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z M9 12l2 2 4-4',
  server: 'M4 5h16v5H4zM4 14h16v5H4zM8 7.5h.01M8 16.5h.01',
  sun: 'M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM12 1v3M12 20v3M1 12h3M20 12h3M4 4l2 2M18 18l2 2M4 20l2-2M18 6l2-2',
  moon: 'M20 14A8 8 0 0 1 10 4a8 8 0 1 0 10 10z',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 4-6 8-6s8 2 8 6',
  camera: 'M4 8h4l2-3h4l2 3h4v11H4zM12 17a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
  mic: 'M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3',
  doc: 'M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h7',
  check: 'M5 12l5 5L20 7',
  warn: 'M12 3l10 18H2zM12 10v5M12 18v.5',
  back: 'M15 5l-7 7 7 7',
  plus: 'M12 5v14M5 12h14',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM21 21l-5-5',
  download: 'M12 4v12M7 11l5 5 5-5M5 20h14',
  logout: 'M9 4H5v16h4M16 8l4 4-4 4M20 12H9',
  list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  wifi: 'M2 9a15 15 0 0 1 20 0M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0M12 19.5h.01',
  wifioff: 'M2 9a15 15 0 0 1 5-3M22 9a15 15 0 0 0-8-4M5 12.5a10 10 0 0 1 4-2.5M19 12.5a10 10 0 0 0-3-2M8.5 16a5 5 0 0 1 3-1.4M3 3l18 18',
  settings: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM19 12l2-1-2-4-2 .5-1.5-1.5.5-2-4-2-1 2h-2L8 2 4 4l.5 2L3 7.5 1 7l-2 4 2 1v2l-2 1 2 4 2-.5L4.5 18l-.5 2 4 2 1-2h2l1 2 4-2-.5-2 1.5-1.5 2 .5 2-4-2-1z',
  lock: 'M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3',
  tag: 'M3 12V4h8l10 10-8 8zM7.5 7.5h.01',
  nfc: 'M6 8a8 8 0 0 1 0 8M10 6a12 12 0 0 1 0 12M14 4a16 16 0 0 1 0 16',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
  edit: 'M4 20h4L20 8l-4-4L4 16zM14 6l4 4',
  play: 'M7 4l13 8-13 8z', stop: 'M6 6h12v12H6z',
};
export const ic = (k, s = 22) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${P[k] || ''}"/></svg>`;
export const tag = (t, c = '') => `<span class="tg ${c}">${esc(t)}</span>`;
export const PRIO = { Baja: '', Media: 'inf', Alta: 'wn', Crítica: 'bd' };
export const STAT = { Abierta: 'inf', 'En curso': 'wn', Cerrada: 'ok' };
export const critTag = c => tag(c, PRIO[c] || '');
export const btn = (label, act, o = {}) => `<button class="btn ${o.cls || ''}" data-act="${act}" ${o.attrs || ''}>${o.icon ? ic(o.icon, 20) : ''}<span>${label}</span></button>`;
export const card = (inner, cls = '') => `<section class="card ${cls}">${inner}</section>`;
export const empty = (msg, extra = '') => `<div class="card empty"><p>${msg}</p>${extra}</div>`;
export const head = (title, sub = '', right = '') => `<div class="phead"><div><h1>${title}</h1>${sub ? `<p class="mu">${sub}</p>` : ''}</div>${right}</div>`;
export const seg = (items, cur, act) => `<div class="seg" role="tablist">${items.map(([k, l]) => `<button role="tab" data-act="${act}" data-k="${esc(k)}" aria-pressed="${cur === k}">${l}</button>`).join('')}</div>`;
export const field = (label, inner) => `<label class="lb">${label}${inner}</label>`;
export const opts = (arr, cur) => arr.map(o => { const [v, l] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}" ${String(cur) === String(v) ? 'selected' : ''}>${esc(l)}</option>`; }).join('');

export function openModal(html) { $('#modal').innerHTML = `<div class="sheet" role="dialog" aria-modal="true">${html}</div>`; $('#modal').hidden = false; }
export function closeModal() { $('#modal').hidden = true; $('#modal').innerHTML = ''; }
acts['close-modal'] = () => closeModal();

export const monthsAgo = ms => { const d = Math.floor((Date.now() - ms) / 864e5); return d <= 0 ? 'hoy' : d === 1 ? 'ayer' : `hace ${d} días`; };

// Gráficos SVG simples (sin librerías)
export function bars(items, { max, fmt = v => v, color = 'var(--ink)', h = 22, target = null, tFmt = null, w = 100 } = {}) {
  const m = max ?? Math.max(...items.map(i => i.v), 1);
  return `<div class="bars">${items.map(i => `<div class="bar-row"><span class="bar-l">${esc(i.l)}</span><span class="bar-t"><i style="width:${Math.max(1, Math.min(100, i.v / m * 100))}%;background:${i.c || color}"></i>${target != null ? `<u style="left:${Math.min(100, target / m * 100)}%"></u>` : ''}</span><b class="bar-v">${i.t ?? fmt(i.v)}</b></div>`).join('')}</div>`;
}
export function line(points, { h = 120, label = '' } = {}) {
  if (!points.length) return '';
  const W = 320, H = h, pad = 22, max = Math.max(...points.map(p => p.v), 1);
  const x = i => pad + i * (W - pad * 2) / Math.max(1, points.length - 1), y = v => H - pad - (v / max) * (H - pad * 2);
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.v).toFixed(1)}`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" class="lchart" role="img" aria-label="${esc(label)}"><line x1="${pad}" y1="${H - pad}" x2="${W - pad}" y2="${H - pad}" stroke="var(--ln)"/><path d="${d}" fill="none" stroke="var(--ac-d)" stroke-width="3" stroke-linejoin="round"/>${points.map((p, i) => `<circle cx="${x(i)}" cy="${y(p.v)}" r="4" fill="var(--ink)"/><text x="${x(i)}" y="${H - 6}" text-anchor="middle" font-size="9" fill="var(--mut)">${esc(p.l)}</text><text x="${x(i)}" y="${y(p.v) - 8}" text-anchor="middle" font-size="10" font-weight="700" fill="var(--ink)">${p.v}</text>`).join('')}</svg>`;
}
export const fmtCell = v => v == null ? '' : v instanceof Date ? v.toISOString().slice(0, 19).replace('T', ' ') : typeof v === 'bigint' ? String(v) : typeof v === 'object' ? JSON.stringify(v) : String(v);
