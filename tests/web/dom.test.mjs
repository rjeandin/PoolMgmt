import { test } from 'node:test';
import assert from 'node:assert/strict';
import { html } from '../../web/js/dom.js';

test('a plain object with an __html key is escaped, not trusted', () => {
  const evil = { __html: '<img src=x onerror=alert(1)>' };
  const out = html`<b>${evil}</b>`;
  assert.ok(String(out).startsWith('<b>'));
  assert.ok(!String(out).includes('<img'));
});

test('nested templates are inserted as HTML', () => {
  assert.equal(html`<p>${html`<i>${'<x>'}</i>`}</p>`.toString(), '<p><i>&lt;x&gt;</i></p>');
});
