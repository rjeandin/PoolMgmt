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

function parseJsonField(v) {
  if (v === '' || v == null) return null;
  if (typeof v === 'object') return v;
  try { return JSON.parse(v); } catch (e) { return null; }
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
  var backToService = false;
  if (p.season_state !== undefined) {
    check(SEASON_STATES.indexOf(p.season_state) >= 0, 'État de saison inconnu');
    backToService = p.season_state === 'in_service' && getPool(ctx, poolId).season_state === 'winter';
    patch.season_state = p.season_state;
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
  var pool = ctx.store.update('pools', poolId, touched(ctx, patch));
  if (backToService) rescheduleSeason(ctx, pool);
  audit(ctx, 'pool.update', poolId, Object.keys(patch).join(','));
  return pool;
}

function getPoolDetails(ctx, poolId) {
  var member = requirePoolRole(ctx, poolId, 'reader');
  var p = getPool(ctx, poolId);
  var dash = latestWithColors(ctx, poolId);
  return {
    latest: dash.latest, bands: dash.bands, regime: dash.regime, overrides: dash.overrides, tasks: poolTasks(ctx, p),
    pool: { id: p.id, name: p.name, volume_m3: p.volume_m3, season_state: p.season_state || 'in_service', shape: p.shape || '', dimensions: parseJsonField(p.dimensions), photo_id: p.photo_id || '' },
    role: member.role,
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
  audit(ctx, 'pool.delete', poolId, pool.name);
  return true;
}
