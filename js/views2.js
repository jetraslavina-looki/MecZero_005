// Pantallas 2: órdenes de trabajo (tablero, detalle, formulario con voz/OCR/adjuntos), sincronización
import { S, $, $$, esc, db, acts, hooks, can, ROLES, allWO, getWO, saveWO, fd, fdt, hm, num, toast, audit, notify, isOnline, meta, uid, cap, sha256, encBytes, decBytes, sleep } from './core.js';
import { ic, tag, PRIO, STAT, btn, card, empty, head, seg, opts, openModal, closeModal } from './ui.js';
import { usersMap, assetsMap, nameOf, otItemHtml, copilotPanel } from './views1.js';
import { classifyDictation, SAMPLE_DICTATION, ocr, parseDoc } from './ai.js';
import { runSync, pendingCounts } from './sync.js';
import { srv } from './server.js';

const fts = t => t ? new Date(t).toLocaleString('es-CL', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '—';
const MB5 = 5 * 1048576, kb = n => n > 1048576 ? num(n / 1048576, 1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
const RANK = { Crítica: 0, Alta: 1, Media: 2, Baja: 3 };

// ---------------- Tablero de OTs ----------------
const OF = { st: 'act', pr: '', sp: '', te: '' };
export async function otsView() {
  const [wos, um, am] = await Promise.all([allWO(), usersMap(), assetsMap()]);
  const sup = S.user.role === 'supervisor', techs = Object.values(um).filter(u => u.role === 'tecnico');
  let list = wos.filter(w => sup || w.assignedTo === S.user.id);
  if (OF.st === 'act') list = list.filter(w => w.status !== 'Cerrada'); else if (OF.st !== 'all') list = list.filter(w => w.status === OF.st);
  if (OF.pr) list = list.filter(w => w.priority === OF.pr);
  if (OF.sp) list = list.filter(w => w.specialty === OF.sp);
  if (OF.te) list = list.filter(w => OF.te === 'none' ? !w.assignedTo : w.assignedTo === OF.te);
  list.sort((a, b) => (RANK[a.priority] - RANK[b.priority]) || (b.updatedAt - a.updatedAt));
  const sel = (id, label, val, items) => `<label class="lb sm">${label}<select class="in" id="${id}" data-chg="ot-filter">${opts(items, val)}</select></label>`;
  return {
    html: `<div class="page">${head(sup ? 'Tablero de órdenes de trabajo' : 'Mis órdenes de trabajo', `${list.length} resultado${list.length === 1 ? '' : 's'}`, can('ot.create') ? btn('Nueva OT', 'go', { cls: 'sm', icon: 'plus', attrs: 'data-to="ot/nueva"' }) : '')}
      <div class="filters">${sel('of-st', 'Estado', OF.st, [['act', 'Abiertas y en curso'], ['Abierta', 'Abierta'], ['En curso', 'En curso'], ['Cerrada', 'Cerrada'], ['all', 'Todas']])}
      ${sel('of-pr', 'Prioridad', OF.pr, [['', 'Todas'], 'Alta', 'Media', 'Baja'])}
      ${sel('of-sp', 'Especialidad', OF.sp, [['', 'Todas'], 'Mecánica', 'Eléctrica'])}
      ${sup ? sel('of-te', 'Técnico', OF.te, [['', 'Todos'], ['none', 'Sin asignar'], ...techs.map(t => [t.id, t.name])]) : ''}</div>
      ${list.length ? `<div class="list">${list.map(w => otItemHtml(w, am, um).replace('</p></div>', ` · ${esc(w.specialty || '—')}</p></div>`)).join('')}</div>` : empty('Ninguna orden coincide con estos filtros.')}</div>`,
  };
}
acts['ot-filter'] = () => { OF.st = $('#of-st').value; OF.pr = $('#of-pr').value; OF.sp = $('#of-sp').value; OF.te = $('#of-te')?.value || ''; hooks.render(); };

// ---------------- Detalle de OT ----------------
async function updateWO(w, patch, action, detail) {
  const n = { ...w, ...patch, updatedAt: Date.now(), synced: 0 };
  await saveWO(n); await audit(action, 'ot', w.id, detail); hooks.autosync?.(); return n;
}
export async function otView(params) {
  if (params[0] === 'nueva') return otForm(null, params[1]);
  if (params[0] === 'editar') return otForm(params[1]);
  const w = await getWO(params[0]);
  if (!w) return { html: `<div class="page">${empty('No encontramos esa orden de trabajo.', btn('Volver', 'go', { attrs: 'data-to="ots"' }))}</div>` };
  const [um, am, moves, parts, atts] = await Promise.all([usersMap(), assetsMap(), db.all('moves'), db.all('parts'), db.all('att')]);
  const pm = Object.fromEntries(parts.map(p => [p.id, p])), used = moves.filter(m => m.woId === w.id && m.delta < 0), mine = atts.filter(a => a.woId === w.id);
  const a = am[w.assetId], total = used.reduce((s, m) => s - m.delta * m.unitCost, 0), role = S.user.role;
  const txt = (l, v) => v ? `<div class="block"><span class="mu">${l}</span><p>${esc(v)}</p></div>` : '';
  const acts_ = [];
  if (role === 'tecnico' && w.status !== 'Cerrada') {
    if (w.status === 'Abierta') acts_.push(btn('Iniciar trabajo', 'ot-start', { icon: 'play', attrs: `data-id="${w.id}"` }));
    acts_.push(btn('Editar', 'go', { cls: 'sec', icon: 'edit', attrs: `data-to="ot/editar/${w.id}"` }), btn('Cerrar OT', 'ot-close', { icon: 'check', attrs: `data-id="${w.id}"` }));
  }
  const techs = Object.values(um).filter(u => u.role === 'tecnico');
  const assign = role === 'supervisor' && w.status !== 'Cerrada' ? card(`<h2>Asignar y priorizar</h2>
    <label class="lb">Técnico<select class="in" id="as-tech"><option value="">Sin asignar</option>${techs.map(t => `<option value="${t.id}" ${w.assignedTo === t.id ? 'selected' : ''}>${esc(t.name)} · ${esc(t.specialty)}${t.specialty === w.specialty ? ' (coincide)' : ''}</option>`).join('')}</select></label>
    <label class="lb">Prioridad<select class="in" id="as-prio">${opts(['Baja', 'Media', 'Alta'], w.priority)}</select></label>
    <p class="mu fine">Especialidad requerida: <b>${esc(w.specialty || '—')}</b>. El técnico recibe un aviso inmediato en su app.</p>${btn('Asignar y notificar', 'ot-assign', { attrs: `data-id="${w.id}"` })}`) : '';
  return {
    html: `<div class="page narrow"><a class="back" href="javascript:history.back()">${ic('back', 18)} Volver</a>
      <span class="mono mu">${w.id}</span><h1>${esc(w.title || w.symptom)}</h1>
      <div class="tags">${tag(w.priority, PRIO[w.priority])}${tag(w.status, STAT[w.status])}${tag(w.type)}${w.synced ? tag('Sincronizada', 'ok') : tag('Pendiente de sincronización', 'wn')}</div>
      ${card([['Equipo', `<a href="#/activo/${w.assetId}">${esc(a?.name || w.assetId)}</a>`], ['Especialidad', esc(w.specialty || '—')], ['Asignada a', esc(nameOf(um, w.assignedTo))], ['Creada por', esc(nameOf(um, w.createdBy))], ['Creada', fdt(w.createdAt)], ['Inicio', fdt(w.startedAt)], ['Cierre', fdt(w.closedAt)], ['Horas trabajadas', w.laborH ? num(w.laborH) + ' h' : '—']].map(([l, v]) => `<div class="kv"><span>${l}</span><b>${v}</b></div>`).join(''))}
      ${card(`${txt('Síntoma', w.symptom)}${txt('Causa raíz', w.cause)}${txt('Solución', w.solution)}${txt('Notas', w.notes)}${!w.symptom && !w.cause && !w.solution ? '<p class="mu">Aún sin diagnóstico registrado.</p>' : ''}`)}
      ${card(`<h2>Repuestos imputados (${used.length})</h2>${used.length ? used.map(m => `<div class="kv"><span>${esc(pm[m.partId]?.name || m.partId)} × ${-m.delta}</span><b>$${Math.round(-m.delta * m.unitCost).toLocaleString('es-CL')}</b></div>`).join('') + `<div class="kv"><span>Costo total en repuestos</span><b>$${Math.round(total).toLocaleString('es-CL')}</b></div>` : '<p class="mu">Bodega aún no ha imputado repuestos a esta orden.</p>'}`)}
      ${card(`<h2>Adjuntos (${mine.length})</h2>${mine.length ? mine.map(x => `<div class="att" data-att="${x.id}"><div class="att-h"><b>${ic(x.kind === 'audio' ? 'mic' : 'camera', 18)} ${esc(x.name)}</b><span class="mu">${kb(x.size)}</span></div><div class="att-m" id="am-${x.id}"></div><p class="fine mu mono">SHA-256 ${esc(x.sha256.slice(0, 16))}… · ${x.verified ? '<span class="ok-t">verificado en el servidor</span>' : 'pendiente de verificación'}</p></div>`).join('') : '<p class="mu">Sin fotos ni audios.</p>'}`)}
      ${assign}${acts_.length ? `<div class="stack">${acts_.join('')}</div>` : ''}</div>`,
    async after() {
      for (const x of mine) { const m = $('#am-' + x.id); if (!m) continue; try { const buf = await decBytes(x.enc), url = URL.createObjectURL(new Blob([buf], { type: x.mime })); m.innerHTML = x.kind === 'audio' ? `<audio controls src="${url}"></audio>` : `<img class="thumb" src="${url}" alt="${esc(x.name)}">`; } catch { m.textContent = 'No se pudo descifrar el adjunto.'; } }
    },
  };
}
acts['ot-start'] = async el => { const w = await getWO(el.dataset.id); await updateWO(w, { status: 'En curso', startedAt: Date.now() }, 'OT_INICIADA', w.id); toast('<b>Trabajo iniciado</b><br>Guardado en el dispositivo.'); hooks.render(); };
acts['ot-assign'] = async el => {
  const w = await getWO(el.dataset.id), tech = $('#as-tech').value || null, prio = $('#as-prio').value;
  await updateWO(w, { assignedTo: tech, priority: prio }, 'OT_ASIGNADA', `${w.id} → ${tech || 'sin asignar'} · ${prio}`);
  if (tech) await notify({ toUser: tech, type: 'ot_asignada', title: 'Nueva OT asignada', body: `${w.id}: ${w.title || w.symptom}. Prioridad ${prio.toLowerCase()}.`, link: 'ot/' + w.id, priority: prio === 'Alta' ? 'high' : 'normal' });
  toast(`<b>OT ${w.id} actualizada</b><br>${tech ? 'Aviso enviado al técnico.' : 'Queda sin asignar.'}`); hooks.render();
};
acts['ot-close'] = async el => {
  const w = await getWO(el.dataset.id);
  if (!w.symptom || !w.cause || !w.solution) { toast('<b>Faltan datos para cerrar</b><br>Completa síntoma, causa raíz y solución (puedes dictarlos).'); hooks.go('ot/editar/' + w.id); return; }
  openModal(`<h2>Cerrar ${w.id}</h2><p class="mu">Indica las horas trabajadas.</p><label class="lb">Horas trabajadas<input class="in" id="cl-h" type="number" inputmode="decimal" min="0.5" step="0.5" value="${w.laborH || 1}"></label><div class="grid2">${btn('Cancelar', 'close-modal', { cls: 'sec' })}${btn('Cerrar OT', 'ot-close-ok', { attrs: `data-id="${w.id}"` })}</div>`);
};
acts['ot-close-ok'] = async el => {
  const h = +$('#cl-h').value; if (!(h > 0)) { toast('Ingresa las horas trabajadas.'); return; }
  const w = await getWO(el.dataset.id); closeModal();
  await updateWO(w, { status: 'Cerrada', closedAt: Date.now(), startedAt: w.startedAt || w.createdAt, laborH: h, downtimeH: h }, 'OT_CERRADA', `${w.id} · ${h} h`);
  await notify({ toRole: 'supervisor', type: 'ot_cerrada', title: 'OT cerrada', body: `${S.user.name} cerró ${w.id}: ${w.title || w.symptom}.`, link: 'ot/' + w.id });
  toast(`<b>OT ${w.id} cerrada</b><br>Se enviará al servidor al sincronizar.`); hooks.render();
};

// ---------------- Formulario de OT (voz, OCR, fotos, Copiloto) ----------------
let D = { editId: null, att: [] };
const attHtml = () => D.att.length ? D.att.map((a, i) => `<div class="att"><div class="att-h"><b>${ic(a.kind === 'audio' ? 'mic' : 'camera', 18)} ${esc(a.name)}</b><span class="mu">${kb(a.size)}</span></div><p class="fine mu mono">SHA-256 ${a.sha256.slice(0, 16)}…</p><button class="btn sec sm" data-act="att-del" data-i="${i}">${ic('trash', 18)}<span>Quitar</span></button></div>`).join('') : '<p class="mu">Aún sin adjuntos.</p>';
const refreshAtt = () => { const e = $('#att-list'); if (e) e.innerHTML = attHtml(); };
acts['att-del'] = el => { D.att.splice(+el.dataset.i, 1); refreshAtt(); };
async function compress(file, force = false) {
  if (!force && file.size <= 2 * 1048576) return file;
  const bmp = await createImageBitmap(file); let sc = Math.min(1, 1800 / Math.max(bmp.width, bmp.height));
  for (const q of [0.82, 0.68, 0.5]) {
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * sc); c.height = Math.round(bmp.height * sc); c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    const b = await new Promise(r => c.toBlob(r, 'image/jpeg', q)); if (b && b.size <= MB5) return b; sc *= 0.8;
  } return null;
}
async function addAtt(blob, kind, name) {
  if (blob.size > MB5) { toast(`<b>Archivo demasiado grande</b><br>${esc(name)} pesa ${kb(blob.size)}. El máximo es 5 MB por archivo.`); await audit('ADJUNTO_RECHAZADO', 'adjunto', name, `Supera 5 MB (${kb(blob.size)})`, false); return false; }
  const bytes = await blob.arrayBuffer(); D.att.push({ id: uid('A'), kind, name, size: blob.size, mime: blob.type || 'application/octet-stream', bytes, sha256: await sha256(bytes), ts: Date.now() }); refreshAtt(); return true;
}
acts['photo-add'] = async el => {
  const f = el.files[0]; el.value = ''; if (!f) return;
  const b = await compress(f); if (!b) { toast('<b>No se pudo reducir la foto a menos de 5 MB.</b>'); return; }
  if (await addAtt(b, 'foto', f.name.replace(/\.\w+$/, '') + (b === f ? '' : '.jpg'))) toast('Foto adjuntada.');
};

export async function otForm(editId, preAsset) {
  const [assets, um] = await Promise.all([db.all('assets'), usersMap()]);
  D = { editId, att: [] };
  const w = editId ? await getWO(editId) : null, role = S.user.role;
  if (editId && !w) return { html: `<div class="page">${empty('No encontramos esa orden de trabajo.')}</div>` };
  const v = w || { assetId: preAsset || S.lastAsset || assets[0]?.id, type: 'Correctiva', priority: 'Media', specialty: S.user.specialty || 'Mecánica', symptom: '', cause: '', solution: '', notes: '', laborH: '', assignedTo: role === 'tecnico' ? S.user.id : '' };
  const techs = Object.values(um).filter(u => u.role === 'tecnico');
  const pend = (await db.all('wo')).filter(r => !r.synced).length;
  return {
    html: `<div class="page narrow"><a class="back" href="javascript:history.back()">${ic('back', 18)} Volver</a>
      <h1>${editId ? 'Editar ' + editId : 'Nueva orden de trabajo'}</h1>
      <p class="mu fine">Se guarda en este teléfono aunque no tengas señal. Cola local: ${pend} de 50 OTs pendientes.</p>
      ${card(`<label class="lb">Equipo<select class="in" id="f-asset">${assets.map(a => `<option value="${a.id}" ${v.assetId === a.id ? 'selected' : ''}>${a.id} · ${esc(a.name)}</option>`).join('')}</select></label>
        <div class="grid2"><label class="lb">Tipo<select class="in" id="f-type">${opts(['Correctiva', 'Preventiva'], v.type)}</select></label><label class="lb">Prioridad<select class="in" id="f-prio">${opts(['Baja', 'Media', 'Alta'], v.priority)}</select></label></div>
        <div class="grid2"><label class="lb">Especialidad<select class="in" id="f-spec">${opts(['Mecánica', 'Eléctrica'], v.specialty)}</select></label>
        ${role === 'supervisor' ? `<label class="lb">Asignar a<select class="in" id="f-assign"><option value="">Sin asignar</option>${techs.map(t => `<option value="${t.id}" ${v.assignedTo === t.id ? 'selected' : ''}>${esc(t.name)} · ${esc(t.specialty)}</option>`).join('')}</select></label>` : '<span></span>'}</div>`)}
      ${card(`<h2>Captura rápida</h2><p class="mu">Dicta el relato, graba una nota de voz o fotografía el vale de papel. Revisas todo antes de guardar.</p>
        <div class="grid2">${btn('Dictar relato', 'dict-toggle', { cls: 'big', icon: 'mic', attrs: 'id="dict-btn"' })}${btn('Grabar nota de voz', 'voice-toggle', { cls: 'big sec', icon: 'mic', attrs: 'id="voice-btn"' })}</div>
        <p class="fine mu" id="rec-st">Hasta 1 minuto por grabación. El micrófono usa cancelación de ruido del dispositivo.</p>
        <label class="lb">Relato (dictado o escrito)<textarea class="in" id="f-relato" rows="3" placeholder="Ej: la bomba vibraba mucho. La causa fue un rodamiento gastado. Cambié el rodamiento y quedó funcionando."></textarea></label>
        <div class="grid2">${btn('Estructurar relato', 'pln-run', { icon: 'check' })}${btn('Dictado de ejemplo', 'pln-sample', { cls: 'sec' })}</div>
        <div id="pln-note"></div><hr>
        <div class="grid2"><label class="btn big sec lblbtn">${ic('camera', 20)}<span>Fotografiar vale (OCR)</span><input type="file" accept="image/*" capture="environment" data-chg="ocr-file" hidden></label>${btn('Vale de ejemplo', 'ocr-sample', { cls: 'big sec', icon: 'doc' })}</div>`)}
      ${card(`<h2>Diagnóstico</h2>
        <label class="lb">Síntoma<textarea class="in" id="f-symptom" rows="2">${esc(v.symptom)}</textarea></label>
        <label class="lb">Causa raíz<textarea class="in" id="f-cause" rows="2">${esc(v.cause)}</textarea></label>
        <label class="lb">Solución<textarea class="in" id="f-solution" rows="2">${esc(v.solution)}</textarea></label>
        <label class="lb">Horas trabajadas<input class="in" id="f-hours" type="number" inputmode="decimal" min="0" step="0.5" value="${v.laborH || ''}"></label>
        <label class="lb">Notas<textarea class="in" id="f-notes" rows="2">${esc(v.notes)}</textarea></label>`)}
      ${card(`<h2>Adjuntos</h2><label class="btn sec lblbtn">${ic('camera', 20)}<span>Adjuntar foto (máx. 5 MB)</span><input type="file" accept="image/*" capture="environment" data-chg="photo-add" hidden></label><div id="att-list">${attHtml()}</div>`)}
      ${can('copilot') ? copilotPanel({ type: (assets.find(a => a.id === v.assetId) || {}).type, q: '', ctx: 'ot' }) : ''}
      <div class="stack sticky">${btn(editId ? 'Guardar cambios' : 'Guardar OT', 'ot-save', { cls: 'big', icon: 'check' })}${btn('Cancelar', 'go', { cls: 'sec', attrs: `data-to="${editId ? 'ot/' + editId : 'ots'}"` })}</div></div>`,
    after() { $('#f-asset')?.addEventListener('change', e => { const a = assets.find(x => x.id === e.target.value); const q = $('#cp-q'); if (q && a) q.dataset.type = a.type; }); },
  };
}

// --- dictado y PLN ---
let recog = null, recTimer = null, recTick = null;
const recUi = (on, id, labelOn, labelOff) => { const b = $('#' + id); if (b) { b.classList.toggle('rec', on); b.querySelector('span').textContent = on ? labelOn : labelOff; } };
function stopTick() { clearInterval(recTick); recTick = null; }
function startTick(st) { const t0 = Date.now(); stopTick(); recTick = setInterval(() => { const s = Math.min(60, Math.round((Date.now() - t0) / 1000)); const e = $('#rec-st'); if (e) e.textContent = `${st} ${s} s de 60 s`; }, 500); }
acts['dict-toggle'] = () => {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { toast('<b>Este navegador no ofrece dictado por voz.</b><br>En Android usa Chrome. Mientras tanto, prueba el “Dictado de ejemplo” o escribe el relato.'); return; }
  if (recog) { recog.stop(); return; }
  recog = new SR(); recog.lang = 'es-CL'; recog.continuous = true; recog.interimResults = true;
  let fin = $('#f-relato').value ? $('#f-relato').value.trim() + ' ' : '';
  recog.onresult = e => { let it = ''; for (let i = e.resultIndex; i < e.results.length; i++) { const r = e.results[i]; if (r.isFinal) fin += r[0].transcript.trim() + '. '; else it += r[0].transcript; } const t = $('#f-relato'); if (t) t.value = fin + it; };
  recog.onerror = e => { toast(e.error === 'not-allowed' ? '<b>Micrófono bloqueado.</b><br>Permite el micrófono en la configuración del sitio.' : e.error === 'no-speech' ? 'No se escuchó nada. Intenta de nuevo.' : 'El dictado se detuvo: ' + e.error); };
  recog.onend = () => { clearTimeout(recTimer); stopTick(); recog = null; recUi(false, 'dict-btn', 'Detener', 'Dictar relato'); const e = $('#rec-st'); if (e) e.textContent = 'Dictado finalizado.'; if ($('#f-relato')?.value.trim()) acts['pln-run'](); };
  try { recog.start(); recUi(true, 'dict-btn', 'Detener', 'Dictar relato'); startTick('Dictando…'); recTimer = setTimeout(() => recog?.stop(), 60000); } catch (e) { recog = null; toast('No se pudo iniciar el dictado.'); }
};
acts['pln-sample'] = () => { $('#f-relato').value = SAMPLE_DICTATION; acts['pln-run'](); };
acts['pln-run'] = async () => {
  const txt = $('#f-relato').value.trim(); if (!txt) { toast('Primero dicta o escribe un relato.'); return; }
  const note = $('#pln-note'); note.innerHTML = '<p class="mu">Reduciendo ruido y estructurando el relato…</p>';
  const t0 = performance.now(); await sleep(450 + Math.random() * 500); const r = classifyDictation(txt), ms = performance.now() - t0;
  const set = (id, val) => { if (val) $('#' + id).value = val; };
  set('f-symptom', r.symptom); set('f-cause', r.cause); set('f-solution', r.solution);
  ['f-symptom', 'f-cause', 'f-solution'].forEach(id => { const e = $('#' + id); e.classList.add('proposed'); e.addEventListener('input', () => e.classList.remove('proposed'), { once: true }); });
  note.innerHTML = `<div class="notice ok">${ic('check', 18)}<div><b>Clasificación propuesta en ${num(ms / 1000, 1)} s</b> (meta: máx. 5,0 s). Revisa y corrige los campos marcados antes de guardar.</div></div>`;
  await audit('DICTADO_ESTRUCTURADO', 'ot', D.editId || 'nueva', `Relato de ${txt.length} caracteres clasificado en ${Math.round(ms)} ms`);
};

// --- nota de voz (audio adjunto) ---
let mrec = null, mstream = null, mchunks = [], mtimer = null;
acts['voice-toggle'] = async () => {
  if (mrec && mrec.state === 'recording') { mrec.stop(); return; }
  try {
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) throw new Error('Este navegador no permite grabar audio (se necesita HTTPS).');
    mstream = await navigator.mediaDevices.getUserMedia({ audio: { noiseSuppression: true, echoCancellation: true, autoGainControl: true } });
    const mime = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm'].find(m => MediaRecorder.isTypeSupported(m)) || '';
    mchunks = []; mrec = new MediaRecorder(mstream, { ...(mime ? { mimeType: mime } : {}), audioBitsPerSecond: 32000 });
    mrec.ondataavailable = e => e.data.size && mchunks.push(e.data);
    mrec.onstop = async () => {
      clearTimeout(mtimer); stopTick(); mstream.getTracks().forEach(t => t.stop()); recUi(false, 'voice-btn', 'Detener', 'Grabar nota de voz');
      const blob = new Blob(mchunks, { type: mrec.mimeType || 'audio/webm' }), ext = /mp4/.test(blob.type) ? 'm4a' : 'webm'; mrec = null;
      if (blob.size && await addAtt(blob, 'audio', `nota_de_voz_${hm(Date.now()).replace(':', '')}.${ext}`)) { toast('Nota de voz adjuntada.'); const e = $('#rec-st'); if (e) e.textContent = 'Nota de voz guardada en el dispositivo.'; }
    };
    mrec.start(); recUi(true, 'voice-btn', 'Detener', 'Grabar nota de voz'); startTick('Grabando…'); mtimer = setTimeout(() => mrec?.state === 'recording' && mrec.stop(), 60000);
  } catch (e) { toast('<b>No se pudo grabar.</b><br>' + esc(e.message || e.name)); }
};

// --- OCR con vista comparativa (HU-08 y HU-09) ---
let OCRR = null;
acts['ocr-file'] = async el => { const f = el.files[0]; el.value = ''; if (f) await ocrFlow(f); };
acts['ocr-sample'] = async () => { try { await ocrFlow(await (await fetch('samples/vale_ot.png')).blob()); } catch { toast('No se pudo cargar el vale de ejemplo.'); } };
async function ocrFlow(src) {
  const blob = (await compress(src)) || src, url = URL.createObjectURL(blob);
  openModal(`<h2>Leyendo el documento…</h2><div class="pg"><b id="ocr-p" style="width:4%"></b></div><p class="mu" id="ocr-m">Preparando el motor de reconocimiento (se descarga solo la primera vez)…</p>`);
  try {
    const t0 = performance.now();
    const r = await ocr(blob, m => { const p = $('#ocr-p'), t = $('#ocr-m'); if (p && m.progress != null) p.style.width = Math.max(4, Math.round(m.progress * 100)) + '%'; if (t && m.status) t.textContent = ({ 'recognizing text': 'Reconociendo texto…', 'loading language traineddata': 'Cargando idioma español…', 'initializing api': 'Iniciando…' })[m.status] || 'Procesando…'; });
    const f = parseDoc(r.text, await db.all('assets'), await db.all('parts')); OCRR = { blob, url, f, text: r.text, conf: r.confidence, ms: performance.now() - t0 };
    const assets = await db.all('assets');
    openModal(`<h2>Revisa los datos detectados</h2><p class="mu fine">Confianza del reconocimiento: ${Math.round(r.confidence)} % · ${num(OCRR.ms / 1000, 1)} s. Corrige lo que haga falta antes de guardar.</p>
      <div class="ocr-cmp"><div><span class="mu">Imagen capturada</span><img class="ocr-img" src="${url}" alt="Documento fotografiado"><details><summary>Texto leído</summary><pre class="raw">${esc(r.text)}</pre></details></div>
      <div><span class="mu">Campos detectados</span>
        <label class="lb">Equipo<select class="in" id="o-asset"><option value="">(sin detectar)</option>${assets.map(a => `<option value="${a.id}" ${f.asset === a.id ? 'selected' : ''}>${a.id} · ${esc(a.name)}</option>`).join('')}</select></label>
        <label class="lb">Síntoma<textarea class="in" id="o-symptom" rows="2">${esc(f.symptom)}</textarea></label>
        <label class="lb">Causa raíz<textarea class="in" id="o-cause" rows="2">${esc(f.cause)}</textarea></label>
        <label class="lb">Solución<textarea class="in" id="o-solution" rows="2">${esc(f.solution)}</textarea></label>
        <label class="lb">Horas<input class="in" id="o-hours" value="${esc(f.hours)}" inputmode="decimal"></label>
        <label class="lb">Repuestos del vale<input class="in" id="o-parts" value="${esc(f.parts.map(p => `${p.name} x${p.qty}`).join(', '))}"></label></div></div>
      <div class="grid2">${btn('Descartar', 'close-modal', { cls: 'sec' })}${btn('Confirmar y Guardar', 'ocr-confirm', { icon: 'check' })}</div>`);
    $('#modal .sheet').classList.add('wide');
  } catch (e) { console.error(e); openModal(`<h2>No se pudo leer el documento</h2><p class="mu">${esc(e.message || 'Error desconocido')}. Toma la foto con buena luz y de frente, o ingresa los datos a mano.</p>${btn('Cerrar', 'close-modal')}`); }
}
acts['ocr-confirm'] = async () => {
  const g = id => $('#' + id).value.trim();
  if ($('#f-asset') && g('o-asset')) $('#f-asset').value = g('o-asset');
  $('#f-symptom').value = g('o-symptom'); $('#f-cause').value = g('o-cause'); $('#f-solution').value = g('o-solution'); if (g('o-hours')) $('#f-hours').value = g('o-hours');
  if (g('o-parts')) $('#f-notes').value = ($('#f-notes').value ? $('#f-notes').value + '\n' : '') + 'Repuestos indicados en el vale (Bodega los imputa): ' + g('o-parts');
  const blob = OCRR.blob; closeModal();
  await addAtt(blob, 'foto', 'vale_ot_ocr.' + (/png/.test(blob.type) ? 'png' : 'jpg'));
  await audit('OCR_CONFIRMADO', 'ot', D.editId || 'nueva', `Vale procesado por OCR (confianza ${Math.round(OCRR.conf)} %)`);
  acts['ot-save']();
};
acts['cp-use'] = async el => {
  const d = await db.get('kb', el.dataset.id); if (!d || !$('#f-cause')) return;
  if (!$('#f-symptom').value.trim()) $('#f-symptom').value = d.symptom; $('#f-cause').value = d.cause; $('#f-solution').value = d.solution + '.\nProcedimiento: ' + d.steps.join('; ') + '.';
  await audit('COPILOTO_APLICADO', 'ot', D.editId || 'nueva', d.id); toast('<b>Causa y solución copiadas</b><br>Revisa los campos antes de guardar.'); $('#f-cause').scrollIntoView({ behavior: 'smooth', block: 'center' });
};

acts['ot-save'] = async () => {
  const g = id => ($('#' + id)?.value || '').trim();
  if (!g('f-symptom')) { toast('Describe el síntoma antes de guardar.'); $('#f-symptom')?.focus(); return; }
  const pend = (await db.all('wo')).filter(r => !r.synced).length, now = Date.now(), role = S.user.role;
  if (!D.editId && pend >= 50) { toast('<b>La cola local está llena (50 OTs).</b><br>Sincroniza para seguir creando órdenes.'); await audit('COLA_LLENA', 'ot', '', 'Intento de crear OT con 50 pendientes', false); return; }
  const base = D.editId ? await getWO(D.editId) : { id: uid('OT'), status: 'Abierta', createdBy: S.user.id, createdAt: now, startedAt: null, closedAt: null, version: 0, baseVersion: 0, laborH: 0, downtimeH: 0 };
  const assignee = role === 'supervisor' ? ($('#f-assign')?.value || null) : (base.assignedTo || (role === 'tecnico' ? S.user.id : null));
  const o = { ...base, assetId: g('f-asset'), type: g('f-type'), priority: g('f-prio'), specialty: g('f-spec'), title: g('f-symptom').slice(0, 70), symptom: g('f-symptom'), cause: g('f-cause'), solution: g('f-solution'), notes: g('f-notes'), laborH: +g('f-hours') || 0, assignedTo: assignee, updatedAt: now, synced: 0 };
  await saveWO(o);
  for (const a of D.att) { const e = await encBytes(a.bytes); await db.put('att', { id: a.id, woId: o.id, kind: a.kind, name: a.name, size: a.size, mime: a.mime, sha256: a.sha256, enc: e, ts: a.ts, synced: 0, verified: false }); await audit('ADJUNTO_GUARDADO', 'adjunto', a.id, `${a.kind} ${kb(a.size)} en ${o.id}`); }
  await audit(D.editId ? 'OT_EDITADA' : 'OT_CREADA', 'ot', o.id, `${o.assetId} · ${o.type} · ${o.priority}${D.att.length ? ' · ' + D.att.length + ' adjunto(s)' : ''}`);
  if (assignee && assignee !== S.user.id && assignee !== base.assignedTo) await notify({ toUser: assignee, type: 'ot_asignada', title: 'Nueva OT asignada', body: `${o.id}: ${o.title}. Prioridad ${o.priority.toLowerCase()}.`, link: 'ot/' + o.id, priority: o.priority === 'Alta' ? 'high' : 'normal' });
  S.lastAsset = o.assetId; D.att = [];
  toast(`<b>${o.id} guardada en el dispositivo</b><br>Estado: pendiente de sincronización.`);
  hooks.go('ot/' + o.id); hooks.autosync?.();
};

// ---------------- Sincronización ----------------
export async function syncView() {
  const c = await pendingCounts(), ls = await meta.get('lastSync'), conflicts = (await db.all('conflicts')).sort((a, b) => b.ts - a.ts).slice(0, 8), wos = await allWO();
  const cand = wos.filter(w => w.status !== 'Cerrada' && w.synced);
  const rows = [['Órdenes de trabajo', c.wo], ['Reportes de producción', c.report], ['Movimientos de bodega', c.move], ['Adjuntos (fotos y audios)', c.att], ['Bitácora de auditoría', c.audit]];
  return {
    html: `<div class="page narrow">${head('Sincronización', 'Los datos se guardan en el teléfono y se envían solos cuando hay red Wi-Fi o 4G.')}
      ${card(`<div class="split"><div><b class="big-n">${c.total}</b><p class="mu">registro${c.total === 1 ? '' : 's'} pendiente${c.total === 1 ? '' : 's'} de sincronización</p></div><div>${isOnline() ? tag('En línea', 'ok') : tag('Sin red', 'wn')}</div></div>
        <div class="pg"><b id="sy-bar" style="width:${S.syncing ? 5 : c.total ? 0 : 100}%"></b></div><p class="mu" id="sy-msg">${S.syncing ? 'Sincronizando…' : ls ? `Última sincronización: ${fdt(ls.ts)} · ${ls.n} registros en ${num(ls.ms / 1000, 1)} s${ls.conflicts ? ' · ' + ls.conflicts + ' conflicto(s)' : ''}` : 'Aún no se ha sincronizado en este dispositivo.'}</p>
        ${btn('Sincronizar ahora', 'sync-now', { icon: 'sync', attrs: S.syncing ? 'disabled' : '' })}`)}
      ${card(`<h2>Cola local</h2>${rows.map(([l, n]) => `<div class="kv"><span>${l}</span><b>${n}</b></div>`).join('')}`)}
      ${card(`<button class="row" role="switch" aria-checked="${S.simOffline}" data-act="toggle-offline"><span>Simular zona sin cobertura<small>Prueba el modo Offline-First: todo sigue funcionando y queda pendiente de sincronización</small></span><i class="sw"></i></button>`)}
      ${can('ot.edit') || can('ot.assign') ? card(`<h2>Demo: edición simultánea</h2><p class="mu">Simula que otra persona edita la misma OT desde otro dispositivo. Al sincronizar, el sistema conserva la última modificación válida y muestra las marcas de tiempo.</p>
        <label class="lb">OT a editar<select class="in" id="cf-ot">${cand.map(w => `<option value="${w.id}">${w.id} · ${esc((w.title || '').slice(0, 40))}</option>`).join('') || '<option value="">No hay OTs abiertas sincronizadas</option>'}</select></label>
        <div class="grid2">${btn('Gana este teléfono', 'demo-conflict', { cls: 'sec', attrs: 'data-win="dispositivo"' })}${btn('Gana el servidor', 'demo-conflict', { cls: 'sec', attrs: 'data-win="servidor"' })}</div>`) : ''}
      <h2>Conflictos resueltos</h2>${conflicts.length ? conflicts.map(k => `<div class="card"><div class="split"><b>${k.woId}</b>${tag('Ganó: ' + k.winner, k.winner === 'dispositivo' ? 'inf' : 'wn')}</div><div class="kv"><span>Modificación en el teléfono</span><b class="mono">${fts(k.clientTs)}</b></div><div class="kv"><span>Modificación en el servidor</span><b class="mono">${fts(k.serverTs)}</b></div><p class="fine mu">Regla: se conserva la modificación con la marca de tiempo más reciente.</p></div>`).join('') : empty('Sin conflictos. Usa la demo de arriba para provocar uno.')}</div>`,
  };
}
acts['sync-now'] = async () => {
  const r = await runSync(p => { const b = $('#sy-bar'), m = $('#sy-msg'); if (b) b.style.width = Math.max(5, p.total ? p.done / p.total * 100 : 5) + '%'; if (m) m.textContent = p.msg + (p.total ? ` (${p.done} de ${p.total})` : ''); });
  if (r.ok) toast(`<b>Sincronización completa</b><br>${r.n} registros en ${num(r.ms / 1000, 1)} s${r.conflicts ? ' · ' + r.conflicts + ' conflicto(s) resuelto(s)' : ''}.`);
  else if (r.aborted) toast('<b>Conexión interrumpida</b><br>La sincronización se pausó. Se reintentarán solo los registros pendientes.');
  else if (r.reason === 'offline') toast('<b>Sin red</b><br>Tus datos siguen guardados en el teléfono y se enviarán al recuperar la señal.');
  else if (r.reason === 'busy') toast('Ya hay una sincronización en curso.'); else toast('No se pudo sincronizar: ' + esc(r.err || r.reason || ''));
  hooks.render(); hooks.bell();
};
acts['toggle-offline'] = () => { S.simOffline = !S.simOffline; hooks.net(); };
acts['demo-conflict'] = async el => {
  const id = $('#cf-ot')?.value; if (!id) { toast('No hay una OT sincronizada para editar.'); return; }
  const w = await getWO(id), T = Date.now(), win = el.dataset.win;
  await srv.remoteEdit(id, win === 'dispositivo' ? T - 180000 : T);
  await saveWO({ ...w, notes: (w.notes ? w.notes + ' ' : '') + '[Editada sin red en este teléfono]', updatedAt: win === 'dispositivo' ? T : T - 60000, synced: 0 });
  await audit('OT_EDITADA', 'ot', id, 'Edición local (demo de conflicto)');
  toast(`<b>Conflicto preparado en ${id}</b><br>Ahora pulsa “Sincronizar ahora”.`); hooks.render(); hooks.bell();
};
