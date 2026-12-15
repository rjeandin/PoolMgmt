/** Store en mémoire : même interface que SheetStore (tests, essais). */
var MemoryStore = class MemoryStore {
  constructor() { this.tables = {}; }
  hasTable(name) { return !!this.tables[name]; }
  ensureTable(name, columns) {
    var t = this.tables[name] || (this.tables[name] = { columns: [], rows: [] });
    columns.forEach(function (c) { if (t.columns.indexOf(c) < 0) t.columns.push(c); });
  }
  _table(name) {
    var t = this.tables[name];
    if (!t) throw new AppError('INTERNAL', 'Table inconnue : ' + name);
    return t;
  }
  select(name, filter) {
    return this._table(name).rows
      .filter(function (r) { return r.deleted !== true && (!filter || filter(r)); })
      .map(function (r) { return Object.assign({}, r); });
  }
  insertMany(name, rows) {
    var self = this;
    return rows.map(function (r) { return self.insert(name, r); });
  }
  insert(name, row) {
    var t = this._table(name);
    var clean = {};
    t.columns.forEach(function (c) { clean[c] = row[c] === undefined ? '' : row[c]; });
    t.rows.push(clean);
    return Object.assign({}, clean);
  }
  update(name, id, patch) {
    var t = this._table(name);
    var row = t.rows.find(function (r) { return r.id === id; });
    if (!row) throw new AppError('NOT_FOUND', 'Introuvable');
    Object.keys(patch).forEach(function (k) { if (t.columns.indexOf(k) >= 0) row[k] = patch[k]; });
    return Object.assign({}, row);
  }
  getMeta(key) {
    var r = this._table('_meta').rows.find(function (x) { return x.key === key; });
    return r ? String(r.value) : null;
  }
  setMeta(key, value) {
    var t = this._table('_meta');
    var r = t.rows.find(function (x) { return x.key === key; });
    if (r) r.value = value; else t.rows.push({ key: key, value: value });
  }
};
