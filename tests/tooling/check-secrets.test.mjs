import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findSecrets } from '../../scripts/check-secrets.mjs';

const f = (path, content = '') => ({ path, content });

test('forbidden files are reported', () => {
  const r = findSecrets([f('apps-script/.clasp.json'), f('.env'), f('prod.env')]);
  assert.equal(r.length, 3);
});

test('Google, Anthropic and private keys are reported', () => {
  const r = findSecrets([
    f('a.js', 'k="AIza' + 'A'.repeat(35) + '"'),
    f('b.js', 'k="sk-ant-' + 'x'.repeat(24) + '"'),
    f('c.pem', '-----BEGIN RSA ' + 'PRIVATE KEY-----'),
  ]);
  assert.deepEqual(r.map((x) => x.path), ['a.js', 'b.js', 'c.pem']);
});

test('a public OAuth client id is not a secret', () => {
  assert.deepEqual(findSecrets([f('web/js/config.js', "export const GOOGLE_CLIENT_ID = '123-abc.apps.googleusercontent.com';")]), []);
});

test('OAuth client secret, Google tokens, service-account keys and credential files are reported', () => {
  const r = findSecrets([
    f('a.md', 'secret: GOCSPX-' + 'a'.repeat(28)),
    f('b.js', 'Bearer ya29.' + 'b'.repeat(40)),
    f('c.txt', 'refresh=1//' + '0'.repeat(40)),
    f('d.json', '{"type":"service_account","private' + '_key": "x"}'),
    f('.env.local'), f('credentials.json'), f('home/.clasprc.json'), f('token.json'), f('cert.pem'), f('id.key'),
  ]);
  assert.equal(r.length, 10);
  assert.deepEqual(findSecrets([f('docs/x.md', 'voir https://example.com/a//b et 1/2')]), []);
});
