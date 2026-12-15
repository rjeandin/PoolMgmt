/**
 * Store sur un classeur Google Sheets : un onglet par table, ligne 1 = noms de colonnes.
 * Chaque onglet est lu en un seul appel puis gardé en cache le temps de la requête.
 */
var SheetStore = class SheetStore {
  constructor(spreadsheet) { this.ss = spreadsheet; this.cache = {}; }

  hasTable(name) { return !!this.ss.getSheetByName(name); }

  ensureTable(name, columns) {
    var sh = this.ss.getSheetByName(name);
    if (!sh) {
      sh = this.ss.insertSheet(name);
      sh.getRange(1, 1, 1, columns.length).setValues([columns]);
      if (sh.setFrozenRows) sh.setFrozenRows(1);
    } else {
      var header = this._header(sh);
      var missing = columns.filter(function (c) { return header.indexOf(c) < 0; });
      if (missing.length) sh.getRange(1, header.length + 1, 1, missing.length).setValues([missing]);
    }
    delete this.cache[name];
  }

  _sheet(name) {
    var sh = this.ss.getSheetByName(name);
    if (!sh) throw new AppError('INTERNAL', 'Table inconnue : ' + name);
    return sh;
  }

  /** Ligne libre suivante ; agrandit la feuille si besoin (1000 lignes au départ dans Google Sheets). */
  _nextRow(sh) {
    var row = sh.getLastRow() + 1;
    var max = sh.getMaxRows();
    if (row > max) sh.insertRowsAfter(max, Math.max(500, row - max));
    return row;
  }

  _header(sh) {
    var n = sh.getLastColumn();
    return n ? sh.getRange(1, 1, 1, n).getValues()[0].filter(function (c) { return c !== ''; }) : [];
  }

  /** {header, rows: [{rowIndex, obj}]} */
  _load(name) {
    if (this.cache[name]) return this.cache[name];
    var values = this._sheet(name).getDataRange().getValues();
    var header = (values[0] || []).filter(function (c) { return c !== ''; });
    var rows = [];
    for (var i = 1; i < values.length; i++) {
      var obj = {};
      header.forEach(function (c, j) { obj[c] = SheetStore.decode(values[i][j]); });
      rows.push({ rowIndex: i + 1, obj: obj });
    }
    return (this.cache[name] = { header: header, rows: rows });
  }

  /**
   * Toute chaîne est écrite précédée d'une apostrophe : Google Sheets la garde alors comme texte
   * (pas de formule « = », pas de conversion en nombre ou en date) et ne renvoie pas l'apostrophe.
   */
  static encode(v) {
    if (v === undefined || v === null) return '';
    if (typeof v === 'object' && !(v instanceof Date)) v = JSON.stringify(v);
    if (typeof v === 'string' && v !== '') return "'" + v;
    return v;
  }

  /** Aucun décodage : une valeur lue reste telle quelle (pas de JSON implicite). */
  static decode(v) {
    return v;
  }

  select(name, filter) {
    return this._load(name).rows
      .map(function (r) { return Object.assign({}, r.obj); })
      .filter(function (r) { return r.deleted !== true && (!filter || filter(r)); });
  }

  insert(name, row) {
    var sh = this._sheet(name);
    // Seule la ligne d'en-tête est lue : une grosse table n'est pas rechargée pour un ajout.
    var header = this.cache[name] ? this.cache[name].header : this._header(sh);
    var line = header.map(function (c) { return SheetStore.encode(row[c]); });
    sh.getRange(this._nextRow(sh), 1, 1, line.length).setValues([line]);
    delete this.cache[name];
    var out = {};
    header.forEach(function (c) { out[c] = row[c] === undefined ? '' : row[c]; });
    return out;
  }

  /** Ajout de plusieurs lignes en une seule écriture (import). */
  insertMany(name, rows) {
    if (!rows.length) return [];
    var sh = this._sheet(name);
    var header = this.cache[name] ? this.cache[name].header : this._header(sh);
    var lines = rows.map(function (row) { return header.map(function (c) { return SheetStore.encode(row[c]); }); });
    var start = sh.getLastRow() + 1;
    var max = sh.getMaxRows();
    if (start + lines.length - 1 > max) sh.insertRowsAfter(max, Math.max(500, start + lines.length - 1 - max));
    sh.getRange(start, 1, lines.length, header.length).setValues(lines);
    delete this.cache[name];
    return rows.map(function (row) { var out = {}; header.forEach(function (c) { out[c] = row[c] === undefined ? '' : row[c]; }); return out; });
  }

  update(name, id, patch) {
    var t = this._load(name);
    var found = t.rows.find(function (r) { return r.obj.id === id; });
    if (!found) throw new AppError('NOT_FOUND', 'Introuvable');
    var obj = Object.assign({}, found.obj);
    var sh = this._sheet(name);
    // N'écrit que les cellules modifiées : une autre requête a pu changer les autres entre-temps.
    Object.keys(patch).forEach(function (k) {
      var col = t.header.indexOf(k);
      if (col < 0) return;
      obj[k] = patch[k];
      sh.getRange(found.rowIndex, col + 1, 1, 1).setValues([[SheetStore.encode(patch[k])]]);
    });
    delete this.cache[name];
    return obj;
  }

  getMeta(key) {
    var r = this._load('_meta').rows.find(function (x) { return x.obj.key === key; });
    return r ? String(r.obj.value) : null;
  }

  setMeta(key, value) {
    var t = this._load('_meta');
    var r = t.rows.find(function (x) { return x.obj.key === key; });
    var sh = this._sheet('_meta');
    var line = [SheetStore.encode(key), SheetStore.encode(value)];
    if (r) sh.getRange(r.rowIndex, 1, 1, 2).setValues([line]);
    else sh.getRange(this._nextRow(sh), 1, 1, 2).setValues([line]);
    delete this.cache['_meta'];
  }
};
