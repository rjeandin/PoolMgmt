// Équipements datés d'une piscine (spec § 6.10).
var EQUIPMENT = {
  cover: ['none', 'bubble', 'bubble_opaque', 'shutter', 'winter'],
  shelter: ['none', 'low', 'mid', 'high'],
  robot: ['none', 'robot'],
  heat_pump: ['none', 'simple', 'reversible'],
  ph_regulation: ['none', 'dosing_pump'],
  treatment: ['active_oxygen_liquid', 'chlorine_tablets', 'chlorine_liquid', 'chlorine_dosing', 'salt_electrolysis', 'bromine', 'other'],
};

// Clés autorisées dans details, par type : [genre, min, max].
var EQUIPMENT_DETAILS = {
  cover: { model: ['text', 0, 60], color: ['text', 0, 30], thickness_um: ['num', 0, 5000], heat_gain_c: ['num', 0, 15], evaporation_pct: ['num', 0, 100] },
  shelter: { model: ['text', 0, 60] },
  robot: { model: ['text', 0, 60], cycle_min: ['num', 1, 600], days: ['days'] },
  heat_pump: { power_kw: ['num', 0, 100], setpoint_c: ['num', 5, 40] },
  ph_regulation: { product_id: ['product'], container_l: ['num', 0, 1000] },
  treatment: { product_id: ['product'], container_l: ['num', 0, 1000] },
};

function cleanDetails(ctx, poolId, kind, raw) {
  check(raw === undefined || raw === null || (typeof raw === 'object' && !Array.isArray(raw)), 'Détails invalides');
  var spec = EQUIPMENT_DETAILS[kind];
  var out = {};
  Object.keys(raw || {}).sort().forEach(function (k) {
    var rule = spec[k];
    check(rule, 'Détail inconnu : ' + k);
    var v = raw[k];
    if (rule[0] === 'text') { check(typeof v === 'string' && v.length <= rule[2], 'Texte invalide : ' + k); out[k] = v; }
    if (rule[0] === 'num') { check(typeof v === 'number' && isFinite(v) && v >= rule[1] && v <= rule[2], 'Nombre invalide : ' + k); out[k] = v; }
    if (rule[0] === 'days') {
      check(Array.isArray(v) && v.every(function (d) { return d === Math.floor(d) && d >= 1 && d <= 7; }), 'Jours invalides');
      out[k] = v.filter(function (d, i) { return v.indexOf(d) === i; }).sort();
    }
    if (rule[0] === 'product') {
      check(typeof v === 'string', 'Produit invalide');
      var found = ctx.store.select('products', function (x) { return x.id === v && x.pool_id === poolId; })[0];
      if (!found) throw new AppError('NOT_FOUND', 'Produit introuvable');
      out[k] = v;
    }
  });
  return out;
}
Object.keys(EQUIPMENT_DETAILS).forEach(function (k) { EQUIPMENT_DETAILS[k].notes = ['text', 0, 200]; });

function equipmentView(row) {
  return { id: row.id, subtype: row.subtype, details: parseJsonField(row.details) || {}, valid_from: row.valid_from, valid_to: row.valid_to, photo_id: row.photo_id || '' };
}

function currentEquipment(ctx, poolId) {
  var out = {};
  Object.keys(EQUIPMENT).forEach(function (k) { out[k] = null; });
  ctx.store.select('equipment', function (e) { return e.pool_id === poolId && !e.valid_to; })
    .forEach(function (e) { if (e.kind in out) out[e.kind] = equipmentView(e); });
  return out;
}

function setEquipment(ctx, poolId, kind, payload) {
  requirePoolRole(ctx, poolId, 'admin');
  check(Object.prototype.hasOwnProperty.call(EQUIPMENT, kind), 'Type d\'équipement inconnu');
  var p = payload || {};
  check(EQUIPMENT[kind].indexOf(p.subtype) >= 0, 'Valeur inconnue pour cet équipement');
  var details = JSON.stringify(cleanDetails(ctx, poolId, kind, p.details));
  var photoId = p.photo_id || '';
  if (photoId) findAttachment(ctx, poolId, photoId);
  var current = ctx.store.select('equipment', function (e) { return e.pool_id === poolId && e.kind === kind && !e.valid_to; });
  // Même équipement : pas de nouvelle période, seule la photo peut changer.
  var same = current.length === 1 && current[0].subtype === p.subtype
    && JSON.stringify(cleanDetails(ctx, poolId, kind, parseJsonField(current[0].details) || {})) === details;
  if (same) {
    if ((current[0].photo_id || '') === photoId) return equipmentView(current[0]);
    var upd = ctx.store.update('equipment', current[0].id, touched(ctx, { photo_id: photoId }));
    audit(ctx, 'equipment.photo', poolId, kind);
    return equipmentView(upd);
  }
  var at = nowIso(ctx);
  current.forEach(function (e) { ctx.store.update('equipment', e.id, touched(ctx, { valid_to: at })); });
  var row = ctx.store.insert('equipment', newRow(ctx, { pool_id: poolId, kind: kind, subtype: p.subtype, details: details, valid_from: at, valid_to: '', photo_id: photoId }));
  audit(ctx, 'equipment.set', poolId, kind + ':' + p.subtype);
  return equipmentView(row);
}

function listEquipmentHistory(ctx, poolId, kind) {
  requirePoolRole(ctx, poolId, 'reader');
  return ctx.store.select('equipment', function (e) { return e.pool_id === poolId && e.kind === kind; })
    .sort(function (a, b) { return a.valid_from < b.valid_from ? 1 : -1; })
    .map(equipmentView);
}
