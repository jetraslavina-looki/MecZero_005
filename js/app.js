// Arranque de MecZero: enrutador, cabecera, navegación por perfil, sincronización automática y PWA.
import { S, $, $$, esc, acts, hooks, db, initDevice, applyTheme, meta, restoreSession, startInactivityWatch, routeAllowed, NAV, can, ROLES, audit, isOnline, unreadCount, toast, effTheme, deviceId } from './core.js';
import { initServer, srv } from './server.js';
import { bootstrap, runSync, pendingCounts, checkKpis } from './sync.js';
import { ic, closeModal, empty, btn } from './ui.js';
import * as V1 from './views1.js';
import * as V2 from './views2.js';
import * as V3 from './views3.js';

const ROUTES = {
  login: V1.loginView, inicio: p => S.user.role === 'jefatura' ? V3.dashView(p) : V1.homeView(p), escanear: V1.scanView, activos: V1.assetsView, activo: V1.assetView,
  etiquetas: V1.labelsView, manual: V1.manualView, ots: V2.otsView, ot: V2.otView, sync: V2.syncView, inventario: V3.inventoryView, reportar: V3.reportNewView,
  reportes: V3.reportsView, auditoria: V3.auditView, servidor: V3.serverView, alertas: V3.alertsView, ajustes: V3.settingsView,
};
const ALIAS = { activo: 'activos', ot: 'ots', etiquetas: 'activos', manual: 'activos' };
const parse = () => { const [route, ...params] = (location.hash.replace(/^#\/?/, '') || 'inicio').split('/').map(decodeURIComponent); return { route: route || 'inicio', params }; };
let RT = 0, curRoute = '';

hooks.go = path => { const h = '#/' + path; if (location.hash === h) render(); else location.hash = h; };
hooks.render = () => render();
acts.go = el => hooks.go(el.dataset.to);

// ---------- cabecera y navegación ----------
async function renderHeader() {
  const hd = $('#hd'), app = $('#app');
  app.classList.toggle('noshell', !S.user);
  if (!S.user) { hd.innerHTML = ''; $('#nav').innerHTML = ''; return; }
  const n = await unreadCount(), dark = (await effTheme()) !== 'light', on = isOnline();
  hd.innerHTML = `<a class="logo" href="#/inicio" aria-label="Ir al inicio"><span class="mk">M</span><span class="lt">MecZero</span></a>
    <button class="pill ${on ? '' : 'off'}" data-act="go" data-to="sync" aria-label="${on ? 'En línea' : 'Sin red'}. Ver sincronización">${ic(on ? 'wifi' : 'wifioff', 18)}<span>${on ? 'En línea' : 'Sin red'}</span></button>
    <button class="ib bell" data-act="go" data-to="alertas" aria-label="Alertas${n ? ', ' + n + ' sin leer' : ''}">${ic('bell')}${n ? `<em>${n > 9 ? '9+' : n}</em>` : ''}</button>
    <button class="ib" data-act="theme" aria-label="Cambiar entre modo claro y oscuro">${ic(dark ? 'sun' : 'moon')}</button>
    <button class="ib" data-act="go" data-to="ajustes" aria-label="Ajustes">${ic('settings')}</button>`;
  hooks.nav();
}
hooks.bell = () => { if (S.user) renderHeader(); };
hooks.themeIcon = () => renderHeader();
hooks.nav = async () => {
  if (!S.user) return; const { route } = parse(), cur = ALIAS[route] || route, c = await pendingCounts();
  let pendRep = 0; if (S.user.role === 'supervisor') pendRep = (await db.all('reports')).filter(r => r.status === 'Pendiente').length;
  $('#nav').innerHTML = (NAV[S.user.role] || []).map(([k, l, i]) => { const b = k === 'sync' ? c.total : k === 'reportes' && S.user.role === 'supervisor' ? pendRep : 0; return `<a href="#/${k}" ${cur === k || (k === 'inicio' && route === 'inicio') ? 'aria-current="page"' : ''}>${ic(i)}<span>${l}</span>${b ? `<em>${b}</em>` : ''}</a>`; }).join('');
};
acts.theme = async () => { await meta.set('theme', (await effTheme()) === 'dark' ? 'light' : 'dark'); await applyTheme(); renderHeader(); };

// ---------- red y sincronización automática ----------
let asT = null;
hooks.autosync = (delay = 2500) => {
  clearTimeout(asT);
  asT = setTimeout(async () => {
    if (!S.user || S.syncing || !isOnline()) return;
    const c = await pendingCounts(); if (!c.all && (await meta.get('lastPull', 0)) > Date.now() - 60000) return;
    const r = await runSync(p => { const b = $('#sy-bar'), m = $('#sy-msg'); if (b) b.style.width = Math.max(5, p.total ? p.done / p.total * 100 : 5) + '%'; if (m) m.textContent = p.msg; });
    await meta.set('lastPull', Date.now());
    if (r.aborted) toast('<b>Conexión interrumpida</b><br>Se reintentarán solo los registros pendientes.');
    const { route, params } = parse(), editing = (route === 'ot' && ['nueva', 'editar'].includes(params[0])) || ['escanear', 'reportar'].includes(route);
    if (!editing) render(); else { renderHeader(); }
  }, delay);
};
hooks.net = async () => {
  const on = isOnline(); renderHeader();
  toast(on ? '<b>Red detectada</b><br>Sincronizando en segundo plano…' : '<b>Sin cobertura</b><br>Modo Offline-First: sigue trabajando, todo queda guardado en el teléfono.');
  if (on) hooks.autosync(600); if (S.tab !== 'x') { const { route } = parse(); if (route === 'sync') render(); }
};
addEventListener('online', () => hooks.net()); addEventListener('offline', () => hooks.net());

// ---------- PWA ----------
let deferred = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; });
hooks.canInstall = () => !!deferred;
hooks.install = async () => { if (!deferred) return; deferred.prompt(); await deferred.userChoice; deferred = null; render(); };
addEventListener('appinstalled', () => { toast('<b>MecZero instalada</b><br>Ábrela desde la pantalla de inicio.'); deferred = null; });

// ---------- render ----------
async function render() {
  const tok = ++RT; let { route, params } = parse();
  if (!S.user && route !== 'login') { location.replace('#/login'); return; }
  if (S.user && route === 'login') { location.replace('#/inicio'); return; }
  if (curRoute === 'escanear' && route !== 'escanear') V1.stopCam(); curRoute = route;
  let v;
  try {
    if (S.user && !routeAllowed(route)) {
      await audit('ACCESO_DENEGADO', 'pantalla', route, `El perfil ${ROLES[S.user.role]} intentó abrir “${route}”`, false);
      v = { html: `<div class="page narrow"><div class="card empty"><span class="bigic">${ic('lock', 44)}</span><h1>Acceso denegado</h1><p>Tu perfil (${esc(ROLES[S.user.role])}) no tiene permiso para esta pantalla. El intento quedó registrado en la bitácora de auditoría.</p>${btn('Volver al inicio', 'go', { attrs: 'data-to="inicio"' })}</div></div>` };
    } else v = await (ROUTES[route] || (() => ({ html: `<div class="page narrow">${empty('Esa pantalla no existe.', btn('Ir al inicio', 'go', { attrs: 'data-to="inicio"' }))}</div>` })))(params);
  } catch (e) { console.error(e); v = { html: `<div class="page narrow"><div class="card empty"><h1>Algo salió mal</h1><p class="mu">${esc(e.message || e)}</p>${btn('Volver al inicio', 'go', { attrs: 'data-to="inicio"' })}</div></div>` }; }
  if (tok !== RT) return;
  const m = $('#view'); m.innerHTML = v.html; try { await v.after?.(); } catch (e) { console.error(e); }
  if (!['sync', 'inicio'].includes(route) || true) m.scrollTop = 0, scrollTo(0, 0);
  document.title = 'MecZero';
  renderHeader();
}
addEventListener('hashchange', render);

// ---------- eventos ----------
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]'); if (!el || el.disabled) return;
  if (el.getAttribute('type') === 'submit') return;   // el envío del formulario de acceso se maneja en 'submit'
  const f = acts[el.dataset.act]; if (!f) return;
  if (!(el.tagName === 'A' && (el.getAttribute('href') || '').startsWith('#'))) e.preventDefault();
  Promise.resolve(f(el, e)).catch(err => { console.error(err); toast('<b>Ocurrió un error</b><br>' + esc(err.message || err)); });
});
document.addEventListener('submit', e => { e.preventDefault(); const b = e.target.querySelector('[data-act]'); if (b && acts[b.dataset.act]) acts[b.dataset.act](b, e); });
document.addEventListener('change', e => { const el = e.target.closest('[data-chg]'); if (el && acts[el.dataset.chg]) Promise.resolve(acts[el.dataset.chg](el, e)).catch(err => { console.error(err); toast('<b>Ocurrió un error</b><br>' + esc(err.message || err)); }); });
document.addEventListener('click', e => { if (e.target.id === 'modal') closeModal(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#modal').hidden) closeModal(); });
navigator.serviceWorker?.addEventListener('message', e => { if (e.data?.type === 'nav' && S.user) hooks.go(e.data.link); });

// ---------- inicio ----------
const splash = m => { const e = $('#splash-m'); if (e) e.textContent = m; };
(async () => {
  try {
    await initDevice(); await applyTheme(); S.timeoutMin = await meta.get('timeoutMin', 10);
    if (!(await db.all('users')).length) { splash('Preparando la base de datos PostgreSQL…'); await initServer(splash); splash('Descargando datos al dispositivo…'); await bootstrap(); }
    else initServer().catch(() => {});
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(e => console.warn('SW', e));
    await restoreSession(); startInactivityWatch();
    $('#splash')?.remove(); await render();
    if (S.user) hooks.autosync(1200);
    addEventListener('meczero:login', () => hooks.autosync(1500));
  } catch (e) {
    console.error(e); $('#view').innerHTML = `<div class="page narrow"><div class="card empty"><h1>No se pudo iniciar MecZero</h1><p class="mu">${esc(e.message || e)}</p><p class="mu fine">Si usas modo incógnito o un navegador muy antiguo, abre la página en Chrome (Android) o Safari (iPhone).</p>${btn('Reintentar', 'reload')}</div></div>`; $('#app').classList.add('noshell');
  }
})();
acts.reload = () => location.reload();
window.__mz = { S, db, srv, hooks };
