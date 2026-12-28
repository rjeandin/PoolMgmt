// v1.2 : import de relevés, suivi après traitement (J+1, J+2), bilan de consommation et de coûts.

var IMPORT_MAX_ROWS = 1000;

/**
 * Import de relevés anciens (fichier CSV lu par la page). Admin seulement.
 * Chaque ligne est validée comme une saisie ; une ligne déjà présente (même date à la minute, même source) est ignorée.
 * @returns {{ imported, duplicates, errors: [{ line, message }] }}
 */
function importMeasurements(ctx, poolId, payload) {
  requirePoolRole(ctx, poolId, 'admin');
  var p = payload || {};
  check(MEASUREMENT_SOURCES.indexOf(p.source) >= 0, 'Source inconnue');
  check(Array.isArray(p.rows) && p.rows.length >= 1 && p.rows.length <= IMPORT_MAX_ROWS, 'De 1 à ' + IMPORT_MAX_ROWS + ' lignes par envoi');
  var errors = [], byYear = {}, params = {}, duplicates = 0;
  var minute = function (iso) { return String(iso).slice(0, 16); };
  var seen = {};
  p.rows.forEach(function (r, i) {
    var line = r && isFinite(r.line) ? Number(r.line) : i + 1;
    try {
      check(r && r.taken_at, 'Date manquante');
      var at = entryDate(ctx, r.taken_at);
      var values = cleanValues((r && r.values) || {});
      check(Object.keys(values).length > 0, 'Aucune valeur');
      var note = String((r && r.note) || '');
      check(note.length <= 500, 'Remarque : 500 caractères au plus');
      var y = at.getUTCFullYear();
      var iso = at.toISOString();
      if (seen[minute(iso)]) { duplicates++; return; }
      seen[minute(iso)] = true;
      (byYear[y] = byYear[y] || []).push({ taken_at: iso, values: values, note: note });
    } catch (e) {
      if (!(e instanceof AppError)) throw e;
      errors.push({ line: line, message: e.message });
    }
  });
  var imported = 0;
  Object.keys(byYear).forEach(function (y) {
    var store = partitionStore(ctx, poolId, Number(y), true);
    var existing = {};
    store.select('measurements', function (m) { return m.pool_id === poolId && m.source === p.source; })
      .forEach(function (m) { existing[minute(new Date(m.taken_at).toISOString())] = true; });
    var rows = byYear[y].filter(function (r) {
      if (existing[minute(r.taken_at)]) { duplicates++; return false; }
      return true;
    }).map(function (r) {
      Object.keys(measureValues(r.values)).forEach(function (k) { params[k] = true; });
      return newRow(ctx, { pool_id: poolId, taken_at: r.taken_at, source: p.source, values: JSON.stringify(r.values), note: r.note, attachment_id: '' });
    });
    store.insertMany('measurements', rows);
    imported += rows.length;
  });
  if (imported) recomputeLatest(ctx, poolId, Object.keys(params));
  audit(ctx, 'measurements.import', poolId, imported + ' lignes');
  return { imported: imported, duplicates: duplicates, errors: errors.slice(0, 200) };
}

// Effet attendu d'un produit : paramètre suivi et sens de la variation.
var FOLLOW_PARAM = {
  ph_minus: ['ph', -1], ph_plus: ['ph', 1], alkalinity_plus: ['ta', 1],
  chlorine_liquid: ['fc', 1], chlorine_calhypo: ['fc', 1], chlorine_shock: ['fc', 1], chlorine_slow: ['fc', 1],
  active_oxygen: ['ao', 1], phosphate_remover: ['phos', -1],
};
var HOUR = 3600000;

/**
 * Suivi des traitements : valeur avant (48 h avant) et après (2 à 72 h après) pour chaque traitement récent,
 * et effet observé du pH− et du pH+ sur ce bassin (quantité pour 10 m³ et pour 0,1 de pH).
 */
function treatmentFollowUp(ctx, poolId) {
  requirePoolRole(ctx, poolId, 'reader');
  var pool = ctx.store.select('pools', function (x) { return x.id === poolId; })[0];
  var products = {};
  ctx.store.select('products', function (x) { return x.pool_id === poolId; }).forEach(function (x) { products[x.id] = x; });
  // Produits supprimés : leur catégorie reste utile pour les traitements anciens.
  var now = ctx.now().getTime();
  var from = new Date(now - 365 * 86400000).toISOString(), to = new Date(now).toISOString();
  var treatments = partRange(ctx, poolId, 'treatments', 'done_at', from, to).map(treatmentView)
    .sort(function (a, b) { return a.done_at < b.done_at ? -1 : 1; });
  var measures = partRange(ctx, poolId, 'measurements', 'taken_at', new Date(now - 367 * 86400000).toISOString(), to)
    .map(function (m) { return { t: new Date(m.taken_at).getTime(), v: parseJsonField(m.values) || {} }; })
    .sort(function (a, b) { return a.t - b.t; });
  var valueAt = function (param, lo, hi, last) {
    var hit = null;
    for (var i = 0; i < measures.length; i++) {
      var m = measures[i];
      if (m.t < lo || m.t > hi || typeof m.v[param] !== 'number') continue;
      hit = { value: m.v[param], at: new Date(m.t).toISOString() };
      if (!last) return hit;
    }
    return hit;
  };
  var follow = treatments.map(function (t, idx) {
    var prod = products[t.product_id];
    var map = prod ? FOLLOW_PARAM[prod.category] : null;
    if (!map) return null;
    var done = new Date(t.done_at).getTime();
    // Un autre traitement du même paramètre dans la fenêtre fausse la mesure « après ».
    var nextSame = treatments.slice(idx + 1).filter(function (o) {
      var op = products[o.product_id];
      return op && FOLLOW_PARAM[op.category] && FOLLOW_PARAM[op.category][0] === map[0];
    })[0];
    var hi = Math.min(done + 72 * HOUR, nextSame ? new Date(nextSame.done_at).getTime() - 1 : Infinity);
    var before = valueAt(map[0], done - 48 * HOUR, done, true);
    var after = valueAt(map[0], done + 2 * HOUR, hi, false);
    var status = after ? 'done' : now < done + 6 * HOUR ? 'waiting' : now < done + 72 * HOUR ? 'due' : 'missed';
    return { treatment: t, category: prod.category, form: prod.form, param: map[0], direction: map[1], before: before, after: after, status: status, clean: !nextSame || new Date(nextSame.done_at).getTime() > done + 72 * HOUR };
  }).filter(Boolean);
  var recent = follow.filter(function (f) { return new Date(f.treatment.done_at).getTime() >= now - 7 * 86400000; }).reverse().slice(0, 10);
  var effects = {};
  var V = Number(pool && pool.volume_m3) || 0;
  if (V) {
    ['ph_minus', 'ph_plus'].forEach(function (cat) {
      var obs = [];
      follow.forEach(function (f) {
        if (f.category !== cat || !f.before || !f.after || !f.clean) return;
        var delta = (f.after.value - f.before.value) * f.direction;
        var u = UNIT_FAMILY[f.treatment.unit];
        if (delta < 0.05 || !u) return;
        var base = Number(f.treatment.quantity) * u[1];
        obs.push({ form: f.form, k: base / (V / 10) / (delta / 0.1) });
      });
      ['liquid', 'powder'].forEach(function (form) {
        var ks = obs.filter(function (o) { return o.form === form; }).map(function (o) { return o.k; }).sort(function (a, b) { return a - b; });
        if (!ks.length) return;
        var med = ks.length % 2 ? ks[(ks.length - 1) / 2] : (ks[ks.length / 2 - 1] + ks[ks.length / 2]) / 2;
        effects[cat + '_' + form] = { n: ks.length, per10m3: Math.round(med * 10) / 10 };
      });
    });
  }
  return { recent: recent, effects: effects };
}

/**
 * Bilan d'une année : quantités par mois et par produit (dans l'unité de stock, sinon celle du traitement),
 * coût d'après le prix de référence, et électricité estimée de la filtration.
 */
function consumption(ctx, poolId, payload) {
  requirePoolRole(ctx, poolId, 'reader');
  var p = payload || {};
  var year = Number(p.year) || ctx.now().getUTCFullYear();
  check(year >= 2000 && year <= 2100, 'Année invalide');
  var pool = ctx.store.select('pools', function (x) { return x.id === poolId; })[0];
  var products = {};
  ctx.store.select('products', function (x) { return x.pool_id === poolId; }).forEach(function (x) { products[x.id] = x; });
  var rows = partRange(ctx, poolId, 'treatments', 'done_at', year + '-01-01T00:00:00.000Z', year + '-12-31T23:59:59.999Z').map(treatmentView);
  var months = {}, totals = {}, unpriced = {};
  rows.forEach(function (t) {
    var prod = products[t.product_id] || null;
    var u = UNIT_FAMILY[t.unit];
    var unit = prod && prod.stock_unit && u && UNIT_FAMILY[prod.stock_unit] && UNIT_FAMILY[prod.stock_unit][0] === u[0] ? prod.stock_unit : t.unit;
    var qty = convertUnit(Number(t.quantity), t.unit, unit);
    if (qty === null) { qty = Number(t.quantity); unit = t.unit; }
    var price = prod && prod.unit_price !== '' && prod.unit_price != null ? Number(prod.unit_price) : null;
    var cost = price !== null && u ? Math.round(Number(t.quantity) * u[1] * price * 100) / 100 : null;
    if (cost === null) unpriced[t.product_id] = true;
    var m = String(t.done_at).slice(0, 7);
    var key = t.product_id + '|' + unit;
    [months[m] = months[m] || {}, totals].forEach(function (bucket) {
      var b = bucket[key] = bucket[key] || { product_id: t.product_id, name: prod ? prod.name : t.product_name, unit: unit, qty: 0, cost: 0, priced: true };
      b.qty = Math.round((b.qty + qty) * 1000) / 1000;
      if (cost === null) b.priced = false; else b.cost = Math.round((b.cost + cost) * 100) / 100;
    });
  });
  var list = function (o) { return Object.keys(o).map(function (k) { return o[k]; }).sort(function (a, b) { return b.cost - a.cost || (a.name < b.name ? -1 : 1); }); };
  var power = Number(pool && pool.pump_power_w) || 0;
  var kwh = pool && pool.kwh_price !== '' && pool.kwh_price != null ? Number(pool.kwh_price) : null;
  var hours = Number(pool && pool.filtration_min_hours) || 8;
  var electricity = power ? { hours_per_day: hours, kwh_per_month: Math.round(power / 1000 * hours * 30), cost_per_month: kwh !== null ? Math.round(power / 1000 * hours * 30 * kwh * 100) / 100 : null } : null;
  return {
    year: year,
    months: Object.keys(months).sort().map(function (m) { var items = list(months[m]); return { month: m, items: items, cost: Math.round(items.reduce(function (s, i) { return s + i.cost; }, 0) * 100) / 100 }; }),
    totals: list(totals),
    total_cost: Math.round(list(totals).reduce(function (s, i) { return s + i.cost; }, 0) * 100) / 100,
    unpriced: Object.keys(unpriced).length,
    electricity: electricity,
  };
}

/**
 * Fiche de saison : bilan d'une année (valeurs, jours verts / orange / rouges, traitements, entretien, coûts).
 * Les couleurs utilisent les plages actuelles de la piscine.
 */
function seasonReport(ctx, poolId, payload) {
  requirePoolRole(ctx, poolId, 'reader');
  var p = payload || {};
  var year = Number(p.year) || ctx.now().getUTCFullYear();
  check(year >= 2000 && year <= 2100, 'Année invalide');
  var pool = getPool(ctx, poolId);
  var from = year + '-01-01T00:00:00.000Z', to = year + '-12-31T23:59:59.999Z';
  var ms = partRange(ctx, poolId, 'measurements', 'taken_at', from, to).map(measurementView);
  var lastCya = null;
  ms.forEach(function (m) { if (lastCya === null && typeof m.values.cya === 'number') lastCya = m.values.cya; });
  var bands = effectiveBands(ctx, poolId, ctx.now(), lastCya).bands;
  var stats = {}, days = {}, sources = {};
  var RANK = { green: 0, orange: 1, red: 2 };
  ms.forEach(function (m) {
    sources[m.source] = (sources[m.source] || 0) + 1;
    var day = String(m.taken_at).slice(0, 10);
    Object.keys(m.values).forEach(function (k) {
      var v = m.values[k];
      if (!PARAM_INDEX[k] || typeof v !== 'number' || !isFinite(v)) return;
      var s = stats[k] || (stats[k] = { key: k, label: PARAM_INDEX[k][1], unit: PARAM_INDEX[k][2], n: 0, min: v, max: v, sum: 0, green: 0, rated: 0 });
      s.n++; s.sum += v; if (v < s.min) s.min = v; if (v > s.max) s.max = v;
      var c = classify(qualifiedValue(v, (m.qualifiers || {})[k]), bands[k]);
      if (c) { s.rated++; if (c === 'green') s.green++; if (days[day] === undefined || RANK[c] > RANK[days[day]]) days[day] = c; }
    });
  });
  var params = PARAMS.map(function (x) { return stats[x[0]]; }).filter(Boolean).map(function (s) {
    return { key: s.key, label: s.label, unit: s.unit, n: s.n, min: round2(s.min), max: round2(s.max), avg: round2(s.sum / s.n), green_pct: s.rated ? Math.round(100 * s.green / s.rated) : null };
  });
  var dayCount = { green: 0, orange: 0, red: 0 };
  Object.keys(days).forEach(function (d) { dayCount[days[d]]++; });
  var tr = partRange(ctx, poolId, 'treatments', 'done_at', from, to), mt = partRange(ctx, poolId, 'maintenance', 'done_at', from, to);
  var byReason = {}, byType = {};
  tr.forEach(function (t) { byReason[t.reason] = (byReason[t.reason] || 0) + 1; });
  mt.forEach(function (m) { byType[m.type] = (byType[m.type] || 0) + 1; });
  return {
    year: year, generated_at: ctx.now().toISOString(),
    pool: { name: pool.name, volume_m3: numOrNull(pool.volume_m3), season_state: pool.season_state || 'in_service' },
    measurements: ms.length, sources: sources, params: params, days: dayCount,
    treatments: { count: tr.length, by_reason: byReason }, maintenance: { count: mt.length, by_type: byType },
    consumption: consumption(ctx, poolId, { year: year }),
  };
}
