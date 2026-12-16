// Piscines (spec § 3, § 5.2).
function createPool(ctx, payload) {
  var p = payload || {};
  var name = String(p.name || '').trim();
  var volume = Number(p.volume_m3);
  check(name.length >= 1 && name.length <= 60 && !/[\u0000-\u001f\u007f]/.test(name), 'Nom : 1 à 60 caractères, sans caractère de contrôle');
  check(isFinite(volume) && volume >= 1 && volume <= 2000, 'Volume : de 1 à 2000 m³');
  var account = requireApproved(ctx);
  if (!isOwner(ctx)) {
    var max = account.max_pools === '' || account.max_pools == null ? DEFAULT_MAX_POOLS : Number(account.max_pools);
    var owned = adminPoolIds(ctx, ctx.actor).length;
    if (owned >= max) throw new AppError('LIMIT_REACHED', 'Limite de ' + max + ' piscine(s) atteinte');
    // Créations sur 30 jours glissants, piscines supprimées comprises : supprimer puis recréer ne contourne pas la limite.
    var since = new Date(ctx.now().getTime() - 30 * 86400000).toISOString();
    var recent = ctx.store.select('audit', function (a) { return a.action === 'pool.create' && a.actor === ctx.actor && String(a.at) >= since; }).length;
    if (recent >= Math.max(max, 1) * 2) throw new AppError('LIMIT_REACHED', 'Trop de piscines créées ces 30 derniers jours');
  }
  var pool = ctx.store.insert('pools', newRow(ctx, { name: name, volume_m3: volume, timezone: 'Europe/Paris', season_state: 'in_service' }));
  ctx.store.insert('members', newRow(ctx, { pool_id: pool.id, email: ctx.actor, role: 'admin', status: 'active', invited_by: ctx.actor }));
  seedProducts(ctx, ctx.store, pool.id);
  seedTasks(ctx, ctx.store, pool.id);
  audit(ctx, 'pool.create', pool.id, name);
  return pool;
}

function adminPoolIds(ctx, email) {
  var poolIds = ctx.store.select('pools').map(function (p) { return p.id; });
  return ctx.store.select('members', function (m) {
    return m.email === email && m.role === 'admin' && m.status === 'active' && poolIds.indexOf(m.pool_id) >= 0;
  }).map(function (m) { return m.pool_id; });
}

function getPool(ctx, poolId) {
  var p = ctx.store.select('pools', function (x) { return x.id === poolId; })[0];
  if (!p) throw new AppError('NOT_FOUND', 'Piscine introuvable');
  return p;
}

function listMyPools(ctx) {
  var mine = ctx.store.select('members', function (m) { return m.email === ctx.actor && m.status === 'active'; });
  var byId = {};
  mine.forEach(function (m) { byId[m.pool_id] = m.role; });
  return ctx.store.select('pools', function (p) { return byId[p.id]; })
    .map(function (p) { return { id: p.id, name: p.name, role: byId[p.id] }; });
}

function listAllPools(ctx) {
  requireOwner(ctx);
  var members = ctx.store.select('members', function (m) { return m.role === 'admin' && m.status === 'active'; });
  return ctx.store.select('pools').map(function (p) {
    return {
      id: p.id, name: p.name, volume_m3: p.volume_m3,
      admins: members.filter(function (m) { return m.pool_id === p.id; }).map(function (m) { return m.email; }),
    };
  });
}

var SHAPES = ['rect_flat', 'rect_slope', 'rect_zones', 'round', 'oval', 'freeform', 'l_shape'];

function numOrNull(v) {
  if (v === '' || v === null || v === undefined) return null;
  var n = Number(v);
  return isFinite(n) ? n : null;
}

function parseJsonField(v) {
  if (v === '' || v == null) return null;
  if (typeof v === 'object') return v;
  try { return JSON.parse(v); } catch (e) { return null; }
}

/** Avancement du guide de remise en service : { started: 'AAAA-MM-JJ' | '', done: [identifiants d'étapes] }. */
function restartProgressView(p) {
  var v = parseJsonField(p.restart_progress) || {};
  return { started: typeof v.started === 'string' ? v.started : '', done: Array.isArray(v.done) ? v.done : [] };
}

/**
 * Coche ou décoche les étapes du guide ; ouvert aux utilisateurs (pas seulement aux admins).
 * { step, checked } : une seule étape, fusionnée avec l'état enregistré (deux membres peuvent cocher en même temps).
 * { started, done } : remplace tout (« Tout décocher »).
 */
function setRestartProgress(ctx, poolId, payload) {
  requirePoolRole(ctx, poolId, 'user');
  var p = payload || {};
  if (p.step !== undefined) {
    check(typeof p.step === 'string' && /^[a-z0-9_]{1,40}$/.test(p.step), 'Identifiant d\'étape invalide');
    var pool0 = getPool(ctx, poolId);
    var cur = restartProgressView(pool0);
    var rest = cur.done.filter(function (id) { return id !== p.step; });
    if (p.checked === true) rest.push(p.step);
    check(rest.length <= 60, 'Étapes : 60 au plus');
    p = { started: cur.started || (p.checked === true ? localDay(ctx.now(), pool0.timezone) : ''), done: rest };
  }
  var started = p.started === undefined || p.started === null ? '' : String(p.started);
  check(started === '' || /^\d{4}-\d{2}-\d{2}$/.test(started), 'Date de début invalide');
  check(Array.isArray(p.done) && p.done.length <= 60, 'Étapes : liste attendue (60 au plus)');
  var seen = {};
  var done = p.done.filter(function (id) {
    check(typeof id === 'string' && /^[a-z0-9_]{1,40}$/.test(id), 'Identifiant d\'étape invalide');
    if (seen[id]) return false;
    seen[id] = true;
    return true;
  });
  var pool = ctx.store.update('pools', poolId, touched(ctx, { restart_progress: started || done.length ? JSON.stringify({ started: started, done: done }) : '' }));
  return restartProgressView(pool);
}

function updatePool(ctx, poolId, payload) {
  requirePoolRole(ctx, poolId, 'admin');
  var p = payload || {};
  var patch = {};
  if (p.name !== undefined) {
    var name = String(p.name).trim();
    check(name.length >= 1 && name.length <= 60 && !/[\u0000-\u001f\u007f]/.test(name), 'Nom : 1 à 60 caractères, sans caractère de contrôle');
    patch.name = name;
  }
  if (p.volume_m3 !== undefined) {
    var v = Number(p.volume_m3);
    check(isFinite(v) && v >= 1 && v <= 2000, 'Volume : de 1 à 2000 m³');
    patch.volume_m3 = Math.round(v * 10) / 10;
  }
  var backToService = false, seasonEntry = null;
  if (p.season_state !== undefined) {
    check(SEASON_STATES.indexOf(p.season_state) >= 0, 'État de saison inconnu');
    var prev = getPool(ctx, poolId).season_state || 'in_service';
    var note = String(p.season_note || '');
    check(note.length <= 400, 'Liste de contrôle : 400 caractères au plus');
    if (p.season_state !== prev) {
      var at = entryDate(ctx, p.season_date);
      backToService = isWinterState(prev) && !isWinterState(p.season_state);
      patch.season_state = p.season_state;
      patch.season_since = at.toISOString();
      // Entrée en hivernage : les alertes de remise en service repartent de zéro.
      if (isWinterState(p.season_state) && !isWinterState(prev)) { patch.restart_alerts = ''; patch.restart_progress = ''; }
      seasonEntry = { type: 'season', taken_at: at.toISOString(), note: 'Saison : ' + SEASON_LABELS[prev] + ' → ' + SEASON_LABELS[p.season_state] + (note ? '. ' + note : '') };
    }
  }
  if (p.restart_threshold !== undefined) {
    var th = Number(p.restart_threshold);
    check(isFinite(th) && th >= 5 && th <= 30, 'Seuil de remise en service : de 5 à 30 °C');
    patch.restart_threshold = Math.round(th * 2) / 2;
  }
  if (p.restart_alert_days !== undefined) {
    var ad = Number(p.restart_alert_days);
    check(ad === Math.floor(ad) && ad >= 0 && ad <= 120, 'Délai d\'alerte : de 0 à 120 jours');
    patch.restart_alert_days = ad;
  }
  if (p.shape !== undefined) {
    check(SHAPES.indexOf(p.shape) >= 0, 'Forme inconnue');
    patch.shape = p.shape;
  }
  if (p.dimensions !== undefined) {
    check(p.dimensions && typeof p.dimensions === 'object' && !Array.isArray(p.dimensions), 'Dimensions invalides');
    var json = JSON.stringify(p.dimensions);
    check(json.length <= 2000, 'Dimensions trop longues');
    patch.dimensions = json;
  }
  if (p.location !== undefined) {
    var loc = p.location;
    if (loc === null) {
      patch.address = ''; patch.latitude = ''; patch.longitude = '';
    } else {
      check(loc && typeof loc === 'object', 'Localisation invalide');
      check(typeof loc.latitude === 'number' && typeof loc.longitude === 'number', 'Coordonnées invalides');
      var lat = loc.latitude, lon = loc.longitude;
      check(isFinite(lat) && lat >= -90 && lat <= 90 && isFinite(lon) && lon >= -180 && lon <= 180, 'Coordonnées invalides');
      var addr = String(loc.address || '').trim();
      check(addr.length <= 120 && !/[\u0000-\u001f\u007f]/.test(addr), 'Adresse : 120 caractères au plus');
      // Précision ~100 m : suffisante pour la météo, sans situer la maison au mètre près.
      patch.address = addr; patch.latitude = Math.round(lat * 1000) / 1000; patch.longitude = Math.round(lon * 1000) / 1000;
    }
  }
  if (p.offpeak !== undefined) {
    check(Array.isArray(p.offpeak) && p.offpeak.length <= 2, 'Heures creuses : deux plages au plus');
    var hhmm = /^([01]\d|2[0-3]):[0-5]\d$/;
    var windows = p.offpeak.map(function (w) {
      check(w && hhmm.test(w.from) && hhmm.test(w.to) && w.from !== w.to, 'Heures creuses : format HH:MM, début différent de la fin');
      return { from: w.from, to: w.to };
    });
    if (windows.length === 2) {
      // Deux plages qui se chevauchent (minuit compris) : refusé.
      var mins = function (t) { return Number(t.slice(0, 2)) * 60 + Number(t.slice(3)); };
      var covers = function (w, m) { var a = mins(w.from), b = mins(w.to); return a < b ? m >= a && m < b : m >= a || m < b; };
      check(!covers(windows[0], mins(windows[1].from)) && !covers(windows[1], mins(windows[0].from)), 'Heures creuses : les deux plages se chevauchent');
    }
    patch.offpeak = JSON.stringify(windows);
  }
  if (p.pump_power_w !== undefined) {
    var pw = p.pump_power_w === '' || p.pump_power_w === null ? '' : Number(p.pump_power_w);
    check(pw === '' || (isFinite(pw) && pw >= 0 && pw <= 10000), 'Puissance de la pompe : de 0 à 10 000 W');
    patch.pump_power_w = pw;
  }
  if (p.kwh_price !== undefined) {
    var kp = p.kwh_price === '' || p.kwh_price === null ? '' : (typeof p.kwh_price === 'number' ? p.kwh_price : parseNumber(p.kwh_price));
    check(kp === '' || (isFinite(kp) && kp >= 0 && kp <= 5), 'Prix du kWh : de 0 à 5 €');
    patch.kwh_price = kp;
  }
  if (p.filtration_min_hours !== undefined) {
    var mh = Number(p.filtration_min_hours);
    check(isFinite(mh) && mh >= 0 && mh <= 24, 'Filtration minimale : de 0 à 24 h');
    patch.filtration_min_hours = Math.round(mh * 2) / 2;
  }
  var pool = ctx.store.update('pools', poolId, touched(ctx, patch));
  if (backToService) rescheduleSeason(ctx, pool);
  if (seasonEntry) addMaintenance(ctx, poolId, seasonEntry);
  audit(ctx, 'pool.update', poolId, Object.keys(patch).join(','));
  return pool;
}

function getPoolDetails(ctx, poolId) {
  var member = requirePoolRole(ctx, poolId, 'reader');
  var p = getPool(ctx, poolId);
  var dash = latestWithColors(ctx, poolId);
  var cs = coverShelterState(ctx, poolId);
  return {
    latest: dash.latest, bands: dash.bands, regime: dash.regime, overrides: dash.overrides, tasks: poolTasks(ctx, p),
    pool: { id: p.id, name: p.name, volume_m3: p.volume_m3, season_state: p.season_state || 'in_service', shape: p.shape || '', dimensions: parseJsonField(p.dimensions), photo_id: p.photo_id || '',
      address: p.address || '', latitude: numOrNull(p.latitude), longitude: numOrNull(p.longitude),
      offpeak: parseJsonField(p.offpeak) || [], filtration_min_hours: numOrNull(p.filtration_min_hours),
      pump_power_w: numOrNull(p.pump_power_w), kwh_price: numOrNull(p.kwh_price),
      restart_progress: restartProgressView(p),
      season_since: String(p.season_since || ''), restart_threshold: restartThreshold(p), restart_alert_days: restartAlertDays(p) },
    iopool: iopoolView(ctx, p),
    last_shock_at: lastShockAt(ctx, poolId),
    cover_state: cs.cover,
    shelter_state: cs.shelter,
    role: member.role,
    ai_enabled: !!(ctx.secrets && aiEnabled(ctx)),
    equipment: currentEquipment(ctx, poolId),
    products: ctx.store.select('products', function (x) { return x.pool_id === poolId; }),
  };
}

/**
 * Suppression d'une piscine (admin de la piscine ou propriétaire), après saisie de son nom.
 * Suppression logique : la piscine et ses accès disparaissent ; les données et les images
 * restent dans le classeur et le Drive (récupérables par le propriétaire).
 */
function deletePool(ctx, poolId, confirmName) {
  var pool = getPool(ctx, poolId);
  if (!isOwner(ctx)) requirePoolRole(ctx, poolId, 'admin');
  check(String(confirmName || '').trim() === String(pool.name).trim(), 'Saisissez exactement le nom de la piscine pour confirmer');
  ctx.store.select('members', function (m) { return m.pool_id === poolId; })
    .forEach(function (m) { ctx.store.update('members', m.id, touched(ctx, { deleted: true })); });
  ctx.store.update('pools', poolId, touched(ctx, { deleted: true }));
  if (ctx.secrets) ctx.secrets.del(iopoolKeyName(poolId));
  audit(ctx, 'pool.delete', poolId, pool.name);
  return true;
}

/** Date du dernier traitement choc (180 derniers jours), '' sinon. */
function lastShockAt(ctx, poolId) {
  var to = ctx.now().toISOString(), from = new Date(ctx.now().getTime() - 180 * 86400000).toISOString();
  var last = '';
  partRange(ctx, poolId, 'treatments', 'done_at', from, to).forEach(function (t) {
    if (t.reason === 'shock' && String(t.done_at) > last) last = String(t.done_at);
  });
  return last;
}
