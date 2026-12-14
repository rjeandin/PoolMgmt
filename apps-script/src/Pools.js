// Piscines (spec § 3, § 5.2).
function createPool(ctx, payload) {
  var p = payload || {};
  var name = String(p.name || '').trim();
  var volume = Number(p.volume_m3);
  check(name.length >= 1 && name.length <= 60, 'Nom : 1 à 60 caractères');
  check(isFinite(volume) && volume >= 1 && volume <= 2000, 'Volume : de 1 à 2000 m³');
  var account = requireApproved(ctx);
  if (!isOwner(ctx)) {
    var max = account.max_pools === '' || account.max_pools == null ? DEFAULT_MAX_POOLS : Number(account.max_pools);
    var owned = adminPoolIds(ctx, ctx.actor).length;
    if (owned >= max) throw new AppError('LIMIT_REACHED', 'Limite de ' + max + ' piscine(s) atteinte');
  }
  var pool = ctx.store.insert('pools', newRow(ctx, { name: name, volume_m3: volume, timezone: 'Europe/Paris', season_state: 'in_service' }));
  ctx.store.insert('members', newRow(ctx, { pool_id: pool.id, email: ctx.actor, role: 'admin', status: 'active', invited_by: ctx.actor }));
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
