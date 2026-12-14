// Tâches périodiques, saison, résumé quotidien par e-mail, agenda iCalendar (spec §§ 6.4, 6.11).
var TASK_SEASONS = ['in_service', 'winter', 'always'];
// 'winter' = hivernage passif (filtration coupée), nom gardé pour les données existantes.
var SEASON_STATES = ['in_service', 'winter_active', 'winter', 'restart'];
function isWinterState(s) { return s === 'winter' || s === 'winter_active'; }
var DEFAULT_TASKS = [
  ['Lavage du filtre', 'filter_wash', 7, 'in_service'],
  ['Nettoyage des paniers', 'baskets', 7, 'in_service'],
  ['Analyse complète (SpinTouch)', 'full_analysis', 15, 'in_service'],
  ['Contrôle de la sonde pH', 'probe_check', 30, 'in_service'],
  ['Étalonnage de la sonde pH', 'probe_calibration', 90, 'in_service'],
  ['Vérifier le niveau du bidon de pH', 'container_change', 14, 'in_service'],
  ['Relevé de la température (hivernage)', 'measure', 7, 'winter'],
];

/** Date du jour (AAAA-MM-JJ) dans le fuseau de la piscine. */
function localDay(date, tz) {
  var zone = tz || 'Europe/Paris';
  if (typeof Utilities !== 'undefined' && Utilities.formatDate) return Utilities.formatDate(date, zone, 'yyyy-MM-dd');
  return new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}
function addDays(day, n) {
  var d = new Date(day + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
/** Jour de la semaine ISO (1 = lundi … 7 = dimanche). */
function isoWeekday(day) { var w = new Date(day + 'T00:00:00Z').getUTCDay(); return w === 0 ? 7 : w; }

function nextDue(task, baseDay) {
  var days = parseJsonField(task.weekdays) || [];
  if (days.length) {
    for (var i = 1; i <= 7; i++) { var d = addDays(baseDay, i); if (days.indexOf(isoWeekday(d)) >= 0) return d; }
  }
  return addDays(baseDay, Number(task.every_days) || 7);
}

function seedTasks(ctx, store, poolId) {
  var today = localDay(ctx.now(), 'Europe/Paris');
  DEFAULT_TASKS.forEach(function (d) {
    var t = { pool_id: poolId, title: d[0], type: d[1], every_days: d[2], weekdays: '[]', season: d[3], last_done: '', email: false, enabled: true };
    t.next_due = nextDue(t, today);
    store.insert('tasks', newRow(ctx, t));
  });
}

function taskStatus(t, today, seasonState) {
  var bool = function (x) { return x === true || x === 'true' || x === 'TRUE'; };
  var winter = isWinterState(seasonState);
  if (!bool(t.enabled) || (t.season === 'in_service' && winter) || (t.season === 'winter' && !winter)) return 'suspended';
  if (t.next_due < today) return 'overdue';
  if (t.next_due <= addDays(today, 2)) return 'due';
  return 'ok';
}

function taskView(t, today, seasonState) {
  var bool = function (x) { return x === true || x === 'true' || x === 'TRUE'; };
  return { id: t.id, title: t.title, type: t.type, every_days: Number(t.every_days) || 0, weekdays: parseJsonField(t.weekdays) || [],
    season: t.season, last_done: String(t.last_done || ''), next_due: String(t.next_due || ''), email: bool(t.email), enabled: bool(t.enabled),
    status: taskStatus(t, today, seasonState) };
}

var STATUS_ORDER = { overdue: 0, due: 1, ok: 2, suspended: 3 };
function poolTasks(ctx, pool) {
  var today = localDay(ctx.now(), pool.timezone);
  return ctx.store.select('tasks', function (t) { return t.pool_id === pool.id; })
    .map(function (t) { return taskView(t, today, pool.season_state); })
    .sort(function (a, b) { return STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || (a.next_due < b.next_due ? -1 : 1); });
}

function listTasks(ctx, poolId) {
  requirePoolRole(ctx, poolId, 'reader');
  return poolTasks(ctx, getPool(ctx, poolId));
}

function saveTask(ctx, poolId, payload) {
  requirePoolRole(ctx, poolId, 'admin');
  var p = payload || {};
  var title = String(p.title || '').trim();
  check(title.length >= 1 && title.length <= 80, 'Intitulé : 1 à 80 caractères');
  check(!/[\u0000-\u001f\u007f]/.test(title), 'Intitulé : caractères de contrôle interdits');
  check(MAINTENANCE_TYPES.concat(['measure']).indexOf(p.type) >= 0, 'Type inconnu');
  check(TASK_SEASONS.indexOf(p.season) >= 0, 'Saison inconnue');
  var weekdays = p.weekdays || [];
  check(Array.isArray(weekdays) && weekdays.every(function (d) { return d === Math.floor(d) && d >= 1 && d <= 7; }), 'Jours invalides');
  var every = weekdays.length ? 0 : Number(p.every_days);
  check(weekdays.length > 0 || (every === Math.floor(every) && every >= 1 && every <= 365), 'Périodicité : 1 à 365 jours, ou des jours de la semaine');
  var pool = getPool(ctx, poolId);
  var fields = { title: title, type: p.type, every_days: every, weekdays: JSON.stringify(weekdays), season: p.season, email: p.email === true, enabled: p.enabled !== false };
  var existing = p.id ? ctx.store.select('tasks', function (t) { return t.id === p.id && t.pool_id === poolId; })[0] : null;
  if (p.id && !existing) throw new AppError('NOT_FOUND', 'Tâche introuvable');
  // L'échéance ne change que si la périodicité change (cocher « e-mail » ne doit pas effacer un retard).
  var samePeriod = existing && Number(existing.every_days) === every && JSON.stringify(parseJsonField(existing.weekdays) || []) === fields.weekdays;
  if (samePeriod && existing.next_due) {
    fields.next_due = String(existing.next_due);
  } else {
    var base = (existing && (existing.last_done || localDay(new Date(existing.created_at), pool.timezone))) || localDay(ctx.now(), pool.timezone);
    fields.next_due = nextDue(fields, String(base));
  }
  var row = existing ? ctx.store.update('tasks', existing.id, touched(ctx, fields)) : ctx.store.insert('tasks', newRow(ctx, Object.assign({ pool_id: poolId, last_done: '' }, fields)));
  audit(ctx, 'task.save', poolId, row.id);
  return taskView(row, localDay(ctx.now(), pool.timezone), pool.season_state);
}

function deleteTask(ctx, poolId, id) {
  requirePoolRole(ctx, poolId, 'admin');
  var t = ctx.store.select('tasks', function (x) { return x.id === id && x.pool_id === poolId; })[0];
  if (!t) throw new AppError('NOT_FOUND', 'Tâche introuvable');
  ctx.store.update('tasks', id, touched(ctx, { deleted: true }));
  audit(ctx, 'task.delete', poolId, id);
  return true;
}

/** Fait avancer la tâche désignée, ou celles du même type, si la date est plus récente que leur dernière exécution. */
function advanceTasks(ctx, poolId, type, at, taskId) {
  var pool = getPool(ctx, poolId);
  var day = localDay(at, pool.timezone);
  ctx.store.select('tasks', function (t) { return t.pool_id === poolId && (taskId ? t.id === taskId : t.type === type); })
    .forEach(function (t) {
      if (String(t.last_done || '') >= day) return;
      // Jours de la semaine (robot) : fait la veille, le passage suivant reste celui d'après la date prévue.
      var planned = String(t.next_due || '');
      var weekly = (parseJsonField(t.weekdays) || []).length > 0;
      var base = weekly && planned && day < planned ? planned : day;
      ctx.store.update('tasks', t.id, touched(ctx, { last_done: day, next_due: nextDue(t, base) }));
    });
}

function completeTask(ctx, poolId, id, payload) {
  requirePoolRole(ctx, poolId, 'user');
  var p = payload || {};
  var t = ctx.store.select('tasks', function (x) { return x.id === id && x.pool_id === poolId; })[0];
  if (!t) throw new AppError('NOT_FOUND', 'Tâche introuvable');
  if (t.type === 'measure') { advanceTasks(ctx, poolId, '', entryDate(ctx, p.taken_at), id); return true; }
  addMaintenance(ctx, poolId, { type: t.type, taken_at: p.taken_at, note: p.note || t.title, task_id: id });
  return true;
}

/** Retour en service : les tâches « en saison » repartent d'aujourd'hui (pas de retards hérités de l'hiver). */
function rescheduleSeason(ctx, pool) {
  var today = localDay(ctx.now(), pool.timezone);
  ctx.store.select('tasks', function (t) { return t.pool_id === pool.id && t.season === 'in_service'; })
    .forEach(function (t) { ctx.store.update('tasks', t.id, touched(ctx, { next_due: nextDue(t, today) })); });
}

/** Résumé quotidien : un e-mail par personne avec ses tâches en retard (tâches avec e-mail activé) et, pour les admins, l'état d'iopool. */
function runDailyDigest(ctx) {
  var perPerson = {};
  ctx.store.select('pools').forEach(function (pool) {
    var late = poolTasks(ctx, pool).filter(function (t) { return t.status === 'overdue' && t.email; });
    var io = iopoolView(ctx, pool);
    var notices = [];
    if (io.linked && io.status && io.status !== 'ok') notices.push('iopool : ' + io.status);
    else if (io.stale) notices.push('iopool : aucune nouvelle mesure depuis ' + (io.last_at ? 'le ' + frDay(localDay(new Date(io.last_at), pool.timezone)) : 'l\'association') + ' (sonde en panne ou hors réseau ?)');
    if (!late.length && !notices.length) return;
    ctx.store.select('members', function (m) { return m.pool_id === pool.id && m.status === 'active' && m.role !== 'reader'; }).forEach(function (m) {
      var acc = ctx.store.select('accounts', function (a) { return a.email === m.email && a.state === 'approved'; })[0];
      if (!acc) return;
      var mine = m.role === 'admin' ? notices : [];
      if (!late.length && !mine.length) return;
      (perPerson[m.email] = perPerson[m.email] || []).push({ pool: pool.name, tasks: late, notices: mine });
    });
  });
  var sent = 0;
  Object.keys(perPerson).forEach(function (email) {
    var hasLate = perPerson[email].some(function (x) { return x.tasks.length; });
    var lines = ['Bonjour,', ''];
    perPerson[email].forEach(function (x) {
      lines.push(x.pool + ' :');
      x.tasks.forEach(function (t) { lines.push('  - En retard : ' + t.title + ' (prévue le ' + t.next_due + ')'); });
      x.notices.forEach(function (n) { lines.push('  - ' + n); });
      lines.push('');
    });
    lines.push('Ouvrir PoolMgmt : ' + (ctx.config.appUrl || ''));
    ctx.mailer.send({ to: email, subject: hasLate ? 'PoolMgmt – tâches en retard' : 'PoolMgmt – à vérifier', body: lines.join('\n') });
    sent++;
  });
  return sent;
}

function randomToken(ctx) { return (ctx.uuid() + ctx.uuid()).replace(/-/g, '').slice(0, 32); }

/** Jeton d'agenda de l'utilisateur ; renew = nouveau jeton (l'ancien lien cesse de marcher). */
function getCalendarLink(ctx, renew) {
  var a = requireApproved(ctx);
  if (a.calendar_token && !renew) return { token: String(a.calendar_token) };
  var token = randomToken(ctx);
  ctx.store.update('accounts', a.id, { calendar_token: token });
  audit(ctx, 'calendar.token', ctx.actor, renew ? 'renew' : 'create');
  return { token: token };
}

function icsText(s) { return String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r\n|\r|\n/g, '\\n'); }
var ICS_DAYS = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];

/** Fichier iCalendar des tâches des piscines de l'utilisateur ; null si le jeton est inconnu. */
function calendarFeed(ctx, token) {
  if (!token || !/^[a-f0-9]{32}$/.test(token)) return null;
  var acc = ctx.store.select('accounts', function (a) { return String(a.calendar_token) === token && a.state === 'approved'; })[0];
  if (!acc) return null;
  var stamp = ctx.now().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  var out = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//PoolMgmt//FR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:PoolMgmt', 'REFRESH-INTERVAL;VALUE=DURATION:PT6H'];
  var poolIds = ctx.store.select('members', function (m) { return m.email === acc.email && m.status === 'active'; }).map(function (m) { return m.pool_id; });
  ctx.store.select('pools', function (p) { return poolIds.indexOf(p.id) >= 0; }).forEach(function (pool) {
    var today = localDay(ctx.now(), pool.timezone);
    poolTasks(ctx, pool).filter(function (t) { return t.status !== 'suspended'; }).forEach(function (t) {
      var start = t.status === 'overdue' ? today : t.next_due;
      var rule = t.weekdays.length ? 'FREQ=WEEKLY;BYDAY=' + t.weekdays.map(function (d) { return ICS_DAYS[d - 1]; }).join(',') : 'FREQ=DAILY;INTERVAL=' + t.every_days;
      out.push('BEGIN:VEVENT', 'UID:' + t.id + '@poolmgmt', 'DTSTAMP:' + stamp,
        'DTSTART;VALUE=DATE:' + start.replace(/-/g, ''), 'DTEND;VALUE=DATE:' + addDays(start, 1).replace(/-/g, ''),
        'RRULE:' + rule, 'SUMMARY:' + icsText(pool.name + ' – ' + t.title + (t.status === 'overdue' ? ' (en retard)' : '')),
        'DESCRIPTION:' + icsText('À cocher dans PoolMgmt : ' + (ctx.config.appUrl || '')), 'TRANSP:TRANSPARENT', 'END:VEVENT');
    });
  });
  out.push('END:VCALENDAR');
  // Lignes de 75 octets au plus (RFC 5545) : repli simple sur les caractères.
  return out.map(function (l) {
    var parts = [];
    while (l.length > 70) { parts.push(l.slice(0, 70)); l = ' ' + l.slice(70); }
    parts.push(l);
    return parts.join('\r\n');
  }).join('\r\n') + '\r\n';
}
