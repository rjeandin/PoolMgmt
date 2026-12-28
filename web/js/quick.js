// Saisie rapide en une phrase (« pH 7,3 eau 26 ajout 1 L oxygène actif ») : analyse locale, sans IA.
import { PARAM } from './params.js';

const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[−–]/g, '-');
const num = (s) => Number(String(s).replace(',', '.'));

// Mots qui annoncent une valeur, du plus long au plus court (« chlore total » avant « chlore »).
const VALUE_WORDS = [
  ['acide cyanurique', 'cya'], ['durete calcique', 'ch'], ['durete totale', 'th'], ['chlore combine', null], ['chlore libre', 'fc'], ['chlore total', 'tc'],
  ['oxygene actif', 'ao'], ['temperature', 'temp'], ['phosphates', 'phos'], ['phosphate', 'phos'], ['stabilisant', 'cya'], ['alcalinite', 'ta'],
  ['turbidite', 'turb'], ['calcium', 'ch'], ['oxygene', 'ao'], ['durete', 'th'], ['chlore', 'fc'], ['cuivre', 'cu'], ['brome', 'br'],
  ['redox', 'orp'], ['temp', 'temp'], ['stab', 'cya'], ['phos', 'phos'], ['eau', 'temp'], ['fcl', 'fc'], ['tcl', 'tc'], ['cya', 'cya'], ['tac', 'ta'],
  ['orp', 'orp'], ['sel', 'salt'], ['fer', 'fe'], ['ph', 'ph'], ['cl', 'fc'], ['fc', 'fc'], ['tc', 'tc'], ['ta', 'ta'], ['th', 'th'], ['ch', 'ch'],
];
// Mots qui désignent un produit, par catégorie.
const PRODUCT_WORDS = {
  ph_minus: ['ph moins', 'ph -', 'ph-', 'moins'],
  ph_plus: ['ph plus', 'ph +', 'ph+', 'plus'],
  chlorine_calhypo: ['hypochlorite', 'calhypo', 'choc non stabilise'],
  chlorine_shock: ['dichlore', 'chlore choc', 'choc'],
  chlorine_slow: ['trichlore', 'galets', 'galet', 'chlore lent'],
  chlorine_liquid: ['chlore liquide', 'javel', 'chlore'],
  active_oxygen_activator: ['activateur'],
  active_oxygen: ['oxygene actif', 'oxygene', 'o2'],
  alkalinity_plus: ['tac plus', 'tac+', 'bicarbonate', 'tac'],
  algaecide: ['anti-algues', 'anti algues', 'antialgues', 'algicide'],
  flocculant: ['floculant'],
  phosphate_remover: ['anti-phosphates', 'anti phosphates', 'antiphosphates', 'lanthane', 'phosphates'],
  sequestrant: ['sequestrant', 'anti-calcaire', 'anticalcaire'],
};
const UNITS = { ml: 'mL', l: 'L', litre: 'L', litres: 'L', g: 'g', kg: 'kg', galet: 'galet', galets: 'galet', dose: 'dose', doses: 'dose' };
const FORM_OF_UNIT = { mL: 'liquid', L: 'liquid', g: 'powder', kg: 'powder', galet: 'tablet' };
const STOP = new Set(['ajout', 'ajoute', 'ajouter', 'de', 'd', 'du', 'des', 'et', 'avec', 'a', 'le', 'la', 'les', 'mis', 'mise', 'verse', 'puis', 'en', '+', '=', ':']);
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Trouve le produit du catalogue désigné par un texte libre. */
function findProduct(text, unit, products) {
  const t = norm(text).trim();
  if (!t) return null;
  const live = (products || []).filter((p) => !p.deleted);
  const form = FORM_OF_UNIT[unit];
  const pick = (list) => list.find((p) => p.form === form) || list[0] || null;
  // 1. Nom du produit contenu dans le texte, ou l'inverse.
  const byName = live.filter((p) => { const n = norm(p.name); return n && (t.includes(n) || (t.length >= 3 && n.includes(t))); });
  if (byName.length) return pick(byName);
  // 2. Mots-clés de catégorie, du plus long au plus court.
  const pairs = Object.entries(PRODUCT_WORDS).flatMap(([cat, words]) => words.map((w) => [w, cat])).sort((a, b) => b[0].length - a[0].length);
  for (const [w, cat] of pairs) {
    if (!t.includes(w)) continue;
    const hit = pick(live.filter((p) => p.category === cat));
    if (hit) return hit;
  }
  return null;
}

/**
 * @returns {{ values: Object<string, number>, qualifiers: Object<string, '<'|'>'>, treatments: [{product_id, product_name, quantity, unit, text}], unknown: string[] }}
 */
export function parseQuick(text, products) {
  let s = ` ${norm(text)} `;
  const out = { values: {}, qualifiers: {}, treatments: [], unknown: [] };
  if (!s.trim()) return out;
  const blank = (from, len) => { s = s.slice(0, from) + ' '.repeat(len) + s.slice(from + len); };
  const N = '(\\d+(?:[.,]\\d+)?)';
  // 0. Phosphates en mg/L (Scuba3s) : convertis en ppb (× 1000).
  for (const m of [...s.matchAll(new RegExp(`(^|[^a-z0-9+-])(phosphates?|phos)\\s*[=:]?\\s*([<>])?\\s*${N}\\s*mg\\s*/?\\s*l(?![a-z])`, 'g'))]) {
    const v = Math.round(num(m[4]) * 1000 * 1000) / 1000;
    if (v > PARAM.phos.max) out.unknown.push(`Phosphates ${m[4]} mg/L : hors plage`);
    else { out.values.phos = v; if (m[3]) out.qualifiers.phos = m[3]; }
    blank(m.index + m[1].length, m[0].length - m[1].length);
  }
  // 1. Traitements : quantité + unité + produit.
  const unitRe = Object.keys(UNITS).sort((a, b) => b.length - a.length).map(esc).join('|');
  const tre = new RegExp(`(\\+\\s*)?${N}\\s*(${unitRe})(?![a-z])\\s*(?:de\\s+|d')?([^,;+0-9]*?)(?=$|[,;+]|\\s+et\\s|\\s+\\d)`, 'g');
  for (const m of [...s.matchAll(tre)]) {
    const unit = UNITS[m[3]];
    const label = m[4].trim();
    const prod = findProduct(label, unit, products);
    if (prod) { out.treatments.push({ product_id: prod.id, product_name: prod.name, quantity: num(m[2]), unit, text: m[0].trim() }); blank(m.index, m[0].length); continue; }
    // Produit inconnu : seule la quantité est écartée, le reste peut être une valeur (« 1 L ph 7,3 »).
    out.unknown.push(`Produit non reconnu pour ${m[2]} ${m[3]}${label ? ` (« ${label} »)` : ''}`);
    const qtyLen = m[0].length - m[0].slice(m[0].indexOf(m[3]) + m[3].length).length;
    blank(m.index, qtyLen);
  }
  // 2. Température écrite « 26° » ou « 26 °C ».
  for (const m of [...s.matchAll(new RegExp(`(?:(?:eau|temperature|temp)\\s*[=:]?\\s*)?${N}\\s*°\\s*c?(?![a-z])`, 'g'))]) {
    const v = num(m[1]);
    if (v < PARAM.temp.min || v > PARAM.temp.max) out.unknown.push(`Température ${String(v).replace('.', ',')} : hors plage`);
    else out.values.temp = v;
    blank(m.index, m[0].length);
  }
  // 3. Valeurs : mot-clé puis nombre.
  const kw = VALUE_WORDS.map(([w]) => esc(w)).join('|');
  // « stabilisant <20 » : valeur sous la limite de l'appareil, gardée avec sa marque.
  const vre = new RegExp(`(^|[^a-z0-9+-])(${kw})\\s*[=:]?\\s*([<>])?\\s*${N}`, 'g');
  for (const m of [...s.matchAll(vre)]) {
    const key = VALUE_WORDS.find(([w]) => w === m[2])[1];
    const v = num(m[4]);
    const p = key && PARAM[key];
    if (!p) out.unknown.push(`« ${m[2]} » est calculé : non saisi`);
    else if (v < p.min || v > p.max) out.unknown.push(`${p.label} ${String(v).replace('.', ',')} : hors plage (${p.min} à ${p.max})`);
    else { out.values[key] = v; if (m[3]) out.qualifiers[key] = m[3]; else delete out.qualifiers[key]; }
    blank(m.index + m[1].length, m[0].length - m[1].length);
  }
  // 4. Ce qui reste : mots non compris.
  const left = s.split(/[\s,;]+/).filter((w) => w && !STOP.has(w) && !/^[°c]+$/.test(w));
  if (left.length) out.unknown.push(`Non compris : ${left.join(' ')}`);
  return out;
}
