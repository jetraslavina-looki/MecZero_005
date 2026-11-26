// "Servidor" de MecZero: PostgreSQL real (PGlite, compilado a WebAssembly) que corre dentro del navegador.
// Simula la capa NGINX + API REST + PostgreSQL del informe: el dispositivo nunca toca estas tablas directamente,
// solo conversa con ellas mediante las funciones de `srv` (con latencia de red simulada).
import { PGlite } from '../vendor/pglite/index.js';
import { buildSeed, DEMO_PASSWORD } from './seed.js';
import { hashPw, randHex, sleep, sha256 } from './core.js';

export const srv = { ready: null, db: null, error: null, latency: [140, 300], rate: 15000, opHours: 20 };
const lat = () => srv.fast ? sleep(25 + Math.random() * 45) : sleep(srv.latency[0] + Math.random() * (srv.latency[1] - srv.latency[0]));
const iso = ms => ms == null ? null : new Date(ms).toISOString();
const ms = v => v ? new Date(v).getTime() : null;

const SCHEMA = `
create table users(id text primary key, name text not null, email text unique not null, role text not null, specialty text, salt text not null, pass_hash text not null, active boolean not null default true);
create table assets(id text primary key, name text not null, brand text, model text, type text not null, line text not null, location text, criticality text not null, status text not null);
create table work_orders(id text primary key, asset_id text not null references assets(id), title text, symptom text, root_cause text, solution text, notes text not null default '', type text not null, priority text not null, status text not null, created_by text, assigned_to text, created_at timestamptz not null, started_at timestamptz, closed_at timestamptz, updated_at timestamptz not null, updated_by text, device_id text not null default 'servidor', labor_h numeric not null default 0, downtime_h numeric not null default 0, report_id text, specialty text, version int not null default 1);
create table parts(id text primary key, name text not null, sku text, unit_cost numeric not null, stock int not null, min_stock int not null, location text);
create table stock_moves(id text primary key, part_id text not null references parts(id), delta int not null, wo_id text, unit_cost numeric, user_id text, at timestamptz not null, reason text);
create table attachments(id text primary key, wo_id text, kind text, name text, size int, sha256 text, verified boolean not null default false, created_at timestamptz not null default now());
create table reports(id text primary key, asset_id text not null, symptom text, notes text, by_user text, at timestamptz not null, status text not null, wo_id text, updated_at timestamptz not null);
create table audit_log(id text primary key, n int, ts timestamptz not null, user_id text, user_name text, role text, action text not null, entity text, entity_id text, detail text, ok boolean not null, device_id text, prev_hash text, hash text, received_at timestamptz not null default now());
create table sync_conflicts(id text primary key, wo_id text, winner text, client_ts timestamptz, server_ts timestamptz, detail text, user_id text, resolved_at timestamptz not null default now());
create table sync_log(id serial primary key, at timestamptz not null default now(), device_id text, user_id text, records int, conflicts int, ms int);
create table kb_docs(id text primary key, kind text not null, type text, data jsonb not null);
create index on work_orders(asset_id); create index on work_orders(status); create index on stock_moves(wo_id); create index on audit_log(ts);
`;

async function seedServer() {
  const s = buildSeed(), db = srv.db;
  await db.exec(SCHEMA);
  const users = [];
  for (const u of s.users) { const salt = randHex(16); users.push([u.id, u.name, u.email, u.role, u.specialty, salt, await hashPw(DEMO_PASSWORD, salt)]); }
  await db.transaction(async tx => {
    for (const u of users) await tx.query('insert into users(id,name,email,role,specialty,salt,pass_hash) values($1,$2,$3,$4,$5,$6,$7)', u);
    for (const a of s.assets) await tx.query('insert into assets values($1,$2,$3,$4,$5,$6,$7,$8,$9)', [a.id, a.name, a.brand, a.model, a.type, a.line, a.location, a.criticality, a.status]);
    for (const p of s.parts) await tx.query('insert into parts values($1,$2,$3,$4,$5,$6,$7)', [p.id, p.name, p.sku, p.unit_cost, p.stock, p.min_stock, p.location]);
    for (const w of s.wos) await tx.query('insert into work_orders(id,asset_id,title,symptom,root_cause,solution,type,priority,status,created_by,assigned_to,created_at,started_at,closed_at,updated_at,updated_by,labor_h,downtime_h,specialty) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)', [w.id, w.asset_id, w.title, w.symptom, w.root_cause, w.solution, w.type, w.priority, w.status, w.created_by, w.assigned_to, iso(w.created_at), iso(w.started_at), iso(w.closed_at), iso(w.updated_at), w.updated_by, w.labor_h, w.downtime_h, w.specialty]);
    for (const m of s.moves) await tx.query('insert into stock_moves values($1,$2,$3,$4,$5,$6,$7,$8)', [m.id, m.part_id, m.delta, m.wo_id, m.unit_cost, m.user_id, iso(m.at), m.reason]);
    for (const r of s.reports) await tx.query('insert into reports values($1,$2,$3,$4,$5,$6,$7,$8,$9)', [r.id, r.asset_id, r.symptom, r.notes, r.by, iso(r.at), r.status, r.wo_id, iso(r.updated_at)]);
    for (const k of s.kb) await tx.query('insert into kb_docs values($1,$2,$3,$4::jsonb)', [k.id, k.kind, k.type, JSON.stringify(k)]);
  });
}

export function initServer(onStatus) {
  srv.ready = (async () => {
    try {
      onStatus?.('Iniciando PostgreSQL en el navegador…');
      srv.db = await PGlite.create('idb://meczero-pg');
      const r = await srv.db.query("select to_regclass('public.users') as t");
      if (!r.rows[0].t) { onStatus?.('Creando esquema y cargando datos de ejemplo…'); await seedServer(); }
      return true;
    } catch (e) { srv.error = e; console.error('PGlite', e); throw e; }
  })();
  return srv.ready;
}

const woRow = r => ({ id: r.id, assetId: r.asset_id, title: r.title, symptom: r.symptom, cause: r.root_cause, solution: r.solution, notes: r.notes || '', type: r.type, priority: r.priority, status: r.status, createdBy: r.created_by, assignedTo: r.assigned_to, createdAt: ms(r.created_at), startedAt: ms(r.started_at), closedAt: ms(r.closed_at), updatedAt: ms(r.updated_at), version: r.version, baseVersion: r.version, laborH: Number(r.labor_h), downtimeH: Number(r.downtime_h), reportId: r.report_id, specialty: r.specialty || '', synced: 1 });

// ---- archivos adjuntos del "servidor" (almacenamiento de objetos simulado) ----
const fdb = () => new Promise((res, rej) => { const r = indexedDB.open('meczero-srvfiles', 1); r.onupgradeneeded = () => r.result.createObjectStore('f', { keyPath: 'id' }); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const putFile = async rec => { const d = await fdb(); return new Promise((res, rej) => { const t = d.transaction('f', 'readwrite'); t.objectStore('f').put(rec); t.oncomplete = res; t.onerror = () => rej(t.error); }); };

Object.assign(srv, {
  async pull({ users = false, kb = false } = {}) {
    await srv.ready; await lat();
    const q = async (s, a) => (await srv.db.query(s, a)).rows;
    const out = {
      assets: await q('select * from assets order by id'),
      parts: await q('select id,name,sku,unit_cost::float8 as unit_cost,stock,min_stock,location from parts order by id'),
      wos: (await q('select * from work_orders')).map(woRow),
      moves: (await q('select id,part_id,delta,wo_id,unit_cost::float8 as unit_cost,user_id,at,reason from stock_moves')).map(m => ({ id: m.id, partId: m.part_id, delta: m.delta, woId: m.wo_id, unitCost: m.unit_cost, userId: m.user_id, ts: ms(m.at), reason: m.reason, synced: 1 })),
      reports: (await q('select * from reports')).map(r => ({ id: r.id, assetId: r.asset_id, symptom: r.symptom, notes: r.notes, by: r.by_user, ts: ms(r.at), status: r.status, woId: r.wo_id, updatedAt: ms(r.updated_at), synced: 1 })),
    };
    if (users) out.users = (await q('select * from users')).map(u => ({ id: u.id, name: u.name, email: u.email, role: u.role, specialty: u.specialty, salt: u.salt, hash: u.pass_hash, active: u.active }));
    if (kb) out.kb = (await q('select data from kb_docs')).map(r => r.data);
    return out;
  },

  // Recibe un registro del dispositivo. Devuelve el resultado para que el cliente marque el registro.
  async push(type, p, ctx = {}) {
    await srv.ready; await lat();
    const q = (s, a) => srv.db.query(s, a);
    if (type === 'wo') {
      const ex = (await q('select version, updated_at from work_orders where id=$1', [p.id])).rows[0];
      const fields = [p.id, p.assetId, p.title, p.symptom, p.cause, p.solution, p.notes || '', p.type, p.priority, p.status, p.createdBy, p.assignedTo, iso(p.createdAt), iso(p.startedAt), iso(p.closedAt), iso(p.updatedAt), ctx.userId, ctx.deviceId, p.laborH, p.downtimeH, p.reportId, p.specialty || ''];
      const upd = `update work_orders set asset_id=$2,title=$3,symptom=$4,root_cause=$5,solution=$6,notes=$7,type=$8,priority=$9,status=$10,created_by=$11,assigned_to=$12,created_at=$13,started_at=$14,closed_at=$15,updated_at=$16,updated_by=$17,device_id=$18,labor_h=$19,downtime_h=$20,report_id=$21,specialty=$22,version=version+1 where id=$1 returning version`;
      if (!ex) {
        await q('insert into work_orders(id,asset_id,title,symptom,root_cause,solution,notes,type,priority,status,created_by,assigned_to,created_at,started_at,closed_at,updated_at,updated_by,device_id,labor_h,downtime_h,report_id,specialty,version) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,1)', fields);
        return { status: 'created', version: 1 };
      }
      if (ex.version > p.baseVersion) {
        const serverTs = ms(ex.updated_at), clientWins = p.updatedAt >= serverTs;
        const cid = 'C-' + randHex(4).toUpperCase();
        await q('insert into sync_conflicts(id,wo_id,winner,client_ts,server_ts,detail,user_id) values($1,$2,$3,$4,$5,$6,$7)', [cid, p.id, clientWins ? 'dispositivo' : 'servidor', iso(p.updatedAt), iso(serverTs), `Edición simultánea de ${p.id}: gana la modificación más reciente`, ctx.userId]);
        if (clientWins) { const r = (await q(upd, fields)).rows[0]; return { status: 'conflict', winner: 'dispositivo', version: r.version, conflictId: cid, clientTs: p.updatedAt, serverTs }; }
        const row = woRow((await q('select * from work_orders where id=$1', [p.id])).rows[0]);
        return { status: 'conflict', winner: 'servidor', row, conflictId: cid, clientTs: p.updatedAt, serverTs };
      }
      const r = (await q(upd, fields)).rows[0]; return { status: 'updated', version: r.version };
    }
    if (type === 'move') {
      const r = await q('insert into stock_moves(id,part_id,delta,wo_id,unit_cost,user_id,at,reason) values($1,$2,$3,$4,$5,$6,$7,$8) on conflict(id) do nothing returning id', [p.id, p.partId, p.delta, p.woId, p.unitCost, p.userId, iso(p.ts), p.reason]);
      if (r.rows.length) await q('update parts set stock=stock+$2 where id=$1', [p.partId, p.delta]);
      return { status: 'ok' };
    }
    if (type === 'report') {
      await q('insert into reports(id,asset_id,symptom,notes,by_user,at,status,wo_id,updated_at) values($1,$2,$3,$4,$5,$6,$7,$8,$9) on conflict(id) do update set status=excluded.status, wo_id=excluded.wo_id, updated_at=excluded.updated_at where reports.updated_at <= excluded.updated_at', [p.id, p.assetId, p.symptom, p.notes, p.by, iso(p.ts), p.status, p.woId, iso(p.updatedAt)]);
      return { status: 'ok' };
    }
    if (type === 'att') {
      const got = await sha256(p.bytes), good = got === p.sha256;
      if (!good) return { status: 'checksum', expected: p.sha256, got };
      await q('insert into attachments(id,wo_id,kind,name,size,sha256,verified,created_at) values($1,$2,$3,$4,$5,$6,true,$7) on conflict(id) do nothing', [p.id, p.woId, p.kind, p.name, p.size, p.sha256, iso(p.ts)]);
      await putFile({ id: p.id, bytes: p.bytes, mime: p.mime });
      return { status: 'ok', verified: true };
    }
    if (type === 'audit') {
      await q('insert into audit_log(id,n,ts,user_id,user_name,role,action,entity,entity_id,detail,ok,device_id,prev_hash,hash) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) on conflict(id) do nothing', [p.id, p.n, iso(p.ts), p.userId, p.userName, p.role, p.action, p.entity, p.entityId, p.detail, p.ok, p.deviceId, p.prev, p.hash]);
      return { status: 'ok' };
    }
    throw new Error('Tipo desconocido: ' + type);
  },
  async logSync(rec) { await srv.ready; await srv.db.query('insert into sync_log(device_id,user_id,records,conflicts,ms) values($1,$2,$3,$4,$5)', [rec.deviceId, rec.userId, rec.records, rec.conflicts, rec.ms]); },

  // Simula que otra persona editó la misma OT desde otro dispositivo
  async remoteEdit(woId, tsMs, who = 'Paula Contreras (otro dispositivo)') {
    await srv.ready;
    const r = await srv.db.query("update work_orders set notes = notes || $2, updated_at=$3, updated_by=$4, device_id='DEV-OTRO', version=version+1 where id=$1 returning version", [woId, ` [Editada en otro dispositivo por ${who}]`, iso(tsMs), who]);
    return r.rows[0]?.version;
  },

  async kpi({ from, to, line = 'all', type = 'all', sev = 'all' } = {}) {
    await srv.ready; to = to || Date.now(); from = from || to - 90 * 864e5;
    const days = Math.max(1, (to - from) / 864e5);
    const res = await srv.db.query(`
      with a as (select id,name,line,type from assets where ($3='all' or line=$3) and ($4='all' or type=$4)),
      w as (select w.* from work_orders w join a on a.id=w.asset_id where w.status='Cerrada' and w.closed_at >= $1::timestamptz and w.closed_at < $2::timestamptz and ($5='all' or w.priority=$5)),
      c as (select wo_id, sum(-delta*unit_cost) as pc from stock_moves where delta<0 and wo_id is not null group by wo_id)
      select a.id, a.name, a.line, a.type,
        (count(w.id) filter (where w.type='Correctiva'))::int as fallas,
        coalesce(sum(w.downtime_h),0)::float8 as downtime,
        coalesce(avg(extract(epoch from (w.closed_at-w.started_at))/3600) filter (where w.type='Correctiva'),0)::float8 as mttr,
        coalesce(sum(w.labor_h),0)::float8 as labor,
        coalesce(sum(c.pc),0)::float8 as parts_cost
      from a left join w on w.asset_id=a.id left join c on c.wo_id=w.id group by a.id,a.name,a.line,a.type order by a.id`, [iso(from), iso(to), line, type, sev]);
    const rows = res.rows.map(r => ({ ...r, cost: r.parts_cost + r.labor * srv.rate, uptime: Math.max(0, days * srv.opHours - r.downtime) }));
    const tr = await srv.db.query(`select date_trunc('week', w.closed_at) as wk, count(*)::int as n from work_orders w join assets a on a.id=w.asset_id
      where w.type='Correctiva' and w.status='Cerrada' and w.closed_at >= $4::timestamptz and w.closed_at < $5::timestamptz and ($1='all' or a.line=$1) and ($2='all' or a.type=$2) and ($3='all' or w.priority=$3) group by 1 order by 1`, [line, type, sev, iso(from), iso(to)]);
    return { rows, days, from, to, trend: tr.rows.map(r => ({ wk: ms(r.wk), n: r.n })) };
  },

  async stockAlerts() { await srv.ready; return (await srv.db.query('select id,name,stock,min_stock from parts where stock<=min_stock order by id')).rows; },
  async auditList(limit = 300) { await srv.ready; await lat(); return (await srv.db.query('select * from audit_log order by n desc nulls last, ts desc limit $1', [limit])).rows.map(r => ({ ...r, ts: ms(r.ts) })); },
  async auditVerify() {
    await srv.ready;
    const rows = (await srv.db.query('select * from audit_log order by n asc')).rows;
    let prev = 'GENESIS', bad = null;
    for (const r of rows) {
      const h = await sha256(prev + JSON.stringify([r.id, ms(r.ts), r.user_id, r.action, r.entity, r.entity_id, r.detail, r.ok]));
      if (r.prev_hash !== prev || r.hash !== h) { bad = r.id; break; } prev = r.hash;
    }
    return { total: rows.length, ok: !bad, bad };
  },
  async conflicts() { await srv.ready; return (await srv.db.query('select * from sync_conflicts order by resolved_at desc limit 50')).rows.map(r => ({ ...r, client_ts: ms(r.client_ts), server_ts: ms(r.server_ts), resolved_at: ms(r.resolved_at) })); },
  async tables() {
    await srv.ready;
    const t = (await srv.db.query("select table_name from information_schema.tables where table_schema='public' order by 1")).rows;
    const out = []; for (const { table_name } of t) out.push({ name: table_name, rows: (await srv.db.query(`select count(*)::int as n from ${table_name}`)).rows[0].n });
    return out;
  },
  async sqlRun(text) {
    await srv.ready;
    const t = String(text || '').trim().replace(/;+\s*$/, '');
    if (!t) throw new Error('Escribe una consulta.');
    if (!/^(select|with|explain|show)\b/i.test(t) || t.includes(';')) throw new Error('Esta consola es de solo lectura: se permite una consulta SELECT a la vez.');
    const t0 = performance.now();
    const res = await srv.db.transaction(async tx => { await tx.query('set transaction read only'); return tx.query(t); });
    return { fields: res.fields.map(f => f.name), rows: res.rows.slice(0, 200), total: res.rows.length, ms: Math.round(performance.now() - t0) };
  },
  async reset() { await srv.ready; await srv.db.exec('drop schema public cascade; create schema public;'); await seedServer(); const d = await fdb(); await new Promise(r => { const t = d.transaction('f', 'readwrite'); t.objectStore('f').clear(); t.oncomplete = r; }); },
});
