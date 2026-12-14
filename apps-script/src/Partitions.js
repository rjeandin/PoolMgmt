// Classeurs annuels par piscine pour les tables volumineuses (spec § 5.1).
// ctx.sheets.create(poolId, name) -> id ; ctx.sheets.open(id) -> Store.

function partitionStore(ctx, poolId, year, create) {
  ctx._partitions = ctx._partitions || {};
  var key = poolId + ':' + year;
  if (ctx._partitions[key]) return ctx._partitions[key];
  var row = ctx.store.select('partitions', function (x) { return x.pool_id === poolId && Number(x.year) === Number(year); })[0];
  if (!row) {
    if (!create) return null;
    var id = ctx.sheets.create(poolId, 'PoolMgmt-' + poolId + '-' + year);
    row = ctx.store.insert('partitions', newRow(ctx, { pool_id: poolId, year: Number(year), spreadsheet_id: id, schema: 0 }));
  }
  var store = ctx.sheets.open(row.spreadsheet_id);
  // Mise à niveau des onglets seulement sur un chemin d'écriture (sous verrou).
  if (create && Number(row.schema) < PARTITION_SCHEMA) {
    Object.keys(PARTITION_TABLES).forEach(function (t) { store.ensureTable(t, PARTITION_TABLES[t]); });
    ctx.store.update('partitions', row.id, { schema: PARTITION_SCHEMA });
  }
  return (ctx._partitions[key] = store);
}

/** Années (croissantes) dont la piscine a un classeur, limitées à [fromYear ; toYear]. */
function partitionYears(ctx, poolId, fromYear, toYear) {
  return ctx.store.select('partitions', function (x) {
    var y = Number(x.year);
    return x.pool_id === poolId && y >= fromYear && y <= toYear;
  }).map(function (x) { return Number(x.year); }).sort();
}
