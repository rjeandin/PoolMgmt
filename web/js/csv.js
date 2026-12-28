// Exports CSV (point-virgule, BOM UTF-8 pour Excel). Le texte libre est neutralisé contre les formules.
import { PARAMS, fmt, fmtQ } from './params.js';
import { MAINTENANCE, REASONS } from './labels.js';

/** Texte libre : neutralise les formules à l'ouverture dans Excel (=, +, -, @…), puis met entre guillemets si besoin. */
export const q = (raw) => {
  const s0 = String(raw ?? '');
  const s = /^[=+\-@\t\r]/.test(s0) ? `'${s0}` : s0;
  return /[;"\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** Mesures (du plus ancien au plus récent) : une colonne par paramètre présent. */
export function measurementsCsv(rows) {
  const cols = PARAMS.filter((p) => rows.some((r) => r.values[p.key] !== undefined));
  const lines = [['date', 'source', ...cols.map((p) => p.key), 'aspect', 'remarque'].join(';')];
  rows.forEach((r) => lines.push([r.taken_at, r.source, ...cols.map((p) => (r.qualifiers?.[p.key] && r.values[p.key] !== undefined ? fmtQ(r.values[p.key], r.qualifiers[p.key]) : fmt(r.values[p.key] ?? ''))), q(r.values.aspect || ''), q(r.note || '')].join(';')));
  return lines;
}

export function treatmentsCsv(rows) {
  const lines = [['date', 'produit', 'quantite', 'unite', 'motif', 'remarque', 'observation_j1', 'observation_j2'].join(';')];
  rows.forEach((r) => lines.push([r.done_at, q(r.product_name), fmt(r.quantity), q(r.unit), q(REASONS[r.reason] || r.reason), q(r.note), q(r.obs_d1), q(r.obs_d2)].join(';')));
  return lines;
}

export function maintenanceCsv(rows) {
  const lines = [['date', 'type', 'remarque'].join(';')];
  rows.forEach((r) => lines.push([r.done_at, q(MAINTENANCE[r.type] || r.type), q(r.note)].join(';')));
  return lines;
}

export function downloadCsv(name, lines) {
  const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export const safeName = (s) => String(s).replace(/[^\w-]+/g, '_');
