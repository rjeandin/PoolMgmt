// Routage des requêtes de la page : {action, payload, idToken, clientVersion}.
var ACTIONS = {
  listAccounts: function (ctx, p) { return listAccounts(ctx, p); },
  approveAccount: function (ctx, p) { return approveAccount(ctx, p.email); },
  refuseAccount: function (ctx, p) { return refuseAccount(ctx, p.email); },
  suspendAccount: function (ctx, p) { return suspendAccount(ctx, p.email); },
  reactivateAccount: function (ctx, p) { return reactivateAccount(ctx, p.email); },
  inviteAccount: function (ctx, p) { return inviteAccount(ctx, p.email, p.displayName); },
  setMaxPools: function (ctx, p) { return setMaxPools(ctx, p.email, p.n); },
  createPool: function (ctx, p) { return createPool(ctx, p); },
  listMyPools: function (ctx) { return listMyPools(ctx); },
  listAllPools: function (ctx) { return listAllPools(ctx); },
  listMembers: function (ctx, p) { return listMembers(ctx, p.poolId); },
  inviteMember: function (ctx, p) { return inviteMember(ctx, p.poolId, p.email, p.role); },
  setMemberRole: function (ctx, p) { return setMemberRole(ctx, p.poolId, p.email, p.role); },
  removeMember: function (ctx, p) { return removeMember(ctx, p.poolId, p.email); },
  getPoolDetails: function (ctx, p) { return getPoolDetails(ctx, p.poolId); },
  deletePool: function (ctx, p) { return deletePool(ctx, p.poolId, p.confirmName); },
  addMeasurement: function (ctx, p) { return addMeasurement(ctx, p.poolId, p.measurement); },
  listMeasurements: function (ctx, p) { return listMeasurements(ctx, p.poolId, { from: p.from, to: p.to }); },
  deleteMeasurement: function (ctx, p) { return deleteMeasurement(ctx, p.poolId, p.id, p.taken_at); },
  setTarget: function (ctx, p) { return setTarget(ctx, p.poolId, p.param, p.band); },
  addTreatment: function (ctx, p) { return addTreatment(ctx, p.poolId, p.treatment); },
  setTreatmentObservation: function (ctx, p) { return setTreatmentObservation(ctx, p.poolId, p.id, p.done_at, p.obs); },
  addMaintenance: function (ctx, p) { return addMaintenance(ctx, p.poolId, p.maintenance); },
  listJournal: function (ctx, p) { return listJournal(ctx, p.poolId, { from: p.from, to: p.to }); },
  deleteEntry: function (ctx, p) { return deleteEntry(ctx, p.poolId, p.table, p.id, p.at); },
  listTasks: function (ctx, p) { return listTasks(ctx, p.poolId); },
  saveTask: function (ctx, p) { return saveTask(ctx, p.poolId, p.task); },
  deleteTask: function (ctx, p) { return deleteTask(ctx, p.poolId, p.id); },
  getNotifSettings: function (ctx) { return getNotifSettings(ctx); },
  getPushKey: function (ctx) { return getPushKey(ctx); },
  listPushDevices: function (ctx, p) { return listPushDevices(ctx, p); },
  savePushDevice: function (ctx, p) { return savePushDevice(ctx, p); },
  deletePushDevice: function (ctx, p) { return deletePushDevice(ctx, p); },
  saveNotifSettings: function (ctx, p) { return saveNotifSettings(ctx, p); },
  renewPushTopic: function (ctx) { return renewPushTopic(ctx); },
  sendTestNotification: function (ctx, p) { return sendTestNotification(ctx, p); },
  completeTask: function (ctx, p) { return completeTask(ctx, p.poolId, p.id, { taken_at: p.taken_at, note: p.note }); },
  getCalendarLink: function (ctx, p) { return getCalendarLink(ctx, p && p.renew === true); },
  updatePool: function (ctx, p) { return updatePool(ctx, p.poolId, p); },
  setRestartProgress: function (ctx, p) { return setRestartProgress(ctx, p.poolId, p); },
  setEquipment: function (ctx, p) { return setEquipment(ctx, p.poolId, p.kind, p); },
  listProducts: function (ctx, p) { return listProducts(ctx, p.poolId); },
  saveProduct: function (ctx, p) { return saveProduct(ctx, p.poolId, p.product); },
  restockProduct: function (ctx, p) { return restockProduct(ctx, p.poolId, p.product); },
  importMeasurements: function (ctx, p) { return importMeasurements(ctx, p.poolId, p); },
  treatmentFollowUp: function (ctx, p) { return treatmentFollowUp(ctx, p.poolId); },
  consumption: function (ctx, p) { return consumption(ctx, p.poolId, p); },
  seasonReport: function (ctx, p) { return seasonReport(ctx, p.poolId, p); },
  waterForecast: function (ctx, p) { return waterForecast(ctx, p.poolId); },
  deleteProduct: function (ctx, p) { return deleteProduct(ctx, p.poolId, p.id); },
  uploadAttachment: function (ctx, p) { return uploadAttachment(ctx, p.poolId, p); },
  getAttachment: function (ctx, p) { return getAttachment(ctx, p.poolId, p.id); },
  setPoolPhoto: function (ctx, p) { return setPoolPhoto(ctx, p.poolId, p.id); },
  listEquipmentHistory: function (ctx, p) { return listEquipmentHistory(ctx, p.poolId, p.kind); },
  getAiSettings: function (ctx) { return getAiSettings(ctx); },
  saveAiSettings: function (ctx, p) { return saveAiSettings(ctx, p); },
  aiUsage: function (ctx) { return aiUsage(ctx); },
  aiTest: function (ctx) { return aiTest(ctx); },
  aiReadImage: function (ctx, p) { return aiReadImage(ctx, p.poolId, p.id); },
  aiExpert: function (ctx, p) { return aiExpert(ctx, p.poolId, p); },
  aiLookup: function (ctx, p) { return aiLookup(ctx, p.poolId, p); },
  restartEstimate: function (ctx, p) { return restartEstimate(ctx, p.poolId); },
  poolsOverview: function (ctx) { return poolsOverview(ctx); },
  poolYears: function (ctx, p) { return poolYears(ctx, p.poolId); },
  exportPoolYear: function (ctx, p) { return exportPoolYear(ctx, p.poolId, p.year); },
  backupNow: function (ctx) { return backupNow(ctx); },
  setIopoolKey: function (ctx, p) { return setIopoolKey(ctx, p.poolId, p.key === null ? null : p.key); },
  listIopoolPools: function (ctx, p) { return listIopoolPools(ctx, p.poolId); },
  linkIopool: function (ctx, p) { return linkIopool(ctx, p.poolId, p.id === null ? null : p.id); },
  iopoolSync: function (ctx, p) { return iopoolSync(ctx, p.poolId); },
};

/** deps = {verify(idToken) → {email, name}} */
/** Retire les secrets (jeton d'agenda) de toute réponse ; seul getCalendarLink renvoie le jeton, sous un autre nom. */
function scrubSecrets(v) {
  if (Array.isArray(v)) return v.map(scrubSecrets);
  if (v && typeof v === 'object' && !(v instanceof Date)) {
    var out = {};
    Object.keys(v).forEach(function (k) { if (k !== 'calendar_token' && k !== 'ntfy_topic' && k !== 'notif_state' && k !== 'token_hash' && k !== 'endpoint') out[k] = scrubSecrets(v[k]); });
    return out;
  }
  return v;
}

function handle(request, ctx, deps) {
  var req = request || {};
  try {
    if (req.action === 'version') return ok({ version: APP_VERSION, schema: SCHEMA_VERSION });
    if (!isCompatible(req.clientVersion, APP_VERSION)) {
      throw new AppError('UPDATE_REQUIRED', 'Une nouvelle version est disponible : rechargez la page');
    }
    var who = deps.verify(req.idToken);
    ctx.actor = who.email;
    var account = touchLogin(ctx);
    var payload = req.payload || {};
    if (req.action === 'me') {
      var approved = account && account.state === 'approved';
      return ok({
        email: who.email, name: who.name, isOwner: isOwner(ctx),
        account: account ? { state: account.state, display_name: account.display_name } : null,
        pools: approved ? listMyPools(ctx) : [],
      });
    }
    if (req.action === 'requestAccess') return ok(publicAccount(requestAccess(ctx, payload)));
    var fn = Object.prototype.hasOwnProperty.call(ACTIONS, req.action) ? ACTIONS[req.action] : null;
    if (!fn) throw new AppError('VALIDATION', 'Action inconnue');
    requireApproved(ctx);
    // Saisie renvoyée (réseau coupé après l'enregistrement, file hors réseau) : même identifiant, même réponse, pas de doublon.
    var rid = IDEMPOTENT_ACTIONS[req.action] && payload && typeof payload.request_id === 'string' && /^[A-Za-z0-9_-]{6,64}$/.test(payload.request_id)
      ? 'req:' + who.email + ':' + req.action + ':' + payload.request_id : '';
    if (rid && ctx.cache) {
      var seen = ctx.cache.get(rid);
      if (seen) { try { return ok(JSON.parse(seen)); } catch (e2) { /* recalcul */ } }
    }
    var data = scrubSecrets(fn(ctx, payload));
    if (rid && ctx.cache) { try { ctx.cache.put(rid, JSON.stringify(data === undefined ? null : data), 21600); } catch (e3) { /* trop gros */ } }
    return ok(data);
  } catch (e) {
    if (e && e.name === 'AppError') return { ok: false, error: { code: e.code, message: e.message }, serverVersion: APP_VERSION };
    console.error(e && e.stack ? e.stack : e);
    return { ok: false, error: { code: 'INTERNAL', message: 'Erreur interne' }, serverVersion: APP_VERSION };
  }
}

var IDEMPOTENT_ACTIONS = { addMeasurement: true, addTreatment: true, addMaintenance: true, completeTask: true };

function ok(data) {
  return { ok: true, data: data === undefined ? null : data, serverVersion: APP_VERSION };
}

function publicAccount(a) {
  return { email: a.email, state: a.state, display_name: a.display_name };
}
