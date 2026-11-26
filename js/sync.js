// Motor de sincronización Offline-First: cola local -> "servidor" PostgreSQL, con resolución de conflictos por marca de tiempo.
import { db, meta, S, isOnline, saveWO, getWO, audit, notify, deviceId, sleep, decBytes, uid } from './core.js';
import { srv } from './server.js';

export async function applyPull(d) {
  if (d.users) await db.putMany('users', d.users);
  if (d.kb) await db.putMany('kb', d.kb);
  await db.putMany('assets', d.assets);
  const pend = {}; (await db.all('moves')).filter(m => !m.synced).forEach(m => pend[m.partId] = (pend[m.partId] || 0) + m.delta);
  await db.putMany('parts', d.parts.map(p => ({ ...p, stock: p.stock + (pend[p.id] || 0) })));
  await db.putMany('moves', d.moves);
  const local = new Map((await db.all('wo')).map(r => [r.id, r]));
  for (const w of d.wos) { const l = local.get(w.id); if (l && !l.synced) continue; await saveWO(w); }
  const lr = new Map((await db.all('reports')).map(r => [r.id, r]));
  for (const r of d.reports) { const l = lr.get(r.id); if (l && !l.synced) continue; await db.put('reports', r); }
}

export async function bootstrap() {
  if ((await db.all('users')).length) return false;
  await applyPull(await srv.pull({ users: true, kb: true }));
  await meta.set('lastPull', Date.now()); return true;
}

export const pendingCounts = async () => {
  const c = { wo: 0, move: 0, report: 0, att: 0, audit: 0 };
  c.wo = (await db.all('wo')).filter(r => !r.synced).length; c.move = (await db.all('moves')).filter(r => !r.synced).length;
  c.report = (await db.all('reports')).filter(r => !r.synced).length; c.att = (await db.all('att')).filter(r => !r.synced).length;
  c.audit = (await db.all('audit')).filter(r => !r.synced).length;
  c.total = c.wo + c.move + c.report + c.att; c.all = c.total + c.audit; return c;
};

export async function runSync(onProgress = () => {}) {
  if (S.syncing) return { ok: false, reason: 'busy' };
  if (!isOnline()) return { ok: false, reason: 'offline' };
  try { await Promise.race([srv.ready, sleep(8000).then(() => { throw new Error('timeout'); })]); } catch { return { ok: false, reason: 'servidor' }; }
  S.syncing = true; const t0 = performance.now();
  const stats = { wo: 0, move: 0, report: 0, att: 0, audit: 0, conflicts: [], errors: [], aborted: false };
  try {
    await audit('SYNC_INICIO', 'sync', '', 'Sincronización iniciada');
    const ctx = { userId: S.user?.id, deviceId: await deviceId() };
    const q = [
      ...(await db.all('wo')).filter(r => !r.synced).map(r => ['wo', r]),
      ...(await db.all('reports')).filter(r => !r.synced).map(r => ['report', r]),
      ...(await db.all('moves')).filter(r => !r.synced).map(r => ['move', r]),
      ...(await db.all('att')).filter(r => !r.synced && !r.error).map(r => ['att', r]),
      ...(await db.all('audit')).filter(r => !r.synced).sort((a, b) => a.n - b.n).map(r => ['audit', r]),
    ];
    onProgress({ done: 0, total: q.length, msg: 'Conectando con el servidor…' });
    await sleep(250); srv.fast = true;
    let done = 0;
    for (const [type, rec] of q) {
      if (!isOnline()) { stats.aborted = true; break; }
      onProgress({ done, total: q.length, msg: ({ wo: 'Enviando órdenes de trabajo', report: 'Enviando reportes', move: 'Enviando movimientos de bodega', att: 'Subiendo adjuntos y verificando checksum', audit: 'Enviando bitácora de auditoría' })[type] + '…' });
      if (type === 'wo') {
        const w = await getWO(rec.id); const r = await srv.push('wo', w, ctx);
        if (r.status === 'conflict') {
          const c = { id: r.conflictId, woId: w.id, winner: r.winner, clientTs: r.clientTs, serverTs: r.serverTs, ts: Date.now(), userId: S.user?.id };
          await db.put('conflicts', c); stats.conflicts.push(c);
          if (r.winner === 'servidor') await saveWO({ ...r.row, synced: 1 });
          else await saveWO({ ...w, version: r.version, baseVersion: r.version, synced: 1 });
        } else await saveWO({ ...w, version: r.version, baseVersion: r.version, synced: 1 });
      } else if (type === 'att') {
        const bytes = await decBytes(rec.enc); const r = await srv.push('att', { ...rec, bytes }, ctx);
        if (r.status === 'checksum') { await db.put('att', { ...rec, error: 'checksum' }); stats.errors.push(rec.id); }
        else await db.put('att', { ...rec, synced: 1, verified: true });
      } else if (type === 'move') { await srv.push('move', rec, ctx); await db.put('moves', { ...rec, synced: 1 }); }
      else if (type === 'report') { await srv.push('report', rec, ctx); await db.put('reports', { ...rec, synced: 1 }); }
      else { await srv.push('audit', rec, ctx); await db.put('audit', { ...rec, synced: 1 }); }
      stats[type]++; done++;
    }
    srv.fast = false;
    if (!stats.aborted) { onProgress({ done, total: q.length, msg: 'Descargando cambios del servidor…' }); await applyPull(await srv.pull()); }
    const ms = Math.round(performance.now() - t0), n = stats.wo + stats.move + stats.report + stats.att + stats.audit;
    const sum = { ts: Date.now(), ms, n, ...stats, conflicts: stats.conflicts.length };
    await meta.set('lastSync', sum);
    if (!stats.aborted) await srv.logSync({ deviceId: ctx.deviceId, userId: ctx.userId, records: n, conflicts: stats.conflicts.length, ms });
    onProgress({ done: q.length, total: q.length, msg: stats.aborted ? 'Conexión interrumpida' : 'Listo' });
    if (!stats.aborted) {
      await audit('SYNC_OK', 'sync', '', `${n} registros en ${(ms / 1000).toFixed(1)} s, ${stats.conflicts.length} conflictos`);
      if (n > 1) await notify({ toUser: S.user?.id, type: 'sync_ok', title: 'Sincronización completa', body: `${n} registros enviados en ${(ms / 1000).toFixed(1)} s. Integridad de adjuntos verificada.`, link: 'sync' });
      for (const c of stats.conflicts) {
        const body = `${c.woId}: ganó la modificación del ${c.winner} (la más reciente).`;
        await notify({ toUser: S.user?.id, type: 'conflicto', title: 'Conflicto de edición resuelto', body, link: 'sync', priority: 'high' });
        await notify({ toRole: 'supervisor', type: 'conflicto', title: 'Conflicto de edición resuelto', body, link: 'sync' });
      }
      checkKpis();
    }
    return { ok: !stats.aborted, aborted: stats.aborted, ...sum };
  } catch (e) { console.error(e); return { ok: false, reason: 'error', err: e.message }; }
  finally { srv.fast = false; S.syncing = false; }
}

// Alerta a Jefatura cuando la disponibilidad de una línea cae bajo la meta
export const AVAIL_TARGET = 95;
export async function checkKpis() {
  try {
    const last = await meta.get('kpiAlertTs', 0); if (Date.now() - last < 6 * 36e5) return;
    const k = await srv.kpi({ from: Date.now() - 90 * 864e5, to: Date.now() }); const lines = {};
    k.rows.forEach(r => { const l = lines[r.line] ??= { dt: 0, n: 0 }; l.dt += r.downtime; l.n++; });
    const bad = Object.entries(lines).map(([l, v]) => [l, 100 * (1 - v.dt / (90 * srv.opHours * v.n))]).filter(([, a]) => a < AVAIL_TARGET);
    if (!bad.length) return; await meta.set('kpiAlertTs', Date.now());
    const [l, a] = bad.sort((x, y) => x[1] - y[1])[0];
    await notify({ toRole: 'jefatura', type: 'kpi_bajo', title: `Disponibilidad baja en ${l}`, body: `${a.toFixed(1).replace('.', ',')} % en 90 días, bajo la meta de ${AVAIL_TARGET} %.`, link: 'inicio', priority: 'high', line: l });
  } catch (e) { console.warn('kpi alert', e); }
}
