// Calculateur de volume d'eau (spec § 6.10). Toutes les cotes en mètres, résultat en m³ arrondi à 0,1.

/** Nombre saisi au clavier français : « 4,5 » → 4.5 ; vide ou illisible → NaN. */
export function parseNum(s) {
  if (typeof s === 'number') return s;
  const t = String(s ?? '').trim().replace(',', '.');
  return t === '' || !/^-?\d*\.?\d+$/.test(t) ? NaN : Number(t);
}

const pos = (...xs) => xs.every((x) => typeof x === 'number' && Number.isFinite(x) && x >= 0);
const avg = (a, b) => (a + b) / 2;
const round1 = (v) => Math.round(v * 10) / 10;

const FORMULAS = {
  rect_flat: (d) => pos(d.length, d.width, d.depth) && d.length * d.width * d.depth,
  rect_slope: (d) => pos(d.length, d.width, d.depth_min, d.depth_max) && d.length * d.width * avg(d.depth_min, d.depth_max),
  rect_zones: (d) => Array.isArray(d.zones) && d.zones.length > 0 && pos(d.width)
    && d.zones.every((z) => pos(z.length, z.depth_start, z.depth_end))
    && d.width * d.zones.reduce((s, z) => s + z.length * avg(z.depth_start, z.depth_end), 0),
  round: (d) => pos(d.diameter, d.depth_min, d.depth_max) && Math.PI * (d.diameter / 2) ** 2 * avg(d.depth_min, d.depth_max),
  oval: (d) => pos(d.length, d.width, d.depth_min, d.depth_max) && Math.PI * (d.length / 2) * (d.width / 2) * avg(d.depth_min, d.depth_max),
  freeform: (d) => {
    const coef = d.coef ?? 0.85;
    return pos(d.length, d.width, d.depth_min, d.depth_max) && coef >= 0.3 && coef <= 1 && d.length * d.width * coef * avg(d.depth_min, d.depth_max);
  },
  l_shape: (d) => d.a && d.b && pos(d.a.length, d.a.width, d.a.depth, d.b.length, d.b.width, d.b.depth)
    && d.a.length * d.a.width * d.a.depth + d.b.length * d.b.width * d.b.depth,
};

export function computeVolume(shape, dims) {
  const f = FORMULAS[shape];
  const v = f ? f(dims || {}) : false;
  return typeof v === 'number' && Number.isFinite(v) ? round1(v) : NaN;
}

const DEPTHS = [['depth_min', 'Hauteur d\'eau mini (m)'], ['depth_max', 'Hauteur d\'eau maxi (m)']];

/** Champs à saisir par forme. Les clés « a. » / « b. » désignent les deux rectangles du L. */
export const SHAPE_FIELDS = {
  rect_flat: { label: 'Rectangle, fond plat', fields: [['length', 'Longueur (m)'], ['width', 'Largeur (m)'], ['depth', 'Hauteur d\'eau (m)']] },
  rect_slope: { label: 'Rectangle, fond incliné', fields: [['length', 'Longueur (m)'], ['width', 'Largeur (m)'], ...DEPTHS] },
  rect_zones: { label: 'Rectangle, pentes variables', fields: [['width', 'Largeur (m)']], zones: true },
  round: { label: 'Ronde', fields: [['diameter', 'Diamètre (m)'], ...DEPTHS] },
  oval: { label: 'Ovale', fields: [['length', 'Longueur (m)'], ['width', 'Largeur (m)'], ...DEPTHS] },
  freeform: { label: 'Forme libre / haricot', fields: [['length', 'Longueur maxi (m)'], ['width', 'Largeur maxi (m)'], ...DEPTHS, ['coef', 'Coefficient de remplissage (0,85 par défaut)']] },
  l_shape: { label: 'En L (deux rectangles)', fields: [['a.length', 'Partie 1 : longueur (m)'], ['a.width', 'Partie 1 : largeur (m)'], ['a.depth', 'Partie 1 : hauteur d\'eau (m)'],
    ['b.length', 'Partie 2 : longueur (m)'], ['b.width', 'Partie 2 : largeur (m)'], ['b.depth', 'Partie 2 : hauteur d\'eau (m)']] },
};
