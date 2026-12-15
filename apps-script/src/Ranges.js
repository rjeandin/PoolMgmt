// Paramètres de mesure, plages cibles et couleurs (spec §§ 5.3, 7.1).
// Même calcul que web/js/params.js : un test vérifie la parité.

/** [clé, libellé, unité, min, max, groupe] ; groupe main = visible d'emblée, calc = calculé. */
var PARAMS = [
  ['ph', 'pH', '', 0, 14, 'main'],
  ['fc', 'Chlore libre', 'mg/L', 0, 50, 'main'],
  ['temp', 'Température de l\'eau', '°C', -5, 45, 'main'],
  ['tc', 'Chlore total', 'mg/L', 0, 50, 'more'],
  ['cya', 'Stabilisant (CYA)', 'ppm', 0, 500, 'more'],
  ['orp', 'Redox (ORP)', 'mV', 0, 1200, 'more'],
  ['ao', 'Oxygène actif', 'mg/L', 0, 500, 'more'],
  ['ta', 'TAC', 'ppm', 0, 1000, 'more'],
  ['ch', 'Dureté calcique', 'ppm', 0, 2000, 'more'],
  ['th', 'Dureté totale (TH)', 'ppm', 0, 3000, 'more'],
  ['phos', 'Phosphates', 'ppb', 0, 50000, 'more'],
  ['salt', 'Sel', 'g/L', 0, 20, 'more'],
  ['cu', 'Cuivre', 'mg/L', 0, 10, 'more'],
  ['fe', 'Fer', 'mg/L', 0, 10, 'more'],
  ['br', 'Brome', 'mg/L', 0, 50, 'more'],
  ['turb', 'Turbidité (0 limpide à 3 trouble)', '', 0, 3, 'more'],
  ['cc', 'Chlore combiné', 'mg/L', 0, 50, 'calc'],
  ['lsi', 'Indice de Langelier', '', -5, 5, 'calc'],
];
var PARAM_INDEX = {};
PARAMS.forEach(function (p) { PARAM_INDEX[p[0]] = p; });

/** g = vert, o = orange (null = sans borne) ; hors orange = rouge. Sans plage : informatif. */
var DEFAULT_BANDS = {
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

function round1(x) { return Math.round(x * 10) / 10; }
function round2(x) { return Math.round(x * 100) / 100; }

/** Chlore libre selon le stabilisant : min 7,5 %, cible 11,5 %, choc 40 % du CYA (planchers 1 ; 1,5 ; 5). */
function fcBands(cya) {
  var c = Number(cya) || 0;
  var min = Math.max(1, round1(0.075 * c));
  var target = Math.max(1.5, round1(0.115 * c));
  var shock = Math.max(5, round1(0.4 * c));
  return { g: [target, round1(2 * target)], o: [min, shock] };
}

function inBand(v, r) { return (r[0] === null || v >= r[0]) && (r[1] === null || v <= r[1]); }

function classify(v, band) {
  if (!band || typeof v !== 'number' || !isFinite(v)) return null;
  if (inBand(v, band.g)) return 'green';
  if (inBand(v, band.o)) return 'orange';
  return 'red';
}

/** Valeurs calculées : chlore combiné (TC − FC) et indice de Langelier (formule de Carrier). */
function deriveValues(v) {
  var out = {};
  if (typeof v.fc === 'number' && typeof v.tc === 'number' && v.tc >= v.fc) out.cc = round2(v.tc - v.fc);
  if ([v.ph, v.temp, v.ch, v.ta].every(function (x) { return typeof x === 'number'; }) && v.ch > 0) {
    var alk = v.ta - (typeof v.cya === 'number' ? v.cya / 3 : 0);
    if (alk > 0) {
      var tds = typeof v.salt === 'number' && v.salt > 0 ? v.salt * 1000 + 1000 : 1000;
      var A = (Math.log10(tds) - 1) / 10;
      var B = -13.12 * Math.log10(v.temp + 273) + 34.55;
      var C = Math.log10(v.ch) - 0.4;
      var D = Math.log10(alk);
      out.lsi = round2(v.ph - ((9.3 + A + B) - (C + D)));
    }
  }
  return out;
}

/** Traitement principal en vigueur à une date (ISO). */
function treatmentAt(ctx, poolId, at) {
  var row = ctx.store.select('equipment', function (e) {
    return e.pool_id === poolId && e.kind === 'treatment' && e.valid_from <= at && (!e.valid_to || e.valid_to > at);
  })[0];
  return row ? row.subtype : '';
}

function targetOverrides(ctx, poolId) {
  var out = {};
  ctx.store.select('targets', function (t) { return t.pool_id === poolId; }).forEach(function (t) {
    var n = function (x) { return x === '' || x === null || x === undefined ? null : Number(x); };
    out[t.param] = { g: [n(t.green_min), n(t.green_max)], o: [n(t.orange_min), n(t.orange_max)], id: t.id };
  });
  return out;
}

/** Plages en vigueur pour une piscine à une date, compte tenu du CYA connu et du traitement. */
function effectiveBands(ctx, poolId, at, cya) {
  var bands = {};
  Object.keys(DEFAULT_BANDS).forEach(function (k) { bands[k] = DEFAULT_BANDS[k]; });
  var regime = treatmentAt(ctx, poolId, at);
  if (regime === 'active_oxygen_liquid') delete bands.fc; else bands.fc = fcBands(cya);
  // Stabilisant : cible selon le chlore utilisé (stabilisé ou non).
  if (regime === 'chlorine_tablets') bands.cya = { g: [30, 50], o: [20, 80] };
  if (regime === 'chlorine_liquid' || regime === 'chlorine_dosing') bands.cya = { g: [0, 20], o: [0, 40] };
  var over = targetOverrides(ctx, poolId);
  Object.keys(over).forEach(function (k) { bands[k] = { g: over[k].g, o: over[k].o }; });
  return { bands: bands, regime: regime, overrides: Object.keys(over) };
}

function setTarget(ctx, poolId, param, band) {
  requirePoolRole(ctx, poolId, 'admin');
  check(Object.prototype.hasOwnProperty.call(PARAM_INDEX, param), 'Paramètre inconnu');
  var existing = targetOverrides(ctx, poolId)[param];
  if (band === null || band === undefined) {
    if (existing) ctx.store.update('targets', existing.id, touched(ctx, { deleted: true }));
    audit(ctx, 'target.reset', poolId, param);
    return true;
  }
  var nums = [band.g && band.g[0], band.g && band.g[1], band.o && band.o[0], band.o && band.o[1]].map(function (x) {
    if (x === null || x === undefined || x === '') return null;
    check(typeof x === 'number' && isFinite(x), 'Plage invalide');
    return x;
  });
  var le = function (a, b) { return a === null || b === null || a <= b; };
  check(le(nums[0], nums[1]) && le(nums[2], nums[3]) && le(nums[2], nums[0]) && le(nums[1], nums[3]), 'Plage incohérente : l\'orange doit englober le vert');
  check(nums[0] !== null || nums[1] !== null, 'Plage verte vide');
  var fields = { green_min: nums[0], green_max: nums[1], orange_min: nums[2], orange_max: nums[3] };
  if (existing) ctx.store.update('targets', existing.id, touched(ctx, fields));
  else ctx.store.insert('targets', newRow(ctx, Object.assign({ pool_id: poolId, param: param }, fields)));
  audit(ctx, 'target.set', poolId, param);
  return true;
}
