import { test } from 'node:test';
import assert from 'node:assert/strict';
import { escapeHtml } from '../../web/js/escape.js';

test('escapeHtml neutralises markup', () => {
  const out = escapeHtml('<img src=x onerror=alert(1)>');
  assert.ok(!out.includes('<') && !out.includes('>'));
  assert.equal(escapeHtml(`a&"'`), 'a&amp;&quot;&#39;');
  assert.equal(escapeHtml(null), '');
  assert.equal(escapeHtml(48), '48');
});
