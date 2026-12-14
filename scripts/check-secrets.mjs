// Échoue si un fichier interdit ou une clé secrète est suivi par git (dépôt public).
import { execSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const FORBIDDEN_PATHS = [
  /(^|\/)apps-script\/\.clasp\.json$/, /(^|\/)\.env$/, /\.env$/, /(^|\/)\.env\.[^/]+$/, /(^|\/)\.clasprc\.json$/,
  /(^|\/)credentials[^/]*\.json$/, /(^|\/)token\.json$/, /\.pem$/, /\.key$/,
];
const PATTERNS = [
  [/AIza[0-9A-Za-z_-]{35}/, 'clé API Google'],
  [/sk-ant-[A-Za-z0-9_-]{20,}/, 'clé API Anthropic'],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, 'clé privée'],
  [/GOCSPX-[A-Za-z0-9_-]{20,}/, 'code secret du client OAuth Google'],
  [/ya29\.[A-Za-z0-9_-]{20,}/, 'jeton d\'accès Google'],
  [/(^|[^A-Za-z0-9])1\/\/[0-9A-Za-z_-]{30,}/, 'jeton d\'actualisation Google'],
  [/"private_key"\s*:/, 'clé de compte de service'],
];

export function findSecrets(files) {
  const out = [];
  for (const { path, content } of files) {
    if (FORBIDDEN_PATHS.some((re) => re.test(path))) { out.push({ path, reason: 'fichier interdit' }); continue; }
    const hit = PATTERNS.find(([re]) => re.test(content || ''));
    if (hit) out.push({ path, reason: hit[1] });
  }
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const list = (cmd) => execSync(cmd, { encoding: 'utf8' }).split('\n').filter(Boolean);
  const paths = [...new Set([...list('git ls-files'), ...list('git diff --cached --name-only')])];
  const files = paths.filter(existsSync).map((path) => ({ path, content: readFileSync(path, 'utf8') }));
  const found = findSecrets(files);
  for (const f of found) console.error(`SECRET ? ${f.path} : ${f.reason}`);
  if (found.length) process.exit(1);
  console.log(`check-secrets : ${files.length} fichiers vérifiés, rien trouvé`);
}
