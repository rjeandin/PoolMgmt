// Recopie la version unique (fichier VERSION) dans la page et le serveur.
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export function syncVersion(root) {
  const version = readFileSync(join(root, 'VERSION'), 'utf8').trim();
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error(`VERSION invalide : "${version}"`);
  const web = join(root, 'web/js/version.js');
  writeFileSync(web, `export const APP_VERSION = '${version}';\n`);
  const gas = join(root, 'apps-script/src/Version.js');
  const src = readFileSync(gas, 'utf8');
  const line = `var APP_VERSION = '${version}';`;
  const out = /^var APP_VERSION = .*;$/m.test(src) ? src.replace(/^var APP_VERSION = .*;$/m, line) : `${line}\n${src}`;
  writeFileSync(gas, out);
  return { version, written: [web, gas] };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const r = syncVersion(join(dirname(fileURLToPath(import.meta.url)), '..'));
  console.log(`version ${r.version} recopiée`);
}
