// Saisons et estimation de la date de remise en service (spec § 6.8).
var SEASON_LABELS = { in_service: 'En service', winter_active: 'Hivernage actif', winter: 'Hivernage passif', restart: 'Remise en route' };
var RESTART_CHECKLIST = ['Purger l\'air et remettre en eau le bloc de filtration', 'Nettoyer le bassin et le filtre', 'Ajuster le niveau d\'eau',
  'Analyse complète de l\'eau (pH, TAC, stabilisant, phosphates)', 'Corriger le pH, puis traitement choc', 'Filtration en continu 24 à 48 h'];

function restartThreshold(pool) { var t = Number(pool.restart_threshold); return pool.restart_threshold !== '' && pool.restart_threshold != null && isFinite(t) ? t : 12; }
function restartAlertDays(pool) { var t = Number(pool.restart_alert_days); return pool.restart_alert_days !== '' && pool.restart_alert_days != null && isFinite(t) ? t : 14; }

// Coefficients journaliers pour 1 m de profondeur : k = échange avec l'air, s = gain solaire (°C par MJ/m²).
var SHELTER_COEF = { none: { k: 0.10, s: 0.02 }, low: { k: 0.06, s: 0.03 }, mid: { k: 0.05, s: 0.03 }, high: { k: 0.05, s: 0.03 } };
var COVER_FACTOR = { none: { k: 1, s: 1 }, bubble: { k: 0.6, s: 1.1 }, bubble_opaque: { k: 0.6, s: 0.7 }, shutter: { k: 0.6, s: 0.4 }, winter: { k: 0.7, s: 0.2 } };

/** Profondeur moyenne (m) d'après les cotes du bassin ; 1,3 m par défaut. */
function meanDepth(dims) {
  var d = dims || {}, avg = function (a, b) { return (Number(a) + Number(b)) / 2; }, ok = function (x) { return isFinite(x) && x > 0.3 && x < 5; };
  var v = d.depth !== undefined ? Number(d.depth) : d.depth_min !== undefined ? avg(d.depth_min, d.depth_max) : NaN;
  if (!ok(v) && d.a && d.b) v = avg(d.a.depth, d.b.depth);
  if (!ok(v) && Array.isArray(d.zones) && d.zones.length) {
    var len = 0, sum = 0;
    d.zones.forEach(function (z) { len += Number(z.length); sum += Number(z.length) * avg(z.depth_start, z.depth_end); });
    v = sum / len;
  }
  return ok(v) ? v : 1.3;
}

/**
 * État courant de la bâche (posée ?) et de l'abri (ouvert ?), d'après le dernier entretien
 * « bâche posée / retirée » et « abri ouvert / fermé » de l'année écoulée ; null si inconnu.
 */
function coverShelterState(ctx, poolId) {
  var to = ctx.now().toISOString(), from = new Date(ctx.now().getTime() - 365 * 86400000).toISOString();
  var last = { cover: null, shelter: null };
  partRange(ctx, poolId, 'maintenance', 'done_at', from, to).forEach(function (m) {
    var k = m.type === 'cover_on' || m.type === 'cover_off' ? 'cover' : m.type === 'shelter_open' || m.type === 'shelter_close' ? 'shelter' : null;
    if (k && (!last[k] || String(m.done_at) >= String(last[k].done_at))) last[k] = m;
  });
  return {
    cover: last.cover ? { on: last.cover.type === 'cover_on', since: String(last.cover.done_at) } : null,
    shelter: last.shelter ? { open: last.shelter.type === 'shelter_open', since: String(last.shelter.done_at) } : null,
  };
}

function thermalConfig(ctx, pool) {
  var eq = currentEquipment(ctx, pool.id);
  var shelter = (eq.shelter && eq.shelter.subtype) || 'none', cover = (eq.cover && eq.cover.subtype) || 'none';
  // L'état réel l'emporte : bâche retirée = pas de bâche ; abri ouvert = effet de serre perdu.
  var st = coverShelterState(ctx, pool.id);
  if (st.cover && !st.cover.on) cover = 'none';
  if (st.shelter && st.shelter.open) shelter = 'none';
  var base = SHELTER_COEF[shelter] || SHELTER_COEF.none, f = COVER_FACTOR[cover] || COVER_FACTOR.none;
  var depth = meanDepth(parseJsonField(pool.dimensions));
  return { shelter: shelter, cover: cover, depth: depth, k: base.k * f.k / depth, s: base.s * f.s / depth };
}

function waterStep(t, w, k, s) { return t + k * (w.t - t) + s * w.r; }

/* ---------- Météo (Open-Meteo, gratuit, sans clé) ---------- */

function cached(ctx, key, seconds, fn) {
  var c = ctx.cache;
  var hit = c && c.get(key);
  if (hit) { try { return JSON.parse(hit); } catch (e) { /* recalcul */ } }
  var v = fn();
  if (c) { try { c.put(key, JSON.stringify(v), seconds); } catch (e) { /* trop gros : sans cache */ } }
  return v;
}

function meteoGet(ctx, url) {
  var res = ctx.http.fetch(url, { method: 'get' });
  if (res.status < 200 || res.status >= 300) throw new AppError('WEATHER_ERROR', 'Météo indisponible (' + res.status + ').');
  try { return JSON.parse(res.text); } catch (e) { throw new AppError('WEATHER_ERROR', 'Réponse météo illisible.'); }
}

/** {jour: {t: température moyenne de l'air, r: rayonnement MJ/m²}} */
function dailyMap(json) {
  var d = (json && json.daily) || {}, out = {};
  (d.time || []).forEach(function (day, i) {
    var t = d.temperature_2m_mean && d.temperature_2m_mean[i], r = d.shortwave_radiation_sum && d.shortwave_radiation_sum[i];
    if (typeof t === 'number' && isFinite(t)) out[day] = { t: t, r: typeof r === 'number' && isFinite(r) ? r : 0 };
  });
  return out;
}

function pastAndForecast(ctx, lat, lon) {
  return cached(ctx, 'wx:f:' + lat + ',' + lon, 10800, function () {
    return dailyMap(meteoGet(ctx, 'https://api.open-meteo.com/v1/forecast?latitude=' + lat + '&longitude=' + lon +
      '&daily=temperature_2m_mean,shortwave_radiation_sum&past_days=92&forecast_days=16&timezone=auto'));
  });
}

/** Normales par MM-JJ : moyenne des trois dernières années (archive Open-Meteo), sinon courbe approchée. */
function seasonalNormals(ctx, lat, lon, today) {
  try {
    return cached(ctx, 'wx:n:' + lat + ',' + lon + ':' + today.slice(0, 7), 21600, function () {
      var all = dailyMap(meteoGet(ctx, 'https://archive-api.open-meteo.com/v1/archive?latitude=' + lat + '&longitude=' + lon +
        '&start_date=' + addDays(today, -3 * 365) + '&end_date=' + addDays(today, -365 + 210) + '&daily=temperature_2m_mean,shortwave_radiation_sum&timezone=auto'));
      var acc = {};
      Object.keys(all).forEach(function (day) {
        var md = day.slice(5);
        var a = acc[md] = acc[md] || { t: 0, r: 0, n: 0 };
        a.t += all[day].t; a.r += all[day].r; a.n++;
      });
      var out = { source: 'archive' };
      Object.keys(acc).forEach(function (md) { out[md] = { t: acc[md].t / acc[md].n, r: acc[md].r / acc[md].n }; });
      if (Object.keys(out).length < 200) throw new AppError('WEATHER_ERROR', 'Normales incomplètes');
      return out;
    });
  } catch (e) {
    return { source: 'approx' };
  }
}

/** Normales approchées (France métropolitaine) si l'archive est indisponible. */
function approxNormal(day, lat) {
  var doy = Math.floor((Date.parse(day + 'T00:00:00Z') - Date.parse(day.slice(0, 4) + '-01-01T00:00:00Z')) / 86400000);
  var w = 2 * Math.PI / 365;
  return { t: 11.5 - 7.5 * Math.cos(w * (doy - 15)) - (Number(lat) - 46) * 0.6, r: 13 + 10 * Math.cos(w * (doy - 172)) };
}

/* ---------- Relevés et modèle ---------- */

/** Relevés de température de l'eau : une valeur par jour (moyenne), triés. */
function waterReadings(ctx, pool, today) {
  var from = new Date(Date.parse(addDays(today, -120) + 'T00:00:00Z')).toISOString();
  var byDay = {};
  partRange(ctx, pool.id, 'measurements', 'taken_at', from, ctx.now().toISOString()).forEach(function (m) {
    var v = (parseJsonField(m.values) || {}).temp;
    if (typeof v !== 'number') return;
    var day = localDay(new Date(m.taken_at), pool.timezone);
    (byDay[day] = byDay[day] || []).push(v);
  });
  return Object.keys(byDay).sort().map(function (day) {
    var vs = byDay[day];
    return { day: day, value: Math.round(vs.reduce(function (a, b) { return a + b; }, 0) / vs.length * 10) / 10 };
  });
}

/** Simulation d'un jour à l'autre ; null si une journée de météo manque. */
function simulate(t0, fromDay, toDay, weather, k, s) {
  var t = t0;
  for (var d = fromDay; d < toDay; d = addDays(d, 1)) {
    if (!weather[d]) return null;
    t = waterStep(t, weather[d], k, s);
  }
  return t;
}

var CAL_A = [0.25, 0.35, 0.5, 0.7, 1, 1.4, 2, 2.8, 4];
var CAL_B = [0, 0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4];

/** Recalage par moindres carrés sur les écarts entre relevés successifs (au moins trois relevés). */
function calibrate(readings, weather, cfg) {
  var pairs = [];
  for (var i = 1; i < readings.length; i++) {
    var a = readings[i - 1], b = readings[i];
    var gap = (Date.parse(b.day) - Date.parse(a.day)) / 86400000;
    if (gap >= 1 && gap <= 30) pairs.push([a, b]);
  }
  if (pairs.length < 2) return { k: cfg.k, s: cfg.s, calibrated: false, rmse: null, n: pairs.length };
  var best = null;
  CAL_A.forEach(function (fa) {
    CAL_B.forEach(function (fb) {
      var sse = 0, n = 0;
      pairs.forEach(function (p) {
        var t = simulate(p[0].value, p[0].day, p[1].day, weather, cfg.k * fa, cfg.s * fb);
        if (t !== null) { sse += (t - p[1].value) * (t - p[1].value); n++; }
      });
      if (n < 2) return;
      // Légère préférence pour les coefficients par défaut quand les relevés ne tranchent pas.
      var score = sse / n + 0.02 * (Math.log(fa) * Math.log(fa) + (fb - 1) * (fb - 1));
      if (!best || score < best.score) best = { score: score, fa: fa, fb: fb, rmse: Math.sqrt(sse / n), n: n };
    });
  });
  if (!best) return { k: cfg.k, s: cfg.s, calibrated: false, rmse: null, n: 0 };
  return { k: cfg.k * best.fa, s: cfg.s * best.fb, calibrated: true, rmse: Math.round(best.rmse * 100) / 100, n: best.n };
}

function weatherFor(day, forecast, normals, lat) {
  return forecast[day] || normals[day.slice(5)] || (day.slice(5) === '02-29' && normals['02-28']) || approxNormal(day, lat);
}

/** Projection depuis le dernier relevé ; dt/dr = écart appliqué aux jours après aujourd'hui (fourchette). */
function project(start, today, forecast, normals, lat, model, threshold, dt, fr) {
  // « Atteint » = l'eau repasse au-dessus du seuil après être descendue en dessous (pas l'eau encore tiède de l'automne).
  var t = start.value, curve = [], reached = null, below = start.value < threshold;
  for (var i = 0, d = start.day; i < 200; i++, d = addDays(d, 1)) {
    var w = weatherFor(d, forecast, normals, lat);
    if (d >= today) w = { t: w.t + dt, r: w.r * fr };
    t = waterStep(t, w, model.k, model.s);
    var next = addDays(d, 1);
    curve.push({ day: next, value: Math.round(t * 10) / 10 });
    if (t < threshold) below = true;
    if (reached === null && below && t >= threshold && next > today) reached = next;
    if (reached !== null && next >= addDays(reached, 10)) break;
  }
  return { reached: reached, curve: curve };
}

/** Estimation de la remise en service (sans contrôle de droits : utilisée aussi par le résumé quotidien). */
function computeRestart(ctx, pool) {
  var threshold = restartThreshold(pool);
  var base = { threshold: threshold, season_state: pool.season_state || 'in_service' };
  if (pool.latitude === '' || pool.latitude == null) return Object.assign(base, { status: 'no_location' });
  var today = localDay(ctx.now(), pool.timezone);
  var readings = waterReadings(ctx, pool, today);
  base.readings = readings;
  var cfg = thermalConfig(ctx, pool);
  base.config = { shelter: cfg.shelter, cover: cfg.cover, depth: Math.round(cfg.depth * 100) / 100 };
  if (!readings.length) return Object.assign(base, { status: 'no_reading' });
  var last = readings[readings.length - 1];
  base.last = last;
  // Seuil atteint : dernier relevé au-dessus du seuil, après un relevé en dessous depuis le début de l'hivernage.
  var since = pool.season_since ? localDay(new Date(pool.season_since), pool.timezone) : '';
  var cold = readings.some(function (r) { return r.day >= since && r.day < last.day && r.value < threshold; });
  if (last.value >= threshold && last.day >= since && cold) return Object.assign(base, { status: 'reached', date: last.day });
  var lat = Number(pool.latitude), lon = Number(pool.longitude);
  var forecast = pastAndForecast(ctx, lat, lon);
  var normals = seasonalNormals(ctx, lat, lon, today);
  var model = calibrate(readings, forecast, cfg);
  base.model = model;
  base.normals = normals.source;
  var mid = project(last, today, forecast, normals, lat, model, threshold, 0, 1);
  var early = project(last, today, forecast, normals, lat, model, threshold, 1.5, 1.15);
  var late = project(last, today, forecast, normals, lat, model, threshold, -1.5, 0.85);
  base.curve = mid.curve;
  if (!mid.reached) return Object.assign(base, { status: 'not_soon', after: addDays(last.day, 200), early: early.reached });
  var spread = late.reached ? (Date.parse(late.reached) - Date.parse(early.reached || mid.reached)) / 86400000 : 30;
  return Object.assign(base, { status: 'estimated', date: mid.reached, early: early.reached || mid.reached, late: late.reached,
    plus_minus: Math.max(2, Math.ceil(spread / 2)) });
}

/** Température de l'eau prévue sur 7 jours, depuis le dernier relevé (modèle recalé sur les relevés). */
function waterForecast(ctx, poolId) {
  requirePoolRole(ctx, poolId, 'reader');
  var pool = getPool(ctx, poolId);
  if (pool.latitude === '' || pool.latitude == null) return { status: 'no_location', days: [] };
  var today = localDay(ctx.now(), pool.timezone);
  var readings = waterReadings(ctx, pool, today);
  if (!readings.length) return { status: 'no_reading', days: [] };
  var last = readings[readings.length - 1];
  if (last.day < addDays(today, -30)) return { status: 'too_old', last: last, days: [] };
  var lat = Number(pool.latitude), lon = Number(pool.longitude);
  var cfg = thermalConfig(ctx, pool);
  var forecast = pastAndForecast(ctx, lat, lon);
  var normals = seasonalNormals(ctx, lat, lon, today);
  var model = calibrate(readings, forecast, cfg);
  var curve = project(last, today, forecast, normals, lat, model, -100, 0, 1).curve;
  var end = addDays(today, 7);
  return { status: 'ok', last: last, calibrated: model.calibrated, config: { shelter: cfg.shelter, cover: cfg.cover },
    days: curve.filter(function (c) { return c.day > today && c.day <= end; }) };
}

function restartEstimate(ctx, poolId) {
  requirePoolRole(ctx, poolId, 'reader');
  return computeRestart(ctx, getPool(ctx, poolId));
}

/* ---------- Alertes de remise en service (résumé quotidien) ---------- */

function poolRecipients(ctx, pool) {
  return ctx.store.select('members', function (m) { return m.pool_id === pool.id && m.status === 'active' && m.role !== 'reader'; })
    .filter(function (m) { return ctx.store.select('accounts', function (a) { return a.email === m.email && a.state === 'approved'; }).length > 0; })
    .map(function (m) { return m.email; });
}

function frDay(day) { return day.slice(8, 10) + '/' + day.slice(5, 7) + '/' + day.slice(0, 4); }

function sendRestartMail(ctx, pool, subject, intro) {
  var body = ['Bonjour,', '', intro, '', 'Liste de remise en route :'].concat(RESTART_CHECKLIST.map(function (x) { return '  - ' + x; }),
    ['', 'Ouvrir PoolMgmt : ' + (ctx.config.appUrl || '')]).join('\n');
  poolRecipients(ctx, pool).forEach(function (to) {
    try { notifyNow(ctx, to, { type: 'restart', pool: pool.name, pool_id: pool.id, title: subject.replace(/^PoolMgmt – [^:]*: /, ''), text: body.replace(/^Bonjour,\n\n/, '').replace(/\n\nOuvrir PoolMgmt : .*$/, '') }); } catch (e) { /* ignoré */ }
  });
}

/** Une alerte « X jours avant » et une alerte « seuil atteint » par hivernage. Renvoie le nombre de piscines alertées. */
function runSeasonAlerts(ctx) {
  var n = 0;
  ctx.store.select('pools', function (p) { return isWinterState(p.season_state); }).forEach(function (pool) {
    try {
      var est = computeRestart(ctx, pool);
      var alerts = parseJsonField(pool.restart_alerts) || {};
      var today = localDay(ctx.now(), pool.timezone);
      var changed = false;
      if (est.status === 'reached' && !alerts.reached) {
        sendRestartMail(ctx, pool, 'PoolMgmt – ' + pool.name + ' : ' + est.threshold + ' °C atteints',
          'L\'eau de « ' + pool.name + ' » a atteint ' + est.last.value + ' °C le ' + frDay(est.last.day) + ' (seuil ' + est.threshold + ' °C) : la remise en service peut commencer.');
        alerts.reached = today; alerts.before = alerts.before || today; changed = true;
      } else if (est.status === 'estimated' && restartAlertDays(pool) > 0 && !alerts.before &&
          (Date.parse(est.early) - Date.parse(today)) / 86400000 <= restartAlertDays(pool)) {
        sendRestartMail(ctx, pool, 'PoolMgmt – ' + pool.name + ' : remise en service vers le ' + frDay(est.date),
          'D\'après les relevés et la météo, l\'eau de « ' + pool.name + ' » devrait atteindre ' + est.threshold + ' °C vers le ' + frDay(est.date) +
          ' (± ' + est.plus_minus + ' jours). Pensez à préparer la remise en route.');
        alerts.before = today; changed = true;
      }
      if (changed) { ctx.store.update('pools', pool.id, touched(ctx, { restart_alerts: JSON.stringify(alerts) })); n++; }
    } catch (e) {
      console.error('Alerte de saison ' + pool.id + ' : ' + (e && e.message));
    }
  });
  return n;
}
