/* Alertes et notifications réglables par chaque personne (spec § 6.12).
 * Moyens : e-mail, téléphone (application gratuite ntfy, sujet secret propre à chaque personne), agenda (rappel).
 * Chaque alerte part « tout de suite » (au plus tard à l'heure suivante) ou dans le résumé du matin.
 */

var NOTIFY_TYPES = ['task', 'value', 'no_measure', 'iopool', 'stock', 'algae', 'weather', 'restart', 'owner'];
var NOTIFY_LABELS = {
  task: 'Tâches', value: 'Valeur hors plage', no_measure: 'Pas de relevé', iopool: 'Sonde iopool', stock: 'Stock bas',
  algae: 'Risque d\'algues', weather: 'Météo', restart: 'Remise en service', owner: 'Administration',
};
var NTFY_URL = 'https://ntfy.sh/';
var PUSH_PER_RUN = 5; // au plus 5 notifications téléphone par personne et par passage

function defaultNotifPrefs() {
  return {
    digest_hour: 7, quiet_from: 22, quiet_to: 7, cooldown_h: 24, calendar_alarm_hour: null, muted_pools: [], push_via: 'ntfy',
    alerts: {
      task: { email: true, push: false, mode: 'digest' },
      value: { email: true, push: false, mode: 'now', level: 'red' },
      no_measure: { email: false, push: false, mode: 'digest', days: 7 },
      iopool: { email: true, push: false, mode: 'now' },
      stock: { email: true, push: false, mode: 'digest' },
      algae: { email: false, push: false, mode: 'digest', level: 'high' },
      weather: { email: false, push: false, mode: 'digest', heat: 30 },
      restart: { email: true, push: false, mode: 'now' },
      owner: { email: true, push: false, mode: 'now' },
    },
  };
}

function intIn(v, lo, hi, dflt) { var n = Number(v); return v !== '' && v !== null && v !== undefined && isFinite(n) && Math.round(n) === n && n >= lo && n <= hi ? n : dflt; }

/** Préférences lues ou reçues, complétées par les valeurs par défaut et bornées. */
function cleanNotifPrefs(raw) {
  var d = defaultNotifPrefs();
  var r = raw && typeof raw === 'object' ? raw : {};
  var out = {
    digest_hour: intIn(r.digest_hour, 0, 23, d.digest_hour),
    quiet_from: r.quiet_from === null ? null : intIn(r.quiet_from, 0, 23, d.quiet_from),
    quiet_to: r.quiet_to === null ? null : intIn(r.quiet_to, 0, 23, d.quiet_to),
    cooldown_h: intIn(r.cooldown_h, 1, 168, d.cooldown_h),
    calendar_alarm_hour: r.calendar_alarm_hour === null || r.calendar_alarm_hour === '' || r.calendar_alarm_hour === undefined ? null : intIn(r.calendar_alarm_hour, 0, 23, null),
    push_via: r.push_via === 'app' || r.push_via === 'ntfy' || r.push_via === 'both' ? r.push_via : d.push_via,
    muted_pools: Array.isArray(r.muted_pools) ? r.muted_pools.filter(function (x) { return typeof x === 'string' && x.length < 80; }).slice(0, 50) : [],
    alerts: {},
  };
  NOTIFY_TYPES.forEach(function (t) {
    var a = r.alerts && r.alerts[t] && typeof r.alerts[t] === 'object' ? r.alerts[t] : {};
    var def = d.alerts[t];
    var o = { email: typeof a.email === 'boolean' ? a.email : def.email, push: typeof a.push === 'boolean' ? a.push : def.push,
      mode: a.mode === 'now' || a.mode === 'digest' ? a.mode : def.mode };
    if (t === 'value') o.level = a.level === 'orange' || a.level === 'red' ? a.level : def.level;
    if (t === 'algae') o.level = a.level === 'medium' || a.level === 'high' ? a.level : def.level;
    if (t === 'no_measure') o.days = intIn(a.days, 1, 60, def.days);
    if (t === 'weather') o.heat = intIn(a.heat, 20, 45, def.heat);
    out.alerts[t] = o;
  });
  return out;
}

function accountNotif(acc) { return cleanNotifPrefs(parseJsonField(acc.notif_prefs)); }
function notifState(acc) {
  var s = parseJsonField(acc.notif_state) || {};
  return { sent: s.sent && typeof s.sent === 'object' ? s.sent : {}, pending: Array.isArray(s.pending) ? s.pending : [],
    digest: Array.isArray(s.digest) ? s.digest : [], digest_day: s.digest_day || '' };
}

/** Fuseau de la personne : celui de sa première piscine. */
function accountZone(ctx, email) {
  var m = ctx.store.select('members', function (x) { return x.email === email && x.status === 'active'; })[0];
  var p = m && ctx.store.select('pools', function (x) { return x.id === m.pool_id; })[0];
  return (p && p.timezone) || 'Europe/Paris';
}
function localHour(date, tz) {
  var zone = tz || 'Europe/Paris';
  if (typeof Utilities !== 'undefined' && Utilities.formatDate) return Number(Utilities.formatDate(date, zone, 'H'));
  return Number(new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: 'numeric', hourCycle: 'h23' }).format(date));
}
function inQuiet(prefs, hour) {
  if (prefs.quiet_from === null || prefs.quiet_to === null || prefs.quiet_from === prefs.quiet_to) return false;
  return prefs.quiet_from < prefs.quiet_to ? hour >= prefs.quiet_from && hour < prefs.quiet_to : hour >= prefs.quiet_from || hour < prefs.quiet_to;
}

/* ---------- Envoi ---------- */

function sendPush(ctx, topic, title, text) {
  if (!topic) return false;
  var res = ctx.http.fetch(NTFY_URL, { method: 'post', contentType: 'application/json',
    payload: JSON.stringify({ topic: topic, title: String(title).slice(0, 200), message: String(text).slice(0, 3000), click: ctx.config.appUrl || undefined, tags: ['swimmer'] }) });
  return res.status >= 200 && res.status < 300;
}

/** Envoie une liste de messages à une personne, par les moyens choisis pour chaque type. */
function deliver(ctx, acc, prefs, msgs, digest) {
  if (!msgs.length) return 0;
  var mail = msgs.filter(function (m) { return prefs.alerts[m.type] && prefs.alerts[m.type].email; });
  var push = msgs.filter(function (m) { return prefs.alerts[m.type] && prefs.alerts[m.type].push; });
  if (mail.length) {
    var lines = ['Bonjour,', ''];
    mail.forEach(function (m) { lines.push('- ' + (m.pool ? m.pool + ' : ' : '') + m.title + (m.text ? '\n  ' + m.text.replace(/\n/g, '\n  ') : '')); });
    lines.push('', 'Ouvrir PoolMgmt : ' + (ctx.config.appUrl || ''), 'Régler ces alertes : PoolMgmt → Plus → Alertes et notifications.');
    var subject = digest ? 'PoolMgmt – résumé du jour' : mail.length === 1 ? 'PoolMgmt – ' + (mail[0].pool ? mail[0].pool + ' : ' : '') + mail[0].title : 'PoolMgmt – ' + mail.length + ' alertes';
    try { ctx.mailer.send({ to: acc.email, subject: subject, body: lines.join('\n') }); } catch (e) { console.error('E-mail ' + acc.email + ' : ' + (e && e.message)); }
  }
  var viaNtfy = prefs.push_via !== 'app', viaApp = prefs.push_via !== 'ntfy';
  if (push.length && (viaApp || acc.ntfy_topic)) {
    var line = function (m) { return (m.pool ? m.pool + ' : ' : '') + m.title; };
    var list = digest ? [{ title: 'Résumé du jour (' + push.length + ')', text: push.map(line).join('\n') }]
      : push.length <= PUSH_PER_RUN ? push
      : push.slice(0, PUSH_PER_RUN - 1).concat([{ title: (push.length - PUSH_PER_RUN + 1) + ' autres alertes', text: push.slice(PUSH_PER_RUN - 1).map(line).join('\n') }]);
    var titled = list.map(function (m) { return { title: (m.pool ? m.pool + ' – ' : '') + m.title, text: m.text || m.title }; });
    if (viaNtfy && acc.ntfy_topic) titled.forEach(function (m) {
      try { sendPush(ctx, String(acc.ntfy_topic), m.title, m.text); } catch (e) { console.error('ntfy : ' + (e && e.message)); }
    });
    if (viaApp) { try { deliverApp(ctx, acc.email, titled); } catch (e) { console.error('Web Push : ' + (e && e.message)); } }
  }
  return mail.length + push.length;
}

/**
 * Alerte liée à un événement (iopool, remise en service, administration). Respecte les choix de la personne :
 * moyens, « tout de suite » ou résumé, plage de silence (l'alerte attend alors la fin du silence).
 */
function notifyNow(ctx, email, msg) {
  var acc = ctx.store.select('accounts', function (a) { return a.email === email && a.state === 'approved'; })[0];
  if (!acc && normalizeEmail(email) === normalizeEmail(ctx.config.ownerEmail)) {
    // Propriétaire sans compte enregistré : e-mail direct.
    try { ctx.mailer.send({ to: email, subject: 'PoolMgmt – ' + msg.title, body: (msg.text || msg.title) + '\n\n' + (ctx.config.appUrl || '') }); } catch (e) { /* ignoré */ }
    return;
  }
  if (!acc) return;
  var prefs = accountNotif(acc);
  var a = prefs.alerts[msg.type];
  if (!a || (!a.email && !a.push)) return;
  if (msg.pool_id && prefs.muted_pools.indexOf(msg.pool_id) >= 0) return;
  var st = notifState(acc);
  var m = { type: msg.type, pool: msg.pool || '', pool_id: msg.pool_id || '', title: msg.title, text: msg.text || '' };
  if (a.mode === 'digest') st.digest.push(m);
  else if (inQuiet(prefs, localHour(ctx.now(), accountZone(ctx, acc.email)))) st.pending.push(m);
  else { deliver(ctx, acc, prefs, [m], false); return; }
  st.digest = st.digest.slice(-50); st.pending = st.pending.slice(-50);
  ctx.store.update('accounts', acc.id, { notif_state: JSON.stringify(st) });
}

/* ---------- Conditions évaluées à chaque passage ---------- */

function chlorineKindOf(regime) {
  if (regime === 'active_oxygen_liquid') return 'oxygen';
  return /chlor|salt|electro/i.test(String(regime || '')) ? 'chlorine' : 'other';
}

/** Risque d'algues estimé côté serveur : désinfection, phosphates, chaleur de l'eau, chaleur annoncée (sans la filtration). */
function algaeLevel(lw, days, coverOpaqueOn) {
  var v = function (k) { return lw.latest[k] ? Number(lw.latest[k].value) : null; };
  var score = 0;
  var fc = v('fc'), ao = v('ao'), orp = v('orp'), fcMin = lw.bands.fc && lw.bands.fc.g && lw.bands.fc.g[0] !== null ? lw.bands.fc.g[0] : 1;
  if (chlorineKindOf(lw.regime) === 'oxygen') { if (ao !== null && ao < 5) score += 35 * (1 - ao / 5); }
  else if (fc !== null) { if (fc < fcMin) score += 35 * (1 - fc / fcMin); }
  else if (orp !== null && orp < 650) score += Math.min(35, (650 - orp) / 3);
  else score += 10;
  var phos = v('phos');
  if (phos !== null && phos > 100) score += 5 + 20 * Math.min(1, (phos - 100) / 900);
  var cut = coverOpaqueOn ? 0.4 : 1;
  var t = v('temp');
  if (t !== null) score += (t >= 30 ? 15 : t >= 28 ? 12 : t >= 25 ? 7 : t >= 20 ? 3 : 0) * cut;
  var hot = days.slice(0, 3).filter(function (d) { return d.tmax !== null && d.tmax >= 28; }).length;
  score += Math.min(10, hot * 2 * cut);
  return score >= 40 ? 'high' : score >= 20 ? 'medium' : 'low';
}

/** Prévisions courtes pour les alertes : température maximale et code du temps (orage : 95 à 99). */
function alertForecast(ctx, pool) {
  if (pool.latitude === '' || pool.latitude === null || pool.latitude === undefined || pool.longitude === '' || pool.longitude === null || pool.longitude === undefined) return [];
  var lat = Number(pool.latitude), lon = Number(pool.longitude);
  if (!isFinite(lat) || !isFinite(lon)) return [];
  try {
    return cached(ctx, 'wx:a:' + lat + ',' + lon, 10800, function () {
      var j = meteoGet(ctx, 'https://api.open-meteo.com/v1/forecast?latitude=' + lat + '&longitude=' + lon +
        '&daily=temperature_2m_max,weather_code&forecast_days=3&timezone=auto') || {};
      var d = j.daily || {};
      return (d.time || []).map(function (day, i) {
        var tm = d.temperature_2m_max ? d.temperature_2m_max[i] : null, wc = d.weather_code ? d.weather_code[i] : null;
        return { day: day, tmax: tm === null || tm === undefined ? null : Number(tm), code: wc === null || wc === undefined ? null : Number(wc) };
      });
    });
  } catch (e) { return []; }
}

/**
 * Conditions actives d'une piscine. Chaque condition : { type, key, title, text, level?, days?, tmax? }.
 * La clé identifie l'événement : une même clé n'est renvoyée « tout de suite » qu'après le délai choisi.
 */
function poolConditions(ctx, pool) {
  var out = [];
  var today = localDay(ctx.now(), pool.timezone);
  var winter = isWinterState(pool.season_state);
  poolTasks(ctx, pool).forEach(function (t) {
    if (!t.email || t.status === 'suspended') return;
    if (t.status === 'overdue') out.push({ type: 'task', key: 'task:' + t.id + ':' + t.next_due, title: 'En retard : ' + t.title, text: 'Prévue le ' + frDay(t.next_due) + '.' });
    else if (t.next_due === today) out.push({ type: 'task', key: 'task:' + t.id + ':' + t.next_due, title: 'À faire aujourd\'hui : ' + t.title, text: '' });
  });
  var lw = latestWithColors(ctx, pool.id);
  var newest = '';
  Object.keys(lw.latest).forEach(function (k) {
    var x = lw.latest[k];
    if (String(x.taken_at) > newest) newest = String(x.taken_at);
    if (winter || (x.color !== 'orange' && x.color !== 'red')) return;
    var p = PARAM_INDEX[k];
    var label = p ? p[1] : k;
    out.push({ type: 'value', key: 'value:' + k + ':' + x.taken_at, level: x.color, once: true,
      title: label + ' ' + (x.color === 'red' ? 'à corriger' : 'à surveiller') + ' : ' + (x.qualifier || '') + x.value + (p && p[2] ? ' ' + p[2] : ''),
      text: 'Mesuré le ' + frDay(localDay(new Date(x.taken_at), pool.timezone)) + '. Les conseils et les doses sont sur l\'accueil de la piscine.' });
  });
  if (!winter) {
    var since = newest ? Math.floor((Date.parse(today) - Date.parse(localDay(new Date(newest), pool.timezone))) / 86400000) : null;
    out.push({ type: 'no_measure', key: 'nomeas', days: since === null ? 9999 : since,
      title: since === null ? 'Aucun relevé enregistré' : 'Pas de relevé depuis ' + since + ' jour(s)', text: 'Pensez à mesurer l\'eau.' });
  }
  var io = iopoolView(ctx, pool);
  if (io.linked && io.action_required) out.push({ type: 'iopool', key: 'io:action', once: true, title: 'iopool signale une action à faire', text: 'Ouvrez l\'application iopool pour le détail, et PoolMgmt pour les conseils et les doses.' });
  if (io.linked && io.status && io.status !== 'ok') out.push({ type: 'iopool', key: 'io:error', admin: true, title: 'Sonde iopool en erreur', text: io.status });
  else if (io.stale) out.push({ type: 'iopool', key: 'io:stale', admin: true, title: 'Sonde iopool muette', text: 'Aucune nouvelle mesure depuis ' + (io.last_at ? 'le ' + frDay(localDay(new Date(io.last_at), pool.timezone)) : 'l\'association') + ' (sonde en panne ou hors réseau ?).' });
  ctx.store.select('products', function (x) { return x.pool_id === pool.id; }).forEach(function (p) {
    if (p.stock_qty === '' || p.stock_qty === null || p.stock_alert === '' || p.stock_alert === null || p.stock_alert === undefined) return;
    if (Number(p.stock_qty) <= Number(p.stock_alert)) out.push({ type: 'stock', key: 'stock:' + p.id, title: 'Stock bas : ' + p.name, text: 'Reste ' + p.stock_qty + ' ' + (p.stock_unit || '') + ' (alerte sous ' + p.stock_alert + ').' });
  });
  if (!winter) {
    var days = alertForecast(ctx, pool);
    var cfg = null;
    try { cfg = thermalConfig(ctx, pool); } catch (e) { cfg = null; }
    var level = algaeLevel(lw, days, !!cfg && cfg.cover === 'bubble_opaque');
    if (level !== 'low') out.push({ type: 'algae', key: 'algae:' + level, level: level, title: 'Risque d\'algues ' + (level === 'high' ? 'élevé' : 'moyen'), text: 'Les causes et les actions préventives sont sur l\'accueil de la piscine.' });
    days.slice(0, 2).forEach(function (d) {
      if (d.code !== null && d.code >= 95) out.push({ type: 'weather', key: 'wx:storm:' + d.day, title: 'Orage annoncé le ' + frDay(d.day), text: 'Après l\'orage : vérifier le pH et le désinfectant, nettoyer les paniers.' });
      if (d.tmax !== null) out.push({ type: 'weather', key: 'wx:heat:' + d.day, tmax: d.tmax, title: 'Chaleur annoncée le ' + frDay(d.day) + ' : ' + Math.round(d.tmax) + ' °C', text: 'Allonger la filtration et surveiller le désinfectant.' });
    });
  }
  return out;
}

/** La condition intéresse-t-elle cette personne, avec ses réglages ? */
function conditionWanted(c, prefs, role) {
  var a = prefs.alerts[c.type];
  if (!a || (!a.email && !a.push)) return false;
  if (c.admin && role !== 'admin') return false;
  if (c.type === 'value') return a.level === 'orange' || c.level === 'red';
  if (c.type === 'algae') return a.level === 'medium' || c.level === 'high';
  if (c.type === 'no_measure') return c.days >= a.days;
  if (c.type === 'weather' && c.tmax !== undefined) return c.tmax >= a.heat;
  return true;
}

/** Passage horaire (et quotidien) : alertes « tout de suite », attentes de fin de silence, résumé du matin. */
function runNotifications(ctx) {
  var conds = {}, failed = {};
  var getConds = function (pool) {
    if (!conds[pool.id]) {
      try { conds[pool.id] = poolConditions(ctx, pool); }
      catch (e) { console.error('Alertes ' + pool.id + ' : ' + (e && e.message)); conds[pool.id] = []; failed[pool.id] = true; }
    }
    return conds[pool.id];
  };
  var sent = 0;
  ctx.store.select('accounts', function (a) { return a.state === 'approved'; }).forEach(function (acc) {
    var prefs = accountNotif(acc);
    var st = notifState(acc);
    var before = JSON.stringify(st);
    var zone = accountZone(ctx, acc.email);
    var hour = localHour(ctx.now(), zone), today = localDay(ctx.now(), zone);
    var quiet = inQuiet(prefs, hour);
    var nowMs = ctx.now().getTime();
    var active = {};
    var now = [], digest = [];
    ctx.store.select('members', function (m) { return m.email === acc.email && m.status === 'active' && m.role !== 'reader'; }).forEach(function (m) {
      if (prefs.muted_pools.indexOf(m.pool_id) >= 0) return;
      var pool = ctx.store.select('pools', function (p) { return p.id === m.pool_id; })[0];
      if (!pool) return;
      getConds(pool).forEach(function (c) {
        if (!conditionWanted(c, prefs, m.role)) return;
        var key = pool.id + ':' + c.key;
        active[key] = true;
        var msg = { type: c.type, pool: pool.name, pool_id: pool.id, title: c.title, text: c.text };
        if (prefs.alerts[c.type].mode === 'digest') { digest.push(msg); return; }
        var last = st.sent[key] ? Date.parse(st.sent[key]) : 0;
        // « Une fois » (relevé hors plage, action iopool) : pas de répétition tant que la condition dure.
        if (last && (c.once || nowMs - last < prefs.cooldown_h * 3600000)) return;
        if (quiet) return; // repartira après la plage de silence (la condition est réévaluée)
        now.push(msg);
        st.sent[key] = ctx.now().toISOString();
      });
    });
    // Événements qui attendaient la fin du silence.
    if (!quiet && st.pending.length) { now = st.pending.concat(now); st.pending = []; }
    if (now.length) sent += deliver(ctx, acc, prefs, now, false);
    // Résumé du matin : une fois par jour, à l'heure choisie (ou au premier passage qui suit).
    if (hour >= prefs.digest_hour && st.digest_day !== today) {
      var all = st.digest.concat(digest);
      if (all.length) sent += deliver(ctx, acc, prefs, all, true);
      st.digest = [];
      st.digest_day = today;
    }
    // On oublie une condition disparue une fois le délai passé (une valeur qui oscille ne renvoie pas d'alerte à chaque passage) ;
    // rien n'est oublié pour une piscine dont l'évaluation a échoué.
    Object.keys(st.sent).forEach(function (k) {
      if (active[k] || failed[k.split(':')[0]]) return;
      if (nowMs - Date.parse(st.sent[k]) >= prefs.cooldown_h * 3600000) delete st.sent[k];
    });
    var after = JSON.stringify(st);
    if (after !== before) ctx.store.update('accounts', acc.id, { notif_state: after });
  });
  return sent;
}

/* ---------- Réglages (écran Alertes et notifications) ---------- */

function newPushTopic(ctx) { return 'poolmgmt-' + randomToken(ctx).slice(0, 24); }

function getNotifSettings(ctx) {
  var a = requireApproved(ctx);
  if (!a.ntfy_topic) { a.ntfy_topic = newPushTopic(ctx); ctx.store.update('accounts', a.id, { ntfy_topic: a.ntfy_topic }); }
  var pools = ctx.store.select('members', function (m) { return m.email === a.email && m.status === 'active'; }).map(function (m) {
    var p = ctx.store.select('pools', function (x) { return x.id === m.pool_id; })[0];
    return p ? { id: p.id, name: p.name, role: m.role } : null;
  }).filter(Boolean);
  return { prefs: accountNotif(a), push_topic: String(a.ntfy_topic), push_server: NTFY_URL, email: a.email, is_owner: isOwner(ctx), pools: pools };
}

function saveNotifSettings(ctx, payload) {
  var a = requireApproved(ctx);
  check(payload && typeof payload.prefs === 'object' && payload.prefs !== null, 'Réglages manquants');
  var prefs = cleanNotifPrefs(payload.prefs);
  ctx.store.update('accounts', a.id, { notif_prefs: JSON.stringify(prefs) });
  return getNotifSettings(ctx);
}

function renewPushTopic(ctx) {
  var a = requireApproved(ctx);
  ctx.store.update('accounts', a.id, { ntfy_topic: newPushTopic(ctx) });
  audit(ctx, 'notify.topic', ctx.actor, 'renew');
  return getNotifSettings(ctx);
}

/** Message d'essai sur un moyen (e-mail ou téléphone), au plus 10 par jour. */
function sendTestNotification(ctx, payload) {
  var a = requireApproved(ctx);
  var channel = payload && payload.channel;
  check(channel === 'email' || channel === 'push' || channel === 'app', 'Moyen inconnu');
  var day = localDay(ctx.now(), 'Europe/Paris');
  var key = 'notif-test:' + a.email + ':' + day;
  var n = ctx.cache ? Number(ctx.cache.get(key) || 0) : 0;
  if (n >= 10) throw new AppError('LIMIT_REACHED', 'Assez d\'essais pour aujourd\'hui.');
  if (ctx.cache) ctx.cache.put(key, String(n + 1), 86400);
  if (channel === 'email') {
    ctx.mailer.send({ to: a.email, subject: 'PoolMgmt – essai d\'alerte', body: 'Bonjour,\n\nCe message d\'essai confirme que les alertes PoolMgmt arrivent bien par e-mail.\n\n' + (ctx.config.appUrl || '') });
    return { sent: true };
  }
  if (channel === 'app') {
    if (!myPushDevices(ctx, a.email).length) throw new AppError('VALIDATION', 'Aucun appareil activé : touchez d\'abord « Activer sur cet appareil ».');
    if (!deliverApp(ctx, a.email, [{ title: 'PoolMgmt – essai', text: 'Les notifications de l\'application arrivent bien sur cet appareil.' }])) {
      throw new AppError('PUSH_ERROR', 'Le service de notification n\'a pas accepté le message. Réactivez les notifications sur l\'appareil.');
    }
    return { sent: true };
  }
  if (!a.ntfy_topic) { a.ntfy_topic = newPushTopic(ctx); ctx.store.update('accounts', a.id, { ntfy_topic: a.ntfy_topic }); }
  var ok = sendPush(ctx, String(a.ntfy_topic), 'PoolMgmt – essai', 'Les notifications PoolMgmt arrivent bien sur ce téléphone.');
  if (!ok) throw new AppError('PUSH_ERROR', 'Le service ntfy n\'a pas accepté le message. Réessayez plus tard.');
  return { sent: true };
}
