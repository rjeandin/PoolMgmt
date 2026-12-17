// Point d'entrée Apps Script (non chargé par les tests Node).
// Propriétés du script : OWNER_EMAIL, OAUTH_CLIENT_ID, DATA_FOLDER_ID, APP_URL, SPREADSHEET_ID (écrite par setup).

function doGet(e) {
  var token = e && e.parameter && e.parameter.cal;
  if (token !== undefined) {
    // Agenda : lecture seule, sans verrou ; le jeton secret identifie l'utilisateur.
    // Jeton mal formé ou migration en attente : agenda vide, sans ouvrir le classeur.
    var ics = null;
    if (/^[a-f0-9]{32}$/.test(String(token)) && schemaUpToDate()) {
      try { ics = calendarFeed(buildContext(), String(token)); } catch (err) { console.error(err && err.stack ? err.stack : err); }
    }
    return ContentService.createTextOutput(ics || 'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//PoolMgmt//FR\r\nEND:VCALENDAR\r\n')
      .setMimeType(ContentService.MimeType.ICAL);
  }
  return json(handle({ action: 'version' }, {}, {}));
}

/** À lancer chaque jour par un déclencheur (Apps Script → Déclencheurs → dailyDigest, chaque jour). */
function dailyDigest() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return;
  try {
    var ctx = buildContext();
    ctx.actor = 'system';
    try { console.log('Alertes de remise en service : ' + runSeasonAlerts(ctx) + ' piscine(s)'); } catch (e) { console.error(e && e.stack ? e.stack : e); }
    try { console.log('Alertes et résumés : ' + runNotifications(ctx) + ' envoi(s)'); } catch (e) { console.error(e && e.stack ? e.stack : e); }
  } finally {
    lock.releaseLock();
  }
}

/** À lancer chaque semaine par un déclencheur (Apps Script → Déclencheurs → weeklyBackup, chaque semaine). */
function weeklyBackup() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(60000)) return;
  try {
    var ctx = buildContext();
    ctx.actor = 'system';
    var r = runBackup(ctx);
    console.log('Sauvegarde ' + r.folder + ' : ' + r.files + ' classeur(s), ' + r.removed + ' ancienne(s) supprimée(s)');
  } finally {
    lock.releaseLock();
  }
}

/** À lancer chaque heure par un déclencheur (Apps Script → Déclencheurs → hourlyIopool, toutes les heures). */
function hourlyIopool() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return;
  try {
    var ctx = buildContext();
    ctx.actor = 'system';
    try { console.log('iopool : ' + runIopoolImport(ctx) + ' mesure(s) importée(s)'); } catch (e) { console.error(e && e.stack ? e.stack : e); }
    // Même déclencheur horaire : alertes « tout de suite » et résumé du matin à l'heure choisie.
    try { console.log('Alertes et résumés : ' + runNotifications(ctx) + ' envoi(s)'); } catch (e) { console.error(e && e.stack ? e.stack : e); }
  } finally {
    lock.releaseLock();
  }
}

function doPost(e) {
  var req;
  try { req = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (err) { req = {}; }
  if (!req || typeof req !== 'object') req = {};
  if (req.action === 'version') return json(handle(req, {}, {}));
  // Appareil qui reçoit un signal de notification : pas de connexion Google, son jeton secret suffit.
  // Jeton mal formé : réponse immédiate, sans verrou ni lecture du classeur. Le verrou n'est pris que pour vider une boîte non vide.
  if (req.action === 'pushInbox') {
    if (!isPushToken(req.payload && req.payload.token)) return json(ok({ messages: [] }));
    try {
      var withLock = function (fn) {
        var plock = LockService.getScriptLock();
        if (!plock.tryLock(20000)) throw new Error('busy');
        try { return fn(); } finally { plock.releaseLock(); }
      };
      return json(ok(schemaUpToDate() ? pushInbox(buildContext(), req.payload, withLock) : { messages: [] }));
    } catch (err) { console.error(err && err.stack ? err.stack : err); return json({ ok: false, error: { code: 'INTERNAL', message: 'Serveur occupé' }, serverVersion: APP_VERSION }); }
  }
  var fail = function (code, message) { return json({ ok: false, error: { code: code, message: message }, serverVersion: APP_VERSION }); };
  if (!isCompatible(req.clientVersion, APP_VERSION)) return json(handle(req, {}, {}));
  // Jeton vérifié avant le verrou : l'appel réseau à Google ne bloque pas les autres requêtes.
  var who;
  try { who = verifyWithCache(req.idToken); } catch (err) {
    if (err && err.name === 'AppError') return fail(err.code, err.message);
    console.error(err && err.stack ? err.stack : err);
    return fail('INTERNAL', 'Erreur interne');
  }
  // Les lectures pures n'attendent pas le verrou, sauf si une migration de schéma est à faire.
  var needLock = !READ_ONLY_ACTIONS[req.action] || !schemaUpToDate();
  var lock = needLock ? LockService.getScriptLock() : null;
  if (lock && !lock.tryLock(10000)) return fail('INTERNAL', 'Serveur occupé, réessayez');
  try {
    var ctx = buildContext();
    return json(handle(req, ctx, { verify: function () { return who; } }));
  } catch (err) {
    console.error(err && err.stack ? err.stack : err);
    return fail('INTERNAL', 'Erreur interne');
  } finally {
    if (lock) lock.releaseLock();
  }
}

function signBytes(b) { return b.map(function (x) { return x > 127 ? x - 256 : x; }); }
function unsignBytes(b) { var out = []; for (var i = 0; i < b.length; i++) out.push(b[i] & 255); return out; }

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function props() {
  return PropertiesService.getScriptProperties();
}

function buildContext() {
  var p = props();
  var ssId = p.getProperty('SPREADSHEET_ID');
  if (!ssId) throw new Error('setup() non exécuté');
  var ctx = {
    store: new SheetStore(SpreadsheetApp.openById(ssId)),
    now: function () { return new Date(); },
    uuid: uuid,
    // Empreintes et signatures pour les notifications (octets 0-255 en entrée comme en sortie).
    crypto: {
      sha256: function (b) { return unsignBytes(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, signBytes(b))); },
      hmacSha256: function (key, data) { return unsignBytes(Utilities.computeHmacSignature(Utilities.MacAlgorithm.HMAC_SHA_256, signBytes(data), signBytes(key))); },
      random: function (n) {
        var out = [];
        while (out.length < n) out = out.concat(unsignBytes(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + Utilities.getUuid() + Date.now())));
        return out.slice(0, n);
      },
    },
    mailer: { send: function (m) { MailApp.sendEmail(m.to, m.subject, m.body); } },
    config: { ownerEmail: p.getProperty('OWNER_EMAIL'), appUrl: p.getProperty('APP_URL') || '', clientId: p.getProperty('OAUTH_CLIENT_ID') },
    actor: null,
    backup: function () { backupSpreadsheet(ssId); },
    sheets: {
      // Classeur annuel d'une piscine, rangé dans pools/<id>/data/.
      create: function (poolId, name) {
        var ss = SpreadsheetApp.create(name);
        var file = DriveApp.getFileById(ss.getId());
        file.moveTo(subFolder(subFolder(subFolder(dataFolder(), 'pools'), poolId), 'data'));
        return ss.getId();
      },
      open: function (id) { return new SheetStore(SpreadsheetApp.openById(id)); },
    },
    // Secrets et réglages IA : propriétés du script, jamais renvoyées à la page.
    secrets: {
      get: function (k) { return p.getProperty(k); },
      set: function (k, v) { p.setProperty(k, v); },
      del: function (k) { p.deleteProperty(k); },
    },
    http: {
      fetch: function (url, o) {
        var opt = { method: o.method || 'get', muteHttpExceptions: true };
        if (o.contentType) opt.contentType = o.contentType;
        if (o.headers) opt.headers = o.headers;
        if (o.payload !== undefined) opt.payload = o.payload;
        var r = UrlFetchApp.fetch(url, opt);
        return { status: r.getResponseCode(), text: r.getContentText() };
      },
    },
    // Sauvegardes : dossiers datés dans backups/ (voir runBackup).
    backups: {
      listFolders: function () {
        var out = [], it = subFolder(dataFolder(), 'backups').getFolders();
        while (it.hasNext()) { var f = it.next(); out.push({ id: f.getId(), name: f.getName() }); }
        return out;
      },
      createFolder: function (name) { return subFolder(dataFolder(), 'backups').createFolder(name).getId(); },
      copyMaster: function (folderId) { DriveApp.getFileById(ssId).makeCopy('PoolMgmt-Data', DriveApp.getFolderById(folderId)); },
      copy: function (id, name, folderId) { DriveApp.getFileById(id).makeCopy(name, DriveApp.getFolderById(folderId)); },
      trash: function (id) { DriveApp.getFolderById(id).setTrashed(true); },
    },
    // Cache de la météo (6 h au plus, limite d'Apps Script).
    cache: {
      get: function (k) { return CacheService.getScriptCache().get(k); },
      put: function (k, v, s) { CacheService.getScriptCache().put(k, v, Math.min(s, 21600)); },
    },
    // Verrou court pour les compteurs IA (les appels IA, longs, ne prennent pas le verrou global).
    withLock: function (fn) {
      var l = LockService.getScriptLock();
      if (l.hasLock()) return fn();
      if (!l.tryLock(10000)) throw new AppError('INTERNAL', 'Serveur occupé, réessayez');
      try { return fn(); } finally { l.releaseLock(); }
    },
    files: {
      save: function (poolId, name, mime, base64) {
        var folder = subFolder(subFolder(subFolder(dataFolder(), 'pools'), poolId), 'images');
        return folder.createFile(Utilities.newBlob(Utilities.base64Decode(base64), mime, name)).getId();
      },
      read: function (fileId) {
        var blob = DriveApp.getFileById(fileId).getBlob();
        return { mime: blob.getContentType(), base64: Utilities.base64Encode(blob.getBytes()) };
      },
    },
  };
  // Version du schéma mémorisée dans les propriétés : évite de relire l'onglet _meta à chaque requête.
  if (!schemaUpToDate()) {
    migrate(ctx.store, ctx);
    p.setProperty('SCHEMA_APPLIED', String(SCHEMA_VERSION));
  }
  return ctx;
}

// Sans verrou global : les lectures pures, et les appels IA (longs) qui prennent un verrou court pour leurs compteurs.
var READ_ONLY_ACTIONS = { getPoolDetails: true, listProducts: true, listEquipmentHistory: true, getAttachment: true, listMembers: true, listMeasurements: true, listJournal: true,
  aiReadImage: true, aiExpert: true, aiLookup: true, aiTest: true, restartEstimate: true, waterForecast: true, listIopoolPools: true, poolsOverview: true, poolYears: true, treatmentFollowUp: true, consumption: true, seasonReport: true };

function schemaUpToDate() {
  return props().getProperty('SCHEMA_APPLIED') === String(SCHEMA_VERSION);
}

/** Vérifie le jeton, avec un cache de 5 minutes (clé = empreinte SHA-256 du jeton). */
function verifyWithCache(idToken) {
  var cache = CacheService.getScriptCache();
  var key = idToken ? 'tok:' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, idToken)) : null;
  var hit = key && cache.get(key);
  if (hit) {
    var c = JSON.parse(hit);
    if (c.exp > Date.now() / 1000) return { email: c.email, name: c.name };
  }
  if (key && cache.get('bad:' + key)) throw new AppError('UNAUTHENTICATED', 'Connexion requise (jeton refusé)');
  var exp = 0;
  var who;
  try {
  who = verifyIdToken(idToken, {
    clientId: props().getProperty('OAUTH_CLIENT_ID'),
    now: function () { return new Date(); },
    fetchJson: function (url) {
      var r = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
      var body = null;
      try { body = JSON.parse(r.getContentText() || 'null'); } catch (e) { body = null; }
      if (body && body.exp) exp = Number(body.exp);
      return { status: r.getResponseCode(), body: body };
    },
  });
  } catch (err) {
    // Jeton refusé : mémorisé 60 s pour qu'une rafale du même jeton n'interroge pas Google à chaque fois.
    if (key) cache.put('bad:' + key, '1', 60);
    throw err;
  }
  if (key) cache.put(key, JSON.stringify({ email: who.email, name: who.name, exp: exp }), 300);
  return who;
}

function dataFolder() {
  return DriveApp.getFolderById(props().getProperty('DATA_FOLDER_ID'));
}

function subFolder(parent, name) {
  var it = parent.getFoldersByName(name);
  return it.hasNext() ? it.next() : parent.createFolder(name);
}

function backupSpreadsheet(ssId) {
  var backups = subFolder(dataFolder(), 'backups');
  DriveApp.getFileById(ssId).makeCopy('PoolMgmt-Data backup ' + new Date().toISOString(), backups);
}

/** À lancer une fois depuis l'éditeur Apps Script par le propriétaire. Relançable sans effet. */
function setup() {
  var p = props();
  ['OWNER_EMAIL', 'OAUTH_CLIENT_ID', 'DATA_FOLDER_ID', 'APP_URL'].forEach(function (k) {
    if (!p.getProperty(k)) throw new Error('Propriété manquante : ' + k);
  });
  var folder = dataFolder();
  ['pools', 'exports', 'backups'].forEach(function (n) { subFolder(folder, n); });
  p.deleteProperty('SCHEMA_APPLIED');
  if (!p.getProperty('SPREADSHEET_ID')) {
    var ss = SpreadsheetApp.create('PoolMgmt-Data');
    DriveApp.getFileById(ss.getId()).moveTo(folder);
    p.setProperty('SPREADSHEET_ID', ss.getId());
  }
  var ctx = buildContext();
  var sheet1 = SpreadsheetApp.openById(p.getProperty('SPREADSHEET_ID')).getSheetByName('Sheet1') ||
    SpreadsheetApp.openById(p.getProperty('SPREADSHEET_ID')).getSheetByName('Feuille 1');
  if (sheet1) sheet1.getParent().deleteSheet(sheet1);
  Logger.log('PoolMgmt ' + APP_VERSION + ' prêt. Schéma ' + ctx.store.getMeta('schema_version'));
}
