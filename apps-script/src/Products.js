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
