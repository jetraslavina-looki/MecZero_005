-- MecZero · Esquema PostgreSQL del servidor simulado (informe N° 2, Ingeniería de Requisitos 006D)
-- Este mismo esquema se ejecuta en la app dentro del navegador (PGlite = PostgreSQL compilado a WebAssembly).
-- En producción se carga tal cual en PostgreSQL 15+ detrás de NGINX y una API REST en Kubernetes.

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
create index on work_orders(asset_id)
create index on work_orders(status)
create index on stock_moves(wo_id)
create index on audit_log(ts);
