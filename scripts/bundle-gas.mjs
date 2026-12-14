// Concatène apps-script/src/*.js en un seul fichier à copier-coller dans l'éditeur Apps Script.
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

export function bundleGas() {
  const src = join(ROOT, 'apps-script/src');
  const version = readFileSync(join(ROOT, 'VERSION'), 'utf8').trim();
  const files = readdirSync(src).filter((f) => f.endsWith('.js') && f !== 'Main.js').sort().concat('Main.js');
  const parts = files.map((f) => `// ===== ${f} =====\n` + readFileSync(join(src, f), 'utf8').trim());
  return `// PoolMgmt server v${version} – généré, ne pas modifier\n\n` + parts.join('\n\n') + '\n';
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  mkdirSync(join(ROOT, 'dist'), { recursive: true });
  writeFileSync(join(ROOT, 'dist/PoolMgmt.gs'), bundleGas());
  console.log('dist/PoolMgmt.gs écrit');
}
