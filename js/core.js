// Núcleo de MecZero: utilidades, base local cifrada, seguridad (RBAC, sesión, auditoría) y notificaciones.
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const uid = p => p + '-' + Math.random().toString(36).slice(2, 8).toUpperCase();
export const sleep = ms => new Promise(r => setTimeout(r, ms));
const F2 = new Intl.DateTimeFormat('es-CL', { day: '2-digit', month: '2-digit', year: 'numeric' });
const F3 = new Intl.DateTimeFormat('es-CL', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
export const fd = t => t ? F2.format(new Date(t)) : '—';
export const fdt = t => t ? F3.format(new Date(t)) : '—';
export const hm = t => new Date(t).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' });
export const clp = n => '$' + Math.round(n || 0).toLocaleString('es-CL');
export const num = (n, d = 1) => Number(n || 0).toLocaleString('es-CL', { minimumFractionDigits: d, maximumFractionDigits: d });
export const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
export const randHex = n => hex(crypto.getRandomValues(new Uint8Array(n)));
export const sha256 = async d => hex(await crypto.subtle.digest('SHA-256', typeof d === 'string' ? new TextEncoder().encode(d) : d));
export async function hashPw(pw, saltHex) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveBits']);
  const salt = Uint8Array.from(saltHex.match(/../g).map(h => parseInt(h, 16)));
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 100000 }, k, 256));
}
export const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;

// ---------- estado global ----------
export const S = { user: null, route: 'inicio', params: [], online: true, simOffline: false, lastActive: Date.now(), timeoutMin: 10, serverState: 'iniciando', syncing: false };
export const isOnline = () => navigator.onLine && !S.simOffline;
export const acts = {};            // acciones por data-act
export const hooks = { render: () => {}, go: () => {}, bell: () => {} };

// ---------- base local (IndexedDB) cifrada ----------
const STORES = { meta: 'k', keys: 'k', users: 'id', assets: 'id', parts: 'id', kb: 'id', wo: 'id', moves: 'id', att: 'id', reports: 'id', notifs: 'id', audit: 'id', conflicts: 'id' };
let _db, KEY;
const openDB = name => new Promise((res, rej) => {
  const r = indexedDB.open(name, 1);
  r.onupgradeneeded = () => { for (const [s, kp] of Object.entries(STORES)) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s, { keyPath: kp }); };
  r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
});
const tx = (st, mode, fn) => new Promise((res, rej) => {
  const t = _db.transaction(st, mode); const rq = fn(t.objectStore(st));
  t.oncomplete = () => res(rq?.result); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
});
export const db = {
  get: (s, k) => tx(s, 'readonly', o => o.get(k)),
  put: (s, v) => tx(s, 'readwrite', o => o.put(v)),
  del: (s, k) => tx(s, 'readwrite', o => o.delete(k)),
  all: s => tx(s, 'readonly', o => o.getAll()),
  clear: s => tx(s, 'readwrite', o => o.clear()),
  putMany: (s, arr) => new Promise((res, rej) => { const t = _db.transaction(s, 'readwrite'); const o = t.objectStore(s); arr.forEach(v => o.put(v)); t.oncomplete = res; t.onerror = () => rej(t.error); }),
};
export const meta = { get: async (k, d = null) => (await db.get('meta', k))?.v ?? d, set: (k, v) => db.put('meta', { k, v }) };

export async function initDevice() {
  _db = await openDB('meczero-device');
  const r = await db.get('keys', 'dev');
  if (r) KEY = r.key;
  else { KEY = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); await db.put('keys', { k: 'dev', key: KEY }); }
  if (!(await meta.get('deviceId'))) await meta.set('deviceId', 'DEV-' + randHex(2).toUpperCase());
}
export const deviceId = () => meta.get('deviceId', 'DEV-0000');
export async function wipeDevice() { for (const s of Object.keys(STORES)) if (s !== 'keys') await db.clear(s); }
export const encBytes = async buf => { const iv = crypto.getRandomValues(new Uint8Array(12)); return { iv, ct: await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, KEY, buf) }; };
export const decBytes = ({ iv, ct }) => crypto.subtle.decrypt({ name: 'AES-GCM', iv }, KEY, ct);
export const encObj = o => encBytes(new TextEncoder().encode(JSON.stringify(o)));
export const decObj = async e => JSON.parse(new TextDecoder().decode(await decBytes(e)));

// Órdenes de trabajo: los textos van cifrados, los campos de consulta en claro
const SECRET = ['title', 'symptom', 'cause', 'solution', 'notes'];
export async function saveWO(o) {
  const sec = {}; SECRET.forEach(k => sec[k] = o[k] ?? '');
  await db.put('wo', { id: o.id, assetId: o.assetId, type: o.type, priority: o.priority, status: o.status, assignedTo: o.assignedTo || null, createdBy: o.createdBy, specialty: o.specialty || '', createdAt: o.createdAt, startedAt: o.startedAt || null, closedAt: o.closedAt || null, updatedAt: o.updatedAt, version: o.version || 0, baseVersion: o.baseVersion ?? o.version ?? 0, synced: o.synced ? 1 : 0, laborH: o.laborH || 0, downtimeH: o.downtimeH || 0, reportId: o.reportId || null, enc: await encObj(sec) });
}
const openWO = async rec => { const { enc, ...r } = rec; return { ...r, ...(await decObj(enc)) }; };
export const getWO = async id => { const r = await db.get('wo', id); return r ? openWO(r) : null; };
export const allWO = async () => Promise.all((await db.all('wo')).map(openWO));

// ---------- auditoría con cadena de hashes ----------
// Las escrituras se encadenan una tras otra (cola), así dos eventos simultáneos nunca comparten el mismo hash anterior.
let auditQ = Promise.resolve();
export function audit(action, entity = '', entityId = '', detail = '', ok = true, user = S.user) {
  const snap = user ? { id: user.id, name: user.name, role: user.role } : null, ts = Date.now();
  const run = async () => {
    const head = await meta.get('auditHead', 'GENESIS');
    const n = (await meta.get('auditN', 0)) + 1;
    const e = { id: ts + '-' + randHex(3), n, ts, userId: snap?.id || '—', userName: snap?.name || 'Anónimo', role: snap?.role || '—', action, entity, entityId, detail, ok, deviceId: await deviceId(), synced: 0, prev: head };
    e.hash = await sha256(head + JSON.stringify([e.id, e.ts, e.userId, e.action, e.entity, e.entityId, e.detail, e.ok]));
    await db.put('audit', e); await meta.set('auditN', n); await meta.set('auditHead', e.hash); return e;
  };
  const p = auditQ.then(run, run); auditQ = p.catch(() => {}); return p;
}

// ---------- roles y permisos (RBAC) ----------
export const ROLES = { tecnico: 'Técnico de Mantenimiento', supervisor: 'Supervisor de Mantenimiento', bodega: 'Personal de Bodega', jefatura: 'Jefatura y Gerencia', produccion: 'Personal de Producción' };
const ALL = ['home', 'alerts', 'settings', 'sync'];
const PERMS = {
  tecnico: [...ALL, 'scan', 'assets', 'ots', 'ot.create', 'ot.edit', 'ot.close', 'voice', 'ocr', 'copilot', 'manual', 'labels'],
  supervisor: [...ALL, 'scan', 'assets', 'ots', 'ot.create', 'ot.assign', 'reports.review', 'audit', 'inventory', 'copilot', 'manual', 'labels'],
  bodega: [...ALL, 'scan', 'inventory', 'inventory.edit', 'parts.impute', 'labels'],
  jefatura: [...ALL, 'assets', 'kpi', 'audit', 'inventory', 'server', 'labels', 'manual'],
  produccion: [...ALL, 'scan', 'report.create'],
};
export const can = (perm, role = S.user?.role) => !!PERMS[role]?.includes(perm);
export const NAV = {
  tecnico: [['inicio', 'Inicio', 'home'], ['escanear', 'Escanear', 'scan'], ['ots', 'Mis OTs', 'ot'], ['activos', 'Activos', 'asset'], ['sync', 'Sync', 'sync']],
  supervisor: [['inicio', 'Inicio', 'home'], ['ots', 'Tablero', 'ot'], ['reportes', 'Solicitudes', 'report'], ['activos', 'Activos', 'asset'], ['auditoria', 'Auditoría', 'shield']],
  bodega: [['inicio', 'Inicio', 'home'], ['inventario', 'Inventario', 'box'], ['escanear', 'Escanear', 'scan'], ['sync', 'Sync', 'sync']],
  jefatura: [['inicio', 'Dashboards', 'chart'], ['activos', 'Activos', 'asset'], ['auditoria', 'Auditoría', 'shield'], ['servidor', 'Servidor', 'server']],
  produccion: [['inicio', 'Inicio', 'home'], ['reportar', 'Reportar', 'report'], ['reportes', 'Mis reportes', 'list']],
};
export const ROUTE_PERM = { inicio: 'home', escanear: 'scan', activos: 'assets', activo: 'assets', ots: 'ots', ot: 'ots', sync: 'sync', alertas: 'alerts', inventario: 'inventory', reportar: 'report.create', reportes: null, auditoria: 'audit', servidor: 'server', ajustes: 'settings', manual: 'manual', etiquetas: 'labels' };
export const routeAllowed = (route, role = S.user?.role) => {
  if (route === 'reportes') return role === 'produccion' || role === 'supervisor';
  const p = ROUTE_PERM[route]; return p === undefined ? false : (p === null ? true : can(p, role));
};

// ---------- sesión ----------
export async function login(email, pw) {
  email = (email || '').trim().toLowerCase();
  const lock = await meta.get('lock:' + email, { n: 0, until: 0 });
  if (lock.until > Date.now()) return { ok: false, err: `Cuenta bloqueada por intentos fallidos. Reintenta en ${Math.ceil((lock.until - Date.now()) / 1000)} s.` };
  const u = (await db.all('users')).find(x => x.email === email && x.active);
  const ok = u && (await hashPw(pw || '', u.salt)) === u.hash;
  const who = { id: u?.id || '—', name: u?.name || email, role: u?.role || '—' };
  if (!ok) {
    const n = (lock.n || 0) + 1;
    if (n >= 3) { await meta.set('lock:' + email, { n: 0, until: Date.now() + 30000 }); await audit('LOGIN_BLOQUEADO', 'usuario', email, '3 intentos fallidos: cuenta bloqueada 30 s', false, who); return { ok: false, err: 'Tercer intento fallido: la cuenta queda bloqueada 30 segundos.' }; }
    await meta.set('lock:' + email, { n, until: 0 }); await audit('LOGIN_FALLIDO', 'usuario', email, `Credenciales inválidas (${n}/3)`, false, who);
    return { ok: false, err: `Correo o contraseña incorrectos (intento ${n} de 3).` };
  }
  await meta.set('lock:' + email, { n: 0, until: 0 });
  S.user = { id: u.id, name: u.name, role: u.role, email: u.email, specialty: u.specialty };
  sessionStorage.setItem('mz.session', JSON.stringify({ id: u.id, t: Date.now() }));
  S.lastActive = Date.now();
  await audit('LOGIN', 'sesión', u.id, 'Inicio de sesión correcto');
  return { ok: true };
}
export async function restoreSession() {
  try {
    const s = JSON.parse(sessionStorage.getItem('mz.session') || 'null'); if (!s) return false;
    const u = await db.get('users', s.id); if (!u) return false;
    S.user = { id: u.id, name: u.name, role: u.role, email: u.email, specialty: u.specialty }; return true;
  } catch { return false; }
}
export async function logout(reason = 'Cierre de sesión', action = 'LOGOUT') {
  if (S.user) await audit(action, 'sesión', S.user.id, reason);
  sessionStorage.removeItem('mz.session'); S.user = null; hooks.go('login');
}
export function startInactivityWatch() {
  const t = () => { S.lastActive = Date.now(); };
  ['pointerdown', 'keydown', 'touchstart', 'scroll'].forEach(e => addEventListener(e, t, { passive: true }));
  let warned = false;
  setInterval(() => {
    if (!S.user) { warned = false; return; }
    const left = S.timeoutMin * 60000 - (Date.now() - S.lastActive);
    if (left <= 0) { warned = false; toast('<b>Sesión cerrada por inactividad</b>'); logout('Cierre automático por inactividad', 'SESION_EXPIRADA'); }
    else if (left < 30000 && !warned) { warned = true; toast('<b>Tu sesión se cerrará en 30 s</b><br>Toca la pantalla para continuar.'); }
    else if (left >= 30000) warned = false;
  }, 3000);
}

// ---------- notificaciones personalizadas ----------
export const NTYPES = {
  ot_asignada: ['OT asignada a mí', ['tecnico']], ot_cerrada: ['OT cerrada por un técnico', ['supervisor']],
  solicitud: ['Nueva solicitud de producción', ['supervisor']], stock_critico: ['Stock crítico de repuestos', ['bodega', 'supervisor']],
  repuesto: ['Repuesto imputado a una OT', ['supervisor']], sync_ok: ['Resultado de la sincronización', ['tecnico', 'bodega', 'produccion', 'supervisor']],
  conflicto: ['Conflicto de edición resuelto', ['tecnico', 'supervisor']], kpi_bajo: ['Indicador bajo la meta', ['jefatura']],
  falla_critica: ['Falla en equipo crítico', ['jefatura', 'supervisor']], reporte_atendido: ['Mi reporte fue atendido', ['produccion']],
};
export const defPrefs = () => ({ types: {}, minPriority: 'normal', quiet: { on: false, from: '22:00', to: '06:00' }, vibrate: true, sound: true, system: false, lines: [] });
export const getPrefs = async id => ({ ...defPrefs(), ...(await meta.get('prefs:' + id, {})) });
export const setPrefs = (id, p) => meta.set('prefs:' + id, p);
const inQuiet = q => { const n = new Date(), m = n.getHours() * 60 + n.getMinutes(); const [a, b] = [q.from, q.to].map(x => x.split(':').reduce((h, v) => h * 60 + +v)); return a <= b ? m >= a && m < b : m >= a || m < b; };
export function beep() { try { const c = new (window.AudioContext || window.webkitAudioContext)(), o = c.createOscillator(), g = c.createGain(); o.connect(g); g.connect(c.destination); o.frequency.value = 880; g.gain.setValueAtTime(.12, c.currentTime); g.gain.exponentialRampToValueAtTime(.001, c.currentTime + .3); o.start(); o.stop(c.currentTime + .3); } catch {} }
export function toast(html, link) {
  const el = document.createElement('div'); el.className = 'toast'; el.innerHTML = html;
  if (link) { el.style.cursor = 'pointer'; el.onclick = () => { hooks.go(link); el.remove(); }; }
  $('#toasts').appendChild(el); setTimeout(() => el.remove(), 4800);
}
async function alertNow(n, p) {
  toast(`<b>${esc(n.title)}</b><br>${esc(n.body)}`, n.link || 'alertas');
  if (p.vibrate) try { navigator.vibrate?.(n.priority === 'high' ? [200, 100, 200] : 120); } catch {}
  if (p.sound) beep();
  if (p.system && 'Notification' in window && Notification.permission === 'granted') {
    try { const reg = await navigator.serviceWorker?.ready; const o = { body: n.body, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: n.id, data: { link: n.link || 'alertas' }, vibrate: n.priority === 'high' ? [200, 100, 200] : [120] }; reg ? reg.showNotification(n.title, o) : new Notification(n.title, o); } catch {}
  }
}
export async function notify({ toUser, toRole, type, title, body, link = 'alertas', priority = 'normal', line = null }) {
  const users = (await db.all('users')).filter(u => toUser ? u.id === toUser : u.role === toRole);
  for (const u of users) {
    const p = await getPrefs(u.id);
    if (p.types[type] === false) continue;
    if (line && p.lines.length && !p.lines.includes(line)) continue;
    const rec = { id: uid('N'), to: u.id, type, title, body, link, priority, ts: Date.now(), read: 0 };
    await db.put('notifs', rec);
    if (S.user?.id === u.id) {
      const silent = (p.quiet.on && inQuiet(p.quiet)) || (p.minPriority === 'high' && priority !== 'high');
      if (!silent) await alertNow(rec, p);
      hooks.bell();
    }
  }
}
export const unreadCount = async () => S.user ? (await db.all('notifs')).filter(n => n.to === S.user.id && !n.read).length : 0;

// ---------- tema ----------
export async function applyTheme() {
  const t = await meta.get('theme', 'auto'); const r = document.documentElement;
  t === 'auto' ? r.removeAttribute('data-theme') : r.setAttribute('data-theme', t);
  const dark = t === 'dark' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', t === 'hc' ? '#000000' : dark ? '#171B1F' : '#FFC20E');
  return t;
}
export const effTheme = async () => { const t = await meta.get('theme', 'auto'); return t === 'auto' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : t; };
