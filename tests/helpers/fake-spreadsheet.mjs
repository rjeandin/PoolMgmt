// Imitation minimale de SpreadsheetApp.Spreadsheet pour les tests de SheetStore.
// Comme Google Sheets : ' force le texte, = devient une formule, les nombres sont convertis.
function sheetsParse(x) {
  if (typeof x !== 'string') return x;
  if (x.startsWith("'")) return x.slice(1);
  if (x.startsWith('=')) return '#FORMULE#';
  if (/^-?\d+(\.\d+)?$/.test(x)) return Number(x);
  return x;
}
class FakeRange {
  constructor(sheet, r, c, nr, nc) { Object.assign(this, { sheet, r, c, nr, nc }); }
  getValues() {
    const out = [];
    for (let i = 0; i < this.nr; i++) {
      const row = this.sheet.data[this.r - 1 + i] || [];
      out.push(Array.from({ length: this.nc }, (_, j) => (row[this.c - 1 + j] ?? '')));
    }
    return out;
  }
  setValues(values) {
    if (values.length !== this.nr || values.some((v) => v.length !== this.nc)) throw new Error('dimension mismatch');
    values.forEach((v, i) => {
      const row = (this.sheet.data[this.r - 1 + i] ||= []);
      v.forEach((x, j) => { row[this.c - 1 + j] = sheetsParse(x); });
    });
    return this;
  }
}
class FakeSheet {
  // Comme Google Sheets : 1000 lignes au départ, écrire au-delà lève une erreur.
  constructor(name) { this.name = name; this.data = []; this.reads = 0; this.maxRows = 1000; }
  getMaxRows() { return this.maxRows; }
  insertRowsAfter(after, n) { this.maxRows += n; return this; }
  getName() { return this.name; }
  getLastRow() { return this.data.length; }
  getLastColumn() { return this.data.reduce((m, r) => Math.max(m, r.length), 0); }
  getRange(r, c, nr = 1, nc = 1) {
    if (r + nr - 1 > this.maxRows) throw new Error('Les coordonnées de la plage sont en dehors des dimensions de la feuille.');
    return new FakeRange(this, r, c, nr, nc);
  }
  getDataRange() { this.reads++; return new FakeRange(this, 1, 1, Math.max(1, this.getLastRow()), Math.max(1, this.getLastColumn())); }
  appendRow(row) { this.data.push([...row]); this.maxRows = Math.max(this.maxRows, this.data.length); return this; }
  setFrozenRows() { return this; }
}
export function fakeSpreadsheet() {
  const sheets = new Map();
  return {
    sheets,
    getSheetByName: (n) => sheets.get(n) || null,
    insertSheet: (n) => { const s = new FakeSheet(n); sheets.set(n, s); return s; },
    getId: () => 'fake-id',
  };
}
