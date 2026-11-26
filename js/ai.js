// "IA" de MecZero. Todo corre en el dispositivo, sin claves ni servidores externos:
//  - classifyDictation: separa un relato en Síntoma / Causa raíz / Solución con reglas lingüísticas (simula el PLN).
//  - copilot: búsqueda semántica ligera (TF-IDF con sinónimos) sobre soluciones históricas y manuales (simula el motor RAG).
//  - ocr: reconocimiento óptico real con Tesseract.js (español) y extracción de campos con reglas.
export const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

// ---------- Dictado -> OT ----------
const RX = {
  s: /ruido|vibr|sobrecalent|calient|temperatura|fuga|gote|derrame|no arranca|no enciende|no cierra|se detiene|se detuvo|detencion|alarma|humo|olor|trab|atasc|inestable|baja presion|golpeteo|chirrid/,
  c: /porque|debido|causa|origen|motivo|se debi|desgast|quemad|obstruid|danad|defectuos|descalibr|sucio|saturad|roto|rota|deteriorad|suelt|holgura|fallad|fatiga|falta de/,
  o: /solucion|repar|cambi|reemplaz|ajust|limpi|calibr|reaprete|lubric|instal|reinici|quedo|funcionando|probe|normaliz|sustitu|purg|alin/,
};
const CUE = { s: /^(el |la )?(sintoma|problema|falla)( es| fue| era)?[:,]?\s*/, c: /^(la |el )?(causa( raiz)?|origen|motivo)( es| fue| era)?[:,]?\s*/, o: /^(la |el )?(solucion|reparacion|trabajo realizado|accion)( es| fue| era| aplicada)?[:,]?\s*/ };
export function classifyDictation(text) {
  const t0 = performance.now();
  const raw = String(text || '').replace(/\s+/g, ' ').trim();
  const parts = raw.split(/(?<=[.!?;])\s+|,?\s+(?:y luego|luego|despues|posteriormente|entonces)\s+/i).map(x => x.trim()).filter(Boolean);
  const out = { s: [], c: [], o: [] }, n = parts.length;
  parts.forEach((p, i) => {
    const q = norm(p);
    let sc = { s: (q.match(new RegExp(RX.s, 'g')) || []).length, c: (q.match(new RegExp(RX.c, 'g')) || []).length, o: (q.match(new RegExp(RX.o, 'g')) || []).length };
    ['s', 'c', 'o'].forEach(k => { if (CUE[k].test(q)) sc[k] += 4; });
    const pos = n < 2 ? 's' : i === 0 ? 's' : i === n - 1 ? 'o' : 'c';
    sc[pos] += 0.5;
    const k = Object.keys(sc).sort((a, b) => sc[b] - sc[a])[0];
    const cue = q.match(CUE[k]);                       // quita muletillas como "la causa fue"
    let clean = (cue ? p.slice(cue[0].length) : p).replace(/^[,:\s]+/, '');
    clean = clean ? clean[0].toUpperCase() + clean.slice(1) : clean;
    out[k].push(clean.replace(/[.\s]+$/, ''));
  });
  // si falta algún campo y hay frases suficientes, reparte por posición
  if (n >= 3) {
    if (!out.s.length) out.s.push(out.c.shift() || out.o.shift());
    if (!out.o.length && out.c.length > 1) out.o.push(out.c.pop());
    if (!out.c.length && out.s.length > 1) out.c.push(out.s.pop());
  }
  const j = a => a.filter(Boolean).join('. ') + (a.filter(Boolean).length ? '.' : '');
  return { symptom: j(out.s), cause: j(out.c), solution: j(out.o), ms: Math.round(performance.now() - t0) };
}
export const SAMPLE_DICTATION = 'Compresor principal con sobrecalentamiento y alarma de temperatura alta. La causa fue la válvula termostática fallada, que no abría. Cambié la válvula termostática, limpié el radiador y el equipo quedó funcionando con temperatura normal.';

// ---------- Copiloto técnico (búsqueda semántica ligera) ----------
const STOP = new Set('de la el en y a los las un una con por para se que al del es o su lo como mas pero sus le ya fue ha hay muy esta este son sin sobre entre cuando'.split(' '));
const stem = w => w.replace(/(aciones|acion|amiento|mente|ando|iendo|ados|adas|ado|ada|ores|ora|or|es|s)$/, '');
const SYN = [['sobrecalentamiento', 'calentamiento', 'temperatura', 'caliente', 'calor', 'termostat', 'termocupla'], ['ruido', 'sonido', 'golpeteo', 'chirrido', 'metalico'], ['vibracion', 'vibra', 'oscila', 'tiembla', 'rodamiento'], ['fuga', 'gotea', 'derrame', 'perdida', 'filtra', 'aceite'], ['presion', 'bar', 'manometro', 'presostato', 'alarma'], ['detencion', 'detiene', 'detuvo', 'paro', 'parada', 'alarma'], ['arranca', 'enciende', 'ignicion', 'quemador', 'electrodo'], ['molde', 'cierre', 'cierra', 'sensor', 'posicion']];
const tok = s => norm(s).split(/[^a-z0-9]+/).filter(w => w.length > 2 && !STOP.has(w)).map(stem);
const synGroups = SYN.map(g => new Set(g.map(stem)));
const expand = ts => { const o = [...ts]; ts.forEach(t => synGroups.forEach(g => { if (g.has(t)) g.forEach(x => o.push(x)); })); return o; };
let IDX = null;
function build(docs) {
  const df = {}, vecs = docs.map(d => {
    const ts = tok([d.symptom, d.symptom, d.cause, d.solution, ...(d.steps || [])].join(' '));
    const tf = {}; ts.forEach(t => tf[t] = (tf[t] || 0) + 1); Object.keys(tf).forEach(t => df[t] = (df[t] || 0) + 1); return tf;
  });
  const N = docs.length, idf = t => Math.log(1 + N / (1 + (df[t] || 0)));
  const vec = tf => { const v = {}; let n = 0; for (const t in tf) { v[t] = (1 + Math.log(tf[t])) * idf(t); n += v[t] ** 2; } return { v, n: Math.sqrt(n) || 1 }; };
  return { docs, vecs: vecs.map(vec), vec, idf };
}
export function copilot(query, kbDocs, assetType = null) {
  const docs = kbDocs.filter(d => d.kind === 'sol');
  if (!IDX || IDX.docs.length !== docs.length) IDX = build(docs);
  const qt = {}; expand(tok(query)).forEach(t => qt[t] = (qt[t] || 0) + 1);
  const q = IDX.vec(qt);
  const res = IDX.docs.map((d, i) => {
    let dot = 0; for (const t in q.v) if (IDX.vecs[i].v[t]) dot += q.v[t] * IDX.vecs[i].v[t];
    let cos = dot / (q.n * IDX.vecs[i].n);
    if (assetType && d.type !== assetType) cos *= 0.45;
    return { doc: d, sim: Math.min(cos * 1.9, 0.99), score: cos * (0.65 + 0.35 * d.success) };
  }).filter(r => r.sim > 0.04).sort((a, b) => b.score - a.score).slice(0, 3);
  return res;
}

// ---------- OCR real (Tesseract.js, español) ----------
const loadScript = src => new Promise((res, rej) => { if (window.Tesseract) return res(); const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('No se pudo cargar el motor OCR')); document.head.appendChild(s); });
export async function ocr(image, onProgress = () => {}) {
  const base = new URL('vendor/tesseract/', document.baseURI).href;
  await loadScript(base + 'tesseract.min.js');
  const worker = await Tesseract.createWorker('spa', 1, { workerPath: base + 'worker.min.js', corePath: base, langPath: base + 'lang', gzip: true, logger: m => onProgress(m) });
  try { const { data } = await worker.recognize(image); return { text: data.text, confidence: data.confidence }; }
  finally { await worker.terminate(); }
}
export function parseDoc(text, assets, parts) {
  const out = { asset: '', symptom: '', cause: '', solution: '', parts: [], hours: '', doc: '' };
  const lines = String(text || '').split(/\n+/).map(l => l.trim()).filter(Boolean);
  const grab = (rx) => { for (const l of lines) { const m = l.match(rx); if (m) return m[1].trim(); } return ''; };
  out.doc = grab(/(?:vale|folio|n[º°o.]+)\s*[:#]?\s*([A-Za-z0-9-]{3,})/i);
  const code = (text.toUpperCase().replace(/[OQ](?=\d{2})/g, '0').match(/\b([A-Z]{3})\s?-\s?(\d{3})\b/g) || []).map(c => c.replace(/\s/g, ''));
  out.asset = code.find(c => assets.some(a => a.id === c)) || code[0] || '';
  out.symptom = grab(/s[ií]ntoma[:.]?\s*(.+)/i); out.cause = grab(/causa(?: ra[ií]z)?[:.]?\s*(.+)/i); out.solution = grab(/soluci[oó]n[:.]?\s*(.+)/i);
  out.hours = (grab(/horas?[:.]?\s*([0-9]+[.,]?[0-9]*)/i) || '').replace(',', '.');
  const rep = grab(/repuestos?[:.]?\s*(.+)/i);
  if (rep) rep.split(/[,;]+/).forEach(item => { const q = norm(item); const p = parts.find(p => norm(p.name).split(' ').filter(w => w.length > 3).some(w => q.includes(w))); if (p) { const m = item.match(/[xX]\s*(\d+)|(\d+)\s*(?:un|u\b)/); out.parts.push({ id: p.id, name: p.name, qty: m ? +(m[1] || m[2]) : 1 }); } });
  if (!out.symptom && !out.cause && !out.solution) out.symptom = lines.slice(0, 4).join(' ');
  return out;
}
