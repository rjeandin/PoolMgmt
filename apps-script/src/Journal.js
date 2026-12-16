// Journal des traitements et de l'entretien (spec § 6.3).
var TREATMENT_UNITS = ['mL', 'L', 'g', 'kg', 'galet', 'dose'];
var TREATMENT_REASONS = ['maintenance', 'catch_up', 'shock', 'preventive', 'wintering', 'restart'];
var MAINTENANCE_TYPES = ['filter_wash', 'baskets', 'vacuum', 'brush', 'robot', 'top_up', 'shelter_open', 'shelter_close',
  'cover_on', 'cover_off', 'probe_check', 'probe_calibration', 'container_change', 'full_analysis', 'reagents', 'purge', 'season', 'other'];
var CHLORINE_CATS = ['chlorine_shock', 'chlorine_slow', 'chlorine_liquid', 'chlorine_calhypo'];
// Traitements au chlore non stabilisé.
var UNSTABILIZED_REGIMES = ['chlorine_liquid', 'chlorine_dosing'];
var OXYGEN_CATS = ['active_oxygen', 'active_oxygen_activator'];

function treatmentView(r) {
  return { id: r.id, done_at: r.done_at, product_id: r.product_id, product_name: r.product_name, quantity: Number(r.quantity), unit: r.unit,
    reason: r.reason, note: r.note || '', obs_d1: r.obs_d1 || '', obs_d2: r.obs_d2 || '', attachment_id: r.attachment_id || '', created_by: r.created_by, created_at: r.created_at };
}
function maintenanceView(r) {
  return { id: r.id, done_at: r.done_at, type: r.type, note: r.note || '', attachment_id: r.attachment_id || '', task_id: r.task_id || '', created_by: r.created_by, created_at: r.created_at };
}

function shortText(v, max, label) {
  var s = String(v || '');
  check(s.length <= max, label + ' : ' + max + ' caractères au plus');
  return s;
}

/** Avertissements avant d'ajouter un produit : incompatibilités avec le traitement ou les produits récents. */
function treatmentWarnings(ctx, poolId, product, at) {
  var warnings = [];
  var iso = at.toISOString();
  var since = function (days) { return new Date(at.getTime() - days * 86400000).toISOString(); };
  var recent = partRange(ctx, poolId, 'treatments', 'done_at', since(7), iso);
  var cats = {};
  ctx.store.select('products', function (x) { return x.pool_id === poolId; }).forEach(function (x) { cats[x.id] = x.category; });
  var recentCat = function (list, days) {
    return recent.some(function (t) { return list.indexOf(cats[t.product_id]) >= 0 && t.done_at >= since(days); });
  };
  var regime = treatmentAt(ctx, poolId, iso);
  if (CHLORINE_CATS.indexOf(product.category) >= 0 && (regime === 'active_oxygen_liquid' || recentCat(OXYGEN_CATS, 7))) {
    warnings.push('Chlore et oxygène actif ne se mélangent pas : l\'oxygène actif détruit le chlore (et inversement). Attendez que l\'oxygène actif soit retombé, ou confirmez un changement de traitement.');
  }
  if (OXYGEN_CATS.indexOf(product.category) >= 0 && (regime.indexOf('chlorine') === 0 || recentCat(CHLORINE_CATS, 7))) {
    warnings.push('Oxygène actif et chlore ne se mélangent pas : attendez que le chlore libre soit proche de 0 avant de passer à l\'oxygène actif.');
  }
  if (UNSTABILIZED_REGIMES.indexOf(regime) >= 0 && STABILIZED_CHLORINE.indexOf(product.category) >= 0) {
    warnings.push('Ce chlore est stabilisé : il ajoute du stabilisant (CYA, environ 0,6 à 0,9 ppm par ppm de chlore) alors que votre traitement est au chlore non stabilisé. Le stabilisant ne s\'élimine qu\'en renouvelant l\'eau.');
  }
  if ((product.category === 'ph_plus' && recentCat(['ph_minus'], 1)) || (product.category === 'ph_minus' && recentCat(['ph_plus'], 1))) {
    warnings.push('pH− et pH+ à moins de 24 h d\'écart : remesurez le pH avant de corriger dans l\'autre sens.');
  }
  return warnings;
}

function addTreatment(ctx, poolId, payload) {
  requirePoolRole(ctx, poolId, 'user');
  var p = payload || {};
  var at = entryDate(ctx, p.taken_at);
  var product = ctx.store.select('products', function (x) { return x.id === p.product_id && x.pool_id === poolId; })[0];
  if (!product) throw new AppError('NOT_FOUND', 'Produit introuvable');
  var qty = parseNumber(p.quantity);
  check(isFinite(qty) && qty > 0 && qty <= 100000, 'Quantité invalide');
  check(TREATMENT_UNITS.indexOf(p.unit) >= 0, 'Unité inconnue');
  check(TREATMENT_REASONS.indexOf(p.reason) >= 0, 'Motif inconnu');
  if (p.attachment_id) findAttachment(ctx, poolId, p.attachment_id);
  var warnings = treatmentWarnings(ctx, poolId, product, at);
  if (warnings.length && p.confirm !== true) return { saved: false, warnings: warnings };
  var store = partitionStore(ctx, poolId, at.getUTCFullYear(), true);
  var row = store.insert('treatments', newRow(ctx, {
    pool_id: poolId, done_at: at.toISOString(), product_id: product.id, product_name: product.name, quantity: qty, unit: p.unit,
    reason: p.reason, note: shortText(p.note, 500, 'Remarque'), obs_d1: '', obs_d2: '', attachment_id: p.attachment_id || '',
  }));
  adjustStock(ctx, product, qty, p.unit, -1);
  return { saved: true, warnings: warnings, treatment: treatmentView(row) };
}

function setTreatmentObservation(ctx, poolId, id, doneAt, obs) {
  requirePoolRole(ctx, poolId, 'user');
  var o = obs || {};
  var year = new Date(doneAt).getUTCFullYear();
  var store = isFinite(year) ? partitionStore(ctx, poolId, year, false) : null;
  var row = store && partSelect(store, 'treatments', function (t) { return t.id === id && t.pool_id === poolId; })[0];
  if (!row) throw new AppError('NOT_FOUND', 'Traitement introuvable');
  var patch = {};
  if (o.obs_d1 !== undefined) patch.obs_d1 = shortText(o.obs_d1, 300, 'Observation');
  if (o.obs_d2 !== undefined) patch.obs_d2 = shortText(o.obs_d2, 300, 'Observation');
  return treatmentView(store.update('treatments', id, touched(ctx, patch)));
}

function addMaintenance(ctx, poolId, payload) {
  requirePoolRole(ctx, poolId, 'user');
  var p = payload || {};
  var at = entryDate(ctx, p.taken_at);
  check(MAINTENANCE_TYPES.indexOf(p.type) >= 0, 'Type d\'entretien inconnu');
  check(String(p.task_id || '').length <= 40, 'Tâche invalide');
  if (p.attachment_id) findAttachment(ctx, poolId, p.attachment_id);
  var store = partitionStore(ctx, poolId, at.getUTCFullYear(), true);
  var row = store.insert('maintenance', newRow(ctx, {
    pool_id: poolId, done_at: at.toISOString(), type: p.type, note: shortText(p.note, 500, 'Remarque'), attachment_id: p.attachment_id || '', task_id: p.task_id || '',
  }));
  advanceTasks(ctx, poolId, p.type, at, p.task_id || '');
  return maintenanceView(row);
}

/** Chronologie : mesures, traitements, entretien sur une période (30 jours par défaut). */
function listJournal(ctx, poolId, payload) {
  requirePoolRole(ctx, poolId, 'reader');
  var p = payload || {};
  var toD = p.to ? new Date(p.to) : ctx.now();
  var fromD = p.from ? new Date(p.from) : new Date(toD.getTime() - 30 * 86400000);
  check(!isNaN(toD.getTime()) && !isNaN(fromD.getTime()) && fromD <= toD, 'Période invalide');
  var to = toD.toISOString(), from = fromD.toISOString();
  return {
    measurements: partRange(ctx, poolId, 'measurements', 'taken_at', from, to).slice(0, 2000).map(measurementView),
    treatments: partRange(ctx, poolId, 'treatments', 'done_at', from, to).slice(0, 2000).map(treatmentView),
    maintenance: partRange(ctx, poolId, 'maintenance', 'done_at', from, to).slice(0, 2000).map(maintenanceView),
  };
}
