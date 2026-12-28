import { test } from 'node:test';
import assert from 'node:assert/strict';
import { icon, ICON_NAMES } from '../../web/js/icons.js';

test('every icon is a decorative inline SVG drawn with currentColor', () => {
  assert.ok(ICON_NAMES.length >= 20);
  for (const n of ICON_NAMES) {
    const s = String(icon(n));
    assert.match(s, /^<svg /, n);
    assert.match(s, /aria-hidden="true"/, n);
    assert.match(s, /stroke="currentColor"/, n);
  }
  assert.match(String(icon('home', 30)), /width="30"/);
  assert.equal(String(icon('nope')), '');
});

test('v1.8 : pastilles colorées par thème, icône par paramètre, écran vide', async () => {
  const { badge, themeOf, THEMES, PARAM_ICON, emptyState } = await import('../../web/js/icons.js');
  const { PARAMS } = await import('../../web/js/params.js');
  for (const n of ['cover', 'shelter', 'robot', 'heatpump', 'ph', 'chlorine', 'cya', 'phosphate', 'jug', 'calendar', 'euro', 'mail', 'phone', 'bolt', 'clock', 'scale', 'algae', 'pin', 'trash', 'upload', 'key', 'history']) assert.ok(ICON_NAMES.includes(n), n);
  // Chaque icône a un thème connu ; le thème donne sa couleur à la pastille.
  for (const n of ICON_NAMES) assert.ok(THEMES.includes(themeOf(n)), n);
  assert.equal(themeOf('sun'), 'sun');
  assert.equal(themeOf('flask'), 'chem');
  assert.equal(themeOf('task'), 'task');
  const b = String(badge('sun'));
  assert.match(b, /^<span class="ib t-sun" aria-hidden="true"><svg /);
  assert.match(String(badge('drop', 'risk')), /t-risk/);
  assert.equal(String(badge('nope')), '');
  // Chaque paramètre mesurable a un pictogramme existant.
  for (const p of PARAMS) assert.ok(ICON_NAMES.includes(PARAM_ICON[p.key]), p.key);
  // Écran vide : pastille pâle, texte échappé.
  const e = String(emptyState('task', 'Aucune <tâche>'));
  assert.match(e, /class="empty"/);
  assert.match(e, /Aucune &lt;tâche&gt;/);
});
