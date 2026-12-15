// Santé de l'eau : calculs purs (balance de Taylor / Langelier, efficacité du chlore,
// risque d'algues, note globale). Aucun accès réseau ni DOM : tout est testable.

const num = (x) => (typeof x === 'number' && Number.isFinite(x) ? x : null);
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const round = (x, d = 2) => Math.round(x * 10 ** d) / 10 ** d;

export const UNSTABILIZED = ['chlorine_liquid', 'chlorine_dosing'];
export const STABILIZED = ['chlorine_tablets'];
export const chlorineKind = (regime) => (UNSTABILIZED.includes(regime) ? 'unstabilized' : STABILIZED.includes(regime) ? 'stabilized' : regime === 'active_oxygen_liquid' ? 'oxygen' : 'other');

/** Constante de Langelier sans dureté ni alcalinité : 9,3 + A (TDS) + B (température). */
function lsiK(temp, salt) {
  const tds = num(salt) && salt > 0 ? salt * 1000 + 1000 : 1000;
  return 9.3 + (Math.log10(tds) - 1) / 10 + (-13.12 * Math.log10(temp + 273) + 34.55);
}

/**
 * Balance de Taylor (calcul de Langelier) : pH d'équilibre pour le TAC et la dureté donnés.
 * Dureté calcique si connue, sinon dureté totale (approximation signalée). TAC corrigé du stabilisant.
 * @returns null si TAC ou dureté manquent ; sinon { phEq, ph, lsi, verdict, hardness, hardnessKind, alk, temp, tempAssumed }
 */
export function taylor(v) {
  const ta = num(v.ta);
  const ch = num(v.ch), th = num(v.th);
  const hardness = ch !== null && ch > 0 ? ch : th;
  if (ta === null || hardness === null || hardness <= 0) return null;
  const alk = ta - (num(v.cya) ?? 0) / 3;
  if (alk <= 0) return null;
  const temp = num(v.temp) ?? 25;
  const phEq = lsiK(temp, v.salt) - (Math.log10(hardness) - 0.4) - Math.log10(alk);
  const ph = num(v.ph);
  const lsi = ph === null ? null : round(ph - phEq);
  const verdict = lsi === null ? null : lsi < -0.3 ? 'aggressive' : lsi > 0.3 ? 'scaling' : 'balanced';
  return { phEq: round(phEq), ph, lsi, verdict, hardness, hardnessKind: ch !== null && ch > 0 ? 'ch' : 'th', alk: round(alk, 0), ta, temp, salt: num(v.salt), tempAssumed: num(v.temp) === null };
}

export const VERDICT = {
  aggressive: { label: 'Eau agressive', level: 'warn', text: 'Elle attaque le revêtement et les pièces métalliques.' },
  balanced: { label: 'Eau équilibrée', level: 'ok', text: 'Ni entartrante ni agressive.' },
  scaling: { label: 'Eau entartrante', level: 'warn', text: 'Risque de calcaire, d\'eau voilée et de filtre encrassé.' },
};

/** Conseil de correction de l'équilibre (le pH d'abord, puis le TAC). */
export function balanceAdvice(t) {
  if (!t || t.lsi === null) return '';
  if (t.verdict === 'balanced') return 'Rien à corriger.';
  const target = clamp(t.phEq, 7.0, 7.6);
  const phTxt = String(round(target, 1)).replace('.', ',');
  if (t.verdict === 'aggressive') {
    return t.phEq > 7.6 ? `Remonter le TAC (vers 100 ppm) pour abaisser le pH d'équilibre, puis viser un pH de ${phTxt}.` : `Remonter le pH vers ${phTxt}.`;
  }
  return t.phEq < 7.0 ? `Baisser le TAC (pH− en plusieurs fois, puis aération) et éviter le calcaire (séquestrant sans phosphonates).` : `Baisser le pH vers ${phTxt}.`;
}

/**
 * Géométrie de l'abaque : trois échelles verticales (TAC log, pH linéaire, dureté log).
 * Une droite TAC→dureté coupe l'échelle du milieu au pH d'équilibre (propriété des abaques à
 * échelles parallèles : le milieu est la moyenne des deux positions extérieures).
 */
export function taylorGeometry(t, h = 200, top = 20) {
  const a = h / 1.6; // pixels par décade
  const yTA = (ta) => top + a * (Math.log10(400) - Math.log10(ta));
  const yH = (x) => top + a * (Math.log10(1600) - Math.log10(x));
  const K = lsiK(t?.temp ?? 25, t?.salt ?? null) + 0.4;
  // log TA + log H = K − pH ; y_milieu = (yTA + yH)/2
  const yPH = (ph) => top + a * (Math.log10(400) + Math.log10(1600) - (K - ph)) / 2;
  return { yTA, yH, yPH };
}

/** Efficacité du chlore : rapport chlore libre / stabilisant, chloramines, redox. */
export function chlorineEfficiency(v, regime) {
  const kind = chlorineKind(regime);
  if (kind === 'oxygen' || !regime || regime === 'bromine') return { kind, relevant: false };
  const fc = num(v.fc), cya = num(v.cya), cc = num(v.cc), orp = num(v.orp);
  let ratio = null, ratioLevel = null;
  if (fc !== null && cya !== null && cya > 0) {
    ratio = round((fc / cya) * 100, 1);
    ratioLevel = ratio >= 7.5 ? 'ok' : ratio >= 5 ? 'warn' : 'bad';
  }
  const ccLevel = cc === null ? null : cc <= 0.2 ? 'ok' : cc <= 0.5 ? 'warn' : 'bad';
  const orpLevel = orp === null ? null : orp >= 650 ? 'ok' : orp >= 550 ? 'warn' : 'bad';
  const cyaNote = cya === null ? null
    : kind === 'unstabilized' ? (cya > 40 ? 'bad' : cya > 20 ? 'warn' : 'ok')
      : kind === 'stabilized' ? (cya > 80 ? 'bad' : cya > 50 || cya < 20 ? 'warn' : 'ok') : null;
  return { kind, relevant: true, fc, cya, ratio, ratioLevel, cc, ccLevel, orp, orpLevel, cyaNote };
}

/**
 * Risque d'algues : points par facteur (somme sur 100).
 * @param o.values valeurs courantes ; o.bands plages ; o.regime ; o.days météo à venir [{tmax, radiation}] ;
 *        o.filtration { needed, planned } heures ; o.daysSinceShock ; o.cover { on, opaque } ; o.shelter { closed, present }
 */
export function algaeRisk(o) {
  const v = o.values || {};
  const kind = chlorineKind(o.regime);
  const f = [];
  const fr = (x) => String(Math.round(x * 100) / 100).replace('.', ',');
  const add = (key, label, points, max, why) => f.push({ key, label, points: Math.round(clamp(points, 0, max)), max, why });
  // Désinfection
  const fc = num(v.fc), ao = num(v.ao), orp = num(v.orp);
  const fcMin = o.bands?.fc?.g?.[0] ?? 1;
  let dis = 0, disWhy = 'Désinfection suffisante';
  if (kind === 'oxygen') {
    if (ao !== null && ao < 5) { dis = 35 * (1 - ao / 5); disWhy = `Oxygène actif bas (${fr(ao)} mg/L)`; }
  } else if (fc !== null) {
    if (fc < fcMin) { dis = 35 * (1 - fc / fcMin); disWhy = `Chlore libre sous la cible (${fr(fc)} < ${fr(fcMin)} mg/L)`; }
  } else if (orp !== null && orp < 650) { dis = clamp((650 - orp) / 3, 0, 35); disWhy = `Redox bas (${fr(orp)} mV)`; }
  else { dis = 10; disWhy = 'Désinfectant non mesuré récemment'; }
  add('disinfection', 'Désinfection', dis, 35, disWhy);
  // Phosphates
  const phos = num(v.phos);
  add('phosphates', 'Phosphates', phos === null ? 0 : phos <= 100 ? 0 : 5 + 20 * clamp((phos - 100) / 900, 0, 1), 25,
    phos === null ? 'Non mesurés' : phos <= 100 ? 'Bas' : `${Math.round(phos)} ppb : nourriture des algues`);
  // Chaleur (eau)
  const temp = num(v.temp);
  const coverOn = !!o.cover?.on, opaque = !!o.cover?.opaque;
  const lightCut = coverOn && opaque ? 0.4 : 1; // bâche noire posée : photosynthèse bloquée
  add('heat', 'Chaleur de l\'eau', temp === null ? 0 : (temp >= 30 ? 15 : temp >= 28 ? 12 : temp >= 25 ? 7 : temp >= 20 ? 3 : 0) * lightCut, 15,
    temp === null ? 'Non mesurée' : `${fr(temp)} °C${coverOn && opaque ? ' (bâche opaque posée : effet réduit)' : ''}`);
  // Soleil et chaleur annoncés
  const days = (o.days || []).slice(0, 3);
  const hot = days.filter((d) => num(d.tmax) !== null && d.tmax >= 28).length;
  const sunny = days.filter((d) => (num(d.uv) !== null && d.uv >= 7) || (num(d.radiation) !== null && d.radiation >= 20)).length;
  let sun = (hot * 2 + sunny * 2) * lightCut;
  if (o.shelter?.present && o.shelter.closed && hot) sun += 3; // effet de serre
  add('forecast', 'Météo à venir', sun, 10,
    !days.length ? 'Prévisions indisponibles' : `${hot} jour(s) chaud(s), ${sunny} jour(s) très ensoleillé(s)${o.shelter?.present && o.shelter.closed && hot ? ', abri fermé' : ''}${coverOn && opaque ? ' ; bâche opaque posée' : ''}`);
  // Filtration
  const need = num(o.filtration?.needed), plan = num(o.filtration?.planned);
  add('filtration', 'Filtration', need !== null && plan !== null && plan < need ? 10 * (1 - plan / need) : 0, 10,
    need === null || plan === null ? 'Non évaluée' : plan < need ? `${fr(plan)} h prévues pour ${fr(need)} h conseillées` : 'Durée suffisante');
  // Dernier traitement choc
  const ds = num(o.daysSinceShock);
  add('shock', 'Dernier choc', ds === null ? 2 : ds > 21 ? 5 : ds > 14 ? 3 : 0, 5, ds === null ? 'Aucun choc noté' : `il y a ${ds} j`);
  const score = clamp(f.reduce((s, x) => s + x.points, 0), 0, 100);
  const level = score >= 40 ? 'high' : score >= 20 ? 'medium' : 'low';
  const top = [...f].sort((a, b) => b.points - a.points)[0];
  return { score, level, factors: f, main: top && top.points > 0 ? top : null, actions: algaeActions(f, o, level) };
}

export const RISK = { low: { label: 'Faible', level: 'ok' }, medium: { label: 'Moyen', level: 'warn' }, high: { label: 'Élevé', level: 'bad' } };

function algaeActions(f, o, level) {
  const by = Object.fromEntries(f.map((x) => [x.key, x.points]));
  const out = [];
  if (by.disinfection >= 10) out.push('Remonter le désinfectant dans sa plage (voir les conseils).');
  if (by.phosphates >= 10) out.push('Traiter les phosphates (anti-phosphates au lanthane), puis laver le filtre.');
  if (by.filtration >= 3) out.push('Allonger la filtration au niveau conseillé.');
  if ((by.forecast >= 4 || by.heat >= 7) && o.shelter?.present && o.shelter.closed) out.push('Aérer l\'abri aux heures chaudes (effet de serre).');
  if ((by.forecast >= 4 || by.heat >= 7) && o.cover && !o.cover.on && o.cover.opaque) out.push('Reposer la bâche opaque quand le bassin n\'est pas utilisé : elle bloque la lumière dont les algues ont besoin.');
  if (level !== 'low' && by.shock >= 3) out.push('Prévoir un traitement choc préventif, le soir, filtration en marche.');
  if (!out.length) out.push(level === 'low' ? 'Rien de particulier : continuer l\'entretien courant.' : 'Surveiller l\'eau et remesurer dans 48 h.');
  return out;
}

/** Sous-note 0–100 à partir des couleurs de plage (vert 100, orange 60, rouge 20). */
const colorScore = (c) => (c === 'green' ? 100 : c === 'orange' ? 60 : c === 'red' ? 20 : null);
const avg = (xs) => { const a = xs.filter((x) => x !== null); return a.length ? Math.round(a.reduce((s, x) => s + x, 0) / a.length) : null; };

/**
 * Note de santé globale et sous-notes. latest : { param: { value, color } }.
 * @returns { score, level, parts: [{ key, label, score }] } ; score null si rien de mesuré.
 */
export function healthScore(latest, { taylor: t, risk } = {}) {
  const c = (k) => colorScore(latest?.[k]?.color);
  const disinfection = avg([c('fc'), c('ao'), c('orp'), c('cc')]);
  const balance = avg([c('ph'), c('ta'), t && t.lsi !== null ? (t.verdict === 'balanced' ? 100 : Math.abs(t.lsi) > 0.6 ? 20 : 60) : null]);
  const clarity = avg([c('turb'), c('phos'), c('cc')]);
  const algae = risk ? 100 - risk.score : null;
  const parts = [
    { key: 'disinfection', label: 'Désinfection', score: disinfection },
    { key: 'balance', label: 'Équilibre', score: balance },
    { key: 'clarity', label: 'Clarté', score: clarity },
    { key: 'algae', label: 'Algues', score: algae },
  ];
  const weights = { disinfection: 0.35, balance: 0.25, clarity: 0.15, algae: 0.25 };
  const known = parts.filter((p) => p.score !== null);
  if (!known.some((p) => p.key !== 'algae')) return { score: null, level: 'none', parts };
  const w = known.reduce((s, p) => s + weights[p.key], 0);
  const score = Math.round(known.reduce((s, p) => s + p.score * weights[p.key], 0) / w);
  return { score, level: score >= 80 ? 'ok' : score >= 55 ? 'warn' : 'bad', parts };
}

/** État de l'eau pour l'illustration : limpide, voilée, verte. */
export function waterLook(score, risk) {
  if (score === null || score === undefined) return 'unknown';
  if (risk && risk.level === 'high' && score < 55) return 'green';
  return score >= 80 ? 'clear' : score >= 55 ? 'hazy' : 'green';
}

/** Pire couleur d'une liste de mesures d'une journée (pour le calendrier de saison). */
export function worstColor(colors) {
  if (colors.includes('red')) return 'red';
  if (colors.includes('orange')) return 'orange';
  if (colors.includes('green')) return 'green';
  return null;
}

/** Points d'une mini-courbe (SVG) : [{t, v}] → chemin "M x,y L …" dans w × h. */
export function sparkPath(points, w = 80, h = 22) {
  const p = points.filter((x) => num(x.v) !== null);
  if (p.length < 2) return '';
  const t0 = p[0].t, t1 = p[p.length - 1].t;
  const vs = p.map((x) => x.v), lo = Math.min(...vs), hi = Math.max(...vs);
  const sx = (t) => (t1 === t0 ? w / 2 : ((t - t0) / (t1 - t0)) * (w - 2) + 1);
  const sy = (v) => (hi === lo ? h / 2 : h - 2 - ((v - lo) / (hi - lo)) * (h - 4));
  return p.map((x, i) => `${i ? 'L' : 'M'}${round(sx(x.t), 1)},${round(sy(x.v), 1)}`).join(' ');
}

/** Tendance : +1 en hausse, −1 en baisse, 0 stable (écart relatif > 5 % entre la 1re et la dernière valeur). */
export function trend(points) {
  const p = points.filter((x) => num(x.v) !== null);
  if (p.length < 2) return 0;
  const a = p[0].v, b = p[p.length - 1].v;
  const scale = Math.max(Math.abs(a), Math.abs(b), 1e-9);
  return Math.abs(b - a) / scale < 0.05 ? 0 : b > a ? 1 : -1;
}
