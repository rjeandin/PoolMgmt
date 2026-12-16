// Sonde iopool (spec § 8.2) : clé par piscine côté serveur, import horaire de la dernière mesure.
var IOPOOL_API = 'https://api.iopool.com/v1';
var IOPOOL_STALE_DAYS = 3;

function iopoolKeyName(poolId) { return 'IOPOOL_KEY_' + poolId; }
function iopoolKey(ctx, poolId) { return ctx.secrets ? ctx.secrets.get(iopoolKeyName(poolId)) : null; }

function iopoolGet(ctx, key, path) {
  var res = ctx.http.fetch(IOPOOL_API + path, { method: 'get', headers: { 'x-api-key': key } });
  if (res.status === 401 || res.status === 403) throw new AppError('IOPOOL_ERROR', 'Clé iopool refusée (vérifiez-la dans l\'application iopool, Réglages).');
  if (res.status === 404) throw new AppError('IOPOOL_ERROR', 'Bassin iopool introuvable.');
  if (res.status === 429) throw new AppError('IOPOOL_ERROR', 'iopool limite les appels pour le moment. Réessayez plus tard.');
  if (res.status < 200 || res.status >= 300) throw new AppError('IOPOOL_ERROR', 'iopool indisponible (' + res.status + ').');
  try { return JSON.parse(res.text); } catch (e) { throw new AppError('IOPOOL_ERROR', 'Réponse iopool illisible.'); }
}

/** Horodatage iopool : ISO, ou secondes / millisecondes depuis 1970. */
function iopoolTime(x) {
  if (x === null || x === undefined || x === '') return null;
  var n = typeof x === 'number' ? x : /^\d+$/.test(String(x)) ? Number(x) : NaN;
  var t = isFinite(n) ? new Date(n < 1e12 ? n * 1000 : n) : new Date(String(x));
  return isNaN(t.getTime()) ? null : t;
}

/** Lecture tolérante d'un bassin iopool (le format n'est pas documenté en détail). */
function parseIopoolPool(o) {
  if (!o || typeof o !== 'object') return null;
  var m = o.latestMeasure || o.latest_measure || o.lastMeasure || null;
  var num = function (v) { var x = typeof v === 'string' ? Number(v) : v; return typeof x === 'number' && isFinite(x) ? x : null; };
  var id = String(o.id || o._id || '');
  if (!id) return null;
  var adv = o.advice && typeof o.advice === 'object' ? o.advice : {};
  var filt = num(adv.filtrationDuration !== undefined ? adv.filtrationDuration : adv.filtration_duration);
  var action = o.hasAnActionRequired !== undefined ? o.hasAnActionRequired : o.has_an_action_required;
  return {
    id: id, title: String(o.title || o.name || 'Bassin iopool').slice(0, 60), mode: String(o.mode || '').slice(0, 30),
    // Conseils de l'application iopool : durée de filtration (heures par jour) et « action requise ».
    filtration: filt !== null && filt >= 0 && filt <= 24 ? Math.round(filt * 10) / 10 : null,
    action: action === true || action === 'true',
    measure: m && typeof m === 'object' ? {
      at: iopoolTime(m.measuredAt || m.measured_at || m.date), temp: num(m.temperature), ph: num(m.ph), orp: num(m.orp),
      valid: m.isValid !== false && m.is_valid !== false,
    } : null,
  };
}

function iopoolList(ctx, key) {
  var json = iopoolGet(ctx, key, '/pools');
  var arr = Array.isArray(json) ? json : (json && Array.isArray(json.pools) ? json.pools : []);
  return arr.map(parseIopoolPool).filter(Boolean);
}

function iopoolPoolView(x) {
  var m = x.measure;
  return { id: x.id, title: x.title, mode: x.mode,
    latest: m ? { at: m.at ? m.at.toISOString() : '', temp: m.temp, ph: m.ph, orp: m.orp } : null };
}

/** Vue de l'état iopool d'une piscine (jamais la clé). */
function iopoolView(ctx, pool) {
  var linked = !!pool.iopool_id;
  var last = String(pool.iopool_last_at || '');
  var stale = linked && !isWinterState(pool.season_state) && String(pool.iopool_mode || '').toUpperCase() !== 'WINTER' &&
    (!last || ctx.now().getTime() - Date.parse(last) > IOPOOL_STALE_DAYS * 86400000);
  return { has_key: !!iopoolKey(ctx, pool.id), linked: linked, title: String(pool.iopool_title || ''), last_at: last,
    mode: String(pool.iopool_mode || ''), status: String(pool.iopool_status || ''), stale: stale,
    action_required: linked && (pool.iopool_action === true || pool.iopool_action === 'true' || pool.iopool_action === 'TRUE'),
    filtration_hours: linked ? numOrNull(pool.iopool_filtration) : null };
}

function setIopoolKey(ctx, poolId, key) {
  requirePoolRole(ctx, poolId, 'admin');
  if (key === null) {
    ctx.secrets.del(iopoolKeyName(poolId));
    ctx.store.update('pools', poolId, touched(ctx, { iopool_id: '', iopool_title: '', iopool_mode: '', iopool_status: '', iopool_action: '', iopool_filtration: '' }));
    audit(ctx, 'iopool.key', poolId, 'delete');
    return { pools: [] };
  }
  check(typeof key === 'string' && /^[\x21-\x7e]{8,200}$/.test(key), 'Clé iopool invalide');
  var list = iopoolList(ctx, key);
  ctx.secrets.set(iopoolKeyName(poolId), key);
  audit(ctx, 'iopool.key', poolId, 'set');
  return { pools: list.map(iopoolPoolView) };
}

function listIopoolPools(ctx, poolId) {
  requirePoolRole(ctx, poolId, 'admin');
  var key = iopoolKey(ctx, poolId);
  if (!key) throw new AppError('VALIDATION', 'Enregistrez d\'abord la clé iopool');
  return { pools: iopoolList(ctx, key).map(iopoolPoolView) };
}

/** Associe (ou dissocie avec id null) un bassin iopool, puis importe sa dernière mesure. */
function linkIopool(ctx, poolId, iopoolId) {
  requirePoolRole(ctx, poolId, 'admin');
  if (iopoolId === null) {
    ctx.store.update('pools', poolId, touched(ctx, { iopool_id: '', iopool_title: '', iopool_mode: '', iopool_status: '', iopool_action: '', iopool_filtration: '' }));
    audit(ctx, 'iopool.link', poolId, '');
    return iopoolView(ctx, getPool(ctx, poolId));
  }
  var key = iopoolKey(ctx, poolId);
  if (!key) throw new AppError('VALIDATION', 'Enregistrez d\'abord la clé iopool');
  var found = iopoolList(ctx, key).filter(function (x) { return x.id === iopoolId; })[0];
  if (!found) throw new AppError('NOT_FOUND', 'Bassin iopool introuvable');
  // Même bassin qu'avant : on garde l'horodatage de la dernière mesure importée (pas de doublon).
  var prev = getPool(ctx, poolId);
  var same = prev.iopool_id === found.id;
  var lastAt = same ? String(prev.iopool_last_at || '') : '';
  ctx.store.update('pools', poolId, touched(ctx, { iopool_id: found.id, iopool_title: found.title, iopool_mode: found.mode, iopool_status: '', iopool_last_at: lastAt,
    iopool_action: same ? prev.iopool_action : '', iopool_filtration: same ? prev.iopool_filtration : '' }));
  audit(ctx, 'iopool.link', poolId, found.id);
  importIopool(ctx, getPool(ctx, poolId), found);
  return iopoolView(ctx, getPool(ctx, poolId));
}

/** Importe la dernière mesure si elle est nouvelle. Renvoie true si une mesure a été créée. */
function importIopool(ctx, pool, known) {
  var key = iopoolKey(ctx, pool.id);
  if (!pool.iopool_id || !key) return false;
  var x;
  try {
    x = known || parseIopoolPool(iopoolGet(ctx, key, '/pool/' + encodeURIComponent(pool.iopool_id)));
    if (!x) throw new AppError('IOPOOL_ERROR', 'Réponse iopool illisible.');
  } catch (e) {
    ctx.store.update('pools', pool.id, touched(ctx, { iopool_status: String(e && e.message || 'Erreur iopool').slice(0, 200) }));
    throw e;
  }
  var wasAction = pool.iopool_action === true || pool.iopool_action === 'true' || pool.iopool_action === 'TRUE';
  var patch = { iopool_mode: x.mode, iopool_status: 'ok', iopool_action: x.action ? 'true' : '', iopool_filtration: x.filtration === null ? '' : x.filtration };
  // iopool signale une action à faire : un e-mail aux membres qui peuvent agir, une seule fois tant qu'elle reste signalée.
  if (x.action && !wasAction) {
    // Enregistré avant l'envoi : si la suite échoue, l'e-mail ne repart pas à l'heure suivante.
    ctx.store.update('pools', pool.id, touched(ctx, { iopool_action: 'true' }));
    try {
      poolRecipients(ctx, pool).forEach(function (to) {
        ctx.mailer.send({ to: to, subject: 'PoolMgmt – iopool signale une action à faire (' + pool.name + ')',
          body: 'Bonjour,\n\nLa sonde iopool de « ' + pool.name + ' » indique qu\'une action est nécessaire. Ouvrez l\'application iopool pour le détail, et PoolMgmt pour les conseils et les doses.\n\n' + (ctx.config.appUrl || '') });
      });
    } catch (e) { /* e-mail facultatif */ }
  }
  var m = x.measure, created = false;
  // Horodatage dans le futur (horloge de la sonde) : ignoré, sinon la même mesure reviendrait chaque heure.
  if (m && m.valid && m.at && m.at.getTime() <= ctx.now().getTime() + 300000) {
    var iso = (m.at.getTime() > ctx.now().getTime() ? ctx.now() : m.at).toISOString();
    var values = {};
    [['temp', m.temp], ['ph', m.ph], ['orp', m.orp]].forEach(function (kv) {
      var p = PARAM_INDEX[kv[0]];
      if (kv[1] !== null && kv[1] >= p[3] && kv[1] <= p[4]) values[kv[0]] = Math.round(kv[1] * 100) / 100;
    });
    if (Object.keys(values).length && (!pool.iopool_last_at || iso > String(pool.iopool_last_at)) && !iopoolAlreadyImported(ctx, pool.id, iso)) {
      insertMeasurement(ctx, pool.id, { source: 'iopool', taken_at: iso, values: values, note: '' });
      patch.iopool_last_at = iso;
      created = true;
    }
  }
  ctx.store.update('pools', pool.id, touched(ctx, patch));
  return created;
}

/** Mesure iopool déjà enregistrée à cet instant (ré-association après dissociation). */
function iopoolAlreadyImported(ctx, poolId, iso) {
  var store = partitionStore(ctx, poolId, new Date(iso).getUTCFullYear(), false);
  return !!store && partSelect(store, 'measurements', function (m) { return m.pool_id === poolId && m.source === 'iopool' && String(m.taken_at) === iso; }).length > 0;
}

/** Import à la demande (utilisateur). */
function iopoolSync(ctx, poolId) {
  requirePoolRole(ctx, poolId, 'user');
  var pool = getPool(ctx, poolId);
  if (!pool.iopool_id) throw new AppError('VALIDATION', 'Aucun bassin iopool associé');
  var imported = importIopool(ctx, pool, null);
  audit(ctx, 'iopool.sync', poolId, imported ? 'new' : 'none');
  return { imported: imported, iopool: iopoolView(ctx, getPool(ctx, poolId)) };
}

/** Déclencheur horaire : toutes les piscines associées. Renvoie le nombre de mesures créées. */
function runIopoolImport(ctx) {
  var n = 0;
  ctx.store.select('pools', function (p) { return !!p.iopool_id; }).forEach(function (pool) {
    try { if (importIopool(ctx, pool, null)) n++; } catch (e) { console.error('iopool ' + pool.id + ' : ' + (e && e.message)); }
  });
  return n;
}
