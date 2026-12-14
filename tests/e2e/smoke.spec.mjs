// Test de bout en bout : la page réelle dans Chromium, serveur et Google simulés.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const V = readFileSync(new URL('../../VERSION', import.meta.url), 'utf8').trim();

const { chromium } = createRequire(import.meta.url)('playwright');
const WEB = fileURLToPath(new URL('../../web/', import.meta.url));
const API = 'https://api.test/exec';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };

let server, base, browser;
before(async () => {
  server = http.createServer(async (req, res) => {
    const path = normalize(join(WEB, decodeURIComponent(new URL(req.url, 'http://x').pathname)));
    const file = path.endsWith('/') ? join(path, 'index.html') : path;
    try { res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream' }); res.end(await readFile(file)); }
    catch { res.writeHead(404); res.end(); }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}/`;
  browser = await chromium.launch();
});
after(async () => { await browser?.close(); server?.close(); });

const FAKE_GIS = `window.google = { accounts: { id: {
  initialize(o) { window.__gis = o; },
  renderButton(el) { const b = document.createElement('button'); b.id = 'google-login'; b.textContent = 'Google';
    b.onclick = () => window.__gis.callback({ credential: 'tok' }); el.appendChild(b); },
  prompt() {}, disableAutoSelect() {} } } };`;

/** Ouvre la page ; `api(req)` répond aux appels du serveur simulé. */
async function open(api, { loggedIn = true } = {}) {
  const page = await browser.newPage();
  page.setDefaultTimeout(4000);
  const calls = [];
  await page.route('**/js/config.js', (r) => r.fulfill({ contentType: 'text/javascript', body: `export const API_URL='${API}'; export const GOOGLE_CLIENT_ID='client-1';` }));
  await page.route('https://accounts.google.com/gsi/client', (r) => r.fulfill({ contentType: 'text/javascript', body: FAKE_GIS }));
  await page.route(API, async (r) => {
    const req = JSON.parse(r.request().postData());
    calls.push(req);
    const res = req.action === 'version' ? { ok: true, data: { version: V, schema: 1 } } : await api(req);
    await r.fulfill({ contentType: 'application/json', body: JSON.stringify({ serverVersion: V, ...res }) });
  });
  if (loggedIn) await page.addInitScript(() => sessionStorage.setItem('pm.idToken', 'tok'));
  await page.goto(base);
  return { page, calls };
}
const okData = (data) => ({ ok: true, data });
const me = (over) => ({ email: 'a@gmail.com', name: 'Alice', isOwner: false, account: { state: 'approved', display_name: 'Alice' }, pools: [], ...over });

test('(a) unknown account sees the access request form and can send it', async () => {
  let account = null;
  const { page, calls } = await open((req) => {
    if (req.action === 'requestAccess') account = { state: 'pending', display_name: 'Alice' };
    return req.action === 'me' ? okData(me({ account })) : okData({ state: 'pending' });
  });
  await page.getByLabel('Nom affiché').waitFor();
  assert.equal(await page.getByLabel('Nom affiché').inputValue(), 'Alice');
  await page.getByLabel('Message').fill('Voisin');
  await page.getByRole('button', { name: "Demander l'accès" }).click();
  await page.waitForFunction(() => document.body.textContent.includes('en attente'));
  const r = calls.find((c) => c.action === 'requestAccess');
  assert.deepEqual(r.payload, { displayName: 'Alice', message: 'Voisin' });
  await page.close();
});

test('(b) two pools are listed and a malicious name is not executed', async () => {
  const pools = [{ id: 'p1', name: 'Desjoyaux', role: 'admin' }, { id: 'p2', name: '<img src=x onerror=window.__xss=1>', role: 'reader' }];
  const { page } = await open(() => okData(me({ pools })));
  await page.getByText('Desjoyaux').waitFor();
  assert.equal(await page.locator('.pool-card').count(), 2);
  assert.ok(await page.getByText('<img src=x onerror=window.__xss=1>').isVisible());
  assert.equal(await page.evaluate(() => window.__xss), undefined);
  await page.close();
});

test('(c) owner accepts a pending request', async () => {
  const { page, calls } = await open((req) => {
    if (req.action === 'me') return okData(me({ isOwner: true, pools: [{ id: 'p1', name: 'P', role: 'admin' }] }));
    if (req.action === 'listAccounts') return okData([{ email: 'x@gmail.com', display_name: 'X', state: 'pending', request_message: 'svp' }]);
    return okData({});
  });
  await page.getByRole('button', { name: 'Admin' }).click();
  await page.getByText('x@gmail.com').waitFor();
  await page.getByRole('button', { name: 'Accepter' }).click();
  await page.waitForFunction(() => true);
  await new Promise((r) => setTimeout(r, 200));
  assert.deepEqual(calls.find((c) => c.action === 'approveAccount').payload, { email: 'x@gmail.com' });
  await page.close();
});

test('(d) an expired session returns to the login screen', async () => {
  const { page } = await open(() => ({ ok: false, error: { code: 'UNAUTHENTICATED', message: 'expiré' } }));
  await page.locator('#google-login').waitFor();
  assert.equal(await page.evaluate(() => sessionStorage.getItem('pm.idToken')), null);
  await page.close();
});

test('(d2) after re-login, the previous pool is reopened', async () => {
  let n = 0;
  const pools = [{ id: 'p1', name: 'Un', role: 'admin' }, { id: 'p2', name: 'Deux', role: 'user' }];
  const { page } = await open((req) => {
    if (req.action === 'me' && n++ === 0) return { ok: false, error: { code: 'UNAUTHENTICATED', message: 'x' } };
    return okData(me({ pools }));
  });
  await page.evaluate(() => localStorage.setItem('pm.lastPool', 'p2'));
  await page.locator('#google-login').click();
  await page.getByRole('heading', { name: 'Deux' }).waitFor();
  await page.close();
});

test('(e) footer shows page and server versions; (f) iOS icon is declared', async () => {
  const { page } = await open(() => okData(me()));
  await page.waitForFunction((v) => document.querySelector('#version').textContent.includes('Serveur v' + v), V);
  assert.match(await page.locator('#version').textContent(), new RegExp('Page v' + V.replace(/\./g, '\\.')));
  assert.equal(await page.locator('#banner').isVisible(), false);
  assert.equal(await page.locator('link[rel="apple-touch-icon"]').getAttribute('href'), 'icons/apple-touch-icon.png');
  await page.close();
});

test('member screen: admin invites with a role', async () => {
  const { page, calls } = await open((req) => {
    if (req.action === 'me') return okData(me({ pools: [{ id: 'p1', name: 'Seule', role: 'admin' }] }));
    if (req.action === 'listMembers') return okData([{ email: 'a@gmail.com', role: 'admin', status: 'active' }]);
    if (req.action === 'inviteMember') return { ok: false, error: { code: 'CONFLICT', message: 'Déjà membre de cette piscine' } };
    return okData({});
  });
  await page.getByRole('heading', { name: 'Seule' }).waitFor();
  await page.getByRole('button', { name: 'Membres' }).click();
  await page.getByLabel('Adresse Gmail').fill('b@gmail.com');
  await page.getByLabel('Rôle', { exact: true }).selectOption('reader');
  await page.getByRole('button', { name: 'Inviter' }).click();
  await page.getByText('Déjà membre de cette piscine').waitFor();
  assert.deepEqual(calls.find((c) => c.action === 'inviteMember').payload, { poolId: 'p1', email: 'b@gmail.com', role: 'reader' });
  await page.close();
});

test('a token expiring during an action returns to login, then reopens the pool', async () => {
  let expired = false;
  const { page } = await open((req) => {
    if (req.action === 'me') return okData(me({ pools: [{ id: 'p1', name: 'Un', role: 'admin' }, { id: 'p2', name: 'Deux', role: 'admin' }] }));
    if (req.action === 'inviteMember' && !expired) { expired = true; return { ok: false, error: { code: 'UNAUTHENTICATED', message: 'Connexion requise (jeton expiré)' } }; }
    return okData([]);
  });
  await page.getByText('Deux').click();
  await page.getByRole('button', { name: 'Membres' }).click();
  await page.getByLabel('Adresse Gmail').fill('b@gmail.com');
  await page.getByRole('button', { name: 'Inviter' }).click();
  await page.locator('#google-login').waitFor();
  assert.equal(await page.locator('#nav button').count(), 0);
  await page.locator('#google-login').click();
  await page.getByRole('heading', { name: 'Deux' }).waitFor();
  await page.close();
});
