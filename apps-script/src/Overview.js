// v1.0 : vue d'ensemble des piscines, export complet d'une année, sauvegardes (spec §§ 6.1, 11).
var BACKUP_KEEP = 12;
var BACKUP_PREFIX = 'Hebdo ';

var COLOR_RANK = { red: 3, orange: 2, green: 1 };

/** Résumé de chaque piscine de l'utilisateur : couleur la plus grave, tâches en retard, saison, iopool. */
function poolsOverview(ctx) {
  requireApproved(ctx);
  return listMyPools(ctx).map(function (mine) {
    var pool = getPool(ctx, mine.id);
    var dash = latestWithColors(ctx, pool.id);
    var worst = '', counts = { red: 0, orange: 0 }, lastAt = '';
    Object.keys(dash.latest).forEach(function (k) {
      var c = dash.latest[k].color;
      if (c === 'red' || c === 'orange') counts[c]++;
      if (c && (COLOR_RANK[c] || 0) > (COLOR_RANK[worst] || 0)) worst = c;
      if (dash.latest[k].taken_at > lastAt) lastAt = dash.latest[k].taken_at;
    });
    var tasks = poolTasks(ctx, pool);
    var io = iopoolView(ctx, pool);
    var pick = {};
    ['ph', 'fc', 'temp', 'orp'].forEach(function (k) { if (dash.latest[k]) pick[k] = { value: dash.latest[k].value, color: dash.latest[k].color || null, qualifier: dash.latest[k].qualifier || '' }; });
    return {
      id: pool.id, name: pool.name, role: mine.role, volume_m3: pool.volume_m3, season_state: pool.season_state || 'in_service',
      photo_id: pool.photo_id || '', worst: worst, reds: counts.red, oranges: counts.orange, last_at: lastAt, values: pick,
      overdue: tasks.filter(function (t) { return t.status === 'overdue'; }).length,
      due: tasks.filter(function (t) { return t.status === 'due'; }).length,
      iopool_problem: io.linked && ((io.status && io.status !== 'ok') || io.stale || io.action_required),
    };
  });
}

/** Années pour lesquelles la piscine a des données. */
function poolYears(ctx, poolId) {
  requirePoolRole(ctx, poolId, 'reader');
  return partitionYears(ctx, poolId, 2000, 9999);
}

/** Export complet d'une année (admin) : mesures, traitements, entretien, du plus ancien au plus récent. */
function exportPoolYear(ctx, poolId, year) {
  requirePoolRole(ctx, poolId, 'admin');
  var y = Number(year);
  check(y === Math.floor(y) && y >= 2000 && y <= 9999, 'Année invalide');
  var store = partitionStore(ctx, poolId, y, false);
  var pick = function (table, col, view) {
    if (!store) return [];
    return partSelect(store, table, function (r) { return r.pool_id === poolId; })
      .sort(function (a, b) { return a[col] < b[col] ? -1 : 1; }).map(view);
  };
  audit(ctx, 'pool.export', poolId, String(y));
  return { year: y, measurements: pick('measurements', 'taken_at', measurementView), treatments: pick('treatments', 'done_at', treatmentView),
    maintenance: pick('maintenance', 'done_at', maintenanceView) };
}

/** Dossiers de sauvegarde hebdomadaire à supprimer (on garde les `keep` plus récents). */
function backupsToTrash(folders, keep) {
  return folders.filter(function (f) { return new RegExp('^' + BACKUP_PREFIX + '\\d{4}-\\d{2}-\\d{2}$').test(f.name); })
    .sort(function (a, b) { return a.name < b.name ? 1 : -1; }).slice(keep);
}

/**
 * Sauvegarde : un dossier « Hebdo AAAA-MM-JJ » dans backups/, avec une copie du classeur maître et des classeurs
 * annuels de l'année en cours et de la précédente. Les 12 dernières sont gardées.
 * ctx.backups = { listFolders() → [{id, name}], createFolder(name) → id, copyMaster(folderId), copy(spreadsheetId, name, folderId), trash(id) }
 */
function runBackup(ctx) {
  var day = localDay(ctx.now(), 'Europe/Paris');
  var name = BACKUP_PREFIX + day;
  var existing = ctx.backups.listFolders().filter(function (f) { return f.name === name; })[0];
  if (existing) ctx.backups.trash(existing.id);
  var folder = ctx.backups.createFolder(name);
  ctx.backups.copyMaster(folder);
  var year = Number(day.slice(0, 4)), files = 1;
  ctx.store.select('partitions', function (x) { return Number(x.year) >= year - 1; }).forEach(function (x) {
    ctx.backups.copy(x.spreadsheet_id, 'PoolMgmt-' + x.pool_id + '-' + x.year, folder);
    files++;
  });
  var removed = backupsToTrash(ctx.backups.listFolders(), BACKUP_KEEP);
  removed.forEach(function (f) { ctx.backups.trash(f.id); });
  return { folder: name, files: files, removed: removed.length };
}

/** Sauvegarde à la demande (propriétaire, écran Admin). */
function backupNow(ctx) {
  requireOwner(ctx);
  var r = runBackup(ctx);
  audit(ctx, 'backup.run', ctx.actor, r.folder);
  return r;
}
