// Charge apps-script/src/*.js (sauf Main.js) dans un même contexte vm, comme Apps Script.
import vm from 'node:vm';
import { readdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';

const SRC = join(dirname(fileURLToPath(import.meta.url)), '../../apps-script/src');

export function loadGas(extraGlobals = {}) {
  const context = vm.createContext({ console, crypto: { randomUUID }, JSON, Date, Math, ...extraGlobals });
  const files = readdirSync(SRC).filter((f) => f.endsWith('.js') && f !== 'Main.js').sort();
  for (const f of files) vm.runInContext(readFileSync(join(SRC, f), 'utf8'), context, { filename: f });
  return context;
}
