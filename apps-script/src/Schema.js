// Structure du classeur maître. Les tables volumineuses (mesures…) seront partitionnées
// par piscine et par année à partir de la v0.2 (spec § 5.1).
var COMMON_COLUMNS = ['id', 'created_at', 'created_by', 'updated_at', 'updated_by', 'deleted'];

var TABLES = {
  _meta: ['key', 'value'],
  accounts: COMMON_COLUMNS.concat(['email', 'display_name', 'state', 'request_message', 'origin',
    'validated_by', 'validated_at', 'refused_at', 'last_login_at', 'max_pools']),
  pools: COMMON_COLUMNS.concat(['name', 'volume_m3', 'timezone', 'season_state']), // + POOL_COLUMNS_V2 (migration 2)
  members: COMMON_COLUMNS.concat(['pool_id', 'email', 'role', 'status', 'invited_by']),
  audit: ['id', 'at', 'actor', 'action', 'target', 'details'],
  // Schéma 2
  equipment: COMMON_COLUMNS.concat(['pool_id', 'kind', 'subtype', 'details', 'valid_from', 'valid_to', 'photo_id']),
  products: COMMON_COLUMNS.concat(['pool_id', 'name', 'brand', 'category', 'form', 'active_ingredient', 'concentration', 'ref_dose', 'notes']),
  attachments: COMMON_COLUMNS.concat(['pool_id', 'file_id', 'mime', 'size', 'kind', 'linked_table', 'linked_id']),
  // Schéma 3
  partitions: COMMON_COLUMNS.concat(['pool_id', 'year', 'spreadsheet_id', 'schema']),
  targets: COMMON_COLUMNS.concat(['pool_id', 'param', 'green_min', 'green_max', 'orange_min', 'orange_max']),
  latest_values: COMMON_COLUMNS.concat(['pool_id', 'param', 'value', 'taken_at', 'measurement_id', 'source']),
  // Schéma 4
  tasks: COMMON_COLUMNS.concat(['pool_id', 'title', 'type', 'every_days', 'weekdays', 'season', 'last_done', 'next_due', 'email', 'enabled']),
  // Schéma 6
  ai_usage: COMMON_COLUMNS.concat(['day', 'pool_id', 'email', 'provider', 'model', 'kind', 'tokens_in', 'tokens_out', 'searches', 'cost_eur', 'status', 'prompt_version']),
};
var ACCOUNT_COLUMNS_V4 = ['calendar_token'];
// Schéma 12 : alertes et notifications de chaque personne.
var ACCOUNT_COLUMNS_V12 = ['notif_prefs', 'notif_state', 'ntfy_topic'];
// Schéma 13 : appareils abonnés aux notifications de l'application.
var LATEST_COLUMNS_V14 = ['qualifier'];
var PUSH_DEVICE_COLUMNS = COMMON_COLUMNS.concat(['email', 'endpoint', 'token_hash', 'label', 'inbox', 'last_ok']);

/** Tables des classeurs annuels de chaque piscine (spec § 5.1). PARTITION_SCHEMA augmente quand elles changent. */
var PARTITION_TABLES = {
  measurements: COMMON_COLUMNS.concat(['pool_id', 'taken_at', 'source', 'values', 'note', 'attachment_id']),
  // PARTITION_SCHEMA 2
  treatments: COMMON_COLUMNS.concat(['pool_id', 'done_at', 'product_id', 'product_name', 'quantity', 'unit', 'reason', 'note', 'obs_d1', 'obs_d2', 'attachment_id']),
  maintenance: COMMON_COLUMNS.concat(['pool_id', 'done_at', 'type', 'note', 'attachment_id', 'task_id']),
};
var PARTITION_SCHEMA = 2;

var POOL_COLUMNS_V2 = ['shape', 'dimensions', 'photo_id'];
// Schéma 8 : stock des produits
var PRODUCT_COLUMNS_V8 = ['stock_qty', 'stock_unit', 'stock_alert'];
// Prix de référence : euros par unité de base (g, mL, galet, dose).
var PRODUCT_COLUMNS_V9 = ['unit_price'];
// Électricité de la filtration : puissance de la pompe (W), prix du kWh (€).
var POOL_COLUMNS_V9 = ['pump_power_w', 'kwh_price'];
var POOL_COLUMNS_V10 = ['restart_progress'];
// Schéma 11 : conseils iopool (action requise, durée de filtration conseillée)
var POOL_COLUMNS_V11 = ['iopool_action', 'iopool_filtration'];
// Schéma 5 : localisation (météo) et filtration
var POOL_COLUMNS_V5 = ['address', 'latitude', 'longitude', 'offpeak', 'filtration_min_hours'];
// Schéma 7 : saisons (date, seuil et alerte de remise en service) et iopool
var POOL_COLUMNS_V7 = ['season_since', 'restart_threshold', 'restart_alert_days', 'restart_alerts', 'iopool_id', 'iopool_title', 'iopool_last_at', 'iopool_mode', 'iopool_status'];

/** Migrations ordonnées et idempotentes. `to` = version de schéma atteinte. */
var MIGRATIONS = [
  {
    to: 1,
    run: function (store) {
      ['accounts', 'pools', 'members', 'audit'].forEach(function (t) { store.ensureTable(t, TABLES[t]); });
    },
  },
  {
    to: 2,
    run: function (store, ctx) {
      store.ensureTable('pools', TABLES.pools.concat(POOL_COLUMNS_V2));
      ['equipment', 'products', 'attachments'].forEach(function (t) { store.ensureTable(t, TABLES[t]); });
      store.select('pools').forEach(function (p) {
        if (!store.select('products', function (x) { return x.pool_id === p.id; }).length) seedProducts(ctx, store, p.id);
      });
    },
  },
  {
    to: 3,
    run: function (store) {
      ['partitions', 'targets', 'latest_values'].forEach(function (t) { store.ensureTable(t, TABLES[t]); });
    },
  },
  {
    to: 4,
    run: function (store, ctx) {
      store.ensureTable('tasks', TABLES.tasks);
      store.ensureTable('accounts', TABLES.accounts.concat(ACCOUNT_COLUMNS_V4));
      store.select('pools').forEach(function (p) {
        if (!store.select('tasks', function (x) { return x.pool_id === p.id; }).length) seedTasks(ctx, store, p.id);
      });
    },
  },
  {
    to: 5,
    run: function (store) {
      store.ensureTable('pools', TABLES.pools.concat(POOL_COLUMNS_V2, POOL_COLUMNS_V5));
    },
  },
  {
    to: 6,
    run: function (store) {
      store.ensureTable('ai_usage', TABLES.ai_usage);
    },
  },
  {
    to: 7,
    run: function (store) {
      store.ensureTable('pools', TABLES.pools.concat(POOL_COLUMNS_V2, POOL_COLUMNS_V5, POOL_COLUMNS_V7));
    },
  },
  {
    to: 8,
    run: function (store, ctx) {
      store.ensureTable('products', TABLES.products.concat(PRODUCT_COLUMNS_V8));
      // Chlore non stabilisé : ajouté aux piscines qui ne l'ont pas encore.
      store.select('pools').forEach(function (p) { seedMissingProducts(ctx, store, p.id); });
    },
  },
  {
    to: 9,
    run: function (store) {
      store.ensureTable('products', TABLES.products.concat(PRODUCT_COLUMNS_V8, PRODUCT_COLUMNS_V9));
      store.ensureTable('pools', TABLES.pools.concat(POOL_COLUMNS_V2, POOL_COLUMNS_V5, POOL_COLUMNS_V7, POOL_COLUMNS_V9));
    },
  },
  {
    to: 10,
    run: function (store) {
      store.ensureTable('pools', TABLES.pools.concat(POOL_COLUMNS_V2, POOL_COLUMNS_V5, POOL_COLUMNS_V7, POOL_COLUMNS_V9, POOL_COLUMNS_V10));
    },
  },
  {
    to: 11,
    run: function (store) {
      store.ensureTable('pools', TABLES.pools.concat(POOL_COLUMNS_V2, POOL_COLUMNS_V5, POOL_COLUMNS_V7, POOL_COLUMNS_V9, POOL_COLUMNS_V10, POOL_COLUMNS_V11));
    },
  },
  {
    to: 12,
    run: function (store) {
      store.ensureTable('accounts', TABLES.accounts.concat(ACCOUNT_COLUMNS_V4, ACCOUNT_COLUMNS_V12));
    },
  },
  {
    to: 13,
    run: function (store) {
      store.ensureTable('push_devices', PUSH_DEVICE_COLUMNS);
    },
  },
  {
    to: 14,
    run: function (store) {
      store.ensureTable('latest_values', TABLES.latest_values.concat(LATEST_COLUMNS_V14));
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
    pending.forEach(function (m) { m.run(store, ctx); ran.push(m.to); store.setMeta('schema_version', String(m.to)); });
    store.setMeta('migrated_at', ctx.now().toISOString());
    store.setMeta('migrated_by_version', APP_VERSION);
  }
  return { from: from, to: Math.max(from, SCHEMA_VERSION), ran: ran };
}
