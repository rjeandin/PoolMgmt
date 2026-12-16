// Comptes et validation par le propriétaire de l'instance (spec § 3).
var DEFAULT_MAX_POOLS = 3;
var REFUSAL_COOLDOWN_DAYS = 30;

function isOwner(ctx) {
  return !!ctx.actor && ctx.actor === normalizeEmail(ctx.config.ownerEmail);
}

function getAccount(ctx, email) {
  var e = normalizeEmail(email);
  return ctx.store.select('accounts', function (a) { return a.email === e; })[0] || null;
}

function requireOwner(ctx) {
  if (!isOwner(ctx)) throw new AppError('FORBIDDEN', 'Réservé au propriétaire');
}

function touchLogin(ctx) {
  var a = getAccount(ctx, ctx.actor);
  if (!a && isOwner(ctx)) {
    a = ctx.store.insert('accounts', newRow(ctx, { email: ctx.actor, display_name: '', state: 'approved', origin: 'owner', validated_by: ctx.actor, validated_at: nowIso(ctx), max_pools: DEFAULT_MAX_POOLS }));
  }
  if (!a) return null;
  // Une écriture par heure au plus : chaque écriture dans le classeur coûte du temps.
  var last = a.last_login_at ? new Date(a.last_login_at).getTime() : 0;
  if (ctx.now().getTime() - last < 3600000) return a;
  return ctx.store.update('accounts', a.id, { last_login_at: nowIso(ctx) });
}

function requireApproved(ctx) {
  var a = getAccount(ctx, ctx.actor);
  if (!a) throw new AppError('ACCOUNT_UNKNOWN', 'Compte inconnu : demandez l\'accès');
  var codes = { pending: 'ACCOUNT_PENDING', refused: 'ACCOUNT_REFUSED', suspended: 'ACCOUNT_SUSPENDED' };
  if (a.state !== 'approved') throw new AppError(codes[a.state] || 'FORBIDDEN', 'Compte non validé');
  return a;
}

function mailOwner(ctx, subject, body) {
  // Un échec d'envoi (quota Gmail) ne doit pas faire échouer l'action demandée.
  // Moyens et moment choisis par le propriétaire (Alertes et notifications → Administration).
  try { notifyNow(ctx, normalizeEmail(ctx.config.ownerEmail), { type: 'owner', title: subject.replace(/^PoolMgmt – /, ''), text: body }); } catch (e) { /* ignoré */ }
}

function requestAccess(ctx, payload) {
  var p = payload || {};
  var name = String(p.displayName || '').trim();
  var message = String(p.message || '').trim();
  check(name.length >= 1 && name.length <= 60, 'Nom affiché : 1 à 60 caractères');
  check(message.length <= 500, 'Message : 500 caractères au plus');
  var a = getAccount(ctx, ctx.actor);
  if (a && a.state === 'approved') return a;
  if (a && a.state === 'suspended') throw new AppError('ACCOUNT_SUSPENDED', 'Compte suspendu');
  if (a && a.state === 'refused') {
    var retry = new Date(new Date(a.refused_at).getTime() + REFUSAL_COOLDOWN_DAYS * 86400000);
    if (ctx.now() < retry) throw new AppError('ACCOUNT_REFUSED', 'Demande refusée. Nouvelle demande possible à partir du ' + retry.toISOString().slice(0, 10));
  }
  var alreadyPending = !!a && a.state === 'pending';
  var fields = { display_name: name, request_message: message, state: 'pending', origin: a && a.state === 'pending' ? a.origin : 'request' };
  a = a ? ctx.store.update('accounts', a.id, touched(ctx, fields))
        : ctx.store.insert('accounts', newRow(ctx, Object.assign({ email: ctx.actor, max_pools: DEFAULT_MAX_POOLS }, fields)));
  audit(ctx, 'account.request', ctx.actor);
  // Un seul e-mail par demande : pas de nouvel envoi tant qu'elle reste en attente (quota MailApp).
  if (!alreadyPending) mailOwner(ctx, 'PoolMgmt – demande d\'accès de ' + ctx.actor,
    name + ' (' + ctx.actor + ') demande l\'accès à PoolMgmt.' + (message ? '\nMessage : ' + message : '') + '\nPour accepter ou refuser, ouvrez l\'administration :');
  return a;
}

function listAccounts(ctx, filter) {
  requireOwner(ctx);
  var state = filter && filter.state;
  return ctx.store.select('accounts', function (a) { return !state || a.state === state; });
}

function mustGetAccount(ctx, email) {
  var a = getAccount(ctx, email);
  if (!a) throw new AppError('NOT_FOUND', 'Compte introuvable');
  return a;
}

function approveAccount(ctx, email) {
  requireOwner(ctx);
  var a = mustGetAccount(ctx, email);
  if (a.state !== 'approved') {
    a = ctx.store.update('accounts', a.id, touched(ctx, { state: 'approved', validated_by: ctx.actor, validated_at: nowIso(ctx) }));
    audit(ctx, 'account.approve', a.email);
  }
  activatePendingMemberships(ctx, a.email);
  return a;
}

function refuseAccount(ctx, email) {
  requireOwner(ctx);
  var a = mustGetAccount(ctx, email);
  if (a.email === ctx.actor) throw new AppError('CONFLICT', 'Impossible sur votre propre compte');
  a = ctx.store.update('accounts', a.id, touched(ctx, { state: 'refused', refused_at: nowIso(ctx) }));
  audit(ctx, 'account.refuse', a.email);
  return a;
}

function suspendAccount(ctx, email) {
  requireOwner(ctx);
  var a = mustGetAccount(ctx, email);
  if (a.email === ctx.actor) throw new AppError('CONFLICT', 'Impossible de suspendre votre propre compte');
  a = ctx.store.update('accounts', a.id, touched(ctx, { state: 'suspended' }));
  audit(ctx, 'account.suspend', a.email);
  return a;
}

function reactivateAccount(ctx, email) {
  requireOwner(ctx);
  var a = mustGetAccount(ctx, email);
  a = ctx.store.update('accounts', a.id, touched(ctx, { state: 'approved', validated_by: ctx.actor, validated_at: nowIso(ctx) }));
  audit(ctx, 'account.reactivate', a.email);
  activatePendingMemberships(ctx, a.email);
  return a;
}

function inviteAccount(ctx, email, displayName) {
  requireOwner(ctx);
  var e = normalizeEmail(email);
  check(isValidEmail(e), 'Adresse e-mail invalide');
  var a = getAccount(ctx, e);
  var wasBlocked = !!a && (a.state === 'refused' || a.state === 'suspended');
  var fields = { state: 'approved', origin: 'owner_invite', validated_by: ctx.actor, validated_at: nowIso(ctx) };
  if (displayName) fields.display_name = String(displayName).trim().slice(0, 60);
  a = a ? ctx.store.update('accounts', a.id, touched(ctx, fields))
        : ctx.store.insert('accounts', newRow(ctx, Object.assign({ email: e, display_name: '', max_pools: DEFAULT_MAX_POOLS }, fields)));
  audit(ctx, wasBlocked ? 'account.reactivate_by_invite' : 'account.invite', e);
  activatePendingMemberships(ctx, e);
  ctx.mailer.send({ to: e, subject: 'PoolMgmt – vous êtes invité',
    body: 'Bonjour,\n\n' + ctx.actor + ' vous a ouvert l\'accès à PoolMgmt (suivi de piscine).\nConnectez-vous avec ce compte Google :\n' + ctx.config.appUrl });
  return a;
}

function setMaxPools(ctx, email, n) {
  requireOwner(ctx);
  var v = Number(n);
  check(Number.isInteger(v) && v >= 0 && v <= 50, 'Nombre de piscines : entier de 0 à 50');
  var a = mustGetAccount(ctx, email);
  a = ctx.store.update('accounts', a.id, touched(ctx, { max_pools: v }));
  audit(ctx, 'account.max_pools', a.email, String(v));
  return a;
}
