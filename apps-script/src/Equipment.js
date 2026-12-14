// Équipements datés d'une piscine (spec § 6.10).
var EQUIPMENT = {
  cover: ['none', 'bubble', 'bubble_opaque', 'shutter', 'winter'],
  shelter: ['none', 'low', 'mid', 'high'],
  robot: ['none', 'robot'],
  heat_pump: ['none', 'simple', 'reversible'],
  ph_regulation: ['none', 'dosing_pump'],
  treatment: ['active_oxygen_liquid', 'chlorine_tablets', 'chlorine_dosing', 'salt_electrolysis', 'bromine', 'other'],
};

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
  var details = p.details && typeof p.details === 'object' ? JSON.stringify(p.details) : '{}';
  check(details.length <= 2000, 'Détails trop longs');
  var photoId = p.photo_id || '';
  if (photoId) check(ctx.store.select('attachments', function (a) { return a.id === photoId && a.pool_id === poolId; }).length === 1, 'Photo inconnue');
  var at = nowIso(ctx);
  ctx.store.select('equipment', function (e) { return e.pool_id === poolId && e.kind === kind && !e.valid_to; })
    .forEach(function (e) { ctx.store.update('equipment', e.id, touched(ctx, { valid_to: at })); });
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
