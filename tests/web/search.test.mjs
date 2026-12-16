import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildIndex, searchItems } from '../../web/js/search.js';

const titles = (r) => r.map((x) => x.title);

test('keywords find the right page, without accents, plurals or small words', () => {
  const idx = buildIndex({ role: 'admin', isOwner: false, products: [{ id: 'p', name: 'Chlore liquide Bayrol' }], tasks: [{ id: 't', title: 'Lavage du filtre' }] });
  assert.equal(searchItems('bâches', idx)[0].title, 'Équipements et traitement');
  assert.equal(searchItems('heures creuses', idx)[0].title, 'Bassin : nom, localisation, filtration');
  assert.equal(searchItems('comment inviter un utilisateur', idx)[0].title, 'Membres');
  assert.equal(searchItems('printemps', idx)[0].title, 'Remise en service guidée');
  assert.equal(searchItems('taille du texte', idx)[0].title, 'Affichage, agenda et aide');
  assert.equal(searchItems('IOPOOL', idx)[0].title, 'Sonde iopool');
  assert.ok(titles(searchItems('bayrol', idx)).includes('Chlore liquide Bayrol'));
  assert.ok(titles(searchItems('lavage filtre', idx)).includes('Lavage du filtre'));
  assert.equal(searchItems('xyzzy', idx).length, 0);
  assert.equal(searchItems('  ', idx).length, 0);
});

test('entries are filtered by role', () => {
  const reader = buildIndex({ role: 'reader', isOwner: false });
  assert.ok(!titles(reader).includes('Ajouter une mesure'));
  assert.ok(!titles(reader).includes('Sonde iopool'));
  assert.ok(!titles(reader).some((t) => t.startsWith('Admin')));
  const owner = buildIndex({ role: 'admin', isOwner: true });
  assert.equal(searchItems('gemini', owner)[0].title, 'Admin : IA');
});
