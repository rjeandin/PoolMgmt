// Structure du classeur maître. Les tables volumineuses (mesures…) seront partitionnées
// par piscine et par année à partir de la v0.2 (spec § 5.1).
var COMMON_COLUMNS = ['id', 'created_at', 'created_by', 'updated_at', 'updated_by', 'deleted'];

var TABLES = {
  _meta: ['key', 'value'],
  accounts: COMMON_COLUMNS.concat(['email', 'display_name', 'state', 'request_message', 'origin',
    'validated_by', 'validated_at', 'refused_at', 'last_login_at', 'max_pools']),
  pools: COMMON_COLUMNS.concat(['name', 'volume_m3', 'timezone', 'season_state']),
  members: COMMON_COLUMNS.concat(['pool_id', 'email', 'role', 'status', 'invited_by']),
  audit: ['id', 'at', 'actor', 'action', 'target', 'details'],
};

/** Migrations ordonnées et idempotentes. `to` = version de schéma atteinte. */
var MIGRATIONS = [
  {
    to: 1,
    run: function (store) {
      ['accounts', 'pools', 'members', 'audit'].forEach(function (t) { store.ensureTable(t, TABLES[t]); });
    },
  },
];

function migrate(store, ctx) {
  store.ensureTable('_meta', TABLES._meta);
  var from = Number(store.getMeta('schema_version') || 0);
  var pending = MIGRATIONS.filter(function (m) { return m.to > from; }).sort(function (a, b) { return a.to - b.to; });
  var ran = [];
  if (pending.length) {
    ctx.backup();
    pending.forEach(function (m) { m.run(store); ran.push(m.to); store.setMeta('schema_version', String(m.to)); });
    store.setMeta('migrated_at', ctx.now().toISOString());
    store.setMeta('migrated_by_version', APP_VERSION);
  }
  return { from: from, to: Math.max(from, SCHEMA_VERSION), ran: ran };
}
