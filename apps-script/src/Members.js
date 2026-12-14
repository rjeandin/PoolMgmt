// Membres et rôles d'une piscine (spec § 3).
var ROLE_RANK = { reader: 1, user: 2, admin: 3 };

function requirePoolRole(ctx, poolId, minRole) {
  getPool(ctx, poolId);
  var m = ctx.store.select('members', function (x) {
    return x.pool_id === poolId && x.email === ctx.actor && x.status === 'active';
  })[0];
  if (!m || ROLE_RANK[m.role] < ROLE_RANK[minRole]) throw new AppError('FORBIDDEN', 'Droits insuffisants sur cette piscine');
  return m;
}

function listMembers(ctx, poolId) {
  requirePoolRole(ctx, poolId, 'reader');
  return ctx.store.select('members', function (m) { return m.pool_id === poolId; });
}

function findMember(ctx, poolId, email) {
  var e = normalizeEmail(email);
  return ctx.store.select('members', function (m) { return m.pool_id === poolId && m.email === e; })[0] || null;
}

var INVITES_PENDING_PER_DAY = 10;

function inviteMember(ctx, poolId, email, role) {
  requirePoolRole(ctx, poolId, 'admin');
  var e = normalizeEmail(email);
  check(isValidEmail(e), 'Adresse e-mail invalide');
  check(!!ROLE_RANK[role], 'Rôle invalide');
  if (findMember(ctx, poolId, e)) throw new AppError('CONFLICT', 'Déjà membre de cette piscine');
  var account = getAccount(ctx, e);
  if (account && (account.state === 'refused' || account.state === 'suspended')) {
    throw new AppError('CONFLICT', 'Ce compte ne peut pas être invité');
  }
  var status = account && account.state === 'approved' ? 'active' : 'pending';
  if (status === 'pending' && !isOwner(ctx)) {
    var today = nowIso(ctx).slice(0, 10);
    var n = ctx.store.select('audit', function (a) { return a.action === 'member.invite_pending' && a.actor === ctx.actor && String(a.at).slice(0, 10) === today; }).length;
    if (n >= INVITES_PENDING_PER_DAY) throw new AppError('LIMIT_REACHED', 'Trop d\'invitations à valider aujourd\'hui (' + INVITES_PENDING_PER_DAY + ')');
  }
  if (!account) {
    ctx.store.insert('accounts', newRow(ctx, { email: e, display_name: '', state: 'pending', origin: 'admin_invite', max_pools: DEFAULT_MAX_POOLS }));
  }
  var m = ctx.store.insert('members', newRow(ctx, { pool_id: poolId, email: e, role: role, status: status, invited_by: ctx.actor }));
  audit(ctx, 'member.invite', poolId, e + ':' + role);
  if (status === 'pending') {
    audit(ctx, 'member.invite_pending', poolId, e);
    var pool = getPool(ctx, poolId);
    mailOwner(ctx, 'PoolMgmt – validation demandée pour ' + e + ' (invité par ' + ctx.actor + ' sur ' + pool.name + ')',
      ctx.actor + ' invite ' + e + ' comme « ' + role + ' » sur la piscine « ' + pool.name + ' ».\nCe compte doit d\'abord être validé :');
  }
  return m;
}

/** Admins actifs dont le compte est validé (un admin suspendu ne compte pas). */
function activeAdminCount(ctx, poolId) {
  return ctx.store.select('members', function (m) { return m.pool_id === poolId && m.role === 'admin' && m.status === 'active'; })
    .filter(function (m) { var a = getAccount(ctx, m.email); return a && a.state === 'approved'; }).length;
}

function mustFindMember(ctx, poolId, email) {
  var m = findMember(ctx, poolId, email);
  if (!m) throw new AppError('NOT_FOUND', 'Membre introuvable');
  return m;
}

function setMemberRole(ctx, poolId, email, role) {
  requirePoolRole(ctx, poolId, 'admin');
  check(!!ROLE_RANK[role], 'Rôle invalide');
  var m = mustFindMember(ctx, poolId, email);
  if (m.role === 'admin' && role !== 'admin' && m.status === 'active' && activeAdminCount(ctx, poolId) <= 1) {
    throw new AppError('CONFLICT', 'La piscine doit garder au moins un admin');
  }
  m = ctx.store.update('members', m.id, touched(ctx, { role: role }));
  audit(ctx, 'member.role', poolId, m.email + ':' + role);
  return m;
}

function removeMember(ctx, poolId, email) {
  requirePoolRole(ctx, poolId, 'admin');
  var m = mustFindMember(ctx, poolId, email);
  if (m.role === 'admin' && m.status === 'active' && activeAdminCount(ctx, poolId) <= 1) {
    throw new AppError('CONFLICT', 'La piscine doit garder au moins un admin');
  }
  ctx.store.update('members', m.id, touched(ctx, { deleted: true }));
  audit(ctx, 'member.remove', poolId, m.email);
  return true;
}

function activatePendingMemberships(ctx, email) {
  var e = normalizeEmail(email);
  var pending = ctx.store.select('members', function (m) { return m.email === e && m.status === 'pending'; });
  pending.forEach(function (m) { ctx.store.update('members', m.id, touched(ctx, { status: 'active' })); });
  return pending.length;
}
