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
