// Pantallas 1: acceso, inicio por rol, escaneo QR/NFC, activos, ficha 360°, manuales y Copiloto
import { S, $, $$, esc, db, acts, hooks, can, ROLES, login, allWO, fd, fdt, hm, num, toast, audit, isOnline, meta, uid, cap } from './core.js';
import { ic, tag, PRIO, STAT, critTag, btn, card, empty, head, seg, field, opts, openModal, closeModal, monthsAgo } from './ui.js';
import { copilot } from './ai.js';
import { pendingCounts } from './sync.js';
import { DEMO_PASSWORD } from './seed.js';

export const usersMap = async () => Object.fromEntries((await db.all('users')).map(u => [u.id, u]));
export const assetsMap = async () => Object.fromEntries((await db.all('assets')).map(a => [a.id, a]));
export const nameOf = (um, id) => um[id]?.name || 'Sin asignar';
const SYMPTOMS = ['ruido', 'vibración', 'sobrecalentamiento', 'fuga', 'detención'];
export { SYMPTOMS };

// ---------------- Acceso ----------------
export async function loginView() {
  const users = (await db.all('users')).sort((a, b) => a.id.localeCompare(b.id));
  return {
    html: `<div class="login"><div class="login-card">
      <div class="logo big"><span class="mk">M</span><span>MecZero</span></div>
      <p class="mu">Mantención estructural centralizada · Manufacturas Andina S.A.</p>
      <div class="hz"></div>
      <form id="lf" autocomplete="on" novalidate>
        <label class="lb">Correo<input class="in" id="l-email" type="email" inputmode="email" autocomplete="username" placeholder="usuario@andina.demo" autocapitalize="none"></label>
        <label class="lb">Contraseña<input class="in" id="l-pw" type="password" autocomplete="current-password" placeholder="Contraseña"></label>
        <p class="err" id="lerr" role="alert"></p>
        <button class="btn big" type="submit" data-act="do-login">${ic('lock', 20)}<span>Ingresar</span></button>
      </form>
      <h2 class="sub">Cuentas de prueba</h2>
      <p class="mu fine">Toca una cuenta para rellenar los datos. Contraseña de todas: <b class="mono">${DEMO_PASSWORD}</b></p>
      <div class="demo-list">${users.map(u => `<button class="demo-u" type="button" data-act="fill" data-e="${esc(u.email)}"><b>${esc(u.name)}</b><span>${ROLES[u.role]}${u.specialty ? ' · ' + u.specialty : ''}</span></button>`).join('') || '<p class="mu">Preparando cuentas…</p>'}</div>
      <p class="fine mu">${ic('shield', 14)} Contraseñas con PBKDF2 · bloqueo tras 3 intentos · cierre por inactividad · datos locales cifrados con AES-GCM</p>
    </div></div>`,
  };
}
acts.fill = el => { $('#l-email').value = el.dataset.e; $('#l-pw').value = DEMO_PASSWORD; $('#lerr').textContent = ''; $('#l-pw').focus(); };
acts['do-login'] = async el => {
  const b = $('#lf button[type=submit]'); b.disabled = true; $('#lerr').textContent = '';
  const r = await login($('#l-email').value, $('#l-pw').value);
  b.disabled = false;
  if (!r.ok) { $('#lerr').textContent = r.err; return; }
  dispatchEvent(new Event('meczero:login')); hooks.go('inicio');
};

// ---------------- Inicio por rol ----------------
const syncCard = async () => {
  const c = await pendingCounts(), ls = await meta.get('lastSync');
  return card(`<div class="split"><div><b class="big-n">${c.total}</b><p class="mu">registro${c.total === 1 ? '' : 's'} pendiente${c.total === 1 ? '' : 's'} de sincronizar</p></div><div>${isOnline() ? tag('En línea', 'ok') : tag('Sin red', 'wn')}<p class="mu fine">${ls ? 'Última sync: ' + fdt(ls.ts) : 'Aún sin sincronizar'}</p></div></div>${btn('Ver sincronización', 'go', { cls: 'sec', attrs: 'data-to="sync"', icon: 'sync' })}`);
};
const otItem = (w, am, um) => `<a class="item" href="#/ot/${w.id}"><div><b>${esc(w.title || w.symptom)}</b><p class="mu">${w.id} · ${esc(am[w.assetId]?.name || w.assetId)} · ${esc(nameOf(um, w.assignedTo))}</p></div><div class="tags">${tag(w.priority, PRIO[w.priority])}${tag(w.status, STAT[w.status])}${w.synced ? '' : tag('Pendiente de sincronización', 'wn')}</div></a>`;
export const otItemHtml = otItem;

export async function homeView() {
  const u = S.user, [wos, um, am, reports, parts] = await Promise.all([allWO(), usersMap(), assetsMap(), db.all('reports'), db.all('parts')]);
  const hi = `<h1>Hola, ${esc(u.name.split(' ')[0])}</h1><p class="mu">${ROLES[u.role]}${u.specialty ? ' · ' + u.specialty : ''} · ${new Date().toLocaleDateString('es-CL', { weekday: 'long', day: 'numeric', month: 'long' })}</p>`;
  let body = '';
  if (u.role === 'tecnico') {
    const mine = wos.filter(w => w.assignedTo === u.id && w.status !== 'Cerrada').sort((a, b) => b.updatedAt - a.updatedAt);
    body = `<div class="grid2">${btn('Escanear equipo', 'go', { cls: 'big', attrs: 'data-to="escanear"', icon: 'scan' })}${btn('Nueva orden de trabajo', 'go', { cls: 'big sec', attrs: 'data-to="ot/nueva"', icon: 'plus' })}</div>
      ${await syncCard()}
      <h2>Mis órdenes de trabajo</h2>${mine.length ? `<div class="list">${mine.map(w => otItem(w, am, um)).join('')}</div>` : empty('No tienes órdenes abiertas. Buen trabajo.')}`;
  } else if (u.role === 'supervisor') {
    const open = wos.filter(w => w.status !== 'Cerrada'), un = open.filter(w => !w.assignedTo), pend = reports.filter(r => r.status === 'Pendiente'), crit = parts.filter(p => p.stock <= p.min_stock);
    body = `<div class="kpis"><a class="kpi" href="#/ots"><b>${open.length}</b><span>OTs abiertas</span></a><a class="kpi ${un.length ? 'hot' : ''}" href="#/ots"><b>${un.length}</b><span>Sin asignar</span></a><a class="kpi ${pend.length ? 'hot' : ''}" href="#/reportes"><b>${pend.length}</b><span>Solicitudes de producción</span></a><a class="kpi ${crit.length ? 'hot' : ''}" href="#/inventario"><b>${crit.length}</b><span>Repuestos en stock crítico</span></a></div>
      <h2>Requiere tu atención</h2>
      ${pend.map(r => `<a class="item" href="#/reportes"><div><b>Solicitud ${r.id}: ${esc(r.symptom)} en ${esc(am[r.assetId]?.name || r.assetId)}</b><p class="mu">${esc(r.notes || 'Sin comentarios')} · ${monthsAgo(r.ts)}</p></div>${tag('Pendiente', 'wn')}</a>`).join('')}
      ${un.map(w => otItem(w, am, um)).join('')}
      ${!pend.length && !un.length ? empty('Todo está asignado y atendido.') : ''}
      ${await syncCard()}`;
  } else if (u.role === 'bodega') {
    const crit = parts.filter(p => p.stock <= p.min_stock);
    body = `<div class="grid2">${btn('Imputar repuesto a una OT', 'go', { cls: 'big', attrs: 'data-to="inventario"', icon: 'box' })}${btn('Escanear repuesto o equipo', 'go', { cls: 'big sec', attrs: 'data-to="escanear"', icon: 'scan' })}</div>
      <h2>Stock crítico (${crit.length})</h2>${crit.length ? `<div class="list">${crit.map(p => `<a class="item" href="#/inventario"><div><b>${esc(p.name)}</b><p class="mu">${esc(p.sku)} · ${esc(p.location)}</p></div><div class="tags">${tag(`${p.stock} de mín. ${p.min_stock}`, 'bd')}</div></a>`).join('')}</div>` : empty('Ningún repuesto está bajo su mínimo.')}
      ${await syncCard()}`;
  } else if (u.role === 'produccion') {
    const mine = reports.filter(r => r.by === u.id).sort((a, b) => b.ts - a.ts).slice(0, 4);
    body = `${btn('Reportar una falla', 'go', { cls: 'big', attrs: 'data-to="reportar"', icon: 'report' })}
      <h2>Mis últimos reportes</h2>${mine.length ? `<div class="list">${mine.map(r => `<div class="item"><div><b>${esc(cap(r.symptom))} en ${esc(am[r.assetId]?.name || r.assetId)}</b><p class="mu">${r.id} · ${monthsAgo(r.ts)}</p></div>${tag(r.status, r.status === 'Pendiente' ? 'wn' : r.status === 'OT generada' ? 'inf' : 'ok')}</div>`).join('')}</div>` : empty('Aún no has enviado reportes.')}
      ${await syncCard()}`;
  }
  return { html: `<div class="page">${hi}${body}</div>` };
}

// ---------------- Escaneo QR / NFC ----------------
let stream = null, scanning = false;
export function stopCam() { scanning = false; try { stream?.getTracks().forEach(t => t.stop()); } catch {} stream = null; }
const loadScript = src => new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('No se pudo cargar el lector QR')); document.head.appendChild(s); });
export async function resolveAsset(raw) {
  let code = String(raw || '').trim().toUpperCase(); const m = code.match(/[A-Z]{3}-\d{3}/); if (m) code = m[0];
  return (await db.get('assets', code)) || null;
}
async function onCode(raw, purpose) {
  const t0 = performance.now(); stopCam();
  const a = await resolveAsset(raw);
  if (!a) { await audit('ESCANEO_NO_ENCONTRADO', 'activo', String(raw).slice(0, 30), 'Código no registrado', false); toast(`<b>Activo no encontrado</b><br>El código “${esc(String(raw).slice(0, 24))}” no está registrado. Revisa la etiqueta o ingrésalo a mano.`); hooks.render(); return; }
  S.scanMs = performance.now() - t0; S.scanCode = a.id;
  await audit('ESCANEO', 'activo', a.id, 'Activo identificado por ' + (purpose === 'nfc' ? 'NFC' : 'QR / manual'));
  hooks.go(purpose === 'reportar' ? 'reportar/' + a.id : S.user.role === 'bodega' ? 'inventario/' + a.id : 'activo/' + a.id);
}
export async function scanView(params) {
  const purpose = params[0] === 'reportar' ? 'reportar' : 'ficha';
  const assets = await db.all('assets');
  return {
    html: `<div class="page narrow">${head(purpose === 'reportar' ? 'Escanea la máquina' : 'Identificar equipo', 'Apunta la cámara al código QR del equipo o acerca el teléfono a la etiqueta NFC.')}
      <div class="viewfinder" id="vf"><video id="cam" playsinline muted hidden></video><canvas id="cv" hidden></canvas><div class="vf-msg" id="vf-msg">${ic('scan', 42)}<p>La cámara está apagada</p></div><div class="vf-frame"></div></div>
      <div class="grid2">${btn('Abrir cámara', 'cam-start', { cls: 'big', icon: 'camera', attrs: `data-p="${purpose}"` })}${btn('Leer etiqueta NFC', 'nfc-start', { cls: 'big sec', icon: 'nfc', attrs: `data-p="${purpose}"` })}</div>
      <p class="mu fine" id="scan-st"></p>
      ${card(`<h2>¿Etiqueta dañada o sucia?</h2><p class="mu">Ingresa el código del equipo a mano.</p><div class="inline"><input class="in mono" id="man" placeholder="EXT-014" autocapitalize="characters" aria-label="Código del activo"><button class="btn" data-act="man-go" data-p="${purpose}">Buscar</button></div>`)}
      ${card(`<h2>Etiquetas de prueba</h2><p class="mu">Para la demostración: toca una para simular que la escaneaste. También puedes mostrar la pantalla Activos → Etiquetas QR en el computador y escanearla con el celular.</p><div class="chips">${assets.map(a => `<button class="chip" data-act="sim-scan" data-c="${a.id}" data-p="${purpose}">${a.id}</button>`).join('')}<button class="chip" data-act="sim-scan" data-c="XXX-000" data-p="${purpose}">XXX-000 (inválido)</button></div>`)}
    </div>`,
  };
}
acts['cam-start'] = async el => {
  const purpose = el.dataset.p, st = $('#scan-st');
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('Este navegador no permite usar la cámara (se necesita HTTPS).');
    if (!window.jsQR) await loadScript('vendor/jsqr.js');
    stopCam(); stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } }, audio: false });
    const v = $('#cam'), cv = $('#cv'); v.srcObject = stream; v.hidden = false; $('#vf-msg').hidden = true; await v.play(); scanning = true; st.textContent = 'Buscando código QR…';
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    const tick = () => {
      if (!scanning) return;
      if (v.readyState >= 2 && v.videoWidth) {
        const w = Math.min(640, v.videoWidth), h = Math.round(w * v.videoHeight / v.videoWidth); cv.width = w; cv.height = h; ctx.drawImage(v, 0, 0, w, h);
        const r = window.jsQR(ctx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: 'dontInvert' });
        if (r?.data) { onCode(r.data, purpose); return; }
      }
      setTimeout(tick, 110);
    }; tick();
  } catch (e) { st.textContent = 'No se pudo abrir la cámara: ' + (e.message || e.name) + '. Usa el ingreso manual o una etiqueta de prueba.'; }
};
acts['nfc-start'] = async el => {
  const st = $('#scan-st');
  if (!('NDEFReader' in window)) { st.textContent = 'NFC no está disponible en este navegador. En Android funciona con Chrome; en iPhone y PC usa el QR.'; return; }
  try {
    const nd = new NDEFReader(); await nd.scan(); st.textContent = 'Acerca el teléfono a la etiqueta NFC…';
    nd.onreading = e => { for (const r of e.message.records) { try { const t = new TextDecoder(r.encoding || 'utf-8').decode(r.data); if (t) { onCode(t, el.dataset.p); return; } } catch {} } st.textContent = 'La etiqueta no contiene un código de activo.'; };
  } catch (e) { st.textContent = 'No se pudo leer NFC: ' + (e.message || e.name); }
};
acts['man-go'] = el => { const v = $('#man').value; if (!v.trim()) return toast('Escribe un código de activo.'); onCode(v, el.dataset.p); };
acts['sim-scan'] = el => onCode(el.dataset.c, el.dataset.p);

// ---------------- Activos ----------------
export async function assetsView(params) {
  const assets = (await db.all('assets')).sort((a, b) => a.id.localeCompare(b.id));
  const lines = [...new Set(assets.map(a => a.line))];
  return {
    html: `<div class="page">${head('Activos', `${assets.length} equipos registrados`, can('labels') ? btn('Etiquetas QR', 'go', { cls: 'sec sm', attrs: 'data-to="etiquetas"', icon: 'tag' }) : '')}
      <div class="inline"><input class="in" id="as-q" placeholder="Buscar por código, nombre o línea" aria-label="Buscar activo"></div>
      <div class="chips" id="as-lines"><button class="chip on" data-act="as-line" data-k="">Todas</button>${lines.map(l => `<button class="chip" data-act="as-line" data-k="${esc(l)}">${esc(l)}</button>`).join('')}</div>
      <div class="list" id="as-list">${assets.map(a => `<a class="item" href="#/activo/${a.id}" data-line="${esc(a.line)}" data-s="${esc((a.id + a.name + a.line + a.brand + a.model).toLowerCase())}"><div><b>${esc(a.name)}</b><p class="mu"><span class="mono">${a.id}</span> · ${esc(a.line)} · ${esc(a.brand)} ${esc(a.model)}</p></div><div class="tags">${critTag(a.criticality)}${tag(a.status, a.status === 'Operativo' ? 'ok' : 'wn')}</div></a>`).join('')}</div></div>`,
    after() { $('#as-q').addEventListener('input', filterAssets); },
  };
}
let asLine = '';
function filterAssets() { const q = ($('#as-q')?.value || '').toLowerCase(); $$('#as-list .item').forEach(i => { i.hidden = !(i.dataset.s.includes(q) && (!asLine || i.dataset.line === asLine)); }); }
acts['as-line'] = el => { asLine = el.dataset.k; $$('#as-lines .chip').forEach(c => c.classList.toggle('on', c === el)); filterAssets(); };

// ---------------- Etiquetas QR ----------------
export async function labelsView() {
  if (!window.qrcode) await loadScript('vendor/qrcode.js');
  const assets = (await db.all('assets')).sort((a, b) => a.id.localeCompare(b.id));
  const qr = code => { const q = window.qrcode(0, 'M'); q.addData('MECZERO:' + code); q.make(); return q.createSvgTag({ cellSize: 4, margin: 2, scalable: true }); };
  return {
    html: `<div class="page">${head('Etiquetas QR', 'Imprímelas o muéstralas en pantalla para escanearlas con el celular.', btn('Imprimir', 'print', { cls: 'sm', icon: 'download' }))}
      <div class="labels">${assets.map(a => `<div class="label"><div class="qr">${qr(a.id)}</div><b class="mono">${a.id}</b><span>${esc(a.name)}</span><small>${esc(a.line)}</small></div>`).join('')}</div></div>`,
  };
}
acts.print = () => window.print();

// ---------------- Ficha 360° ----------------
export async function assetView(params) {
  const id = params[0], tab = params[1] || 'datos';
  const a = await db.get('assets', id);
  if (!a) return { html: `<div class="page">${empty('No encontramos ese activo.', btn('Volver a activos', 'go', { attrs: 'data-to="activos"' }))}</div>` };
  const [wos, um, kb, moves] = await Promise.all([allWO(), usersMap(), db.all('kb'), db.all('moves')]);
  const mine = wos.filter(w => w.assetId === id).sort((x, y) => (y.closedAt || y.createdAt) - (x.closedAt || x.createdAt));
  const closed = mine.filter(w => w.status === 'Cerrada'), manuals = kb.filter(k => k.kind === 'manual' && k.type === a.type);
  const fast = S.scanCode === id && S.scanMs != null ? `<p class="fine ok-t">${ic('check', 14)} Ficha cargada en ${num(S.scanMs / 1000, 2)} s (meta: máx. 2,0 s) · ${isOnline() ? 'datos del dispositivo, sincronizados' : 'sin red: datos locales (SQLite)'}</p>` : '';
  if (S.scanCode === id) { S.scanMs = null; S.scanCode = null; }
  const tabs = seg([['datos', 'Datos'], ['historial', `Historial (${closed.length})`], ['manuales', 'Manuales'], ...(can('copilot') ? [['copiloto', 'Copiloto']] : [])], tab, 'asset-tab');
  let body = '';
  if (tab === 'datos') body = card([['Código', `<span class="mono">${a.id}</span>`], ['Marca y modelo', `${esc(a.brand)} ${esc(a.model)}`], ['Tipo', esc(cap(a.type))], ['Línea', esc(a.line)], ['Ubicación', esc(a.location)], ['Criticidad', critTag(a.criticality)], ['Estado', tag(a.status, a.status === 'Operativo' ? 'ok' : 'wn')], ['OTs ejecutadas', closed.length], ['OTs abiertas', mine.length - closed.length]].map(([l, v]) => `<div class="kv"><span>${l}</span><b>${v}</b></div>`).join(''));
  if (tab === 'historial') body = closed.length || mine.length ? `<div class="list">${mine.map(w => { const parts = moves.filter(m => m.woId === w.id && m.delta < 0); return `<a class="item" href="#/ot/${w.id}"><div><b>${esc(w.title || w.symptom)}</b><p class="mu">${w.id} · ${fd(w.closedAt || w.createdAt)} · ${esc(nameOf(um, w.assignedTo))}${parts.length ? ' · ' + parts.length + ' repuesto(s)' : ''}</p>${w.cause ? `<p class="mu">Causa: ${esc(w.cause)}</p>` : ''}</div><div class="tags">${tag(w.type, w.type === 'Preventiva' ? 'inf' : '')}${tag(w.status, STAT[w.status])}</div></a>`; }).join('')}</div>` : empty('Este equipo aún no tiene intervenciones.');
  if (tab === 'manuales') body = manuals.length ? `<div class="list">${manuals.map(m => `<a class="item" href="#/manual/${m.id}/1"><div><b>${ic('doc', 18)} ${esc(m.name)}</b><p class="mu">${m.pages.length} secciones · disponible sin conexión</p></div>${tag('PDF', 'inf')}</a>`).join('')}</div>` : empty('No hay manuales para este tipo de equipo.');
  if (tab === 'copiloto') body = copilotPanel({ type: a.type, q: '', ctx: 'ficha' });
  return {
    html: `<div class="page"><a class="back" href="#/activos">${ic('back', 18)} Activos</a>
      <div class="afhead"><div><span class="mono mu">${a.id}</span><h1>${esc(a.name)}</h1><div class="tags">${critTag(a.criticality)}${tag(a.status, a.status === 'Operativo' ? 'ok' : 'wn')}${tag(a.line)}</div></div></div>${fast}
      <div class="grid2">${can('ot.create') ? btn('Crear OT para este equipo', 'go', { cls: 'big', attrs: `data-to="ot/nueva/${a.id}"`, icon: 'plus' }) : ''}${can('labels') ? btn('Ver etiqueta QR', 'go', { cls: 'big sec', attrs: 'data-to="etiquetas"', icon: 'tag' }) : ''}</div>
      ${tabs}<div id="afbody">${body}</div></div>`,
  };
}
acts['asset-tab'] = el => { const id = location.hash.split('/')[2]; hooks.go(`activo/${id}/${el.dataset.k}`); };

// ---------------- Visor de manuales ----------------
export async function manualView(params) {
  const m = await db.get('kb', params[0]); const n = Math.max(1, +params[1] || 1);
  if (!m) return { html: `<div class="page">${empty('Manual no encontrado.')}</div>` };
  const pg = m.pages[Math.min(n, m.pages.length) - 1];
  return {
    html: `<div class="page narrow"><a class="back" href="javascript:history.back()">${ic('back', 18)} Volver</a>
      <div class="pdfbar"><b>${ic('doc', 18)} ${esc(m.name)}</b><span class="mu">Página ${pg.n} de ${m.pages.length}</span></div>
      <article class="paper"><h2>${esc(pg.title)}</h2>${pg.body.map(t => /^\d+\./.test(t) ? `<p class="step">${esc(t)}</p>` : `<p>${esc(t)}</p>`).join('')}<footer>${esc(m.name)} · Manual de ejemplo ficticio para la demostración · p. ${pg.n}</footer></article>
      <div class="grid2">${pg.n > 1 ? btn('Anterior', 'go', { cls: 'sec', attrs: `data-to="manual/${m.id}/${pg.n - 1}"`, icon: 'back' }) : '<span></span>'}${pg.n < m.pages.length ? btn('Siguiente', 'go', { attrs: `data-to="manual/${m.id}/${pg.n + 1}"` }) : '<span></span>'}</div>
      <a class="btn sec" href="manuals/${esc(m.file)}" target="_blank" rel="noopener">${ic('download', 20)}<span>Abrir PDF completo</span></a></div>`,
  };
}

// ---------------- Copiloto técnico ----------------
export function copilotPanel({ type, q, ctx }) {
  return card(`<h2>Copiloto técnico</h2><p class="mu">Describe la falla. El Copiloto busca en el historial de reparaciones y en los manuales y propone las 3 soluciones más efectivas.</p>
    <textarea class="in" id="cp-q" rows="3" placeholder="Ej: la inyectora se detiene por alarma de presión" data-type="${esc(type || '')}" data-ctx="${ctx}">${esc(q || '')}</textarea>
    <div class="grid2">${btn('Consultar al Copiloto', 'cp-run', { icon: 'search' })}${btn('Ejemplo', 'cp-example', { cls: 'sec' })}</div><div id="cp-res"></div>`);
}
acts['cp-example'] = () => { $('#cp-q').value = 'Compresor se sobrecalienta y sale alarma de temperatura alta'; acts['cp-run'](); };
acts['cp-run'] = async () => {
  const qe = $('#cp-q'), q = qe.value.trim(), out = $('#cp-res');
  if (!q) { toast('Describe primero la falla.'); return; }
  out.innerHTML = '<p class="mu">Buscando en el historial y en los manuales…</p>';
  const t0 = performance.now(), res = copilot(q, await db.all('kb'), qe.dataset.type || null), ms = Math.round(performance.now() - t0);
  await audit('COPILOTO', 'consulta', '', q.slice(0, 80));
  if (!res.length) { out.innerHTML = '<p class="mu">No encontré soluciones similares. Prueba con otras palabras (por ejemplo: ruido, fuga, presión, temperatura).</p>'; return; }
  out.innerHTML = `<p class="fine mu">${res.length} solución(es) encontradas en ${ms} ms</p>` + res.map((r, i) => `<div class="sol"><div class="sol-h"><span class="rank">${i + 1}</span><div><b>${esc(r.doc.symptom)}</b><p class="mu">${esc(cap(r.doc.type))} · coincidencia ${Math.round(r.sim * 100)} %</p></div></div>
    <div class="tags">${tag(`Efectividad ${Math.round(r.doc.success * 100)} %`, 'ok')}${tag(`${r.doc.uses} caso${r.doc.uses === 1 ? '' : 's'} previos`)}${tag(`≈ ${String(r.doc.hours).replace('.', ',')} h`)}</div>
    <p><b>Causa probable:</b> ${esc(r.doc.cause)}</p><p><b>Solución:</b> ${esc(r.doc.solution)}</p>
    <ol class="steps">${r.doc.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol>
    <div class="grid2"><a class="btn sec sm" href="#/manual/${r.doc.manualId}/${r.doc.page}">${ic('doc', 18)}<span>${esc(r.doc.section.split(':')[0])}, p. ${r.doc.page}</span></a>${qe.dataset.ctx === 'ot' ? btn('Usar en la OT', 'cp-use', { cls: 'sm', attrs: `data-id="${r.doc.id}"` }) : ''}</div></div>`).join('');
};
