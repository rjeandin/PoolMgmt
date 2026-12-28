import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCsv, mapRows } from '../../web/js/importcsv.js';

test('SpinTouch-like export: semicolons, French decimals, day/month dates, units in headers', () => {
  const text = '﻿Date;Heure;pH;Chlore libre (ppm);Chlore total (ppm);Dureté (ppm);TAC (ppm);Stabilisant;Phosphates (ppb);Commentaire\n'
    + '11/08/2026;09:30;7,9;0,99;2,10;900;;5;3705;avant choc\n'
    + '31/08/2026;10:00;7,4;;;441;72;;;\n'
    + '01/09/2026;;abc;;;;;;;\n';
  const t = parseCsv(text);
  assert.equal(t.header.length, 10);
  const m = mapRows(t);
  assert.equal(JSON.stringify(m.columns.map((c) => c.param)), JSON.stringify(['date', 'time', 'ph', 'fc', 'tc', 'th', 'ta', 'cya', 'phos', 'note']));
  assert.equal(m.rows.length, 2);
  assert.equal(m.rows[0].line, 2);
  assert.deepEqual(m.rows[0].values, { ph: 7.9, fc: 0.99, tc: 2.1, th: 900, cya: 5, phos: 3705 });
  assert.equal(m.rows[0].note, 'avant choc');
  assert.equal(new Date(m.rows[0].taken_at).getDate(), 11);
  assert.equal(new Date(m.rows[0].taken_at).getHours(), 9);
  assert.deepEqual(m.rows[1].values, { ph: 7.4, th: 441, ta: 72 });
  assert.equal(m.errors.length, 1);
  assert.equal(m.errors[0].line, 4);
});

test('comma separator, ISO dates, quoted fields, unknown columns ignored', () => {
  const text = 'measuredAt,temperature,ph,orp,"Mode, info"\n2026-07-01T08:00:00Z,27.5,7.2,710,"STANDARD, ok"\n';
  const m = mapRows(parseCsv(text));
  assert.equal(JSON.stringify(m.columns.map((c) => c.param)), JSON.stringify(['date', 'temp', 'ph', 'orp', null]));
  assert.deepEqual(m.rows[0].values, { temp: 27.5, ph: 7.2, orp: 710 });
  assert.equal(m.rows[0].taken_at, '2026-07-01T08:00:00.000Z');
});

test('tab-separated text pasted from a spreadsheet; no date column is an error', () => {
  const m = mapRows(parseCsv('Date\tpH\n2026-08-11 09:00\t7,9\n'));
  assert.equal(m.rows.length, 1);
  assert.throws(() => mapRows(parseCsv('pH;TAC\n7,2;80\n')), /date/i);
});

test('rows without a time on the same day get distinct minutes; zoned impossible days are rejected', () => {
  const t = mapRows(parseCsv('Date;pH\n11/08/2026;7,9\n11/08/2026;7,6\n2026-02-30T10:00Z;7,2'));
  assert.equal(t.rows.length, 2);
  assert.notEqual(t.rows[0].taken_at, t.rows[1].taken_at);
  assert.equal(new Date(t.rows[1].taken_at) - new Date(t.rows[0].taken_at), 60000);
  assert.equal(t.errors.length, 1);
});

test('Scuba3s : colonne « Phosphates (mg/L) » convertie en ppb, « <20 » gardé', async () => {
  const t = parseCsv('Date;Phosphates (mg/L);Stabilisant\n10/06/2026 09:00;0,8;<20');
  const r = mapRows(t);
  assert.equal(r.rows[0].values.phos, 800);
  assert.equal(r.rows[0].values.cya, '<20');
});
