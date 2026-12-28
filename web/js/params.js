// Paramètres de mesure, plages et couleurs : même calcul que apps-script/src/Ranges.js
// (tests/web/params.test.mjs vérifie la parité).

const row = (key, label, unit, min, max, group) => ({ key, label, unit, min, max, group });
export const PARAMS = [
  row('ph', 'pH', '', 0, 14, 'main'),
  row('fc', 'Chlore libre', 'mg/L', 0, 50, 'main'),
  row('temp', "Température de l'eau", '°C', -5, 45, 'main'),
  row('tc', 'Chlore total', 'mg/L', 0, 50, 'more'),
  row('cya', 'Stabilisant (CYA)', 'ppm', 0, 500, 'more'),
  row('orp', 'Redox (ORP)', 'mV', 0, 1200, 'more'),
  row('ao', 'Oxygène actif', 'mg/L', 0, 500, 'more'),
  row('ta', 'TAC', 'ppm', 0, 1000, 'more'),
  row('ch', 'Dureté calcique', 'ppm', 0, 2000, 'more'),
  row('th', 'Dureté totale (TH)', 'ppm', 0, 3000, 'more'),
  row('phos', 'Phosphates', 'ppb', 0, 50000, 'more'),
  row('salt', 'Sel', 'g/L', 0, 20, 'more'),
  row('cu', 'Cuivre', 'mg/L', 0, 10, 'more'),
  row('fe', 'Fer', 'mg/L', 0, 10, 'more'),
  row('br', 'Brome', 'mg/L', 0, 50, 'more'),
  row('turb', 'Turbidité (0 limpide à 3 trouble)', '', 0, 3, 'more'),
  row('cc', 'Chlore combiné', 'mg/L', 0, 50, 'calc'),
  row('lsi', 'Indice de Langelier', '', -5, 5, 'calc'),
];
export const PARAM = Object.fromEntries(PARAMS.map((p) => [p.key, p]));

export const SOURCES = { manual: 'Saisie manuelle', spintouch: 'SpinTouch', scuba3s: 'Lovibond Scuba3s', iopool: 'iopool', strip: 'Bandelette', photo: 'Photo', other: 'Autre analyseur' };

export const DEFAULT_BANDS = {
  ph: { g: [7.0, 7.4], o: [6.8, 7.6] },
  cc: { g: [null, 0.2], o: [null, 0.5] },
  cya: { g: [20, 50], o: [10, 75] },
  orp: { g: [650, null], o: [550, null] },
  ta: { g: [80, 120], o: [60, 150] },
  ch: { g: [150, 400], o: [100, 600] },
  phos: { g: [null, 100], o: [null, 500] },
  lsi: { g: [-0.3, 0.3], o: [-0.5, 0.5] },
  turb: { g: [null, 0], o: [null, 1] },
  cu: { g: [null, 0.2], o: [null, 0.5] },
  fe: { g: [null, 0.1], o: [null, 0.3] },
};

const round1 = (x) => Math.round(x * 10) / 10;
const round2 = (x) => Math.round(x * 100) / 100;

export function fcBands(cya) {
  const c = Number(cya) || 0;
  const min = Math.max(1, round1(0.075 * c));
  const target = Math.max(1.5, round1(0.115 * c));
  const shock = Math.max(5, round1(0.4 * c));
  return { g: [target, round1(2 * target)], o: [min, shock] };
}

const inBand = (v, r) => (r[0] === null || v >= r[0]) && (r[1] === null || v <= r[1]);

export function classify(v, band) {
  if (!band || typeof v !== 'number' || !Number.isFinite(v)) return null;
  if (inBand(v, band.g)) return 'green';
  if (inBand(v, band.o)) return 'orange';
  return 'red';
}

export function deriveValues(v) {
  const out = {};
  if (typeof v.fc === 'number' && typeof v.tc === 'number' && v.tc >= v.fc) out.cc = round2(v.tc - v.fc);
  if ([v.ph, v.temp, v.ch, v.ta].every((x) => typeof x === 'number') && v.ch > 0) {
    const alk = v.ta - (typeof v.cya === 'number' ? v.cya / 3 : 0);
    if (alk > 0) {
      const tds = typeof v.salt === 'number' && v.salt > 0 ? v.salt * 1000 + 1000 : 1000;
      const A = (Math.log10(tds) - 1) / 10;
      const B = -13.12 * Math.log10(v.temp + 273) + 34.55;
      const C = Math.log10(v.ch) - 0.4;
      const D = Math.log10(alk);
      out.lsi = round2(v.ph - ((9.3 + A + B) - (C + D)));
    }
  }
  return out;
}

/** Plages à utiliser dans le formulaire : celles du serveur, chlore libre recalculé si un CYA est saisi. */
export function bandsFor(serverBands, overrides, cya) {
  const b = { ...serverBands };
  if (b.fc && !overrides.includes('fc') && typeof cya === 'number') b.fc = fcBands(cya);
  return b;
}

/** « <20 » ou « >120 » (valeur au-delà de la limite de l'appareil) : { q: '<' | '>' | '', n: nombre ou NaN }. */
export function parseBounded(str, parse = (x) => Number(String(x).replace(',', '.'))) {
  const m = /^\s*([<>])\s*(.*)$/.exec(String(str ?? ''));
  const rest = m ? m[2] : String(str ?? '');
  return { q: m ? m[1] : '', n: rest.trim() === '' ? NaN : parse(rest) };
}
/** Valeur utilisée pour la couleur : juste sous la limite pour « <20 », juste au-dessus pour « >120 ». */
export const qualifiedValue = (v, q) => (q === '<' ? v - 1e-6 : q === '>' ? v + 1e-6 : v);
/** Affichage avec la marque : « <20 », « 7,3 ». */
export const fmtQ = (v, q) => (q === '<' || q === '>' ? q : '') + fmt(v);

export const fmt = (v) => (typeof v === 'number' ? String(v).replace('.', ',') : String(v ?? ''));
export const COLOR_LABEL = { green: 'Correct', orange: 'À surveiller', red: 'À corriger' };

/** « il y a 3 h », « il y a 2 j »… */
export function age(iso, now = Date.now()) {
  const m = Math.round((now - new Date(iso).getTime()) / 60000);
  if (m < 60) return `il y a ${Math.max(m, 0)} min`;
  if (m < 48 * 60) return `il y a ${Math.round(m / 60)} h`;
  return `il y a ${Math.round(m / 1440)} j`;
}
