// Catalogue de produits par piscine (spec § 5.2, § 7.3).
var DEFAULT_PRODUCTS = [
  ['ph_minus', 'liquid', 'pH− liquide'],
  ['ph_minus', 'powder', 'pH− poudre'],
  ['ph_plus', 'powder', 'pH+'],
  ['chlorine_shock', 'powder', 'Chlore choc (dichlore)'],
  ['chlorine_slow', 'tablet', 'Chlore lent (galets trichlore)'],
  ['active_oxygen', 'liquid', 'Oxygène actif liquide'],
  ['active_oxygen_activator', 'liquid', 'Activateur oxygène actif'],
  ['alkalinity_plus', 'powder', 'TAC+'],
  ['algaecide', 'liquid', 'Anti-algues'],
  ['flocculant', 'liquid', 'Floculant'],
  ['phosphate_remover', 'liquid', 'Anti-phosphates (lanthane)'],
  ['sequestrant', 'liquid', 'Séquestrant calcaire'],
];

/** Ajoute le catalogue par défaut à une piscine. */
function seedProducts(ctx, store, poolId) {
  DEFAULT_PRODUCTS.forEach(function (d) {
    store.insert('products', newRow(ctx, { pool_id: poolId, category: d[0], form: d[1], name: d[2], brand: '', active_ingredient: '', concentration: '', ref_dose: '', notes: '' }));
  });
}

var PRODUCT_CATEGORIES = DEFAULT_PRODUCTS.map(function (d) { return d[0]; })
  .filter(function (c, i, a) { return a.indexOf(c) === i; }).concat(['other']);
var PRODUCT_FORMS = ['liquid', 'powder', 'tablet', 'other'];
var PRODUCT_TEXT_FIELDS = { brand: 60, active_ingredient: 80, concentration: 40, ref_dose: 200, notes: 500 };

function listProducts(ctx, poolId) {
  requirePoolRole(ctx, poolId, 'reader');
  return ctx.store.select('products', function (x) { return x.pool_id === poolId; });
}

function saveProduct(ctx, poolId, payload) {
  requirePoolRole(ctx, poolId, 'admin');
  var p = payload || {};
  var name = String(p.name || '').trim();
  check(name.length >= 1 && name.length <= 80, 'Nom du produit : 1 à 80 caractères');
  check(PRODUCT_CATEGORIES.indexOf(p.category) >= 0, 'Catégorie inconnue');
  check(PRODUCT_FORMS.indexOf(p.form) >= 0, 'Forme inconnue');
  var fields = { name: name, category: p.category, form: p.form };
  Object.keys(PRODUCT_TEXT_FIELDS).forEach(function (k) {
    var v = String(p[k] == null ? '' : p[k]).trim();
    check(v.length <= PRODUCT_TEXT_FIELDS[k], 'Champ trop long : ' + k);
    fields[k] = v;
  });
  var row;
  if (p.id) {
    var existing = ctx.store.select('products', function (x) { return x.id === p.id && x.pool_id === poolId; })[0];
    if (!existing) throw new AppError('NOT_FOUND', 'Produit introuvable');
    row = ctx.store.update('products', p.id, touched(ctx, fields));
  } else {
    row = ctx.store.insert('products', newRow(ctx, Object.assign({ pool_id: poolId }, fields)));
  }
  audit(ctx, 'product.save', poolId, row.id);
  return row;
}

function deleteProduct(ctx, poolId, id) {
  requirePoolRole(ctx, poolId, 'admin');
  var existing = ctx.store.select('products', function (x) { return x.id === id && x.pool_id === poolId; })[0];
  if (!existing) throw new AppError('NOT_FOUND', 'Produit introuvable');
  ctx.store.update('products', id, touched(ctx, { deleted: true }));
  audit(ctx, 'product.delete', poolId, id);
  return true;
}
