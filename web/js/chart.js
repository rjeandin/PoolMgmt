import { html } from './dom.js';

/**
 * Courbe SVG d'un paramètre : points [{t: Date, v: number}], bandes vert/orange en fond.
 * Rendu sans bibliothèque ; les valeurs passent par le gabarit html (échappées).
 */
export function lineChart(points, band, { width = 340, height = 160, label = '' } = {}) {
  const pad = { l: 34, r: 8, t: 8, b: 20 };
  const W = width - pad.l - pad.r, H = height - pad.t - pad.b;
  if (!points.length) return html`<p class="muted">Pas de valeur de ${label} sur la période.</p>`;
  const ts = points.map((p) => p.t.getTime());
  const vs = points.map((p) => p.v);
  // Échelle : les valeurs et la plage verte restent visibles ; l'orange est coupé au bord.
  const green = band ? band.g.filter((x) => x !== null) : [];
  let lo = Math.min(...vs, ...green), hi = Math.max(...vs, ...green);
  const span = hi - lo || Math.abs(hi) || 1;
  lo -= span * 0.15; hi += span * 0.15;
  const t0 = Math.min(...ts), t1 = Math.max(...ts) === t0 ? t0 + 86400000 : Math.max(...ts);
  const x = (t) => pad.l + ((t - t0) / (t1 - t0)) * W;
  const y = (v) => pad.t + (1 - (v - lo) / (hi - lo)) * H;
  const clampY = (v) => Math.max(pad.t, Math.min(pad.t + H, y(v)));
  const rect = (r, cls) => {
    const top = clampY(r[1] === null ? hi : r[1]), bottom = clampY(r[0] === null ? lo : r[0]);
    return html`<rect class="${cls}" x="${pad.l}" y="${top.toFixed(1)}" width="${W}" height="${Math.max(0, bottom - top).toFixed(1)}"/>`;
  };
  const pts = points.slice().sort((a, b) => a.t - b.t).map((p) => `${x(p.t.getTime()).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ');
  const ticks = [lo + (hi - lo) * 0.15, (lo + hi) / 2, hi - (hi - lo) * 0.15];
  const day = (t) => new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
  return html`<svg class="chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="Courbe ${label}">
    ${band ? html`${rect(band.o, 'band-o')}${rect(band.g, 'band-g')}` : ''}
    ${ticks.map((v) => html`<text class="axis" x="${pad.l - 4}" y="${(y(v) + 3).toFixed(1)}" text-anchor="end">${(Math.round(v * 10) / 10).toString().replace('.', ',')}</text>`)}
    <text class="axis" x="${pad.l}" y="${height - 4}">${day(t0)}</text>
    <text class="axis" x="${width - pad.r}" y="${height - 4}" text-anchor="end">${day(t1)}</text>
    <polyline points="${pts}"/>
    ${points.map((p) => html`<circle cx="${x(p.t.getTime()).toFixed(1)}" cy="${y(p.v).toFixed(1)}" r="2.5"/>`)}
  </svg>`;
}

/**
 * Courbe de remise en service : relevés (points), projection (pointillés), seuil (ligne).
 * readings / curve : [{day: 'AAAA-MM-JJ', value}] ; threshold en °C.
 */
export function restartChart(readings, curve, threshold, { width = 340, height = 170 } = {}) {
  const pad = { l: 30, r: 8, t: 8, b: 20 };
  const W = width - pad.l - pad.r, H = height - pad.t - pad.b;
  const all = [...readings, ...curve];
  if (!all.length) return '';
  const t = (d) => Date.parse(d + 'T12:00:00Z');
  const ts = all.map((p) => t(p.day));
  const vs = all.map((p) => p.value).concat([threshold]);
  const lo = Math.floor(Math.min(...vs) - 1), hi = Math.ceil(Math.max(...vs) + 1);
  const t0 = Math.min(...ts), t1 = Math.max(Math.max(...ts), t0 + 86400000);
  const x = (d) => (pad.l + ((t(d) - t0) / (t1 - t0)) * W).toFixed(1);
  const y = (v) => (pad.t + (1 - (v - lo) / (hi - lo)) * H).toFixed(1);
  const day = (ms) => new Date(ms).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
  const line = (pts) => pts.map((p) => `${x(p.day)},${y(p.value)}`).join(' ');
  const proj = curve.length && readings.length ? [readings[readings.length - 1], ...curve] : curve;
  return html`<svg class="chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="Température de l'eau : relevés et projection">
    <line class="thr" x1="${pad.l}" x2="${width - pad.r}" y1="${y(threshold)}" y2="${y(threshold)}"/>
    <text class="axis" x="${pad.l - 4}" y="${(Number(y(threshold)) + 3).toFixed(1)}" text-anchor="end">${String(threshold).replace('.', ',')}°</text>
    <text class="axis" x="${pad.l - 4}" y="${(Number(y(lo + 1)) + 3).toFixed(1)}" text-anchor="end">${lo + 1}°</text>
    <text class="axis" x="${pad.l}" y="${height - 4}">${day(t0)}</text>
    <text class="axis" x="${width - pad.r}" y="${height - 4}" text-anchor="end">${day(t1)}</text>
    ${readings.length > 1 ? html`<polyline points="${line(readings)}"/>` : ''}
    ${proj.length > 1 ? html`<polyline class="proj" points="${line(proj)}"/>` : ''}
    ${readings.map((p) => html`<circle cx="${x(p.day)}" cy="${y(p.value)}" r="2.5"/>`)}
  </svg>`;
}
