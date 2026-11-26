// Datos de ejemplo de MecZero (ficticios). Generados con una semilla fija para que la demo sea repetible.
export const DEMO_PASSWORD = 'Meczero2026!';

export const USERS = [
  { id: 'U-01', name: 'Marcos Fuentes', email: 'tecnico@andina.demo', role: 'tecnico', specialty: 'Mecánica' },
  { id: 'U-02', name: 'Sofía Díaz', email: 'electrica@andina.demo', role: 'tecnico', specialty: 'Eléctrica' },
  { id: 'U-03', name: 'Paula Contreras', email: 'supervisor@andina.demo', role: 'supervisor', specialty: '' },
  { id: 'U-04', name: 'Ricardo Vera', email: 'bodega@andina.demo', role: 'bodega', specialty: '' },
  { id: 'U-05', name: 'Andrea Molina', email: 'jefatura@andina.demo', role: 'jefatura', specialty: '' },
  { id: 'U-06', name: 'Felipe Araya', email: 'produccion@andina.demo', role: 'produccion', specialty: '' },
];

export const ASSETS = [
  { id: 'EXT-014', name: 'Extrusora Línea 2 A', brand: 'Polymax', model: 'X90', type: 'extrusora', line: 'Línea 2', location: 'Nave A, sector 2', criticality: 'Alta', status: 'Operativo' },
  { id: 'EXT-021', name: 'Extrusora Línea 2 B', brand: 'Polymax', model: 'X90', type: 'extrusora', line: 'Línea 2', location: 'Nave A, sector 2', criticality: 'Alta', status: 'Operativo' },
  { id: 'EXT-030', name: 'Extrusora Línea 3', brand: 'Polymax', model: 'X90', type: 'extrusora', line: 'Línea 3', location: 'Nave B, sector 1', criticality: 'Media', status: 'Operativo' },
  { id: 'INY-007', name: 'Inyectora Línea 1 A', brand: 'Injectra', model: 'E220', type: 'inyectora', line: 'Línea 1', location: 'Nave A, sector 1', criticality: 'Media', status: 'Operativo' },
  { id: 'INY-012', name: 'Inyectora Línea 1 B', brand: 'Injectra', model: 'E220', type: 'inyectora', line: 'Línea 1', location: 'Nave A, sector 1', criticality: 'Alta', status: 'En mantención' },
  { id: 'INY-015', name: 'Inyectora Línea 3', brand: 'Injectra', model: 'E220', type: 'inyectora', line: 'Línea 3', location: 'Nave B, sector 1', criticality: 'Media', status: 'Operativo' },
  { id: 'CMP-003', name: 'Compresor de tornillo principal', brand: 'AirForce', model: 'GA55', type: 'compresor', line: 'Servicios', location: 'Sala de máquinas', criticality: 'Alta', status: 'Operativo' },
  { id: 'CMP-004', name: 'Compresor de tornillo respaldo', brand: 'AirForce', model: 'GA55', type: 'compresor', line: 'Servicios', location: 'Sala de máquinas', criticality: 'Media', status: 'Operativo' },
  { id: 'CAL-001', name: 'Caldera principal', brand: 'ThermoCore', model: '800', type: 'caldera', line: 'Servicios', location: 'Sala de calderas', criticality: 'Crítica', status: 'Operativo' },
];

export const MANUALS = {
  extrusora: { id: 'MAN-EXT', name: 'Manual de operación y servicio Polymax X90', file: 'Manual_Polymax_X90.pdf', intro: 'La extrusora Polymax X90 funde y dosifica polímero mediante un tornillo de plastificación con cinco zonas de calefacción controladas por termocupla.' },
  inyectora: { id: 'MAN-INY', name: 'Manual hidráulico Injectra E220', file: 'Manual_Injectra_E220.pdf', intro: 'La inyectora Injectra E220 cierra el molde y inyecta el material mediante un sistema hidráulico de 250 bar con intercambiador de calor aceite-agua.' },
  compresor: { id: 'MAN-CMP', name: 'Manual de servicio AirForce GA55', file: 'Manual_AirForce_GA55.pdf', intro: 'El compresor de tornillo AirForce GA55 entrega aire comprimido a 8 bar para toda la planta y se acopla al motor mediante un acople flexible.' },
  caldera: { id: 'MAN-CAL', name: 'Manual de caldera ThermoCore 800', file: 'Manual_ThermoCore_800.pdf', intro: 'La caldera ThermoCore 800 produce vapor para los procesos de la planta; opera con quemador, presostato de control y válvula de seguridad.' },
};

export const PARTS = [
  { id: 'P-001', name: 'Resistencia de banda 2 kW', sku: 'RB-2000', unit_cost: 38500, stock: 6, min_stock: 2, location: 'Estante A1' },
  { id: 'P-002', name: 'Rodamiento 6310', sku: 'RD-6310', unit_cost: 21900, stock: 3, min_stock: 3, location: 'Estante A2' },
  { id: 'P-003', name: 'Aceite ISO VG 220 (litro)', sku: 'AC-220', unit_cost: 6900, stock: 40, min_stock: 20, location: 'Bodega de lubricantes' },
  { id: 'P-004', name: 'Malla filtrante 60 mesh', sku: 'MF-060', unit_cost: 14500, stock: 8, min_stock: 4, location: 'Estante A3' },
  { id: 'P-005', name: 'Manguera hidráulica 1/2"', sku: 'MH-012', unit_cost: 27800, stock: 4, min_stock: 3, location: 'Estante B1' },
  { id: 'P-006', name: 'Aceite hidráulico ISO 46 (litro)', sku: 'AC-046', unit_cost: 5200, stock: 60, min_stock: 30, location: 'Bodega de lubricantes' },
  { id: 'P-007', name: 'Filtro de aceite', sku: 'FA-110', unit_cost: 18900, stock: 5, min_stock: 3, location: 'Estante B2' },
  { id: 'P-008', name: 'Presostato 0-250 bar', sku: 'PR-250', unit_cost: 64900, stock: 2, min_stock: 2, location: 'Estante C1' },
  { id: 'P-009', name: 'Válvula termostática', sku: 'VT-070', unit_cost: 45200, stock: 3, min_stock: 2, location: 'Estante C2' },
  { id: 'P-010', name: 'Filtro de aire de admisión', sku: 'FR-220', unit_cost: 22400, stock: 7, min_stock: 4, location: 'Estante B3' },
  { id: 'P-011', name: 'Acople flexible', sku: 'AF-055', unit_cost: 39900, stock: 4, min_stock: 2, location: 'Estante C3' },
  { id: 'P-012', name: 'Kit de sello de eje', sku: 'KS-055', unit_cost: 33700, stock: 3, min_stock: 2, location: 'Estante C4' },
  { id: 'P-013', name: 'Electrodo de ignición', sku: 'EI-800', unit_cost: 18200, stock: 4, min_stock: 2, location: 'Estante D1' },
  { id: 'P-014', name: 'Válvula de seguridad', sku: 'VS-800', unit_cost: 98500, stock: 1, min_stock: 1, location: 'Estante D2' },
];

// Soluciones históricas (base de conocimiento del Copiloto)
export const TEMPLATES = [
  { id: 'T01', type: 'extrusora', symptom: 'Sobrecalentamiento en zona de calefacción', cause: 'Resistencia de banda quemada o termocupla defectuosa', solution: 'Reemplazar la resistencia de banda y verificar la termocupla de la zona', steps: ['Bloquear y etiquetar la energía (LOTO)', 'Medir continuidad de la resistencia', 'Reemplazar la resistencia de banda', 'Verificar la lectura de la termocupla', 'Comprobar temperatura estable durante 15 minutos'], parts: [['P-001', 1]], hours: 4.5, elec: true, sev: 'Alta', success: 0.94 },
  { id: 'T02', type: 'extrusora', symptom: 'Vibración anormal en el reductor', cause: 'Rodamiento del reductor desgastado', solution: 'Reemplazar rodamiento 6310 y relubricar con aceite ISO VG 220', steps: ['Detener y bloquear la línea', 'Drenar el aceite del reductor', 'Reemplazar el rodamiento 6310', 'Rellenar con aceite ISO VG 220', 'Medir vibración en marcha'], parts: [['P-002', 1], ['P-003', 4]], hours: 9, elec: false, sev: 'Alta', success: 0.9 },
  { id: 'T03', type: 'extrusora', symptom: 'Presión inestable en el cabezal', cause: 'Malla filtrante obstruida', solution: 'Cambiar la malla filtrante de 60 mesh y purgar el cabezal', steps: ['Reducir la velocidad del tornillo', 'Retirar la malla obstruida', 'Instalar malla nueva de 60 mesh', 'Purgar el cabezal'], parts: [['P-004', 2]], hours: 2, elec: false, sev: 'Media', success: 0.97 },
  { id: 'T04', type: 'extrusora', symptom: 'Ruido metálico en el tornillo', cause: 'Holgura o desgaste del tornillo', solution: 'Ajustar la holgura y limpiar el tornillo', steps: ['Extraer el tornillo', 'Medir holgura con galgas', 'Limpiar y ajustar', 'Montar y probar en vacío'], parts: [], hours: 3, elec: false, sev: 'Media', success: 0.82 },
  { id: 'T05', type: 'inyectora', symptom: 'Fuga de aceite hidráulico', cause: 'Manguera hidráulica dañada', solution: 'Reemplazar la manguera y reponer aceite hidráulico ISO 46', steps: ['Despresurizar el circuito', 'Reemplazar la manguera dañada', 'Reponer aceite ISO 46', 'Verificar ausencia de fugas a 250 bar'], parts: [['P-005', 1], ['P-006', 10]], hours: 3, elec: false, sev: 'Alta', success: 0.95 },
  { id: 'T06', type: 'inyectora', symptom: 'El molde no cierra completamente', cause: 'Sensor de posición descalibrado', solution: 'Calibrar el sensor de posición y probar el ciclo', steps: ['Poner la máquina en modo manual', 'Calibrar el cero del sensor', 'Probar tres ciclos completos'], parts: [], hours: 1.5, elec: true, sev: 'Media', success: 0.88 },
  { id: 'T07', type: 'inyectora', symptom: 'Sobrecalentamiento del aceite hidráulico', cause: 'Intercambiador de calor obstruido', solution: 'Limpiar el intercambiador y cambiar el filtro de aceite', steps: ['Detener y enfriar el sistema', 'Desmontar y limpiar el intercambiador', 'Cambiar el filtro de aceite', 'Verificar temperatura de trabajo'], parts: [['P-007', 1]], hours: 4, elec: false, sev: 'Media', success: 0.91 },
  { id: 'T08', type: 'inyectora', symptom: 'Detención por alarma de presión', cause: 'Presostato defectuoso', solution: 'Reemplazar el presostato de 0 a 250 bar', steps: ['Despresurizar y bloquear', 'Desconectar el presostato', 'Instalar el nuevo presostato', 'Verificar la lectura contra manómetro patrón'], parts: [['P-008', 1]], hours: 2.5, elec: true, sev: 'Alta', success: 0.96 },
  { id: 'T09', type: 'compresor', symptom: 'Sobrecalentamiento del compresor', cause: 'Válvula termostática fallada', solution: 'Cambiar la válvula termostática y limpiar el radiador', steps: ['Detener y despresurizar', 'Reemplazar la válvula termostática', 'Limpiar el radiador de aceite', 'Comprobar temperatura de descarga'], parts: [['P-009', 1]], hours: 6, elec: false, sev: 'Alta', success: 0.93 },
  { id: 'T10', type: 'compresor', symptom: 'Baja presión de aire en la red', cause: 'Filtro de aire de admisión saturado', solution: 'Cambiar el filtro de aire de admisión', steps: ['Detener el compresor', 'Retirar el filtro saturado', 'Instalar filtro nuevo', 'Verificar presión de red'], parts: [['P-010', 1]], hours: 1.5, elec: false, sev: 'Media', success: 0.98 },
  { id: 'T11', type: 'compresor', symptom: 'Ruido y vibración en el acople', cause: 'Acople flexible desgastado', solution: 'Reemplazar el acople flexible y alinear el conjunto', steps: ['Bloquear energía', 'Retirar la protección del acople', 'Reemplazar el elemento flexible', 'Alinear con reloj comparador'], parts: [['P-011', 1]], hours: 5, elec: false, sev: 'Alta', success: 0.9 },
  { id: 'T12', type: 'compresor', symptom: 'Fuga de aceite por el eje', cause: 'Sello del eje deteriorado', solution: 'Cambiar el kit de sello de eje y reponer aceite', steps: ['Drenar aceite', 'Desmontar el sello', 'Instalar kit nuevo', 'Reponer aceite y verificar fuga'], parts: [['P-012', 1], ['P-003', 3]], hours: 5.5, elec: false, sev: 'Media', success: 0.89 },
  { id: 'T13', type: 'caldera', symptom: 'Alarma de presión en la caldera', cause: 'Presostato descalibrado', solution: 'Calibrar o reemplazar el presostato de control', steps: ['Aislar la caldera', 'Verificar contra manómetro patrón', 'Calibrar o reemplazar el presostato', 'Probar disparo de la alarma'], parts: [['P-008', 1]], hours: 3, elec: true, sev: 'Crítica', success: 0.92 },
  { id: 'T14', type: 'caldera', symptom: 'El quemador no enciende', cause: 'Electrodo de ignición sucio o desgastado', solution: 'Limpiar o cambiar el electrodo de ignición', steps: ['Cortar el suministro de combustible', 'Retirar el electrodo', 'Limpiar o reemplazar', 'Verificar la chispa y el encendido'], parts: [['P-013', 1]], hours: 2.5, elec: true, sev: 'Crítica', success: 0.95 },
  { id: 'T15', type: 'caldera', symptom: 'Fuga en la válvula de seguridad', cause: 'Asiento de la válvula dañado', solution: 'Reemplazar la válvula de seguridad y probar el disparo', steps: ['Despresurizar y enfriar', 'Retirar la válvula', 'Instalar válvula nueva certificada', 'Probar disparo a presión de ajuste'], parts: [['P-014', 1]], hours: 6, elec: false, sev: 'Crítica', success: 0.86 },
];

// Cuántas fallas históricas por activo y qué plantillas usar
const PLAN = {
  'EXT-014': { n: 6, t: ['T01', 'T02', 'T03', 'T01', 'T04', 'T01'] },
  'EXT-021': { n: 3, t: ['T03', 'T01', 'T04'] },
  'EXT-030': { n: 2, t: ['T03', 'T02'] },
  'INY-007': { n: 5, t: ['T05', 'T06', 'T07', 'T05', 'T08'] },
  'INY-012': { n: 7, t: ['T08', 'T05', 'T07', 'T08', 'T06', 'T08', 'T05'] },
  'INY-015': { n: 2, t: ['T06', 'T07'] },
  'CMP-003': { n: 6, t: ['T09', 'T10', 'T11', 'T09', 'T12', 'T10'] },
  'CMP-004': { n: 2, t: ['T10', 'T12'] },
  'CAL-001': { n: 3, t: ['T13', 'T14', 'T13'] },
};

function rng(seed) { let a = seed; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export function buildKB() {
  const manuals = Object.entries(MANUALS).map(([type, m]) => {
    const pages = [{ n: 1, title: 'Introducción y seguridad', body: [m.intro, 'Antes de intervenir el equipo aplique el procedimiento de bloqueo y etiquetado (LOTO), use elementos de protección personal y confirme que no hay energía residual ni presión en los circuitos.'] }];
    TEMPLATES.filter(t => t.type === type).forEach((t, i) => pages.push({
      n: pages.length + 1, title: `Sección ${i + 1}: ${t.symptom}`,
      body: [`Síntoma típico: ${t.symptom}.`, `Causa probable: ${t.cause}.`, 'Procedimiento recomendado:', ...t.steps.map((s, k) => `${k + 1}. ${s}.`), `Tiempo estimado de intervención: ${String(t.hours).replace('.', ',')} h.`],
    }));
    return { id: m.id, kind: 'manual', type, name: m.name, file: m.file, pages };
  });
  return manuals;
}

export function buildSeed(nowMs = Date.now()) {
  const r = rng(20261117);
  const DAY = 864e5, H = 36e5;
  const wos = [], moves = [];
  const parts = Object.fromEntries(PARTS.map(p => [p.id, p]));
  const mans = Object.fromEntries(Object.entries(MANUALS).map(([k, v]) => [k, v]));
  let seq = 1001;
  const tecs = { mec: 'U-01', ele: 'U-02' };
  const addMoves = (woId, tpl, at, user) => tpl.parts.forEach(([pid, q], i) => moves.push({ id: `M-${woId}-${i}`, part_id: pid, delta: -q, wo_id: woId, unit_cost: parts[pid].unit_cost, user_id: user, at, reason: 'Consumo en OT' }));

  for (const [aid, plan] of Object.entries(PLAN)) {
    plan.t.forEach((tid, i) => {
      const t = TEMPLATES.find(x => x.id === tid);
      const dayAgo = 8 + Math.floor(((i + r() * 0.8) / plan.n) * 165);
      const created = nowMs - dayAgo * DAY + (6 + Math.floor(r() * 12)) * H;
      const wait = 0.3 + r() * 2.5;
      const dur = Math.max(1, +(t.hours * (0.8 + r() * 0.5)).toFixed(1));
      const started = created + wait * H, closed = started + dur * H;
      const id = 'OT-' + (seq++);
      const tech = t.elec ? tecs.ele : tecs.mec;
      wos.push({ id, asset_id: aid, title: t.symptom, symptom: t.symptom, root_cause: t.cause, solution: t.solution, type: 'Correctiva', priority: t.sev, status: 'Cerrada', created_by: 'U-03', assigned_to: tech, created_at: created, started_at: started, closed_at: closed, updated_at: closed, updated_by: tech, labor_h: +(dur * (1 + Math.floor(r() * 2) * 0.5)).toFixed(1), downtime_h: +(dur + wait).toFixed(1), tpl: t.id, specialty: t.elec ? 'Eléctrica' : 'Mecánica' });
      addMoves(id, t, closed, tech);
    });
  }
  // preventivas cerradas
  ['EXT-014', 'CMP-003', 'INY-007', 'CAL-001', 'EXT-021', 'CMP-004', 'INY-012', 'EXT-030'].forEach((aid, i) => {
    const created = nowMs - (20 + i * 17) * DAY + 8 * H, started = created + 1 * H, closed = started + 2.5 * H, id = 'OT-' + (seq++);
    wos.push({ id, asset_id: aid, title: 'Mantención preventiva programada', symptom: 'Inspección y lubricación según plan', root_cause: 'No aplica (preventiva)', solution: 'Inspección completa, lubricación y ajustes menores', type: 'Preventiva', priority: 'Baja', status: 'Cerrada', created_by: 'U-03', assigned_to: 'U-01', created_at: created, started_at: started, closed_at: closed, updated_at: closed, updated_by: 'U-01', labor_h: 2.5, downtime_h: 0, tpl: null, specialty: 'Mecánica' });
  });
  // OTs abiertas
  const open = (id, aid, title, sym, prio, type, assigned, status, hoursAgo, specialty) => wos.push({ id, asset_id: aid, title, symptom: sym, root_cause: '', solution: '', type, priority: prio, status, created_by: 'U-03', assigned_to: assigned, created_at: nowMs - hoursAgo * H, started_at: status === 'En curso' ? nowMs - (hoursAgo - 1) * H : null, closed_at: null, updated_at: nowMs - (hoursAgo - 0.5) * H, updated_by: 'U-03', labor_h: 0, downtime_h: 0, tpl: null, specialty });
  open('OT-1201', 'CMP-003', 'Ruido y vibración en el acople', 'Ruido y vibración al arrancar, aumenta con la carga', 'Alta', 'Correctiva', 'U-01', 'Abierta', 20, 'Mecánica');
  open('OT-1202', 'INY-012', 'Alarma de presión intermitente', 'Detención por alarma de presión cada 20 minutos', 'Alta', 'Correctiva', 'U-02', 'En curso', 6, 'Eléctrica');
  open('OT-1203', 'EXT-014', 'Revisión mensual de resistencias', 'Inspección programada de resistencias y termocuplas', 'Baja', 'Preventiva', 'U-01', 'Abierta', 30, 'Mecánica');
  open('OT-1204', 'CAL-001', 'Inspección de quemador', 'Inspección trimestral del quemador y presostato', 'Alta', 'Preventiva', null, 'Abierta', 8, 'Eléctrica');

  const reports = [
    { id: 'R-0298', asset_id: 'INY-012', symptom: 'detención', notes: 'Se detuvo dos veces en el turno de la mañana', by: 'U-06', at: nowMs - 7 * H, status: 'OT generada', wo_id: 'OT-1202', updated_at: nowMs - 6 * H },
    { id: 'R-0301', asset_id: 'EXT-021', symptom: 'sobrecalentamiento', notes: 'La zona 3 marca más temperatura de lo normal', by: 'U-06', at: nowMs - 26 * H, status: 'Pendiente', wo_id: null, updated_at: nowMs - 26 * H },
    { id: 'R-0302', asset_id: 'INY-007', symptom: 'fuga', notes: 'Gotea aceite bajo la unidad de cierre', by: 'U-06', at: nowMs - 1.2 * H, status: 'Pendiente', wo_id: null, updated_at: nowMs - 1.2 * H },
  ];

  // conteo real de usos por plantilla
  const uses = {}; wos.forEach(w => { if (w.tpl) uses[w.tpl] = (uses[w.tpl] || 0) + 1; });
  const kb = buildKB();
  TEMPLATES.forEach(t => {
    const man = kb.find(m => m.type === t.type);
    const page = man.pages.find(p => p.title.endsWith(t.symptom));
    kb.push({ id: 'S-' + t.id, kind: 'sol', type: t.type, symptom: t.symptom, cause: t.cause, solution: t.solution, steps: t.steps, manualId: man.id, manualName: man.name, page: page.n, section: page.title, uses: uses[t.id] || 0, success: t.success, hours: t.hours });
  });
  return { users: USERS, assets: ASSETS, parts: PARTS, wos, moves, reports, kb };
}
