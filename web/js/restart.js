// Remise en service guidée : plan jour par jour, doses calculées pour le volume du bassin.
// Règles fixes et explicables ; la notice du produit fait foi.
import { computeAdvice, niceQuantity, DOSES } from './advice.js';
import { chlorineKind } from './health.js';

const fmt = (x) => String(Math.round(x * 10) / 10).replace('.', ',');
const qty = (q, unit) => { const n = niceQuantity(q, unit); return `${fmt(n.quantity)} ${n.unit}`; };
const asDose = (products, cat, q, unit) => { const p = pick(products, cat); const n = niceQuantity(q, unit); return { category: cat, product_id: p ? p.id : '', product_name: p ? p.name : '', quantity: n.quantity, unit: n.unit, reason: 'restart' }; };
const pick = (products, cat) => (products || []).find((p) => !p.deleted && p.category === cat) || null;
const stockOf = (products, cat) => (products || []).filter((p) => !p.deleted && p.category === cat);

/** Choc de remise en route : 10 mg/L de chlore (davantage si le stabilisant est élevé), ou la dose de la notice pour l'oxygène actif. */
export function shockDose(volume, regime, cya, products) {
  const V = Number(volume) || 0;
  const kind = chlorineKind(regime);
  if (!V) return null;
  if (kind === 'other') return { text: 'Dose de choc indiquée sur la notice de votre produit de traitement.' };
  if (kind === 'oxygen') return { text: 'Dose « choc » ou « mise en route » indiquée sur la notice de votre oxygène actif (souvent le double de la dose hebdomadaire), avec l\'activateur.', category: 'active_oxygen' };
  const target = Math.max(10, cya ? Math.round(cya * 0.4) : 0);
  if (kind === 'stabilized') {
    const d = DOSES.chlorine_shock;
    return { target, category: 'chlorine_shock', dose: asDose(products, 'chlorine_shock', d.perM3 * V * target, d.unit), text: `${qty(d.perM3 * V * target, d.unit)} de ${d.label} pour viser ${target} mg/L.`, warn: 'Le dichlore ajoute du stabilisant (environ 0,9 ppm par mg/L de chlore).' };
  }
  const cat = pick(products, 'chlorine_calhypo') && !pick(products, 'chlorine_liquid') ? 'chlorine_calhypo' : 'chlorine_liquid';
  const d = DOSES[cat];
  return { target, category: cat, dose: asDose(products, cat, d.perM3 * V * target, d.unit), text: `${qty(d.perM3 * V * target, d.unit)} de ${d.label} pour viser ${target} mg/L.` };
}

/**
 * @param o { volume, regime, latest, bands, products, equipment, season, threshold, products }
 * @returns [{ id, day, title, steps: [{ id, title, text, warn?, action?, prefill? }] }]
 *   action : 'measure' | 'treatment' (avec prefill, la dose) | 'season'
 */
export function restartPlan(o) {
  const V = Number(o.volume) || 0;
  const eq = o.equipment || {};
  const has = (k) => eq[k] && eq[k].subtype && eq[k].subtype !== 'none';
  const L = o.latest || {};
  const val = (k) => (typeof L[k]?.value === 'number' ? L[k].value : null);
  const kind = chlorineKind(o.regime);
  const threshold = o.threshold ?? 12;
  const temp = val('temp');
  const geo = eq.cover?.subtype === 'bubble_opaque' || eq.cover?.subtype === 'bubble';

  // Stock : produits utiles à la remise en route.
  const needed = [['ph_minus', 'pH−'], ['alkalinity_plus', 'TAC+'],
    kind === 'oxygen' ? ['active_oxygen', 'Oxygène actif'] : kind === 'stabilized' ? ['chlorine_shock', 'Chlore choc stabilisé'] : ['chlorine_liquid', 'Chlore liquide (ou choc non stabilisé)']];
  const missing = needed.filter(([cat]) => {
    const list = stockOf(o.products, cat).concat(cat === 'chlorine_liquid' ? stockOf(o.products, 'chlorine_calhypo') : []);
    return !list.length || list.every((p) => p.stock_qty !== '' && p.stock_qty != null && Number(p.stock_qty) <= 0);
  }).map(([, l]) => l);

  // Corrections d'après la dernière analyse (même moteur que les conseils de l'accueil).
  const advice = computeAdvice({ latest: L, bands: o.bands, regime: o.regime, volume: V, products: o.products, season: 'restart', days: null });
  const fix = (param) => advice.filter((a) => a.param === param && (a.level === 'red' || a.level === 'orange'));
  const doseText = (a) => (a.dose && a.dose.quantity > 0 ? ` Dose : ${fmt(a.dose.quantity)} ${a.dose.unit}${a.dose.product_name ? ` de ${a.dose.product_name}` : ''}.` : '');
  const fromAdvice = (param, id, okText) => {
    const list = fix(param);
    if (!list.length) return [{ id, title: okText.title, text: okText.text }];
    return list.map((a, i) => ({ id: i ? `${id}_${i}` : id, title: a.title, text: `${a.text}${doseText(a)}`, action: a.dose ? 'treatment' : undefined, prefill: a.dose && { ...a.dose, reason: 'restart' } }));
  };
  const shock = shockDose(V, o.regime, val('cya'), o.products);

  return [
    { id: 'before', day: 'Avant de commencer', title: 'Préparer', steps: [
      { id: 'temp', title: `Eau à ${threshold} °C ou plus`, text: temp === null ? 'Aucun relevé de température : mesurez l\'eau avant de redémarrer.' : `Dernier relevé : ${fmt(temp)} °C${temp < threshold ? ' : encore un peu tôt, les algues redémarrent dès que l\'eau se réchauffe, mais la filtration est inutile en dessous.' : '.'}`, action: 'measure' },
      { id: 'stock', title: 'Produits en stock', text: missing.length ? `À prévoir : ${missing.join(', ')}.` : 'Les produits nécessaires sont en stock.', warn: missing.length ? 'Achetez-les avant de remettre en route.' : undefined },
    ] },
    { id: 'day1', day: 'Jour 1', title: 'Remettre en route', steps: [
      { id: 'cover', title: 'Retirer et nettoyer la bâche', text: geo ? 'Rincez la bâche à bulles à l\'eau claire, laissez-la sécher bulles en dessous puis enroulez-la à l\'ombre : le soleil l\'abîme hors de l\'eau.' : 'Retirez la couverture, nettoyez-la et rangez-la au sec.' },
      { id: 'level', title: 'Remettre le niveau d\'eau', text: 'Niveau au milieu du skimmer (bloc filtrant Desjoyaux : au repère de la façade).' },
      { id: 'filter_block', title: 'Remettre en eau le bloc de filtration', text: 'Réinstallez la poche ou le filtre propre, remettez en eau et purgez l\'air de la pompe, remettez le courant, vérifiez qu\'il n\'y a pas de fuite.' },
      { id: 'clean', title: 'Nettoyer le bassin', text: has('robot') ? 'Passez le robot (ou l\'aspirateur), brossez les parois et la ligne d\'eau, videz les paniers.' : 'Aspirez le fond, brossez les parois et la ligne d\'eau, videz les paniers.' },
      { id: 'filter_24', title: 'Filtration en continu', text: 'Laissez la filtration tourner 24 h sur 24 jusqu\'au jour 3.' },
      { id: 'analysis', title: 'Analyse complète', text: 'pH, TAC, chlore ou oxygène, stabilisant, phosphates et dureté (SpinTouch ou bandelette). Les corrections ci-dessous se mettent à jour après la mesure.', action: 'measure' },
    ] },
    { id: 'day2', day: 'Jour 1 à 2', title: 'Équilibrer l\'eau', steps: [
      ...fromAdvice('ta', 'ta', { title: 'TAC', text: val('ta') === null ? 'Mesurez le TAC : à corriger en premier s\'il est sous 80 ppm.' : `TAC ${fmt(val('ta'))} ppm : rien à corriger.` }),
      ...fromAdvice('ph', 'ph', { title: 'pH', text: val('ph') === null ? 'Mesurez le pH : visez 7,0 à 7,2 avant le choc.' : `pH ${fmt(val('ph'))} : rien à corriger.` }),
      ...fromAdvice('phos', 'phos', { title: 'Phosphates', text: val('phos') === null ? 'Mesurez les phosphates : au-delà de 100 ppb, un anti-phosphates (lanthane) limite le retour des algues. Évitez les séquestrants à base de phosphonates.' : `Phosphates ${fmt(val('phos'))} ppb : rien à corriger.` }),
      ...(kind === 'unstabilized' && val('cya') > 30 ? [{ id: 'cya', title: 'Stabilisant trop haut', text: `Stabilisant ${fmt(val('cya'))} ppm pour un traitement non stabilisé : renouvelez une partie de l'eau (environ ${Math.round((1 - 20 / val('cya')) * 100)} % pour revenir à 20 ppm).` }] : []),
    ] },
    { id: 'day3', day: 'Jour 2', title: 'Traitement choc', steps: [
      { id: 'shock', title: 'Choc de remise en route, le soir', text: shock ? `${shock.text} Versez devant un refoulement, filtration en marche, bâche retirée.` : 'Renseignez le volume du bassin (Piscine → Volume) pour obtenir la dose.', warn: shock?.warn, action: shock?.dose ? 'treatment' : undefined, prefill: shock?.dose },
    ] },
    { id: 'day4', day: 'Jour 3 à 4', title: 'Contrôler', steps: [
      { id: 'check', title: kind === 'oxygen' ? 'Contrôle de l\'oxygène et du pH' : 'Contrôle du chlore et du pH', text: kind === 'oxygen' ? 'Mesurez l\'oxygène actif et le pH ; l\'eau doit être limpide.' : 'Le chlore libre doit être redescendu dans sa plage (1 à 3 mg/L) et l\'eau limpide. Si elle reste trouble, filtrez encore 24 h et lavez le filtre.', action: 'measure' },
      ...(has('ph_regulation') ? [{ id: 'regul', title: 'Remettre la régulation du pH en marche', text: 'Étalonnez la sonde (solutions pH 7 puis pH 4), vérifiez le bidon de pH− et l\'injecteur, puis réglez la consigne sur 7,2.' }] : []),
      { id: 'probe', title: 'Sonde iopool', text: 'Sortez la sonde du mode hivernage dans l\'application iopool et remettez-la à l\'eau ; ses relevés reviendront dans PoolMgmt chaque heure.' },
    ] },
    { id: 'day5', day: 'Jour 5 à 7', title: 'Retour à la normale', steps: [
      { id: 'filter_normal', title: 'Filtration normale', text: `Revenez à la durée conseillée sur l'accueil (température de l'eau ÷ 2${temp !== null && temp >= threshold ? `, soit environ ${Math.round(temp / 2)} h aujourd'hui` : ''}), placée dans les heures creuses.` },
      ...(has('heat_pump') ? [{ id: 'heat_pump', title: 'Pompe à chaleur', text: 'Vérifiez le débit d\'eau et remettez la pompe à chaleur en marche, bâche posée la nuit pour garder les calories.' }] : []),
      ...(has('robot') ? [{ id: 'robot', title: 'Robot', text: 'Reprogrammez les passages du robot (Piscine → Tâches).' }] : []),
      { id: 'routine', title: 'Traitement d\'entretien', text: kind === 'oxygen' ? 'Reprenez la dose hebdomadaire d\'oxygène actif.' : kind === 'stabilized' ? 'Reprenez les galets dans le skimmer ou le diffuseur.' : 'Reprenez le chlore liquide (ou la pompe doseuse) pour garder 1 à 3 mg/L.' },
      { id: 'in_service', title: 'Passer la piscine « En service »', text: 'Les tâches de saison reprennent à partir d\'aujourd\'hui.', action: 'season' },
    ] },
  ];
}

/** Nombre d'étapes faites sur le total, pour la barre d'avancement. */
export function progressOf(plan, done) {
  const ids = plan.flatMap((p) => p.steps.map((s) => s.id));
  const set = new Set(done || []);
  return { done: ids.filter((id) => set.has(id)).length, total: ids.length };
}
