// Conseils et dosages déterministes (spec § 6.5). Pas d'IA : règles fixes, explicables.
import { qualifiedValue } from './params.js';
// Les doses sont des repères pour un produit courant ; la notice du produit fait foi.

/** Doses de référence : quantité pour 10 m³ et pour un pas de correction. */
export const DOSES = {
  ph_minus_liquid: { per10m3: 100, unit: 'mL', step: 0.1, label: 'pH− liquide' },
  ph_minus_powder: { per10m3: 150, unit: 'g', step: 0.1, label: 'pH− poudre' },
  ph_plus: { per10m3: 100, unit: 'g', step: 0.1, label: 'pH+' },
  alkalinity_plus: { perM3: 17, unit: 'g', step: 10, label: 'TAC+' },
  chlorine_shock: { perM3: 1.8, unit: 'g', step: 1, label: 'Chlore choc stabilisé (dichlore 56 %)' },
  chlorine_liquid: { perM3: 8, unit: 'mL', step: 1, label: 'Chlore liquide non stabilisé (12,5 %)' },
  chlorine_calhypo: { perM3: 1.54, unit: 'g', step: 1, label: 'Chlore choc non stabilisé (hypochlorite de calcium 65 %)' },
};
const UNSTAB_REGIMES = ['chlorine_liquid', 'chlorine_dosing'];

/** Produit chloré adapté au traitement : non stabilisé si le traitement l'est, sinon dichlore. Quantité par m³ et par mg/L. */
function chlorineFor(products, regime, shock) {
  if (UNSTAB_REGIMES.includes(regime)) {
    const cat = shock && pickProduct(products, 'chlorine_calhypo') ? 'chlorine_calhypo' : 'chlorine_liquid';
    return { cat, ...DOSES[cat] };
  }
  return { cat: 'chlorine_shock', ...DOSES.chlorine_shock };
}
const PH_TARGET = 7.2;
const MAX_PH_STEP = 0.4; // au-delà, fractionner en plusieurs fois

const num = (x) => (typeof x === 'number' && Number.isFinite(x) ? x : null);

/** Arrondit une quantité et passe en L / kg au-delà de 1000. */
export function niceQuantity(q, unit) {
  if (q >= 1000 && (unit === 'mL' || unit === 'g')) return { quantity: Math.round(q / 100) / 10, unit: unit === 'mL' ? 'L' : 'kg' };
  const r = q >= 200 ? 50 : q >= 50 ? 10 : q >= 10 ? 5 : 1;
  return { quantity: Math.max(r, Math.round(q / r) * r), unit };
}

const pickProduct = (products, category, form) => {
  const live = (products || []).filter((p) => !p.deleted && p.category === category);
  return live.find((p) => !form || p.form === form) || live[0] || null;
};

function dose(products, category, form, rawQty, rawUnit, reason) {
  const p = pickProduct(products, category, form);
  const { quantity, unit } = niceQuantity(rawQty, rawUnit);
  return { category, product_id: p ? p.id : '', product_name: p ? p.name : '', quantity, unit, reason };
}

const fmtN = (x) => String(Math.round(x * 10) / 10).replace('.', ',');

/** Effet observé sur ce bassin (suivi après traitement) : facteur borné ×0,67 à ×1,5, dès 3 corrections. */
function observedFactor(effects, key, ref) {
  const e = effects?.[key];
  if (!e || e.n < 3 || !(e.per10m3 > 0)) return null;
  return { factor: Math.min(1.5, Math.max(0.67, e.per10m3 / ref)), n: e.n };
}
const tunedText = (f) => (f ? ` Dose ajustée d'après vos ${f.n} dernières corrections (×${fmtN(f.factor)}).` : '');

/**
 * @param o.latest   { ph: {value, color, taken_at}, ... } (getPoolDetails)
 * @param o.bands    plages effectives
 * @param o.regime   traitement en cours ('active_oxygen_liquid', 'chlorine_…', '' …)
 * @param o.volume   m³
 * @param o.products produits de la piscine
 * @param o.days     prévisions météo (facultatif)
 * @param o.season   'in_service' | 'winter_active' | 'winter' (passif) | 'restart'
 * @param o.now      ms (tests)
 * @returns [{ level: 'red'|'orange'|'info', param, title, text, dose? }] — rouges d'abord.
 */
export function computeAdvice(o) {
  const L = o.latest || {};
  const v = (k) => num(L[k]?.value);
  const color = (k) => L[k]?.color || null;
  const V = num(o.volume) || 0;
  const out = [];
  const push = (level, param, title, text, d, continuous) => out.push({ level, param, title, text, ...(d ? { dose: d } : {}), ...(continuous && level === 'red' ? { continuous: true } : {}) });
  const oxygen = o.regime === 'active_oxygen_liquid';
  const unstab = UNSTAB_REGIMES.includes(o.regime);
  const winter = o.season === 'winter' || o.season === 'winter_active';
  const now = o.now ?? Date.now();

  if (!V) push('info', 'volume', 'Volume du bassin inconnu', 'Renseignez le volume (Paramètres → Volume) pour obtenir les quantités de produit.');

  // pH
  const ph = v('ph');
  if (ph !== null && ph > 7.4) {
    const delta = Math.min(ph - PH_TARGET, MAX_PH_STEP);
    const liquid = (o.products || []).some((p) => !p.deleted && p.category === 'ph_minus' && p.form === 'liquid');
    const ref = liquid ? DOSES.ph_minus_liquid : DOSES.ph_minus_powder;
    const tf = observedFactor(o.effects, liquid ? 'ph_minus_liquid' : 'ph_minus_powder', ref.per10m3);
    const d = V ? dose(o.products, 'ph_minus', liquid ? 'liquid' : 'powder', ref.per10m3 * (tf?.factor ?? 1) * (V / 10) * (delta / ref.step), ref.unit, 'catch_up') : null;
    const split = ph - PH_TARGET > MAX_PH_STEP ? ' Écart important : faites une première dose, filtrez 6 h, remesurez, puis recommencez.' : '';
    push(color('ph') === 'red' ? 'red' : 'orange', 'ph', `pH trop haut (${fmtN(ph)})`,
      `Ajouter du pH− pour revenir vers ${fmtN(PH_TARGET)}, filtration en marche, devant un refoulement.${split}${tunedText(tf)} Un pH haut réduit fortement l'efficacité du désinfectant et favorise le calcaire et les algues.`, d);
  } else if (ph !== null && ph < 7.0) {
    const delta = Math.min(PH_TARGET - ph, MAX_PH_STEP);
    const tf = observedFactor(o.effects, 'ph_plus_powder', DOSES.ph_plus.per10m3);
    const d = V ? dose(o.products, 'ph_plus', null, DOSES.ph_plus.per10m3 * (tf?.factor ?? 1) * (V / 10) * (delta / 0.1), 'g', 'catch_up') : null;
    push(color('ph') === 'red' ? 'red' : 'orange', 'ph', `pH trop bas (${fmtN(ph)})`,
      `Ajouter du pH+ pour revenir vers ${fmtN(PH_TARGET)}.${tunedText(tf)} Vérifiez d'abord le TAC : s'il est bas, corrigez-le en premier, le pH sera plus stable.`, d);
  }

  // TAC
  const ta = v('ta');
  if (ta !== null && ta < 80) {
    const d = V ? dose(o.products, 'alkalinity_plus', null, DOSES.alkalinity_plus.perM3 * V * ((100 - ta) / 10), 'g', 'catch_up') : null;
    push(color('ta') === 'red' ? 'red' : 'orange', 'ta', `TAC trop bas (${fmtN(ta)} ppm)`,
      "Ajouter du TAC+ (bicarbonate de sodium) pour viser 100 ppm, en deux fois si la dose est importante. Un TAC bas rend le pH instable.", d);
  } else if (ta !== null && ta > 150) {
    push(color('ta') === 'red' ? 'red' : 'orange', 'ta', `TAC trop haut (${fmtN(ta)} ppm)`,
      "Baisser le TAC avec du pH− en plusieurs fois (pH vers 7,0) puis aérer l'eau (cascade, jets) pour faire remonter le pH sans remonter le TAC.");
  }

  // Désinfection
  const fc = v('fc');
  const cc = v('cc');
  if (!oxygen && fc !== null && o.bands?.fc) {
    const [gLo, gHi] = o.bands.fc.g;
    const shock = o.bands.fc.o[1];
    if (gLo !== null && fc < gLo) {
      // Viser le bas de la plage verte (un quart de la plage), pas son milieu : moins de produit.
      const target = Math.round((gHi !== null ? gLo + (gHi - gLo) / 4 : gLo) * 10) / 10;
      const ch = chlorineFor(o.products, o.regime, false);
      const d = V && target > fc ? dose(o.products, ch.cat, null, ch.perM3 * V * (target - fc), ch.unit, 'catch_up') : null;
      const extra = unstab ? ' Chlore non stabilisé : il agit vite mais se dégrade à la lumière ; à doser plus souvent (abri fermé ou bâche posée, il dure plus longtemps).'
        : ` Vérifiez aussi la consommation des galets.${(v('cya') ?? 0) > 75 ? ' Stabilisant déjà trop haut : préférez un chlore non stabilisé (la dose indiquée est celle du dichlore).' : ''}`;
      push(color('fc') === 'red' ? 'red' : 'orange', 'fc', `Chlore libre trop bas (${fmtN(fc)} mg/L)`,
        `Remonter le chlore libre vers ${fmtN(target)} mg/L. Ajouter le soir, filtration en marche.${extra}`, d, true);
    } else if (shock !== null && fc > shock) {
      push('red', 'fc', `Chlore libre très haut (${fmtN(fc)} mg/L)`, "Ne plus ajouter de chlore ; retirer les galets ; baignade déconseillée jusqu'au retour dans la plage. Le soleil et l'aération le font baisser.");
    }
  }
  if (cc !== null && cc > 0.2) {
    const level = cc > 0.5 ? 'red' : 'orange';
    if (oxygen) {
      push(level, 'cc', `Chloramines (${fmtN(cc)} mg/L)`, "Faire une dose choc d'oxygène actif avec activateur (selon la notice), filtration continue 24 h, bâche retirée et abri aéré.", null, true);
    } else {
      const raise = Math.max(0, cc * 10 - (fc || 0));
      const ch = chlorineFor(o.products, o.regime, true);
      const d = V && raise > 0 ? dose(o.products, ch.cat, null, ch.perM3 * V * raise, ch.unit, 'shock') : null;
      push(level, 'cc', `Chloramines (${fmtN(cc)} mg/L)`, `Chloration choc : monter le chlore libre à environ 10 × les chloramines (${fmtN(cc * 10)} mg/L), le soir, filtration continue 24 h, abri ouvert.`, d, true);
    }
  }
  if (!oxygen && v('orp') !== null && v('orp') < 650 && !out.some((a) => a.param === 'fc')) {
    push(color('orp') === 'red' ? 'red' : 'orange', 'orp', `Redox bas (${fmtN(v('orp'))} mV)`, "Le pouvoir désinfectant est faible : vérifiez le chlore libre, le pH et le stabilisant (un CYA élevé fait chuter le redox).");
  }

  // Stabilisant
  const cya = v('cya');
  const cyaMax = unstab ? 20 : (o.bands?.cya?.g?.[1] ?? 50);
  const cyaHigh = unstab ? 20 : 75;
  if (cya !== null && cya > cyaHigh && !oxygen) {
    const pct = Math.round((1 - cyaMax / cya) * 100);
    const m3 = V ? ` (environ ${Math.round((V * pct) / 100)} m³)` : '';
    push(color('cya') === 'red' ? 'red' : 'orange', 'cya', `Stabilisant trop haut (${fmtN(cya)} ppm)`,
      `Seule une dilution le fait baisser : renouveler environ ${pct} % de l'eau${m3} pour revenir vers ${cyaMax} ppm.` +
      (unstab ? ' Votre traitement est au chlore non stabilisé : ce stabilisant vient de produits stabilisés (galets, dichlore) à ne plus utiliser.'
        : ' En attendant, éviter le chlore stabilisé (galets trichlore, dichlore) et préférer un chlore non stabilisé.'));
  } else if (cya !== null && qualifiedValue(cya, L.cya?.qualifier) < 20 && !oxygen && !unstab && !winter) {
    push('info', 'cya', `Stabilisant bas (${L.cya?.qualifier === '<' ? '<' : ''}${fmtN(cya)} ppm)`, "Sans stabilisant, le chlore est détruit en quelques heures par les UV. Sous abri fermé l'effet est limité ; à découvert, viser 30 ppm.");
  }

  // Phosphates
  const phos = v('phos');
  if (phos !== null && phos > 100) {
    push(phos > 500 ? 'red' : 'orange', 'phos', `Phosphates élevés (${Math.round(phos)} ppb)`,
      `Nourriture des algues : traiter avec un anti-phosphates au lanthane (selon la notice, pour ${V || '?'} m³), filtration continue puis lavage du filtre. Éviter les séquestrants à base de phosphonates, qui se dégradent en phosphates.`,
      { category: 'phosphate_remover', product_id: pickProduct(o.products, 'phosphate_remover')?.id || '', product_name: pickProduct(o.products, 'phosphate_remover')?.name || '', quantity: null, unit: 'mL', reason: 'catch_up' }, true);
  }

  // Dureté et équilibre
  const ch = v('ch');
  const lsi = v('lsi');
  if (lsi !== null && lsi > 0.3) {
    push(color('lsi') === 'red' ? 'red' : 'orange', 'lsi', `Eau entartrante (Langelier ${fmtN(lsi)})`, "Risque de dépôts de calcaire et d'eau laiteuse : garder le pH vers 7,0–7,2 et le TAC vers 80 ppm. Un séquestrant sans phosphonates peut aider.");
  } else if (lsi !== null && lsi < -0.3) {
    push(color('lsi') === 'red' ? 'red' : 'orange', 'lsi', `Eau agressive (Langelier ${fmtN(lsi)})`, "Risque de corrosion des pièces métalliques et du liner : remonter le TAC puis le pH dans le haut de leur plage.");
  } else if (ch !== null && ch > 400 && lsi === null) {
    push(color('ch') === 'red' ? 'red' : 'orange', 'ch', `Dureté calcique haute (${Math.round(ch)} ppm)`, "Garder le pH bas de plage (7,0–7,2). Seul un apport d'eau moins calcaire (eau de pluie) la fait baisser.");
  }

  // Turbidité
  const turb = v('turb');
  if (turb !== null && turb >= 1) {
    push(turb >= 2 ? 'red' : 'orange', 'turb', 'Eau trouble', "Filtration continue, lavage du filtre, puis vérifier chlore/oxygène et pH. Si l'eau reste trouble après 48 h : floculant, puis aspirer le dépôt vers l'égout.", null, true);
  }

  // Météo et risque d'algues (bassin en service)
  if (!winter && Array.isArray(o.days) && o.days.length) {
    const next = o.days.slice(0, 3);
    const hot = Math.max(...next.map((d) => d.tmax ?? -99));
    const storm = o.days.slice(0, 2).some((d) => d.code >= 95 || (d.rain ?? 0) >= 20);
    const temp = v('temp');
    if (hot >= 30 || (temp !== null && temp >= 28)) {
      const risk = phos !== null && phos > 100 ? ' Avec des phosphates élevés, le risque d\'algues est fort.' : '';
      const cl = chlorineFor(o.products, o.regime, false);
      const cat = oxygen ? 'active_oxygen' : cl.cat;
      const prod = pickProduct(o.products, cat);
      push('orange', 'weather', `Chaleur (${Math.round(Math.max(hot, temp ?? -99))} °C)`,
        `Prévenir les algues : ${oxygen ? "dose d'entretien d'oxygène actif en plus" : 'garder le chlore libre en haut de plage'}, filtrer plus longtemps, aérer l'abri aux heures chaudes, brosser parois et escaliers.${risk}`,
        { category: cat, product_id: prod?.id || '', product_name: prod?.name || '', quantity: null, unit: oxygen || cl.unit === 'mL' ? 'L' : cl.unit, reason: 'preventive' });
    }
    if (storm) push('orange', 'weather', 'Orage ou forte pluie prévue', "Avant : fermer l'abri. Après : contrôler le pH (la pluie le fait varier) et faire un traitement préventif ; nettoyer les paniers.");
  }

  // Fraîcheur des mesures
  const last = ['ph', 'fc', 'ao', 'temp'].map((k) => L[k]?.taken_at).filter(Boolean).sort().pop();
  if (!winter) {
    if (!last) push('info', 'measure', 'Aucune mesure', 'Faites un premier relevé (pH, chlore ou oxygène actif, température).');
    else if (now - new Date(last).getTime() > 7 * 86400000) push('info', 'measure', 'Dernière mesure ancienne', 'Les conseils se basent sur un relevé de plus de 7 jours : refaites une mesure.');
  } else {
    push('info', 'season', 'Hivernage', "Bassin en hivernage : seules les valeurs anormales sont signalées. Relevez la température de temps en temps pour l'estimation de remise en service.");
  }

  const rank = { red: 0, orange: 1, info: 2 };
  const res = out.map((a, i) => ({ a, i })).sort((x, y) => rank[x.a.level] - rank[y.a.level] || x.i - y.i).map((x) => x.a);
  return winter ? res.filter((a) => a.level !== 'orange' || a.param === 'phos') : res;
}

/** Raison d'une filtration continue (eau à corriger) ou ''. */
export function continuousReason(advice) {
  const hit = advice.find((a) => a.continuous);
  return hit ? hit.title : '';
}
