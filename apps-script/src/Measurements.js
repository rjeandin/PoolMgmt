// Mesures (spec § 6.2) : une ligne par séance dans le classeur annuel de la piscine, valeurs en JSON.
var MEASUREMENT_SOURCES = ['manual', 'spintouch', 'scuba3s', 'iopool', 'strip', 'photo', 'other'];
// Sources d'une analyse complète (photomètre) : elles font avancer la tâche « analyse complète ».
var FULL_ANALYSIS_SOURCES = ['spintouch', 'scuba3s'];

function parseNumber(x) {
  if (typeof x === 'number') return x;
  if (typeof x !== 'string' || !/^\s*-?\d+([.,]\d+)?\s*$/.test(x)) return NaN;
  return Number(x.replace(',', '.'));
}

/** Date d'une saisie : maintenant par défaut, passé autorisé (retard), futur refusé. */
function entryDate(ctx, raw) {
  var now = ctx.now();
  var at = raw ? new Date(raw) : now;
  check(!isNaN(at.getTime()) && at.getTime() <= now.getTime() + 300000 && at.getUTCFullYear() >= 2000, 'Date invalide (pas dans le futur)');
  return at;
}

function cleanValues(raw) {
  check(raw && typeof raw === 'object' && !Array.isArray(raw), 'Valeurs invalides');
  var out = {};
  Object.keys(raw).forEach(function (k) {
    var v = raw[k];
    if (v === '' || v === null || v === undefined) return;
    if (k === 'aspect') { check(typeof v === 'string' && v.length <= 200, 'Aspect : 200 caractères au plus'); out.aspect = v; return; }
    var p = Object.prototype.hasOwnProperty.call(PARAM_INDEX, k) ? PARAM_INDEX[k] : null;
    check(p && p[5] !== 'calc', 'Paramètre inconnu : ' + k);
    // « <20 » ou « >120 » : valeur hors de la plage de l'appareil, gardée avec son sens.
    var q = '';
    if (typeof v === 'string') { var mq = /^\s*([<>])\s*(.*)$/.exec(v); if (mq) { q = mq[1]; v = mq[2]; } }
    var n = parseNumber(v);
    check(isFinite(n) && n >= p[3] && n <= p[4], p[1] + ' : valeur entre ' + p[3] + ' et ' + p[4]);
    out[k] = n;
    if (q) { out._q = out._q || {}; out._q[k] = q; }
  });
  var d = deriveValues(measureValues(out));
  Object.keys(d).forEach(function (k) { out[k] = d[k]; });
  return out;
}

/** Valeurs d'une mesure sans la marque « < / > » ; qualifiers() donne cette marque. */
function measureValues(v) {
  var out = {};
  Object.keys(v || {}).forEach(function (k) { if (k !== '_q') out[k] = v[k]; });
  return out;
}
function measureQualifiers(v) { return (v && v._q && typeof v._q === 'object') ? v._q : {}; }

/** Valeur utilisée pour la couleur : juste sous (ou sur) la limite pour « <20 » (ou « >120 »). */
function qualifiedValue(value, q) { return q === '<' ? value - 1e-6 : q === '>' ? value + 1e-6 : value; }

function measurementView(row) {
  var raw = parseJsonField(row.values) || {};
  return { id: row.id, taken_at: row.taken_at, source: row.source, values: measureValues(raw), qualifiers: measureQualifiers(raw), note: row.note || '', attachment_id: row.attachment_id || '', created_by: row.created_by, created_at: row.created_at };
}

function addMeasurement(ctx, poolId, payload) {
  requirePoolRole(ctx, poolId, 'user');
  return insertMeasurement(ctx, poolId, payload);
}

/** Enregistrement d'une mesure, droits déjà vérifiés (saisie) ou import automatique (iopool). */
function insertMeasurement(ctx, poolId, payload) {
  var p = payload || {};
  check(MEASUREMENT_SOURCES.indexOf(p.source) >= 0, 'Source inconnue');
  var at = entryDate(ctx, p.taken_at);
  var values = cleanValues(p.values);
  var note = String(p.note || '');
  check(note.length <= 500, 'Remarque : 500 caractères au plus');
  if (p.attachment_id) findAttachment(ctx, poolId, p.attachment_id);
  // Une photo datée seule (capture SpinTouch, bandelette…) est une mesure valable : les valeurs pourront être lues plus tard.
  check(Object.keys(values).length > 0 || !!p.attachment_id, 'Saisissez au moins une valeur ou joignez une photo');
  var takenAt = at.toISOString();
  var store = partitionStore(ctx, poolId, at.getUTCFullYear(), true);
  var row = store.insert('measurements', newRow(ctx, {
    pool_id: poolId, taken_at: takenAt, source: p.source, values: JSON.stringify(values), note: note, attachment_id: p.attachment_id || '',
  }));
  updateLatest(ctx, poolId, row.id, takenAt, p.source, values);
  advanceTasks(ctx, poolId, 'measure', at, '');
  if (FULL_ANALYSIS_SOURCES.indexOf(p.source) >= 0) advanceTasks(ctx, poolId, 'full_analysis', at, '');
  return measurementView(row);
}

function updateLatest(ctx, poolId, measurementId, takenAt, source, values) {
  var current = {};
  ctx.store.select('latest_values', function (x) { return x.pool_id === poolId; }).forEach(function (x) { current[x.param] = x; });
  var qs = measureQualifiers(values);
  Object.keys(measureValues(values)).forEach(function (k) {
    var cur = current[k];
    var fields = { value: values[k], taken_at: takenAt, measurement_id: measurementId, source: source, qualifier: qs[k] || '' };
    if (!cur) ctx.store.insert('latest_values', newRow(ctx, Object.assign({ pool_id: poolId, param: k }, fields)));
    else if (cur.taken_at <= takenAt) ctx.store.update('latest_values', cur.id, touched(ctx, fields));
  });
}

function listMeasurements(ctx, poolId, payload) {
  requirePoolRole(ctx, poolId, 'reader');
  var p = payload || {};
  var to = p.to ? new Date(p.to) : ctx.now();
  var from = p.from ? new Date(p.from) : new Date(to.getTime() - 30 * 86400000);
  check(!isNaN(from.getTime()) && !isNaN(to.getTime()) && from <= to, 'Période invalide');
  return partRange(ctx, poolId, 'measurements', 'taken_at', from.toISOString(), to.toISOString()).slice(0, 5000).map(measurementView);
}

function deleteMeasurement(ctx, poolId, id, takenAt) {
  return deleteEntry(ctx, poolId, 'measurements', id, takenAt);
}

/** Suppression d'une saisie du journal : auteur dans les 24 h, ou admin. */
function deleteEntry(ctx, poolId, table, id, at) {
  check(['measurements', 'treatments', 'maintenance'].indexOf(table) >= 0, 'Type de saisie inconnu');
  var member = requirePoolRole(ctx, poolId, 'user');
  var year = new Date(at).getUTCFullYear();
  var store = isFinite(year) ? partitionStore(ctx, poolId, year, false) : null;
  var row = store && partSelect(store, table, function (m) { return m.id === id && m.pool_id === poolId; })[0];
  if (!row) throw new AppError('NOT_FOUND', 'Saisie introuvable');
  var recent = ctx.now().getTime() - new Date(row.created_at).getTime() < 86400000;
  if (member.role !== 'admin' && !(row.created_by === ctx.actor && recent)) {
    throw new AppError('FORBIDDEN', 'Seul l\'auteur (dans les 24 h) ou un admin peut supprimer cette saisie');
  }
  store.update(table, id, touched(ctx, { deleted: true }));
  if (table === 'measurements') recomputeLatest(ctx, poolId, Object.keys(measureValues(parseJsonField(row.values) || {})));
  audit(ctx, table + '.delete', poolId, id);
  return true;
}

/** Recalcule les dernières valeurs des paramètres donnés à partir des deux dernières années. */
function recomputeLatest(ctx, poolId, params) {
  // Toutes les années, de la plus récente à la plus ancienne ; arrêt dès que chaque paramètre est trouvé.
  var years = partitionYears(ctx, poolId, 2000, 9999).reverse();
  var found = {};
  for (var yi = 0; yi < years.length && Object.keys(found).length < params.length; yi++) {
    var rows = partitionStore(ctx, poolId, years[yi], false).select('measurements', function (m) { return m.pool_id === poolId; })
      .sort(function (a, b) { return a.taken_at < b.taken_at ? 1 : -1; });
    rows.forEach(function (r) {
      var v = parseJsonField(r.values) || {};
      params.forEach(function (k) { if (!found[k] && v[k] !== undefined) found[k] = { row: r, value: v[k], qualifier: measureQualifiers(v)[k] || '' }; });
    });
  }
  var latest = {};
  ctx.store.select('latest_values', function (x) { return x.pool_id === poolId; }).forEach(function (x) { latest[x.param] = x; });
  params = params.filter(function (k) { return k !== '_q'; });
  params.forEach(function (k) {
    var hit = found[k] ? found[k].row : null;
    var vals = {};
    if (hit) vals[k] = found[k].value;
    var cur = latest[k];
    if (!hit) { if (cur) ctx.store.update('latest_values', cur.id, touched(ctx, { deleted: true })); return; }
    var fields = { value: vals[k], taken_at: hit.taken_at, measurement_id: hit.id, source: hit.source, qualifier: found[k].qualifier };
    if (cur) ctx.store.update('latest_values', cur.id, touched(ctx, fields));
    else ctx.store.insert('latest_values', newRow(ctx, Object.assign({ pool_id: poolId, param: k }, fields)));
  });
}

/** Dernières valeurs avec leur couleur selon les plages en vigueur aujourd'hui. */
function latestWithColors(ctx, poolId) {
  var latest = {};
  ctx.store.select('latest_values', function (x) { return x.pool_id === poolId; }).forEach(function (x) {
    var v = x.param === 'aspect' ? String(x.value) : Number(x.value);
    latest[x.param] = { value: v, taken_at: x.taken_at, source: x.source };
    if (x.qualifier === '<' || x.qualifier === '>') latest[x.param].qualifier = x.qualifier;
  });
  var eff = effectiveBands(ctx, poolId, nowIso(ctx), latest.cya ? latest.cya.value : 0);
  Object.keys(latest).forEach(function (k) { latest[k].color = classify(qualifiedValue(latest[k].value, latest[k].qualifier), eff.bands[k]); });
  return { latest: latest, bands: eff.bands, regime: eff.regime, overrides: eff.overrides };
}
