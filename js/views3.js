// Pantallas 3: bodega, reportes de producción, dashboards, auditoría, servidor, alertas y ajustes
import { S, $, $$, esc, db, acts, hooks, can, ROLES, NTYPES, allWO, getWO, saveWO, fd, fdt, hm, num, clp, toast, audit, notify, isOnline, meta, uid, cap, getPrefs, setPrefs, applyTheme, wipeDevice, logout, deviceId, unreadCount } from './core.js';
import { ic, tag, PRIO, STAT, critTag, btn, card, empty, head, seg, opts, openModal, closeModal, bars, line, fmtCell } from './ui.js';
import { usersMap, assetsMap, nameOf, SYMPTOMS } from './views1.js';
import { srv } from './server.js';
import { AVAIL_TARGET } from './sync.js';

const fts = t => t ? new Date(t).toLocaleString('es-CL', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '—';

// ---------------- Inventario y bodega ----------------
export async function inventoryView(params) {
  S.impAsset = params[0] || null;
  const parts = (await db.all('parts')).sort((a, b) => a.id.localeCompare(b.id)), crit = parts.filter(p => p.stock <= p.min_stock);
  const imp = can('parts.impute'), edit = can('inventory.edit'), a = S.impAsset ? await db.get('assets', S.impAsset) : null;
  const val = parts.reduce((s, p) => s + p.stock * p.unit_cost, 0);
  return {
    html: `<div class="page">${head('Inventario de repuestos', `${parts.length} repuestos · valor en bodega ${clp(val)}`)}
      ${a ? `<div class="notice inf">${ic('asset', 18)}<div><b>Imputando al equipo ${a.id}</b><br>${esc(a.name)}. Solo verás sus órdenes de trabajo activas. <a href="#/inventario">Quitar</a></div></div>` : ''}
      ${crit.length ? `<section class="card al"><h2>${ic('warn', 20)} Alertas de stock crítico (${crit.length})</h2>${crit.map(p => `<div class="kv"><span>${esc(p.name)}</span><b>${p.stock} de mín. ${p.min_stock}</b></div>`).join('')}<p class="fine mu">Bodega y el supervisor reciben aviso en la app y por correo (simulado).</p></section>` : ''}
      <div class="inline"><input class="in" id="inv-q" placeholder="Buscar por nombre, SKU o ubicación" aria-label="Buscar repuesto"></div>
      <div class="list" id="inv-list">${parts.map(p => { const low = p.stock <= p.min_stock; return `<div class="item col" data-s="${esc((p.name + p.sku + p.location).toLowerCase())}"><div class="item-top"><div><b>${esc(p.name)}</b><p class="mu"><span class="mono">${esc(p.sku)}</span> · ${esc(p.location)} · ${clp(p.unit_cost)} c/u</p></div>${tag(low ? 'Crítico' : 'Normal', low ? 'bd' : 'ok')}</div>
        <div class="stockbar"><i style="width:${Math.min(100, p.stock / Math.max(p.min_stock * 3, 1) * 100)}%" class="${low ? 'low' : ''}"></i><u style="left:${Math.min(100, p.min_stock / Math.max(p.min_stock * 3, 1) * 100)}%"></u></div><p class="fine mu">Stock <b>${p.stock}</b> · mínimo ${p.min_stock}</p>
        ${imp || edit ? `<div class="grid2">${imp ? btn('Imputar a una OT', 'imp-open', { attrs: `data-id="${p.id}"`, icon: 'ot', cls: 'sm' }) : '<span></span>'}${edit ? btn('Ingresar stock', 'stock-open', { attrs: `data-id="${p.id}"`, icon: 'plus', cls: 'sm sec' }) : '<span></span>'}</div>` : ''}</div>`; }).join('')}</div></div>`,
    after() { $('#inv-q').addEventListener('input', e => { const q = e.target.value.toLowerCase(); $$('#inv-list .item').forEach(i => i.hidden = !i.dataset.s.includes(q)); }); },
  };
}
acts['imp-open'] = async el => {
  const p = await db.get('parts', el.dataset.id); let wos = (await allWO()).filter(w => w.status !== 'Cerrada'); if (S.impAsset) wos = wos.filter(w => w.assetId === S.impAsset);
  if (!wos.length) { toast(`<b>No hay órdenes activas${S.impAsset ? ' para ' + S.impAsset : ''}.</b><br>Los repuestos solo se imputan a OTs abiertas o en curso.`); return; }
  if (p.stock <= 0) { toast('<b>Sin stock</b><br>No quedan unidades de este repuesto.'); return; }
  openModal(`<h2>Imputar ${esc(p.name)}</h2><p class="mu">Stock disponible: ${p.stock}. Costo unitario ${clp(p.unit_cost)}.</p>
    <label class="lb">Orden de trabajo<select class="in" id="im-wo">${wos.map(w => `<option value="${w.id}">${w.id} · ${w.assetId} · ${esc((w.title || '').slice(0, 36))}</option>`).join('')}</select></label>
    <label class="lb">Cantidad<input class="in" id="im-q" type="number" inputmode="numeric" min="1" max="${p.stock}" value="1"></label>
    <div class="grid2">${btn('Cancelar', 'close-modal', { cls: 'sec' })}${btn('Confirmar salida', 'imp-ok', { attrs: `data-id="${p.id}"` })}</div>`);
};
acts['imp-ok'] = async el => {
  const p = await db.get('parts', el.dataset.id), q = Math.floor(+$('#im-q').value), woId = $('#im-wo').value;
  if (!(q >= 1) || q > p.stock) { toast(`Ingresa una cantidad entre 1 y ${p.stock}.`); return; }
  const w = await getWO(woId); if (!w || w.status === 'Cerrada') { toast('Esa orden ya está cerrada.'); return; }
  closeModal(); const cost = q * p.unit_cost;
  await db.put('moves', { id: uid('M'), partId: p.id, delta: -q, woId, unitCost: p.unit_cost, userId: S.user.id, ts: Date.now(), reason: 'Consumo en OT', synced: 0 });
  p.stock -= q; await db.put('parts', p);
  await audit('REPUESTO_IMPUTADO', 'repuesto', p.id, `${q} × ${p.name} → ${woId} (${w.assetId}) · ${clp(cost)}`);
  await notify({ toRole: 'supervisor', type: 'repuesto', title: 'Repuesto imputado', body: `${q} × ${p.name} a ${woId}. Costo ${clp(cost)} cargado a ${w.assetId}.`, link: 'ot/' + woId });
  if (p.stock <= p.min_stock) {
    const body = `${p.name}: quedan ${p.stock} y el mínimo es ${p.min_stock}. Correo enviado a bodega@andina.demo (simulado).`;
    await notify({ toRole: 'bodega', type: 'stock_critico', title: 'Stock crítico: ' + p.name, body, link: 'inventario', priority: 'high' });
    await notify({ toRole: 'supervisor', type: 'stock_critico', title: 'Stock crítico: ' + p.name, body, link: 'inventario', priority: 'high' });
  }
  toast(`<b>Imputado a ${woId}</b><br>${q} × ${esc(p.name)} · ${clp(cost)} al historial de ${w.assetId}.`); hooks.render(); hooks.autosync?.();
};
acts['stock-open'] = async el => {
  const p = await db.get('parts', el.dataset.id);
  openModal(`<h2>Ingresar stock</h2><p class="mu">${esc(p.name)}. Stock actual: ${p.stock}.</p><label class="lb">Unidades recibidas<input class="in" id="st-q" type="number" inputmode="numeric" min="1" value="5"></label><div class="grid2">${btn('Cancelar', 'close-modal', { cls: 'sec' })}${btn('Registrar entrada', 'stock-ok', { attrs: `data-id="${p.id}"` })}</div>`);
};
acts['stock-ok'] = async el => {
  const p = await db.get('parts', el.dataset.id), q = Math.floor(+$('#st-q').value); if (!(q >= 1)) { toast('Ingresa una cantidad válida.'); return; } closeModal();
  await db.put('moves', { id: uid('M'), partId: p.id, delta: q, woId: null, unitCost: p.unit_cost, userId: S.user.id, ts: Date.now(), reason: 'Reposición', synced: 0 });
  p.stock += q; await db.put('parts', p); await audit('STOCK_REPUESTO', 'repuesto', p.id, `+${q} × ${p.name}`);
  toast(`<b>Entrada registrada</b><br>${esc(p.name)}: ${p.stock} unidades.`); hooks.render(); hooks.autosync?.();
};

// ---------------- Reportes de producción (HU-03) ----------------
let RS = null;
export async function reportNewView(params) {
  const assets = (await db.all('assets')).sort((a, b) => a.id.localeCompare(b.id)), a = assets.find(x => x.id === params[0]); RS = null;
  if (!a) return { html: `<div class="page narrow">${head('Reportar una falla', 'Escanea el código QR de la máquina o elígela de la lista.')}${btn('Escanear máquina', 'go', { cls: 'big', icon: 'scan', attrs: 'data-to="escanear/reportar"' })}<h2>O elige la máquina</h2><div class="list">${assets.map(x => `<a class="item" href="#/reportar/${x.id}"><div><b>${esc(x.name)}</b><p class="mu mono">${x.id} · ${esc(x.line)}</p></div>${ic('back', 18).replace('<svg', '<svg style="transform:rotate(180deg)"')}</a>`).join('')}</div></div>` };
  return {
    html: `<div class="page narrow"><a class="back" href="#/reportar">${ic('back', 18)} Cambiar máquina</a><span class="mono mu">${a.id}</span><h1>${esc(a.name)}</h1><p class="mu">¿Qué le pasa a la máquina?</p>
      <div class="symgrid">${SYMPTOMS.map(s => `<button class="sym" data-act="rep-sym" data-s="${s}" aria-pressed="false">${cap(s)}</button>`).join('')}</div>
      <label class="lb">Comentario (opcional)<textarea class="in" id="rp-n" rows="2" placeholder="Ej: empezó hace 10 minutos"></textarea></label>
      <div class="stack sticky">${btn('Enviar reporte', 'rep-send', { cls: 'big', icon: 'report', attrs: `data-a="${a.id}" id="rp-send" disabled` })}</div></div>`,
  };
}
acts['rep-sym'] = el => { RS = el.dataset.s; $$('.sym').forEach(b => b.setAttribute('aria-pressed', b === el)); $('#rp-send').disabled = false; };
acts['rep-send'] = async el => {
  if (!RS) { toast('Elige el síntoma.'); return; }
  const a = await db.get('assets', el.dataset.a), now = Date.now(), r = { id: uid('R'), assetId: a.id, symptom: RS, notes: ($('#rp-n').value || '').trim(), by: S.user.id, ts: now, status: 'Pendiente', woId: null, updatedAt: now, synced: 0 };
  await db.put('reports', r); await audit('REPORTE_CREADO', 'reporte', r.id, `${a.id} · ${RS}`);
  const hi = a.criticality === 'Crítica' || a.criticality === 'Alta';
  await notify({ toRole: 'supervisor', type: 'solicitud', title: `Solicitud de revisión: ${RS}`, body: `${S.user.name} reportó ${RS} en ${a.name} (${a.id}).`, link: 'reportes', priority: hi ? 'high' : 'normal', line: a.line });
  if (a.criticality === 'Crítica') { await notify({ toRole: 'jefatura', type: 'falla_critica', title: 'Falla en equipo crítico', body: `${a.name}: ${RS} reportado por producción.`, link: 'activo/' + a.id, priority: 'high', line: a.line }); await notify({ toRole: 'supervisor', type: 'falla_critica', title: 'Falla en equipo crítico', body: `${a.name}: ${RS} reportado por producción.`, link: 'reportes', priority: 'high', line: a.line }); }
  toast(`<b>Reporte enviado</b><br>El supervisor ya fue notificado.`); hooks.go('reportes'); hooks.autosync?.();
};
const STSPEC = { ruido: 'Mecánica', vibración: 'Mecánica', sobrecalentamiento: 'Mecánica', fuga: 'Mecánica', detención: 'Eléctrica' };
export async function reportsView() {
  const [reps, am, um] = await Promise.all([db.all('reports'), assetsMap(), usersMap()]), sup = S.user.role === 'supervisor';
  const list = reps.filter(r => sup || r.by === S.user.id).sort((a, b) => b.ts - a.ts);
  const st = { Pendiente: 'wn', 'OT generada': 'inf', Descartado: '' };
  return {
    html: `<div class="page">${head(sup ? 'Solicitudes de producción' : 'Mis reportes', `${list.filter(r => r.status === 'Pendiente').length} pendiente(s)`, !sup ? btn('Reportar', 'go', { cls: 'sm', icon: 'plus', attrs: 'data-to="reportar"' }) : '')}
      ${list.length ? `<div class="list">${list.map(r => `<div class="item col"><div class="item-top"><div><b>${esc(cap(r.symptom))} en ${esc(am[r.assetId]?.name || r.assetId)}</b><p class="mu">${r.id} · ${esc(nameOf(um, r.by))} · ${fdt(r.ts)}</p>${r.notes ? `<p>${esc(r.notes)}</p>` : ''}</div><div class="tags">${tag(r.status, st[r.status])}${r.synced ? '' : tag('Pendiente de sincronización', 'wn')}</div></div>
        ${sup && r.status === 'Pendiente' ? `<div class="grid2">${btn('Crear OT y asignar', 'rep-assign', { cls: 'sm', icon: 'ot', attrs: `data-id="${r.id}"` })}${btn('Descartar', 'rep-drop', { cls: 'sm sec', attrs: `data-id="${r.id}"` })}</div>` : ''}${r.woId && sup ? `<a class="btn sec sm" href="#/ot/${r.woId}">Ver ${r.woId}</a>` : ''}</div>`).join('')}</div>` : empty(sup ? 'No hay solicitudes de producción.' : 'Aún no has enviado reportes.', !sup ? btn('Reportar una falla', 'go', { attrs: 'data-to="reportar"' }) : '')}</div>`,
  };
}
acts['rep-assign'] = async el => {
  const r = await db.get('reports', el.dataset.id), a = await db.get('assets', r.assetId), techs = (await db.all('users')).filter(u => u.role === 'tecnico'), sp = STSPEC[r.symptom] || 'Mecánica';
  openModal(`<h2>Crear OT desde ${r.id}</h2><p class="mu">${esc(cap(r.symptom))} en ${esc(a.name)}.</p>
    <label class="lb">Especialidad requerida<select class="in" id="ra-sp">${opts(['Mecánica', 'Eléctrica'], sp)}</select></label>
    <label class="lb">Técnico<select class="in" id="ra-te">${techs.map(t => `<option value="${t.id}" ${t.specialty === sp ? 'selected' : ''}>${esc(t.name)} · ${esc(t.specialty)}</option>`).join('')}</select></label>
    <label class="lb">Prioridad<select class="in" id="ra-pr">${opts(['Baja', 'Media', 'Alta'], a.criticality === 'Crítica' || a.criticality === 'Alta' ? 'Alta' : 'Media')}</select></label>
    <div class="grid2">${btn('Cancelar', 'close-modal', { cls: 'sec' })}${btn('Crear y notificar', 'rep-ok', { attrs: `data-id="${r.id}"` })}</div>`);
};
acts['rep-ok'] = async el => {
  const r = await db.get('reports', el.dataset.id), tech = $('#ra-te').value, pr = $('#ra-pr').value, sp = $('#ra-sp').value, now = Date.now(), id = uid('OT'); closeModal();
  await saveWO({ id, assetId: r.assetId, type: 'Correctiva', priority: pr, specialty: sp, status: 'Abierta', createdBy: S.user.id, assignedTo: tech, createdAt: now, startedAt: null, closedAt: null, updatedAt: now, version: 0, baseVersion: 0, synced: 0, laborH: 0, downtimeH: 0, reportId: r.id, title: `Reporte de producción: ${r.symptom}`, symptom: `${cap(r.symptom)} detectado por producción. ${r.notes || ''}`.trim(), cause: '', solution: '', notes: '' });
  await db.put('reports', { ...r, status: 'OT generada', woId: id, updatedAt: now, synced: 0 });
  await audit('OT_CREADA', 'ot', id, `Desde reporte ${r.id} · asignada a ${tech}`);
  await notify({ toUser: tech, type: 'ot_asignada', title: 'Nueva OT asignada', body: `${id}: ${cap(r.symptom)} en ${r.assetId}. Prioridad ${pr.toLowerCase()}.`, link: 'ot/' + id, priority: pr === 'Alta' ? 'high' : 'normal' });
  await notify({ toUser: r.by, type: 'reporte_atendido', title: 'Tu reporte fue atendido', body: `Se creó la orden ${id} para ${r.assetId}.`, link: 'reportes' });
  toast(`<b>${id} creada y asignada</b><br>El técnico y el operador fueron notificados.`); hooks.render(); hooks.autosync?.();
};
acts['rep-drop'] = async el => { const r = await db.get('reports', el.dataset.id); await db.put('reports', { ...r, status: 'Descartado', updatedAt: Date.now(), synced: 0 }); await audit('REPORTE_DESCARTADO', 'reporte', r.id, r.assetId); hooks.render(); hooks.autosync?.(); };

// ---------------- Dashboards gerenciales (HU-14) ----------------
const KF = { range: '90', from: '', to: '', line: 'all', type: 'all', sev: 'all' };
const DAY = 864e5;
function agg(k) {
  const R = k.rows, fall = R.reduce((s, r) => s + r.fallas, 0), up = R.reduce((s, r) => s + r.uptime, 0), sched = R.length * k.days * srv.opHours;
  return { fall, mtbf: fall ? up / fall : null, mttr: fall ? R.reduce((s, r) => s + r.mttr * r.fallas, 0) / fall : null, avail: sched ? 100 * up / sched : null, cost: R.reduce((s, r) => s + r.cost, 0) };
}
const delta = (cur, prev, goodUp, fmt = v => num(v)) => { if (cur == null || prev == null || prev === 0) return '<span class="mu fine">sin período anterior</span>'; const d = (cur - prev) / Math.abs(prev) * 100, good = goodUp ? d >= 0 : d <= 0; return `<span class="dl ${Math.abs(d) < 0.5 ? '' : good ? 'ok-t' : 'bd-t'}">${d >= 0 ? '▲' : '▼'} ${num(Math.abs(d), 1)} % vs. período anterior</span>`; };
export async function dashView() {
  const to = KF.range === 'custom' && KF.to ? new Date(KF.to + 'T23:59:59').getTime() : Date.now(), days = KF.range === 'custom' ? Math.max(1, Math.round((to - (KF.from ? new Date(KF.from + 'T00:00:00').getTime() : to - 90 * DAY)) / DAY)) : +KF.range, from = KF.range === 'custom' && KF.from ? new Date(KF.from + 'T00:00:00').getTime() : to - days * DAY;
  const base = { line: KF.line, type: KF.type, sev: KF.sev };
  const assets = await db.all('assets'), lines = [...new Set(assets.map(a => a.line))].sort(), types = [...new Set(assets.map(a => a.type))].sort();
  const sel = (id, l, v, items) => `<label class="lb sm">${l}<select class="in" id="${id}" data-chg="kpi-filter">${opts(items, v)}</select></label>`;
  const bar = `<div class="filters">${sel('kf-range', 'Período', KF.range, [['30', 'Últimos 30 días'], ['90', 'Últimos 90 días'], ['180', 'Últimos 180 días'], ['custom', 'Personalizado']])}
    ${KF.range === 'custom' ? `<label class="lb sm">Desde<input class="in" id="kf-from" type="date" value="${KF.from}" data-chg="kpi-filter"></label><label class="lb sm">Hasta<input class="in" id="kf-to" type="date" value="${KF.to}" data-chg="kpi-filter"></label>` : ''}
    ${sel('kf-line', 'Línea', KF.line, [['all', 'Todas'], ...lines])}${sel('kf-type', 'Tipo de activo', KF.type, [['all', 'Todos'], ...types.map(t => [t, cap(t)])])}${sel('kf-sev', 'Severidad', KF.sev, [['all', 'Todas'], 'Alta', 'Media', 'Baja'])}</div>`;
  const wait = `<div class="page">${head('Dashboards', 'Indicadores calculados por PostgreSQL con tus filtros.')}${bar}`;
  let k, p;
  try { [k, p] = await Promise.all([srv.kpi({ from, to, ...base }), srv.kpi({ from: from - (to - from), to: from, ...base })]); } catch (e) { return { html: wait + empty('No se pudo consultar el servidor: ' + esc(e.message)) + '</div>' }; }
  const A = agg(k), B = agg(p), R = k.rows.filter(r => r.fallas || r.cost || true);
  const tile = (l, v, u, d, c = '') => `<div class="kpi big ${c}"><span>${l}</span><b>${v}<small>${u}</small></b>${d}</div>`;
  const byLine = {}; R.forEach(r => { const o = byLine[r.line] ??= { up: 0, n: 0 }; o.up += r.uptime; o.n++; });
  const lineBars = Object.entries(byLine).map(([l, o]) => { const a = 100 * o.up / (o.n * k.days * srv.opHours); return { l, v: Math.max(0, a - 90), t: num(a, 1) + ' %', c: a < AVAIL_TARGET ? 'var(--bd)' : 'var(--ink)' }; });
  const tot = R.reduce((s, r) => s + r.cost, 0);
  return {
    html: `${wait}<div class="kpis4">${tile('MTBF', A.mtbf == null ? '—' : num(A.mtbf, 0), A.mtbf == null ? '' : ' h', delta(A.mtbf, B.mtbf, true), '')}${tile('MTTR', A.mttr == null ? '—' : num(A.mttr, 1), A.mttr == null ? '' : ' h', delta(A.mttr, B.mttr, false))}${tile('Disponibilidad', A.avail == null ? '—' : num(A.avail, 2), ' %', delta(A.avail, B.avail, true), A.avail != null && A.avail < AVAIL_TARGET ? 'hot' : '')}${tile('Costo acumulado', clp(A.cost), '', delta(A.cost, B.cost, false))}</div>
      <p class="fine mu">${num(k.days, 0)} días · ${A.fall} fallas correctivas cerradas · meta de disponibilidad ${AVAIL_TARGET} % · mano de obra a ${clp(srv.rate)} por hora (supuesto de la demo).</p>
      ${card(`<h2>Disponibilidad por línea</h2><p class="fine mu">Escala 90 a 100 %. La marca vertical es la meta.</p>${bars(lineBars, { max: 10, target: AVAIL_TARGET - 90 })}`)}
      ${card(`<h2>Fallas correctivas por semana</h2>${k.trend.length ? line(k.trend.map(t => ({ l: new Date(t.wk).toLocaleDateString('es-CL', { day: '2-digit', month: '2-digit' }), v: t.n })), { label: 'Fallas por semana' }) : '<p class="mu">Sin fallas en el período.</p>'}`)}
      ${card(`<h2>MTBF por activo (horas)</h2>${bars(R.filter(r => r.fallas).sort((a, b) => b.uptime / b.fallas - a.uptime / a.fallas).map(r => ({ l: r.id, v: r.uptime / r.fallas, c: 'var(--ink)' })), { fmt: v => num(v, 0) }) || ''}${R.some(r => r.fallas) ? '' : '<p class="mu">Sin fallas en el período.</p>'}`)}
      ${card(`<h2>MTTR por activo (horas)</h2>${bars(R.filter(r => r.fallas).sort((a, b) => b.mttr - a.mttr).map(r => ({ l: r.id, v: r.mttr })), { fmt: v => num(v, 1) })}`)}
      ${card(`<h2>Costos acumulados por activo</h2>${bars(R.filter(r => r.cost).sort((a, b) => b.cost - a.cost).map(r => ({ l: r.id, v: r.cost })), { fmt: clp })}<p class="fine mu">Repuestos imputados + horas de mano de obra. Total ${clp(tot)}.</p>`)}
      ${card(`<h2>Detalle por activo</h2><div class="tbl"><table><thead><tr><th>Activo</th><th>Fallas</th><th>MTBF h</th><th>MTTR h</th><th>Disp. %</th><th>Costo</th></tr></thead><tbody>${R.map(r => `<tr><td><a href="#/activo/${r.id}" class="mono">${r.id}</a></td><td>${r.fallas}</td><td>${r.fallas ? num(r.uptime / r.fallas, 0) : '—'}</td><td>${r.fallas ? num(r.mttr, 1) : '—'}</td><td>${num(100 * r.uptime / (k.days * srv.opHours), 2)}</td><td>${clp(r.cost)}</td></tr>`).join('')}</tbody></table></div>`)}
      <div class="stack">${btn('Descargar CSV', 'kpi-csv', { cls: 'sec', icon: 'download' })}</div></div>`,
  };
}
acts['kpi-filter'] = () => { KF.range = $('#kf-range').value; KF.from = $('#kf-from')?.value || ''; KF.to = $('#kf-to')?.value || ''; KF.line = $('#kf-line').value; KF.type = $('#kf-type').value; KF.sev = $('#kf-sev').value; hooks.render(); };
const download = (name, text, type = 'text/csv') => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + text], { type: type + ';charset=utf-8' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
acts['kpi-csv'] = async () => {
  const to = Date.now(), k = await srv.kpi({ from: to - (KF.range === 'custom' ? 90 : +KF.range) * DAY, to, line: KF.line, type: KF.type, sev: KF.sev });
  download('meczero_kpis.csv', 'activo;linea;tipo;fallas;mtbf_h;mttr_h;disponibilidad_pct;costo_clp\n' + k.rows.map(r => [r.id, r.line, r.type, r.fallas, r.fallas ? (r.uptime / r.fallas).toFixed(1) : '', r.fallas ? r.mttr.toFixed(2) : '', (100 * r.uptime / (k.days * srv.opHours)).toFixed(2), Math.round(r.cost)].join(';')).join('\n'));
  await audit('EXPORTAR_KPI', 'dashboard', '', 'CSV de indicadores');
};

// ---------------- Auditoría ----------------
let AQ = '';
export async function auditView() {
  const local = await db.all('audit'); let remote = [], err = '';
  if (isOnline()) { try { remote = await srv.auditList(300); } catch (e) { err = e.message; } }
  const rm = new Map(remote.map(r => [r.id, { id: r.id, ts: r.ts, userName: r.user_name, role: r.role, action: r.action, entity: r.entity, entityId: r.entity_id, detail: r.detail, ok: r.ok, deviceId: r.device_id, hash: r.hash, synced: 1 }]));
  local.forEach(l => { if (!rm.has(l.id)) rm.set(l.id, { ...l, synced: 0 }); });
  const q = AQ.toLowerCase(); let rows = [...rm.values()].sort((a, b) => b.ts - a.ts); if (q) rows = rows.filter(r => (r.userName + r.action + r.detail + r.entityId + r.role).toLowerCase().includes(q));
  const bad = rows.filter(r => !r.ok).length;
  return {
    html: `<div class="page">${head('Bitácora de auditoría', `${rows.length} registro(s) · ${rows.filter(r => !r.synced).length} pendientes de sincronización${bad ? ' · ' + bad + ' con resultado fallido' : ''}`)}
      ${!isOnline() ? '<div class="notice wn">' + ic('wifioff', 18) + '<div>Sin red: solo ves los registros de este dispositivo. Al sincronizar aparecerán los del servidor.</div></div>' : ''}${err ? `<div class="notice bd">${esc(err)}</div>` : ''}
      <div class="inline"><input class="in" id="au-q" value="${esc(AQ)}" placeholder="Filtrar por usuario, acción o detalle" aria-label="Filtrar bitácora"></div>
      <div class="grid2">${btn('Verificar integridad', 'au-verify', { cls: 'sec', icon: 'shield' })}${btn('Descargar CSV', 'au-csv', { cls: 'sec', icon: 'download' })}</div><div id="au-res"></div>
      <div class="list">${rows.slice(0, 120).map(r => `<div class="item col ${r.ok ? '' : 'fail'}"><div class="item-top"><div><b>${esc(r.action)}</b> <span class="mu">${esc(r.entity)}${r.entityId ? ' ' + esc(r.entityId) : ''}</span><p>${esc(r.detail || '')}</p><p class="mu fine">${esc(r.userName)} (${esc(ROLES[r.role] || r.role)}) · <span class="mono">${fts(r.ts)}</span> · ${esc(r.deviceId || '')}</p></div><div class="tags">${r.ok ? '' : tag('Fallido', 'bd')}${r.synced ? '' : tag('Pendiente', 'wn')}</div></div></div>`).join('') || empty('Sin registros.')}</div></div>`,
    after() { $('#au-q').addEventListener('input', e => { AQ = e.target.value; clearTimeout(acts._aq); acts._aq = setTimeout(() => { hooks.render(); setTimeout(() => $('#au-q')?.focus(), 30); }, 350); }); window._auRows = rows; },
  };
}
acts['au-verify'] = async () => {
  const el = $('#au-res'); el.innerHTML = '<p class="mu">Verificando la cadena de hashes en el servidor…</p>';
  try { const v = await srv.auditVerify(); el.innerHTML = v.ok ? `<div class="notice ok">${ic('check', 18)}<div><b>Bitácora íntegra</b><br>${v.total} registros enlazados por SHA-256 sin alteraciones.</div></div>` : `<div class="notice bd">${ic('warn', 18)}<div><b>Se detectó una alteración</b><br>El registro ${esc(v.bad)} no coincide con su hash.</div></div>`; await audit('AUDITORIA_VERIFICADA', 'bitácora', '', `${v.total} registros · ${v.ok ? 'íntegra' : 'alterada'}`); } catch (e) { el.innerHTML = `<div class="notice bd">${esc(e.message)}</div>`; }
};
acts['au-csv'] = () => download('meczero_auditoria.csv', 'fecha_hora;usuario;rol;accion;entidad;id;detalle;resultado;dispositivo\n' + (window._auRows || []).map(r => [fts(r.ts), r.userName, r.role, r.action, r.entity, r.entityId, '"' + String(r.detail || '').replace(/"/g, '""') + '"', r.ok ? 'ok' : 'fallido', r.deviceId].join(';')).join('\n'));

// ---------------- Consola del servidor (jefatura) ----------------
const EXAMPLES = [['OTs por activo', 'select asset_id, count(*)::int as ots, round(sum(downtime_h),1) as horas_detenido from work_orders group by asset_id order by ots desc'], ['Repuestos bajo el mínimo', 'select name, stock, min_stock from parts where stock <= min_stock'], ['Costo por activo', 'select w.asset_id, round(sum(-m.delta*m.unit_cost)) as costo_repuestos from stock_moves m join work_orders w on w.id = m.wo_id where m.delta < 0 group by 1 order by 2 desc'], ['Últimas auditorías', 'select ts, user_name, action, detail from audit_log order by ts desc limit 10']];
export async function serverView() {
  let tables = [], slog = [];
  try { tables = await srv.tables(); slog = (await srv.db.query('select * from sync_log order by id desc limit 6')).rows; } catch {}
  const ok = !srv.error;
  const svc = [['NGINX · balanceador y reverse proxy', 'Simulado', 'Activo'], ['API REST (lotes de sincronización)', 'Simulado', 'Activo'], ['Kubernetes · 3 réplicas', 'Simulado', '3 de 3 pods'], ['PostgreSQL 17', ok ? 'Real, en este navegador' : 'Error', ok ? 'Activo' : 'Caído'], ['Motor RAG (búsqueda semántica)', 'Local en el dispositivo', 'Activo']];
  return {
    html: `<div class="page">${head('Servidor y base de datos', 'Arquitectura del informe, con la base PostgreSQL funcionando de verdad dentro del navegador.')}
      ${card(`<h2>Servicios</h2>${svc.map(([n, t, s]) => `<div class="kv"><span>${n}<br><small class="mu">${t}</small></span>${tag(s, ok || t === 'Simulado' ? 'ok' : 'bd')}</div>`).join('')}<p class="fine mu">Metas del informe: disponibilidad 99,5 % y 100 peticiones por segundo. Hay un solo PostgreSQL local, así que la prueba de abajo mide consultas en el navegador y no el clúster.</p>${btn('Probar 100 consultas simultáneas', 'srv-load', { cls: 'sec', icon: 'server' })}<div id="load-res"></div>`)}
      ${card(`<h2>Tablas (${tables.length})</h2>${tables.map(t => `<div class="kv"><span class="mono">${t.name}</span><b>${t.rows}</b></div>`).join('')}`)}
      ${card(`<h2>Consola SQL de solo lectura</h2><div class="chips">${EXAMPLES.map(([l, q], i) => `<button class="chip" data-act="sql-ex" data-i="${i}">${l}</button>`).join('')}</div><textarea class="in mono" id="sql" rows="4" spellcheck="false">${esc(EXAMPLES[0][1])}</textarea>${btn('Ejecutar consulta', 'sql-run', { icon: 'play' })}<div id="sql-res"></div>`)}
      ${card(`<h2>Últimas sincronizaciones</h2>${slog.length ? slog.map(s => `<div class="kv"><span>${fdt(new Date(s.at).getTime())} · ${esc(s.device_id)}</span><b>${s.records} reg. · ${(s.ms / 1000).toFixed(1).replace('.', ',')} s${s.conflicts ? ' · ' + s.conflicts + ' conflicto' : ''}</b></div>`).join('') : '<p class="mu">Aún no hay sincronizaciones.</p>'}`)}
      ${card(`<h2>Zona de pruebas</h2><p class="mu">Borra todo y vuelve a cargar los datos de ejemplo del inicio.</p>${btn('Restablecer datos de demostración', 'reset-ask', { cls: 'sec', icon: 'trash' })}`)}</div>`,
  };
}
acts['sql-ex'] = el => { $('#sql').value = EXAMPLES[+el.dataset.i][1]; acts['sql-run'](); };
acts['sql-run'] = async () => {
  const out = $('#sql-res'); out.innerHTML = '<p class="mu">Ejecutando…</p>';
  try { const r = await srv.sqlRun($('#sql').value); await audit('CONSULTA_SQL', 'servidor', '', $('#sql').value.slice(0, 90));
    out.innerHTML = `<p class="fine mu">${r.total} fila(s) en ${r.ms} ms${r.total > r.rows.length ? ' (se muestran ' + r.rows.length + ')' : ''}</p><div class="tbl"><table><thead><tr>${r.fields.map(f => `<th>${esc(f)}</th>`).join('')}</tr></thead><tbody>${r.rows.map(row => `<tr>${r.fields.map(f => `<td>${esc(fmtCell(row[f]))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  } catch (e) { out.innerHTML = `<div class="notice bd">${esc(e.message)}</div>`; }
};
acts['srv-load'] = async () => {
  const out = $('#load-res'); out.innerHTML = '<p class="mu">Lanzando 100 consultas…</p>'; const t0 = performance.now();
  await Promise.all(Array.from({ length: 100 }, (_, i) => srv.db.query('select id, status, version from work_orders where id = $1', ['OT-' + (1001 + (i % 40))])));
  const ms = performance.now() - t0; const rps = 100000 / ms; out.innerHTML = `<div class="notice ${rps >= 100 ? 'ok' : 'wn'}">${ic(rps >= 100 ? 'check' : 'warn', 18)}<div><b>100 lecturas simultáneas por clave en ${num(ms, 0)} ms</b><br>${num(rps, 0)} por segundo en este navegador (meta del informe: 100 por segundo).${rps >= 100 ? '' : '<br><span class="fine">El servidor simulado corre dentro del navegador, en un solo hilo. En producción esta meta se valida con una prueba de carga real sobre PostgreSQL y NGINX.</span>'}</div></div>`;
};
acts['reset-ask'] = () => openModal(`<h2>¿Restablecer la demostración?</h2><p class="mu">Se borran las OTs, adjuntos y bitácora de este teléfono y del servidor simulado, y se vuelven a cargar los datos de ejemplo. Cerrarás sesión.</p><div class="grid2">${btn('Cancelar', 'close-modal', { cls: 'sec' })}${btn('Restablecer', 'reset-ok')}</div>`);
acts['reset-ok'] = async () => { closeModal(); toast('Restableciendo…'); await srv.reset(); await wipeDevice(); sessionStorage.clear(); location.reload(); };

// ---------------- Alertas y preferencias ----------------
let AT = 'in';
const SAMPLES = { ot_asignada: ['Nueva OT asignada', 'OT-1042: cambio de correa en CMP-003. Prioridad alta.', 'ots', 'high'], ot_cerrada: ['OT cerrada', 'Marcos Fuentes cerró OT-1005: sobrecalentamiento en EXT-014.', 'ots', 'normal'], solicitud: ['Solicitud de revisión: fuga', 'Felipe Araya reportó fuga en Inyectora Línea 1 A.', 'reportes', 'high'], stock_critico: ['Stock crítico: Rodamiento 6310', 'Quedan 2 y el mínimo es 3. Correo enviado a bodega@andina.demo (simulado).', 'inventario', 'high'], repuesto: ['Repuesto imputado', '2 × Aceite ISO VG 220 a OT-1005. Costo $13.800.', 'ots', 'normal'], sync_ok: ['Sincronización completa', '6 registros enviados en 2,1 s. Integridad de adjuntos verificada.', 'sync', 'normal'], conflicto: ['Conflicto de edición resuelto', 'OT-1202: ganó la modificación del dispositivo (la más reciente).', 'sync', 'high'], kpi_bajo: ['Disponibilidad baja en Línea 1', '94,2 % en 90 días, bajo la meta de 95 %.', 'inicio', 'high'], falla_critica: ['Falla en equipo crítico', 'Caldera principal: presión fuera de rango reportada por producción.', 'activos', 'high'], reporte_atendido: ['Tu reporte fue atendido', 'Se creó la orden OT-1203 para EXT-014.', 'reportes', 'normal'] };
export async function alertsView(params) {
  AT = params[0] || AT; const mine = (await db.all('notifs')).filter(n => n.to === S.user.id).sort((a, b) => b.ts - a.ts), un = mine.filter(n => !n.read).length;
  const tabs = seg([['in', `Recibidas${un ? ' (' + un + ')' : ''}`], ['cf', 'Ajustes']], AT, 'al-tab');
  if (AT === 'in') return { html: `<div class="page narrow">${head('Alertas')}${tabs}${mine.length ? `<div class="grid2">${btn('Marcar como leídas', 'al-read', { cls: 'sec sm' })}${btn('Vaciar', 'al-clear', { cls: 'sec sm' })}</div>${mine.map(n => `<a class="nt ${n.priority === 'high' ? 'hi' : ''} ${n.read ? '' : 'un'}" href="#/${n.link || 'alertas'}" data-act="al-open" data-id="${n.id}"><div><b>${esc(n.title)}</b><p>${esc(n.body)}</p><small class="mu">${NTYPES[n.type]?.[0] || n.type} · ${fdt(n.ts)}${n.priority === 'high' ? ' · prioridad alta' : ''}</small></div></a>`).join('')}` : empty('No tienes notificaciones.', btn('Probar una', 'al-tab', { attrs: 'data-k="cf"' }))}</div>` };
  const P = await getPrefs(S.user.id), role = S.user.role, mineTypes = Object.entries(NTYPES).filter(([, v]) => v[1].includes(role)), assets = await db.all('assets'), lines = [...new Set(assets.map(a => a.line))].sort();
  const sw = (id, l, on, d = '') => `<button class="row" role="switch" aria-checked="${!!on}" data-act="pf" data-k="${id}"><span>${l}${d ? `<small>${d}</small>` : ''}</span><i class="sw"></i></button>`;
  return {
    html: `<div class="page narrow">${head('Alertas')}${tabs}
      ${card(`<h2>Qué avisos quiero recibir</h2><p class="mu fine">Solo ves los tipos que corresponden a tu perfil (${esc(ROLES[role])}).</p>${mineTypes.map(([k, v]) => sw('t:' + k, v[0], P.types[k] !== false)).join('')}`)}
      ${card(`<h2>Cómo me avisan</h2>${sw('vibrate', 'Vibración', P.vibrate)}${sw('sound', 'Sonido', P.sound)}${sw('system', 'Avisos del sistema', P.system, 'Aparecen en la barra de notificaciones del teléfono')}${sw('high', 'Solo prioridad alta', P.minPriority === 'high', 'Silencia los avisos normales')}`)}
      ${card(`<h2>Horario de silencio</h2>${sw('quiet', 'No molestar en este horario', P.quiet.on)}<div class="grid2"><label class="lb">Desde<input class="in" type="time" id="q-from" value="${P.quiet.from}" data-chg="pf-time"></label><label class="lb">Hasta<input class="in" type="time" id="q-to" value="${P.quiet.to}" data-chg="pf-time"></label></div><p class="fine mu">Durante el silencio los avisos llegan igual a la bandeja, sin sonido ni vibración.</p>`)}
      ${['supervisor', 'jefatura', 'bodega'].includes(role) ? card(`<h2>Líneas que sigo</h2><p class="fine mu">Sin selección recibes todas.</p><div class="chips">${lines.map(l => `<button class="chip ${P.lines.includes(l) ? 'on' : ''}" data-act="pf-line" data-k="${esc(l)}">${esc(l)}</button>`).join('')}</div>`) : ''}
      ${card(`<h2>Probar un aviso</h2><p class="mu fine">Se envía solo a ti y respeta tus ajustes.</p><div class="stack">${mineTypes.map(([k, v]) => btn(v[0], 'ntest', { cls: 'sec', attrs: `data-k="${k}"` })).join('')}${btn('Aviso del sistema en 10 segundos', 'ntest-delay', { icon: 'bell' })}</div><p class="fine mu">Para ver el aviso del sistema, activa “Avisos del sistema” y minimiza la app durante los 10 segundos.</p>`)}</div>`,
  };
}
acts['al-tab'] = el => { AT = el.dataset.k; hooks.render(); };
acts['al-open'] = async el => { const n = await db.get('notifs', el.dataset.id); if (n && !n.read) { await db.put('notifs', { ...n, read: 1 }); hooks.bell(); } };
acts['al-read'] = async () => { for (const n of (await db.all('notifs')).filter(n => n.to === S.user.id && !n.read)) await db.put('notifs', { ...n, read: 1 }); hooks.bell(); hooks.render(); };
acts['al-clear'] = async () => { for (const n of (await db.all('notifs')).filter(n => n.to === S.user.id)) await db.del('notifs', n.id); hooks.bell(); hooks.render(); };
acts.pf = async el => {
  const P = await getPrefs(S.user.id), k = el.dataset.k;
  if (k.startsWith('t:')) P.types[k.slice(2)] = P.types[k.slice(2)] === false;
  else if (k === 'high') P.minPriority = P.minPriority === 'high' ? 'normal' : 'high';
  else if (k === 'quiet') P.quiet.on = !P.quiet.on;
  else if (k === 'system') {
    if (!P.system) { try { if (!('Notification' in window)) throw 0; const r = await Notification.requestPermission(); P.system = r === 'granted'; if (r !== 'granted') toast('<b>El sistema no concedió el permiso.</b><br>Actívalo en la configuración del sitio. Los avisos seguirán dentro de la app.'); } catch { toast('Este navegador no admite avisos del sistema. Los avisos seguirán dentro de la app.'); } } else P.system = false;
  } else P[k] = !P[k];
  await setPrefs(S.user.id, P); hooks.render();
};
acts['pf-time'] = async () => { const P = await getPrefs(S.user.id); P.quiet.from = $('#q-from').value || '22:00'; P.quiet.to = $('#q-to').value || '06:00'; await setPrefs(S.user.id, P); };
acts['pf-line'] = async el => { const P = await getPrefs(S.user.id), l = el.dataset.k; P.lines = P.lines.includes(l) ? P.lines.filter(x => x !== l) : [...P.lines, l]; await setPrefs(S.user.id, P); hooks.render(); };
acts.ntest = async el => { const s = SAMPLES[el.dataset.k]; const before = await unreadCount(); await notify({ toUser: S.user.id, type: el.dataset.k, title: s[0], body: s[1], link: s[2], priority: s[3] }); if ((await unreadCount()) === before) toast('Este tipo de aviso está desactivado en tus ajustes.'); };
acts['ntest-delay'] = async () => {
  const P = await getPrefs(S.user.id);
  if (!P.system) { toast('Primero activa “Avisos del sistema” arriba.'); return; }
  toast('Aviso programado. Minimiza la app y espera 10 segundos.');
  setTimeout(async () => { try { const reg = await navigator.serviceWorker?.ready; const o = { body: 'Esta notificación llegó con la app en segundo plano.', icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: 'prueba', data: { link: 'alertas' }, vibrate: [200, 100, 200] }; reg ? reg.showNotification('MecZero: aviso de prueba', o) : new Notification('MecZero: aviso de prueba', o); } catch (e) { toast('No se pudo mostrar el aviso del sistema.'); } }, 10000);
};

// ---------------- Ajustes ----------------
export async function settingsView() {
  const u = S.user, th = await meta.get('theme', 'auto'), dev = await deviceId();
  let est = null, persisted = null; try { est = await navigator.storage?.estimate(); persisted = await navigator.storage?.persisted?.(); } catch {}
  const [wo, att, au] = await Promise.all([db.all('wo'), db.all('att'), db.all('audit')]), attMb = att.reduce((s, a) => s + a.size, 0) / 1048576;
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone, ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  return {
    html: `<div class="page narrow">${head('Ajustes')}
      ${card(`<div class="kv"><span>Usuario</span><b>${esc(u.name)}</b></div><div class="kv"><span>Perfil</span><b>${esc(ROLES[u.role])}</b></div><div class="kv"><span>Correo</span><b>${esc(u.email)}</b></div><div class="kv"><span>Dispositivo</span><b class="mono">${dev}</b></div>`)}
      ${card(`<h2>Apariencia</h2>${seg([['auto', 'Automático'], ['light', 'Claro'], ['dark', 'Oscuro'], ['hc', 'Alto contraste']], th, 'set-theme')}<p class="fine mu">El modo oscuro y el alto contraste mejoran la lectura en planta.</p>`)}
      ${card(`<h2>Seguridad</h2><label class="lb">Cerrar sesión por inactividad<select class="in" id="s-to" data-chg="set-timeout">${opts([['1', '1 minuto (para probar)'], ['5', '5 minutos'], ['10', '10 minutos'], ['15', '15 minutos']], String(S.timeoutMin))}</select></label>${btn('Cerrar sesión', 'logout', { cls: 'sec', icon: 'logout' })}`)}
      ${card(`<h2>Almacenamiento del teléfono</h2>${est ? `<div class="pg"><b style="width:${Math.max(2, est.usage / est.quota * 100)}%"></b></div><p class="mu">Usando ${num(est.usage / 1048576, 1)} MB de ${num(est.quota / 1073741824, 1)} GB disponibles para MecZero.</p>` : '<p class="mu">Este navegador no informa el espacio.</p>'}
        <div class="kv"><span>OTs guardadas (cola máx. 50 pendientes)</span><b>${wo.length}</b></div><div class="kv"><span>Adjuntos cifrados</span><b>${att.length} · ${num(attMb, 1)} MB</b></div><div class="kv"><span>Registros de auditoría</span><b>${au.length}</b></div><div class="kv"><span>Almacenamiento persistente</span><b>${persisted ? 'Concedido' : 'No solicitado'}</b></div>
        <div class="stack">${btn('Pedir almacenamiento persistente', 'persist', { cls: 'sec' })}${btn('Borrar datos de este teléfono', 'wipe-ask', { cls: 'sec', icon: 'trash' })}</div><p class="fine mu">Los textos de las OTs y los adjuntos se guardan cifrados con AES-GCM. Las pruebas se guardan en el navegador, sin límite fijo.</p>`)}
      ${card(`<h2>Instalar como aplicación</h2>${standalone ? '<p class="ok-t">' + ic('check', 16) + ' MecZero ya está instalada en este dispositivo.</p>' : `${hooks.canInstall?.() ? btn('Instalar MecZero', 'install', { icon: 'download' }) : ''}<p class="mu">${ios ? 'En iPhone: abre esta página en Safari, toca Compartir y elige “Agregar a pantalla de inicio”.' : 'En Android: abre esta página en Chrome, toca el menú de tres puntos y elige “Instalar aplicación”.'}</p>`}`)}
      ${card(`<div class="kv"><span>Versión</span><b>MecZero 1.0 (prototipo de demostración)</b></div><div class="kv"><span>Datos</span><b>Ficticios · Manufacturas Andina S.A.</b></div>${can('labels') ? `<a class="btn sec" href="#/etiquetas">${ic('tag', 20)}<span>Etiquetas QR de los equipos</span></a>` : ''}`)}</div>`,
  };
}
acts['set-theme'] = async el => { await meta.set('theme', el.dataset.k); await applyTheme(); hooks.render(); hooks.themeIcon?.(); };
acts['set-timeout'] = () => { S.timeoutMin = +$('#s-to').value; meta.set('timeoutMin', S.timeoutMin); toast(`La sesión se cerrará tras ${S.timeoutMin} min sin actividad.`); };
acts.persist = async () => { try { const ok = await navigator.storage.persist(); toast(ok ? '<b>Almacenamiento persistente concedido.</b><br>El navegador no borrará los datos si falta espacio.' : 'El navegador no concedió almacenamiento persistente. Instalar la app suele ayudar.'); } catch { toast('Este navegador no admite almacenamiento persistente.'); } hooks.render(); };
acts['wipe-ask'] = () => openModal(`<h2>¿Borrar los datos de este teléfono?</h2><p class="mu">Se eliminan OTs, adjuntos, avisos y bitácora locales. Lo ya sincronizado sigue en el servidor y se vuelve a descargar. Los registros pendientes se perderán.</p><div class="grid2">${btn('Cancelar', 'close-modal', { cls: 'sec' })}${btn('Borrar', 'wipe-ok')}</div>`);
acts['wipe-ok'] = async () => { closeModal(); await wipeDevice(); sessionStorage.clear(); location.reload(); };
acts.logout = () => logout();
acts.install = () => hooks.install?.();
