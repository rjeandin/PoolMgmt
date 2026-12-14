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
  store._partSchema = Number(row.schema) || 0;
  // Mise à niveau des onglets seulement sur un chemin d'écriture (sous verrou).
  if (create && store._partSchema < PARTITION_SCHEMA) {
    Object.keys(PARTITION_TABLES).forEach(function (t) { store.ensureTable(t, PARTITION_TABLES[t]); });
    ctx.store.update('partitions', row.id, { schema: PARTITION_SCHEMA });
    store._partSchema = PARTITION_SCHEMA;
  }
  return (ctx._partitions[key] = store);
}

/** Lecture tolérante : un classeur ancien n'a pas encore les onglets ajoutés depuis. */
function partSelect(store, table, filter) {
  if (store._partSchema < PARTITION_SCHEMA && !store.hasTable(table)) return [];
  return store.select(table, filter);
}

/** Lignes d'une table de partition sur une période [from ; to] (ISO), toutes années concernées. */
function partRange(ctx, poolId, table, dateCol, from, to) {
  var out = [];
  partitionYears(ctx, poolId, new Date(from).getUTCFullYear(), new Date(to).getUTCFullYear()).forEach(function (y) {
    out = out.concat(partSelect(partitionStore(ctx, poolId, y, false), table, function (r) {
      return r.pool_id === poolId && r[dateCol] >= from && r[dateCol] <= to;
    }));
  });
  return out.sort(function (a, b) { return a[dateCol] < b[dateCol] ? 1 : -1; });
}

/** Années (croissantes) dont la piscine a un classeur, limitées à [fromYear ; toYear]. */
function partitionYears(ctx, poolId, fromYear, toYear) {
  return ctx.store.select('partitions', function (x) {
    var y = Number(x.year);
    return x.pool_id === poolId && y >= fromYear && y <= toYear;
  }).map(function (x) { return Number(x.year); }).sort();
}
