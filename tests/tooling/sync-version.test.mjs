import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { syncVersion } from '../../scripts/sync-version.mjs';

function fixture(version, gasBody = "var APP_VERSION = '0.0.0';\nvar SCHEMA_VERSION = 1;\n") {
  const root = mkdtempSync(join(tmpdir(), 'pm-'));
  writeFileSync(join(root, 'VERSION'), version + '\n');
  mkdirSync(join(root, 'web/js'), { recursive: true });
  mkdirSync(join(root, 'apps-script/src'), { recursive: true });
  writeFileSync(join(root, 'apps-script/src/Version.js'), gasBody);
  return root;
}

test('syncVersion writes the web version module', () => {
  const root = fixture('0.1.0');
  syncVersion(root);
  assert.equal(readFileSync(join(root, 'web/js/version.js'), 'utf8').trim(), "export const APP_VERSION = '0.1.0';");
});

test('syncVersion rewrites only the APP_VERSION line of the server file', () => {
  const root = fixture('0.1.0');
  syncVersion(root);
  const gas = readFileSync(join(root, 'apps-script/src/Version.js'), 'utf8');
  assert.match(gas, /^var APP_VERSION = '0\.1\.0';\n/);
  assert.match(gas, /var SCHEMA_VERSION = 1;/);
});

test('syncVersion rejects a malformed VERSION', () => {
  const root = fixture('v1.0');
  assert.throws(() => syncVersion(root), /VERSION/);
});
