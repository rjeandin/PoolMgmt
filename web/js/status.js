// Fonctions pures de l'accueil : état de l'eau, jauges, frise de filtration.

const RANK = { red: 3, orange: 2, green: 1 };
const LEVEL = { 3: ['bad', 'À corriger'], 2: ['warn', 'À surveiller'], 1: ['ok', 'Eau correcte'] };

/** État global d'après les dernières valeurs {param: {value, color, taken_at}} : la couleur la plus grave. */
export function waterStatus(latest) {
  const vals = Object.values(latest || {}).filter((l) => l && typeof l === 'object' && l.taken_at);
  if (!vals.length) return { level: 'none', label: 'Aucune mesure', lastAt: null };
  const lastAt = vals.map((l) => l.taken_at).sort().pop();
  const worst = Math.max(0, ...vals.map((l) => RANK[l.color] || 0));
  if (!worst) return { level: 'unknown', label: 'Pas encore d\'avis sur l\'eau', lastAt };
  const [level, label] = LEVEL[worst];
  return { level, label, lastAt };
}

/** Position 0..100 d'une valeur sur sa jauge (plage orange, ou verte élargie), ou null sans plage. */
export function gaugePos(value, band) {
  if (!band || typeof value !== 'number') return null;
  const lo = band.o?.[0] ?? band.g?.[0] ?? null;
  const hi = band.o?.[1] ?? band.g?.[1] ?? null;
  if (lo === null && hi === null) return null;
  let a = lo, b = hi;
  if (a === null) a = b - Math.abs(b) * 0.4;
  if (b === null) b = a + Math.abs(a) * 0.4;
  if (!(b > a)) return null;
  const p = ((value - a) / (b - a)) * 100;
  return Math.round(Math.min(100, Math.max(0, p)) * 10) / 10;
}

const min = (hhmm) => { const [h, m] = String(hhmm).split(':').map(Number); return h * 60 + (m || 0); };
const split = (r) => {
  const a = min(r.from), b = min(r.to);
  if (b > a) return [{ from: a, to: b }];
  if (b === a) return [];
  return [{ from: a, to: 1440 }, ...(b > 0 ? [{ from: 0, to: b }] : [])];
};

/** Segments de la frise de 24 h (minutes) : plages de filtration et heures creuses. */
export function timelineSegments(slots, offpeak) {
  return { run: (slots || []).flatMap(split), cheap: (offpeak || []).flatMap(split) };
}
