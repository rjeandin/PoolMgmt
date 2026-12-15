// Catalogue de produits par piscine (spec § 5.2, § 7.3).
var DEFAULT_PRODUCTS = [
  ['ph_minus', 'liquid', 'pH− liquide'],
  ['ph_minus', 'powder', 'pH− poudre'],
  ['ph_plus', 'powder', 'pH+'],
  ['chlorine_liquid', 'liquid', 'Chlore liquide (non stabilisé)'],
  ['chlorine_calhypo', 'powder', 'Chlore choc non stabilisé (hypochlorite de calcium)'],
  ['chlorine_shock', 'powder', 'Chlore choc stabilisé (dichlore)'],
  ['chlorine_slow', 'tablet', 'Chlore lent stabilisé (galets trichlore)'],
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
  DEFAULT_PRODUCTS.forEach(function (d) { insertDefaultProduct(ctx, store, poolId, d); });
}

function insertDefaultProduct(ctx, store, poolId, d) {
  store.insert('products', newRow(ctx, { pool_id: poolId, category: d[0], form: d[1], name: d[2], brand: '', active_ingredient: '', concentration: '', ref_dose: '', notes: '',
    stock_qty: '', stock_unit: '', stock_alert: '' }));
}

// Catégories apparues avec le schéma 8 : seules celles-ci sont ajoutées aux piscines existantes
// (un produit par défaut supprimé par l'admin ne doit pas revenir).
var SCHEMA8_PRODUCT_CATEGORIES = ['chlorine_liquid', 'chlorine_calhypo'];

/** Ajoute aux piscines existantes les produits par défaut des catégories nouvelles (migration 8). */
function seedMissingProducts(ctx, store, poolId) {
  var have = {};
  store.select('products', function (x) { return x.pool_id === poolId; }).forEach(function (x) { have[x.category] = true; });
  DEFAULT_PRODUCTS.forEach(function (d) {
    if (SCHEMA8_PRODUCT_CATEGORIES.indexOf(d[0]) >= 0 && !have[d[0]]) { insertDefaultProduct(ctx, store, poolId, d); have[d[0]] = true; }
  });
}

// Chlore : stabilisé (ajoute du stabilisant, CYA) ou non stabilisé.
var STABILIZED_CHLORINE = ['chlorine_shock', 'chlorine_slow'];
var UNSTABILIZED_CHLORINE = ['chlorine_liquid', 'chlorine_calhypo'];
// Unités de stock compatibles : même famille, facteur vers l'unité de base.
var UNIT_FAMILY = { g: ['mass', 1], kg: ['mass', 1000], mL: ['volume', 1], L: ['volume', 1000], galet: ['count', 1], dose: ['dose', 1] };

/** Quantité convertie d'une unité à l'autre ; null si incompatibles. */
function convertUnit(qty, from, to) {
  var a = UNIT_FAMILY[from], b = UNIT_FAMILY[to];
  if (!a || !b || a[0] !== b[0]) return null;
  return qty * a[1] / b[1];
}

function stockNumber(v, label) {
  if (v === '' || v === null || v === undefined) return '';
  var n = typeof v === 'number' ? v : parseNumber(v);
  check(typeof n === 'number' && isFinite(n) && n >= 0 && n <= 100000, label + ' invalide');
  return Math.round(n * 1000) / 1000;
}

/** Retire (ou ajoute, delta > 0) une quantité au stock d'un produit, sans descendre sous 0. */
function adjustStock(ctx, product, qty, unit, sign) {
  if (product.stock_qty === '' || product.stock_qty === null || product.stock_qty === undefined || !product.stock_unit) return false;
  var q = convertUnit(qty, unit, product.stock_unit);
  if (q === null) return false;
  var next = Math.max(0, Math.round((Number(product.stock_qty) + sign * q) * 1000) / 1000);
  ctx.store.update('products', product.id, touched(ctx, { stock_qty: next }));
  return true;
}

function restockProduct(ctx, poolId, payload) {
  requirePoolRole(ctx, poolId, 'user');
  var p = payload || {};
  var product = ctx.store.select('products', function (x) { return x.id === p.id && x.pool_id === poolId; })[0];
  if (!product) throw new AppError('NOT_FOUND', 'Produit introuvable');
  var qty = typeof p.quantity === 'number' ? p.quantity : parseNumber(p.quantity);
  check(isFinite(qty) && qty > 0 && qty <= 100000, 'Quantité invalide');
  check(UNIT_FAMILY[p.unit], 'Unité inconnue');
  if (product.stock_qty === '' || product.stock_qty == null || !product.stock_unit) {
    product = ctx.store.update('products', product.id, touched(ctx, { stock_qty: 0, stock_unit: p.unit }));
  }
  check(convertUnit(qty, p.unit, product.stock_unit) !== null, 'Unité incompatible avec le stock (' + product.stock_unit + ')');
  // Prix payé (facultatif, en € pour la quantité ajoutée) : devient le prix de référence du produit.
  if (p.price !== undefined && p.price !== '' && p.price !== null) {
    var price = typeof p.price === 'number' ? p.price : parseNumber(p.price);
    check(isFinite(price) && price >= 0 && price <= 100000, 'Prix invalide');
    ctx.store.update('products', product.id, touched(ctx, { unit_price: Math.round(price / (qty * UNIT_FAMILY[p.unit][1]) * 1e6) / 1e6 }));
  }
  adjustStock(ctx, product, qty, p.unit, 1);
  audit(ctx, 'product.restock', poolId, product.id);
  return ctx.store.select('products', function (x) { return x.id === product.id; })[0];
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
  var fields = { name: name, category: p.category, form: p.form,
    stock_qty: stockNumber(p.stock_qty, 'Stock'), stock_unit: p.stock_unit || '', stock_alert: stockNumber(p.stock_alert, 'Seuil d\'alerte') };
  // Prix de référence en € par kg ou par L (stock en masse ou volume), sinon par galet ou dose : stocké par unité de base.
  if (p.price_ref !== undefined) {
    var pr = p.price_ref === '' || p.price_ref === null ? '' : (typeof p.price_ref === 'number' ? p.price_ref : parseNumber(p.price_ref));
    check(pr === '' || (isFinite(pr) && pr >= 0 && pr <= 10000), 'Prix de référence invalide');
    var fam = UNIT_FAMILY[fields.stock_unit];
    var per = fam && (fam[0] === 'mass' || fam[0] === 'volume') ? 1000 : 1;
    fields.unit_price = pr === '' ? '' : Math.round(pr / per * 1e6) / 1e6;
  }
  check(!fields.stock_unit || UNIT_FAMILY[fields.stock_unit], 'Unité de stock inconnue');
  if (fields.stock_qty !== '' && !fields.stock_unit) throw new AppError('VALIDATION', 'Précisez l\'unité du stock');
  Object.keys(PRODUCT_TEXT_FIELDS).forEach(function (k) {
    var v = String(p[k] == null ? '' : p[k]).trim();
    check(v.length <= PRODUCT_TEXT_FIELDS[k], 'Champ trop long : ' + k);
    fields[k] = v;
  });
  var row;
  if (p.id) {
    var existing = ctx.store.select('products', function (x) { return x.id === p.id && x.pool_id === poolId; })[0];
    if (!existing) throw new AppError('NOT_FOUND', 'Produit introuvable');
    // Quantité non envoyée : garder le stock actuel (décompté par les traitements depuis l'ouverture du formulaire).
    if (p.stock_qty === undefined) {
      fields.stock_qty = existing.stock_qty;
      if (fields.stock_qty !== '' && fields.stock_qty != null && !fields.stock_unit) fields.stock_unit = existing.stock_unit;
      if (fields.stock_unit !== existing.stock_unit && existing.stock_qty !== '' && existing.stock_qty != null) {
        check(UNIT_FAMILY[existing.stock_unit] && UNIT_FAMILY[fields.stock_unit] && UNIT_FAMILY[existing.stock_unit][0] === UNIT_FAMILY[fields.stock_unit][0], 'Unité de stock incompatible avec la quantité actuelle');
        fields.stock_qty = convertUnit(Number(existing.stock_qty), existing.stock_unit, fields.stock_unit);
      }
    }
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
