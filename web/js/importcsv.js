// Import de relevés : lecture d'un fichier CSV (ou d'un tableau collé) et correspondance des colonnes.
import { PARAM } from './params.js';

const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/\(.*?\)|\[.*?\]/g, ' ').replace(/[_]/g, ' ').replace(/\s+/g, ' ').trim();

const SYNONYMS = {
  date: ['date', 'jour', 'measuredat', 'measured at', 'datetime', 'horodatage', 'timestamp', 'date et heure', 'date/heure', 'date heure'],
  time: ['heure', 'time'],
  note: ['commentaire', 'commentaires', 'remarque', 'remarques', 'note', 'notes', 'comment', 'comments'],
  ph: ['ph'],
  fc: ['chlore libre', 'fcl', 'fc', 'free chlorine', 'cl libre', 'chlore'],
  tc: ['chlore total', 'tcl', 'tc', 'total chlorine'],
  temp: ['temperature', 'temp', 'eau', 'water temperature', 'temperature eau', 'temperature de l\'eau'],
  ta: ['tac', 'alcalinite', 'alkalinity', 'total alkalinity', 'ta', 'alk'],
  th: ['th', 'durete', 'durete totale', 'hardness', 'total hardness'],
  ch: ['durete calcique', 'calcium', 'ch', 'calcium hardness'],
  cya: ['stabilisant', 'cya', 'acide cyanurique', 'cyanuric acid', 'stabilizer'],
  phos: ['phosphates', 'phosphate', 'phos'],
  orp: ['orp', 'redox'],
  salt: ['sel', 'salt', 'salinite'],
  cu: ['cuivre', 'copper', 'cu'],
  fe: ['fer', 'iron', 'fe'],
  br: ['brome', 'bromine', 'br'],
  ao: ['oxygene actif', 'oxygene', 'active oxygen'],
  turb: ['turbidite', 'turbidity'],
};
const LOOKUP = Object.fromEntries(Object.entries(SYNONYMS).flatMap(([k, words]) => words.map((w) => [w, k])));

/** Découpe le texte : séparateur détecté (; , tabulation), guillemets gérés. */
export function parseCsv(text) {
  const src = String(text || '').replace(/^﻿/, '').replace(/\r\n?/g, '\n');
  const first = src.split('\n').find((l) => l.trim()) || '';
  const counts = { ';': 0, ',': 0, '\t': 0 };
  let q = false;
  for (const c of first) { if (c === '"') q = !q; else if (!q && c in counts) counts[c]++; }
  const sep = Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0];
  const rows = [];
  let cell = '', row = [], inQ = false, line = 1, rowLine = 1;
  const push = () => { row.push(cell); cell = ''; };
  const end = () => { push(); if (row.some((x) => x.trim() !== '')) rows.push({ line: rowLine, cells: row }); row = []; rowLine = line; };
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (inQ) {
      if (c === '"' && src[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') inQ = false; else { if (c === '\n') line++; cell += c; }
    } else if (c === '"') inQ = true;
    else if (c === sep) push();
    else if (c === '\n') { line++; end(); }
    else cell += c;
  }
  if (cell !== '' || row.length) end();
  const [head, ...body] = rows;
  return { header: head ? head.cells.map((h) => h.trim()) : [], rows: body, sep };
}

const pad = (n) => String(n).padStart(2, '0');
/** Date du fichier : ISO (avec ou sans fuseau) ou jour/mois/année, heure facultative. Heure locale si pas de fuseau. */
function parseDate(d, t, minuteOffset = 0) {
  let noTime = false;
  const s = String(d || '').trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?)?\s*(Z|[+-]\d{2}:?\d{2})?$/i);
  let y, mo, da, h = 0, mi = 0, se = 0, zone = null;
  if (m) { [, y, mo, da] = m; h = m[4] ?? null; mi = m[5] ?? 0; se = m[6] ?? 0; zone = m[7] || null; }
  else {
    m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})(?:\s+(\d{1,2})[:h](\d{2})(?::(\d{2}))?)?$/i);
    if (!m) return null;
    [, da, mo, y] = m; h = m[4] ?? null; mi = m[5] ?? 0; se = m[6] ?? 0;
    if (String(y).length === 2) y = 2000 + Number(y);
  }
  if (h === null) {
    const tm = String(t || '').trim().match(/^(\d{1,2})[:h](\d{2})(?::(\d{2}))?$/i);
    if (tm) { h = tm[1]; mi = tm[2]; se = tm[3] || 0; } else { h = 12; noTime = true; }
  }
  const [Y, M, D, H, I, S] = [y, mo, da, h, mi, se].map(Number);
  if (M < 1 || M > 12 || D < 1 || D > 31 || H > 23 || I > 59) return null;
  const date = zone ? new Date(`${Y}-${pad(M)}-${pad(D)}T${pad(H)}:${pad(I)}:${pad(S)}${zone.toUpperCase() === 'Z' ? 'Z' : zone.replace(/^([+-]\d{2})(\d{2})$/, '$1:$2')}`)
    : new Date(Y, M - 1, D, H, I, S);
  if (isNaN(date.getTime())) return null;
  if (zone ? new Date(Date.UTC(Y, M - 1, D)).getUTCDate() !== D : date.getDate() !== D) return null;
  return new Date(date.getTime() + (noTime ? minuteOffset * 60000 : 0)).toISOString();
}

/** Colonnes reconnues et lignes prêtes à importer ; une ligne fautive est signalée, pas importée. */
export function mapRows(table) {
  const columns = table.header.map((h) => ({ header: h, param: LOOKUP[norm(h)] || null }));
  const di = columns.findIndex((c) => c.param === 'date');
  if (di < 0) throw new Error('Colonne de date introuvable (en-tête « Date » attendu)');
  const ti = columns.findIndex((c) => c.param === 'time');
  const ni = columns.findIndex((c) => c.param === 'note');
  const rows = [], errors = [];
  const perDay = {};
  table.rows.forEach(({ line, cells }) => {
    // Sans heure, les relevés d'un même jour sont placés à 12:00, 12:01… pour ne pas être pris pour des doublons.
    const hasTime = (ti >= 0 && String(cells[ti] || '').trim()) || /\d[:h]\d{2}/i.test(String(cells[di] || ''));
    const dayKey = String(cells[di] || '').trim();
    const offset = hasTime ? 0 : (perDay[dayKey] = (perDay[dayKey] ?? -1) + 1);
    const taken = parseDate(cells[di], ti >= 0 ? cells[ti] : '', offset);
    if (!taken) { errors.push({ line, message: `Date illisible : « ${String(cells[di] || '').trim()} »` }); return; }
    const values = {};
    let bad = null;
    columns.forEach((c, i) => {
      const p = PARAM[c.param];
      if (!p || p.group === 'calc' || bad) return;
      const raw = String(cells[i] ?? '').trim();
      if (raw === '' || raw === '-') return;
      // « <20 » ou « >120 » (limite de l'appareil) : gardé avec sa marque.
      const m = /^([<>])?\s*(-?\d+(?:[.,]\d+)?)$/.exec(raw);
      // Phosphates en mg/L (en-tête « Phosphates (mg/L) », Scuba3s) : convertis en ppb.
      const f = c.param === 'phos' && /mg\s*\/\s*l/i.test(String(c.header)) ? 1000 : 1;
      const v = m ? Math.round(Number(m[2].replace(',', '.')) * f * 1000) / 1000 : NaN;
      if (!Number.isFinite(v)) bad = `${p.label} : « ${raw} » n'est pas un nombre`;
      else if (v < p.min || v > p.max) bad = `${p.label} : ${raw} hors plage (${p.min} à ${p.max})`;
      else values[c.param] = m[1] ? `${m[1]}${v}` : v;
    });
    if (bad) { errors.push({ line, message: bad }); return; }
    if (!Object.keys(values).length) return;
    rows.push({ line, taken_at: taken, values, note: ni >= 0 ? String(cells[ni] || '').trim().slice(0, 500) : '' });
  });
  return { columns, rows, errors };
}
