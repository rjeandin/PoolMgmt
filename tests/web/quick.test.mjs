import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseQuick } from '../../web/js/quick.js';

const products = [
  { id: 'o', category: 'active_oxygen', form: 'liquid', name: 'Oxygène actif liquide' },
  { id: 'm', category: 'ph_minus', form: 'liquid', name: 'pH− liquide' },
  { id: 'mp', category: 'ph_minus', form: 'powder', name: 'pH− poudre' },
  { id: 'c', category: 'chlorine_liquid', form: 'liquid', name: 'Chlore liquide (non stabilisé)' },
  { id: 'd', category: 'chlorine_shock', form: 'powder', name: 'Chlore choc stabilisé (dichlore)' },
  { id: 'f', category: 'flocculant', form: 'liquid', name: 'Floculant' },
];

test('the old WhatsApp phrase: values and a treatment', () => {
  const r = parseQuick('pH 7.3, eau 26°C, ajout 1L oxygène actif', products);
  assert.deepEqual(r.values, { ph: 7.3, temp: 26 });
  assert.equal(r.treatments.length, 1);
  const { product_id, quantity, unit, product_name } = r.treatments[0];
  assert.deepEqual({ product_id, quantity, unit, product_name }, { product_id: 'o', quantity: 1, unit: 'L', product_name: 'Oxygène actif liquide' });
  assert.deepEqual(r.unknown, []);
});

test('French decimals, synonyms, several treatments, units', () => {
  const r = parseQuick('ph=7,6 cl 0,8 tac 90 th 450 stab 20 phosphates 300 redox 680 sel 4 ; +1,5 L ph moins et 250 g dichlore', products);
  assert.deepEqual(r.values, { ph: 7.6, fc: 0.8, ta: 90, th: 450, cya: 20, phos: 300, orp: 680, salt: 4 });
  assert.equal(JSON.stringify(r.treatments.map((t) => [t.product_id, t.quantity, t.unit])), '[["m",1.5,"L"],["d",250,"g"]]');
});

test('temperature written as 26° alone; chlore total; out-of-range and unknown words are reported', () => {
  const r = parseQuick('26° chlore total 2 ph 19 blabla 3 kg truc', products);
  assert.equal(r.values.temp, 26);
  assert.equal(r.values.tc, 2);
  assert.equal(r.values.ph, undefined);
  assert.ok(r.unknown.some((u) => /pH/.test(u)));
  assert.ok(r.unknown.some((u) => /truc/.test(u)));
});

test('a product named without quantity is not a treatment; empty text gives nothing', () => {
  assert.deepEqual(parseQuick('floculant', products).treatments, []);
  assert.deepEqual(parseQuick('', products), { values: {}, qualifiers: {}, treatments: [], unknown: [] });
});

test('a short product word does not match a longer product name by containment', () => {
  const r = parseQuick('1 L ph 7,3', [{ id: 'p1', name: 'pH moins liquide', category: 'ph_minus', form: 'liquid' }]);
  assert.equal(r.values.ph, 7.3);
});

test('Scuba3s : phosphates en mg/L convertis en ppb, « <20 » gardé avec sa marque', () => {
  const r = parseQuick('pH 7,3, stabilisant <20, phosphates 0,8 mg/L, tac >300', products);
  assert.equal(r.values.phos, 800);
  assert.equal(r.values.cya, 20);
  assert.equal(r.qualifiers.cya, '<');
  assert.equal(r.qualifiers.ta, '>');
  assert.equal(r.qualifiers.ph, undefined);
  assert.equal(r.qualifiers.phos, undefined);
  assert.deepEqual(r.unknown, []);
  assert.equal(parseQuick('phosphates 800', products).values.phos, 800);
});
