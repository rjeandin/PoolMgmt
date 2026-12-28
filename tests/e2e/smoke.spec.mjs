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
async function open(api, { loggedIn = true, path = '' } = {}) {
  const context = await browser.newContext({ serviceWorkers: 'block' });
  const page = await context.newPage();
  page.on('close', () => context.close().catch(() => {}));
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
  await page.goto(base + path);
  return { page, calls };
}
const okData = (data) => ({ ok: true, data });
/** Ouvre une rubrique des paramètres. */
async function openSettings(page, section) {
  await viaMore(page, 'Paramètres');
  await page.getByRole('button', { name: section, exact: true }).click();
  await page.getByRole('heading', { name: section, exact: true, level: 1 }).waitFor();
}
/** Ouvre une destination : onglet Piscine (Paramètres, Membres) ou réglages de l'application (⚙). */
async function viaMore(page, name) {
  await page.waitForFunction(() => document.querySelector('#app')?.textContent.trim() && !document.querySelector('#app .skeleton'), null, { timeout: 4000 }).catch(() => {});
  const tabs = page.locator('#tabbar:not([hidden])');
  const inPool = await tabs.count();
  if (inPool && (name === 'Paramètres' || name === 'Membres')) {
    await tabs.getByRole('button', { name: 'Piscine' }).click();
    if (name === 'Paramètres') return page.locator('.list-menu').first().waitFor();
    return page.getByRole('button', { name: 'Membres', exact: true }).click();
  }
  if (inPool) {
    await page.getByRole('button', { name: "Réglages de l'application" }).click();
    if (name === 'Réglages et aide') name = 'Affichage, agenda et aide';
  }
  await page.getByRole('button', { name, exact: true }).first().click();
}
/** Ouvre « Ajouter » puis l'option voulue. */
async function add(page, name) {
  await page.locator('#tabbar').getByRole('button', { name: 'Ajouter' }).click();
  await page.getByRole('dialog').getByRole('button', { name: new RegExp(name) }).first().click();
}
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
  await viaMore(page, 'Admin');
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
    if (req.action === 'getPoolDetails') return okData(details('admin'));
    return okData({});
  });
  await page.getByRole('heading', { name: 'Seule' }).waitFor();
  await viaMore(page, 'Membres');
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
    if (req.action === 'getPoolDetails') return okData(details('admin', { id: 'p2', name: 'Deux' }));
    return okData([]);
  });
  await page.getByText('Deux').click();
  await viaMore(page, 'Membres');
  await page.getByLabel('Adresse Gmail').fill('b@gmail.com');
  await page.getByRole('button', { name: 'Inviter' }).click();
  await page.locator('#google-login').waitFor();
  assert.equal(await page.locator('#nav button').count(), 0);
  await page.locator('#google-login').click();
  await page.getByRole('heading', { name: 'Deux' }).waitFor();
  await page.close();
});

const ICON = fileURLToPath(new URL('../../web/icons/icon-192.png', import.meta.url));
function details(role, over = {}) {
  return {
    pool: { id: 'p1', name: 'Seule', volume_m3: 48, shape: '', dimensions: null, photo_id: '', ...over },
    role,
    equipment: { cover: null, shelter: null, robot: null, heat_pump: null, ph_regulation: null, treatment: null },
    products: [{ id: 'pr1', name: 'pH− liquide', category: 'ph_minus', form: 'liquid', brand: '' }],
  };
}
function settingsApi(role, extra = () => null) {
  return (req) => {
    const x = extra(req);
    if (x) return x;
    if (req.action === 'me') return okData(me({ pools: [{ id: 'p1', name: 'Seule', role }] }));
    if (req.action === 'getPoolDetails') return okData(details(role));
    if (req.action === 'uploadAttachment') return okData({ id: 'att1' });
    if (req.action === 'getAttachment') return okData({ mime: 'image/png', base64: 'iVBORw0KGgo=' });
    return okData({});
  };
}

test('(g) volume calculator: rectangle 10 × 5 × 1,5 = 75 m³ and saved', async () => {
  const { page, calls } = await open(settingsApi('admin'));
  await viaMore(page, 'Paramètres');
  await page.getByRole('button', { name: 'Volume' }).click();
  await page.getByLabel('Forme').selectOption('rect_flat');
  await page.getByLabel('Longueur (m)').fill('10');
  await page.getByLabel('Largeur (m)').fill('5');
  await page.getByLabel("Hauteur d'eau (m)").fill('1,5');
  await page.getByText('75 m³').waitFor();
  await page.getByRole('button', { name: 'Enregistrer le volume' }).click();
  await page.waitForFunction(() => true);
  await new Promise((r) => setTimeout(r, 200));
  const u = calls.find((c) => c.action === 'updatePool' && c.payload.shape);
  assert.deepEqual(u.payload, { poolId: 'p1', shape: 'rect_flat', dimensions: { length: 10, width: 5, depth: 1.5 }, volume_m3: 75 });
  await page.close();
});

test('(h) a reader sees settings without any save button', async () => {
  const { page } = await open(settingsApi('reader'));
  await viaMore(page, 'Paramètres');
  assert.equal(await page.getByRole('button', { name: 'Sonde iopool' }).count(), 0);
  assert.equal(await page.getByRole('button', { name: 'Données' }).count(), 0);
  for (const tab of ['Bassin', 'Volume', 'Équipements et traitement', 'Saison', 'Produits', 'Plages', 'Tâches']) {
    await page.getByRole('button', { name: tab, exact: true }).click();
    await page.getByRole('heading', { name: tab, exact: true, level: 1 }).waitFor();
    await page.waitForTimeout(100);
    assert.equal(await page.getByRole('button', { name: /Enregistrer/ }).count(), 0, tab);
    await page.locator('button.back').click();
  }
  await page.close();
});

test('(i) choosing an image uploads a JPEG and sets the pool photo', async () => {
  const { page, calls } = await open(settingsApi('admin'));
  await openSettings(page, 'Bassin');
  await page.getByLabel('Choisir une image').setInputFiles(ICON);
  await page.waitForFunction(() => true);
  for (let i = 0; i < 30 && !calls.some((c) => c.action === 'setPoolPhoto'); i++) await page.waitForTimeout(100);
  const up = calls.find((c) => c.action === 'uploadAttachment');
  assert.equal(up.payload.mime, 'image/jpeg');
  assert.equal(up.payload.kind, 'pool_photo');
  assert.deepEqual(calls.find((c) => c.action === 'setPoolPhoto').payload, { poolId: 'p1', id: 'att1' });
  await page.close();
});

test('(j) choosing an opaque bubble cover saves the equipment', async () => {
  const { page, calls } = await open(settingsApi('admin'));
  await viaMore(page, 'Paramètres');
  await page.getByRole('button', { name: 'Équipements' }).click();
  await page.getByLabel('Couverture', { exact: true }).selectOption('bubble_opaque');
  await page.getByRole('button', { name: 'Enregistrer Couverture' }).click();
  for (let i = 0; i < 30 && !calls.some((c) => c.action === 'setEquipment'); i++) await page.waitForTimeout(100);
  const s = calls.find((c) => c.action === 'setEquipment');
  assert.equal(s.payload.kind, 'cover');
  assert.equal(s.payload.subtype, 'bubble_opaque');
  await page.close();
});

test('(k) an admin deletes a pool after typing its name', async () => {
  let deleted = false;
  const { page, calls } = await open(settingsApi('admin', (req) => {
    if (req.action === 'me') return okData(me({ pools: deleted ? [] : [{ id: 'p1', name: 'Seule', role: 'admin' }] }));
    if (req.action === 'deletePool') { deleted = true; return okData(true); }
    return null;
  }));
  await openSettings(page, 'Données');
  await page.getByLabel(/Pour confirmer/).fill('Seule');
  await page.getByRole('button', { name: 'Supprimer définitivement' }).click();
  await page.getByRole('heading', { name: /piscines/i }).waitFor();
  assert.deepEqual(calls.find((c) => c.action === 'deletePool').payload, { poolId: 'p1', confirmName: 'Seule' });
  await page.close();
});

test('(l) a button shows busy and ignores a second click while the server works', async () => {
  let n = 0;
  const { page } = await open(settingsApi('admin', (req) => {
    if (req.action === 'updatePool') { n++; return new Promise((r) => setTimeout(() => r(okData({})), 600)); }
    return null;
  }));
  await openSettings(page, 'Bassin');
  const b = page.getByRole('button', { name: 'Enregistrer le nom' });
  await b.click();
  await page.locator('button.busy').waitFor();
  await b.click({ force: true }).catch(() => {});
  await page.waitForTimeout(900);
  assert.equal(n, 1);
  await page.close();
});

const DASH = {
  latest: { ph: { value: 7.9, taken_at: new Date(Date.now() - 2 * 3600000).toISOString(), source: 'manual', color: 'red' }, temp: { value: 26, taken_at: new Date().toISOString(), source: 'manual', color: null } },
  bands: { ph: { g: [7, 7.4], o: [6.8, 7.6] }, fc: { g: [1.5, 3], o: [1, 5] } },
  overrides: [], regime: '',
};
function dashApi(role, extra = () => null) {
  return settingsApi(role, (req) => extra(req) || (req.action === 'getPoolDetails' ? okData({ ...details(role), ...DASH }) : null));
}

test('(m) the dashboard shows the latest values with their colour', async () => {
  const { page } = await open(dashApi('reader'));
  const tile = page.locator('.tile', { hasText: 'pH' });
  await tile.waitFor();
  assert.match(await tile.textContent(), /7,9/);
  assert.ok(await tile.locator('.dot.red').count());
  assert.equal(await page.locator('#tabbar').getByRole('button', { name: 'Ajouter' }).count(), 0);
  await page.close();
});

test('(n) a measurement is coloured while typed and saved with its values', async () => {
  const { page, calls } = await open(dashApi('user', (req) => (req.action === 'addMeasurement' ? okData({ id: 'm1' }) : null)));
  await add(page, 'Mesure');
  await page.getByLabel('pH', { exact: true }).fill('7,9');
  await page.locator('#dot-ph.red').waitFor();
  await page.getByLabel('Chlore libre', { exact: true }).fill('2');
  await page.locator('#dot-fc.green').waitFor();
  await page.getByText('Plus de paramètres').click();
  await page.getByLabel('Stabilisant (CYA)').fill('20');
  await page.locator('#dot-fc.orange').waitFor();
  await page.getByRole('button', { name: 'Enregistrer la mesure' }).click();
  for (let i = 0; i < 30 && !calls.some((c) => c.action === 'addMeasurement'); i++) await page.waitForTimeout(100);
  const m = calls.find((c) => c.action === 'addMeasurement').payload.measurement;
  assert.equal(m.source, 'manual');
  assert.deepEqual(m.values, { ph: 7.9, fc: 2, cya: 20 });
  // Écran de résultat : état, conseils, puis le traitement à noter, pré-rempli.
  await page.getByRole('heading', { name: 'Mesure enregistrée' }).waitFor();
  assert.match(await page.locator('.hero').textContent(), /À corriger/);
  assert.match(await page.locator('ul.advice').textContent(), /pH trop haut/);
  await page.getByRole('button', { name: 'Noter un traitement' }).click();
  await page.getByRole('heading', { name: /Nouveau traitement/ }).waitFor();
  assert.equal(await page.locator('#t-unit').inputValue(), 'L');
  await page.close();
});

test('(o) history lists measurements, draws the pH curve and exports CSV', async () => {
  const rows = [
    { id: 'a', taken_at: '2026-12-10T10:00:00.000Z', source: 'manual', values: { ph: 7.2, fc: 1.5 }, note: '', created_by: 'x' },
    { id: 'b', taken_at: '2026-12-01T10:00:00.000Z', source: 'spintouch', values: { ph: 7.8, cya: 30, aspect: '=HYPERLINK(1)' }, note: 'a;b', created_by: 'x' },
  ];
  const { page } = await open(dashApi('reader', (req) => (req.action === 'listMeasurements' ? okData(rows) : null)));
  await page.getByRole('button', { name: 'Historique' }).click();
  await page.locator('table.history tbody tr').nth(1).waitFor();
  assert.ok(await page.locator('svg.chart polyline').count());
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Exporter (CSV)' }).click()]);
  const fs = await import('node:fs');
  const csv = fs.readFileSync(await dl.path(), 'utf8');
  assert.match(csv, /^﻿?date;source;/);
  assert.match(csv, /7,8/);
  assert.match(csv, /"a;b"/);
  assert.ok(csv.includes(";'=HYPERLINK(1);"), csv);
  await page.close();
});

test('(p) an admin changes the pH band', async () => {
  const { page, calls } = await open(dashApi('admin'));
  await viaMore(page, 'Paramètres');
  await page.getByRole('button', { name: 'Plages' }).click();
  await page.getByLabel('pH vert minimum').fill('7,2');
  await page.getByRole('button', { name: 'Enregistrer pH', exact: true }).click();
  for (let i = 0; i < 30 && !calls.some((c) => c.action === 'setTarget'); i++) await page.waitForTimeout(100);
  const s = calls.find((c) => c.action === 'setTarget').payload;
  assert.deepEqual(s, { poolId: 'p1', param: 'ph', band: { g: [7.2, 7.4], o: [6.8, 7.6] } });
  await page.close();
});

const waitCall = async (page, calls, action) => {
  for (let i = 0; i < 40 && !calls.some((c) => c.action === action); i++) await page.waitForTimeout(100);
  return calls.filter((c) => c.action === action);
};

test('(q) a treatment with a warning is only saved after confirmation', async () => {
  const { page, calls } = await open(dashApi('user', (req) => {
    if (req.action !== 'addTreatment') return null;
    return okData(req.payload.treatment.confirm ? { saved: true, warnings: [] } : { saved: false, warnings: ['Chlore et oxygène actif ne se mélangent pas'] });
  }));
  await add(page, 'Traitement');
  await page.getByLabel('Produit').selectOption({ label: 'pH− liquide' });
  await page.getByLabel('Quantité').fill('0,5');
  await page.getByRole('button', { name: 'Enregistrer le traitement' }).click();
  await page.getByRole('alert').getByText(/oxygène actif/).waitFor();
  await page.getByRole('button', { name: 'Enregistrer quand même' }).click();
  const sent = await waitCall(page, calls, 'addTreatment');
  for (let i = 0; i < 20 && sent.length < 2; i++) { await page.waitForTimeout(100); sent.splice(0, sent.length, ...calls.filter((c) => c.action === 'addTreatment')); }
  assert.equal(sent.length, 2);
  assert.equal(sent[0].payload.treatment.quantity, 0.5);
  assert.equal(sent[1].payload.treatment.confirm, true);
  await page.close();
});

test('(r) « Hier » sends yesterday as the date of a maintenance entry', async () => {
  const { page, calls } = await open(dashApi('user'));
  await add(page, 'Entretien');
  await page.getByLabel('Opération').selectOption('filter_wash');
  await page.getByRole('button', { name: 'Hier', exact: true }).click();
  await page.getByRole('button', { name: "Enregistrer l'entretien" }).click();
  const [c] = await waitCall(page, calls, 'addMaintenance');
  const at = new Date(c.payload.maintenance.taken_at).getTime();
  assert.ok(Math.abs(Date.now() - 86400000 - at) < 120000);
  assert.equal(c.payload.maintenance.type, 'filter_wash');
  await page.close();
});

test('(s) an overdue task is shown and can be marked done', async () => {
  const tasks = [{ id: 't1', title: 'Lavage du filtre', type: 'filter_wash', status: 'overdue', next_due: '2026-12-01', weekdays: [], every_days: 7, season: 'in_service', email: false, enabled: true }];
  const { page, calls } = await open(dashApi('user', (req) => (req.action === 'getPoolDetails' ? okData({ ...details('user'), ...DASH, tasks }) : null)));
  await page.locator('ul.tasks li.st-overdue').waitFor();
  await page.getByRole('button', { name: 'Fait : Lavage du filtre' }).click();
  const [c] = await waitCall(page, calls, 'completeTask');
  assert.equal(c.payload.poolId, 'p1');
  assert.equal(c.payload.id, 't1');
  assert.ok(c.payload.request_id);
  await page.close();
});

test('(t) text size and calendar link in settings', async () => {
  const { page } = await open(dashApi('user', (req) => (req.action === 'getCalendarLink' ? okData({ token: 'a'.repeat(32) }) : null)));
  await viaMore(page, 'Réglages et aide');
  await page.getByRole('button', { name: 'A+', exact: true }).click();
  assert.equal(await page.evaluate(() => document.documentElement.style.fontSize), '115%');
  assert.equal(await page.evaluate(() => localStorage.getItem('pm.fontScale')), '115');
  await page.getByRole('button', { name: "Obtenir mon lien d'agenda" }).click();
  const v = await page.getByLabel(/Lien d'abonnement/).inputValue();
  assert.match(v, /\?cal=a{32}$/);
  await page.close();
});

const FORECAST = {
  current: { temperature_2m: 25, weather_code: 0 },
  daily: { time: ['2026-07-01', '2026-07-02', '2026-07-03', '2026-07-04'], weather_code: [0, 95, 2, 3], temperature_2m_max: [31, 29, 27, 25],
    temperature_2m_min: [18, 17, 16, 15], precipitation_sum: [0, 25, 0, 0], precipitation_probability_max: [0, 5, 90, 10], uv_index_max: [8, 7, 4, 5], wind_speed_10m_max: [10, 12, 30, 9] },
};

test('(u) home: weather, pH advice with dose, filtration in off-peak hours; « Noter ce traitement » pre-fills', async () => {
  const { page, calls } = await open(dashApi('user', (req) => (req.action === 'getPoolDetails'
    ? okData({ ...details('user', { latitude: 45.748, longitude: 4.847, address: 'Lyon, France', offpeak: [{ from: '22:30', to: '06:30' }], filtration_min_hours: 2, season_state: 'in_service' }), ...DASH })
    : null)));
  let wx = 0;
  await page.route('https://api.open-meteo.com/**', (r) => { wx++; r.fulfill({ contentType: 'application/json', body: JSON.stringify(FORECAST) }); });
  await page.reload();
  await page.locator('.wx-day').first().waitFor();
  assert.equal(await page.locator('.wx-day').count(), 4);
  const ph = page.locator('ul.advice li', { hasText: 'pH trop haut' });
  await ph.waitFor();
  assert.ok(await ph.evaluate((n) => n.classList.contains('adv-red')));
  // 100 mL × 4,8 × 4 = 1,9 L
  assert.match(await ph.textContent(), /1,9 L/);
  assert.ok(await page.locator('ul.advice li', { hasText: 'Orage' }).count());
  // 26/2 = 13 + chaleur 31 °C (+2) + orage demain (+2) → 17 h
  const card = page.locator('section.card', { has: page.getByRole('heading', { name: 'Filtration', exact: true }) });
  assert.match(await card.textContent(), /17 h par jour/);
  assert.equal(await card.locator('.ftl .run').count(), 3); // 10:30–19:30, puis 22:30–minuit et minuit–06:30
  assert.equal(await card.locator('.ftl .cheap').count(), 2);
  // Accueil : bandeau d'état et « À faire maintenant » avec la dose.
  assert.match(await page.locator('.hero').textContent(), /À corriger/);
  const now = page.locator('section.now');
  assert.match(await now.textContent(), /pH trop haut[\s\S]*1,9 L/);
  assert.ok(await now.getByRole('button', { name: "J'ai fait ce traitement" }).count());
  assert.match(await card.textContent(), /22:30 – 06:30/);
  await card.getByLabel("Baignade intense aujourd'hui").check();
  await page.waitForFunction(() => /19 h par jour/.test(document.body.textContent));
  await ph.getByRole('button', { name: 'Noter ce traitement' }).click();
  await page.getByRole('heading', { name: /Nouveau traitement/ }).waitFor();
  assert.equal(await page.locator('#t-product').inputValue(), 'pr1');
  assert.equal(await page.locator('#t-qty').inputValue(), '1,9');
  assert.equal(await page.locator('#t-unit').inputValue(), 'L');
  assert.equal(await page.locator('#t-reason').inputValue(), 'catch_up');
  assert.ok(wx >= 1);
  assert.ok(calls.length);
  await page.close();
});

test('(v) settings: find the commune, then save off-peak hours', async () => {
  const { page, calls } = await open(settingsApi('admin'));
  await page.route('https://geocoding-api.open-meteo.com/**', (r) => r.fulfill({ contentType: 'application/json',
    body: JSON.stringify({ results: [{ name: 'Lyon', postcodes: ['69001'], admin1: 'Auvergne-Rhône-Alpes', country: 'France', latitude: 45.748457, longitude: 4.84671 }] }) }));
  await openSettings(page, 'Bassin');
  await page.getByLabel('Commune').fill('Lyon');
  await page.getByRole('button', { name: 'Rechercher', exact: true }).click();
  await page.getByRole('button', { name: /Lyon, 69001/ }).click();
  for (let i = 0; i < 30 && !calls.some((c) => c.action === 'updatePool' && c.payload.location); i++) await page.waitForTimeout(100);
  assert.deepEqual(calls.find((c) => c.action === 'updatePool' && c.payload.location).payload.location,
    { address: 'Lyon, 69001, Auvergne-Rhône-Alpes, France', latitude: 45.7485, longitude: 4.8467 });
  await page.waitForFunction(() => !document.querySelector('#loc-res li'));
  await page.getByLabel('Heures creuses 1 : de').fill('22:30');
  await page.locator('#op-to-0').fill('06:30');
  await page.getByLabel('Durée minimale de filtration (heures par jour)').fill('3');
  await page.getByRole('button', { name: 'Enregistrer la filtration' }).click();
  for (let i = 0; i < 30 && !calls.some((c) => c.action === 'updatePool' && c.payload.offpeak); i++) await page.waitForTimeout(100);
  const u = calls.find((c) => c.action === 'updatePool' && c.payload.offpeak).payload;
  assert.deepEqual([u.offpeak, u.filtration_min_hours], [[{ from: '22:30', to: '06:30' }], 3]);
  await page.close();
});

test('(w) admin: AI settings are saved, the key is sent but never shown', async () => {
  const settings = { provider: 'gemini', gemini_model: 'gemini-flash-latest', claude_model: 'claude-opus-5-5', cap_pool: 20, cap_user: 10, cap_total: 50, cap_eur: 0.5,
    price_gemini_in: 0, price_gemini_out: 0, price_gemini_search: 0, price_claude_in: 3.7, price_claude_out: 18.5, price_claude_search: 0.0093,
    has_gemini_key: false, has_claude_key: false, prompt_version: '1.0.0' };
  const { page, calls } = await open((req) => {
    if (req.action === 'me') return okData(me({ isOwner: true, pools: [] }));
    if (req.action === 'getAiSettings') return okData(settings);
    if (req.action === 'aiUsage') return okData({ today: { day: '2026-12-14', calls: 3, eur: 0.04 }, month: [{ day: '2026-12-14', calls: 3, eur: 0.04, errors: 1 }] });
    if (req.action === 'saveAiSettings') return okData({ ...settings, has_gemini_key: true });
    if (req.action === 'aiTest') return okData({ ok: true, reply: 'OK', provider: 'gemini', model: 'gemini-flash-latest', tokens_in: 10, tokens_out: 1 });
    return okData([]);
  });
  await viaMore(page, 'Admin');
  await page.getByRole('button', { name: 'IA', exact: true }).click();
  await page.getByText('3 appel(s)').waitFor();
  await page.getByLabel('Clé Gemini').fill('AIza-secret-123456');
  await page.getByLabel('Appels par piscine').fill('5');
  await page.getByRole('button', { name: 'Enregistrer les réglages IA' }).click();
  const [c] = await waitCall(page, calls, 'saveAiSettings');
  assert.equal(c.payload.gemini_key, 'AIza-secret-123456');
  assert.equal(c.payload.cap_pool, 5);
  assert.equal(c.payload.claude_key, undefined);
  await page.getByRole('button', { name: 'Tester' }).click();
  await page.getByText(/répond « OK »/).waitFor();
  await page.close();
});

test('(x) measure: the AI reads the photo and pre-fills highlighted values, nothing saved', async () => {
  const { page, calls } = await open(dashApi('user', (req) => {
    if (req.action === 'getPoolDetails') return okData({ ...details('user'), ...DASH, ai_enabled: true });
    if (req.action === 'aiReadImage') return okData({ values: { ph: 7.9, phos: 3705 }, source: 'spintouch', taken_at: null, unreadable: ['Cuivre'], note: '' });
    return null;
  }));
  await add(page, 'Mesure');
  await page.locator('input[type=file]').first().setInputFiles(ICON);
  await page.getByRole('button', { name: /Lire les valeurs de la photo/ }).click();
  await page.getByText(/2 valeur\(s\) lue\(s\)/).waitFor();
  assert.equal(await page.getByLabel('pH', { exact: true }).inputValue(), '7,9');
  assert.equal(await page.getByLabel('Phosphates').inputValue(), '3705');
  assert.ok(await page.locator('#m-ph.ai-filled').count());
  assert.equal(await page.locator('#m-source').inputValue(), 'spintouch');
  assert.match(await page.locator('#ai').textContent(), /Illisible : Cuivre/);
  assert.ok(!calls.some((c) => c.action === 'addMeasurement'));
  await page.close();
});

test('(y) home: deep analysis shows the AI answer escaped, with titles', async () => {
  const { page, calls } = await open(dashApi('user', (req) => {
    if (req.action === 'getPoolDetails') return okData({ ...details('user'), ...DASH, ai_enabled: true });
    if (req.action === 'aiExpert') return okData({ text: 'Diagnostic\n- pH trop haut <img src=x onerror=alert(1)>\nDésaccord : test', provider: 'gemini', model: 'm' });
    return null;
  }));
  await page.getByRole('button', { name: /Analyse approfondie/ }).click();
  await page.getByRole('heading', { name: 'Diagnostic' }).waitFor();
  assert.equal(await page.locator('.expert img').count(), 0);
  assert.match(await page.locator('.expert').textContent(), /<img src=x/);
  assert.ok(await page.locator('.expert .warnbox').count());
  const [c] = await waitCall(page, calls, 'aiExpert');
  assert.ok(c.payload.advice.some((t) => /pH trop haut/.test(t)));
  await page.close();
});

test('(z) products: AI lookup pre-fills the form and lists http sources only', async () => {
  const { page, calls } = await open(settingsApi('admin', (req) => {
    if (req.action === 'getPoolDetails') return okData({ ...details('admin'), ai_enabled: true });
    if (req.action === 'aiLookup') return okData({ fields: { name: 'Chlorilong Summer', brand: 'Bayrol', category: 'chlorine_slow', form: 'tablet', active_ingredient: 'Trichlore', concentration: '90 %', ref_dose: '1 galet / 25 m³', notes: '' },
      found: true, sources: [{ url: 'https://www.bayrol.fr/x', title: 'Bayrol' }, { url: 'javascript:alert(1)', title: 'piège' }] });
    return null;
  }));
  await viaMore(page, 'Paramètres');
  await page.getByRole('button', { name: 'Produits' }).click();
  await page.getByLabel('Nom commercial ou référence').fill('Bayrol Chlorilong Summer');
  await page.getByRole('button', { name: /Chercher/ }).click();
  await page.getByRole('link', { name: 'Bayrol' }).waitFor();
  assert.equal(await page.getByRole('link', { name: 'piège' }).count(), 0);
  assert.equal(await page.locator('#p-cat').inputValue(), 'chlorine_slow');
  assert.equal(await page.locator('#p-brand').inputValue(), 'Bayrol');
  assert.ok(!calls.some((c) => c.action === 'saveProduct'));
  await page.getByRole('button', { name: 'Enregistrer le produit' }).click();
  const [s] = await waitCall(page, calls, 'saveProduct');
  assert.equal(s.payload.product.name, 'Chlorilong Summer');
  await page.close();
});

const RESTART = { status: 'estimated', threshold: 12, season_state: 'winter', date: '2027-03-18', early: '2027-03-10', late: '2027-03-29', plus_minus: 10,
  readings: [{ day: '2026-12-01', value: 10.2 }, { day: '2026-12-10', value: 8.8 }], last: { day: '2026-12-10', value: 8.8 },
  curve: [{ day: '2026-12-11', value: 8.7 }, { day: '2027-03-18', value: 12.1 }], config: { shelter: 'high', cover: 'bubble_opaque', depth: 1.3 },
  model: { calibrated: false, rmse: null, n: 1 }, normals: 'archive' };

test('(aa) winter home: restart card with date, range and curve; iopool line', async () => {
  const { page, calls } = await open(dashApi('user', (req) => {
    if (req.action === 'getPoolDetails') return okData({ ...details('user', { season_state: 'winter', restart_alert_days: 14, restart_threshold: 12 }), ...DASH,
      iopool: { has_key: true, linked: true, title: 'Piscine <b>', last_at: '2026-10-01T08:00:00Z', mode: 'WINTER', status: 'ok', stale: false } });
    if (req.action === 'restartEstimate') return okData(RESTART);
    if (req.action === 'iopoolSync') return okData({ imported: false });
    return null;
  }));
  const card = page.locator('section.card', { has: page.getByRole('heading', { name: 'Remise en service' }) });
  await card.locator('.restart-date').waitFor();
  assert.match(await card.textContent(), /18 mars/);
  assert.match(await card.textContent(), /± 10 jours/);
  assert.match(await card.textContent(), /abri haut, bâche à bulles opaque/);
  assert.equal(await card.locator('svg polyline.proj').count(), 1);
  assert.match(await card.textContent(), /14 jours avant/);
  assert.ok(await page.getByText('Hivernage passif').count());
  // iopool : titre échappé, sonde en hivernage, import à la demande
  assert.match(await page.locator('.iopool').textContent(), /Piscine <b>.*sonde en hivernage/s);
  await page.getByRole('button', { name: 'Importer maintenant' }).click();
  await waitCall(page, calls, 'iopoolSync');
  await page.getByText('Pas de nouvelle mesure iopool.').waitFor();
  // Une seule estimation par visite (cache de session)
  await page.reload();
  await card.locator('.restart-date').waitFor();
  assert.equal(calls.filter((c) => c.action === 'restartEstimate').length, 1);
  await page.close();
});

test('(ab) settings: season change with checklist, restart settings, iopool key and pool choice', async () => {
  let linked = false, hasKey = false;
  const { page, calls } = await open(settingsApi('admin', (req) => {
    if (req.action === 'getPoolDetails') return okData({ ...details('admin', { season_state: 'in_service', restart_threshold: 12, restart_alert_days: 14 }),
      iopool: { has_key: hasKey, linked, title: linked ? 'Piscine' : '', last_at: '', mode: '', status: '', stale: false } });
    if (req.action === 'setIopoolKey') { hasKey = true; linked = false; return okData({ pools: [{ id: 'io-1', title: 'Piscine', mode: 'STANDARD', latest: { temp: 24.3 } }, { id: 'io-2', title: 'Spa', mode: 'STANDARD', latest: { temp: 30 } }] }); }
    if (req.action === 'linkIopool') { linked = true; return okData({ linked: true }); }
    return null;
  }));
  await openSettings(page, 'Saison');
  await page.getByLabel('Nouvel état').selectOption('winter');
  await page.getByLabel(/Purge du bloc de filtration/).check();
  await page.getByLabel(/Pose de la bâche/).check();
  await page.getByLabel('Remarque (facultatif)').fill('Bâche GeoBubble');
  const before = calls.filter((c) => c.action === 'getPoolDetails').length;
  await page.getByRole('button', { name: "Changer l'état" }).click();
  const [u] = await waitCall(page, calls, 'updatePool');
  for (let i = 0; i < 40 && calls.filter((c) => c.action === 'getPoolDetails').length <= before; i++) await page.waitForTimeout(100);
  await page.waitForTimeout(300);
  assert.equal(u.payload.season_state, 'winter');
  assert.equal(u.payload.season_note, 'Fait : Purge du bloc de filtration et des canalisations, Pose de la bâche (bulles côté eau). Bâche GeoBubble');
  assert.equal(u.payload.season_date, undefined);
  await page.getByLabel('Seuil de température (°C)').fill('13,5');
  await page.getByLabel(/Alerte par e-mail/).fill('21');
  await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  await page.waitForFunction(() => true);
  for (let i = 0; i < 40 && !calls.some((c) => c.action === 'updatePool' && c.payload.restart_threshold); i++) await page.waitForTimeout(100);
  const r = calls.find((c) => c.action === 'updatePool' && c.payload.restart_threshold);
  assert.deepEqual([r.payload.restart_threshold, r.payload.restart_alert_days], [13.5, 21]);
  // iopool : la clé part au serveur, le champ est vidé, on choisit le bassin
  await page.locator('button.back').click();
  await page.getByRole('button', { name: 'Sonde iopool', exact: true }).click();
  await page.getByLabel('Clé API iopool').fill('io-secret-key-123');
  await page.getByRole('button', { name: 'Enregistrer la clé' }).click();
  const [k] = await waitCall(page, calls, 'setIopoolKey');
  assert.equal(k.payload.key, 'io-secret-key-123');
  await page.getByText('Clé enregistrée. Touchez votre bassin').waitFor();
  await page.getByRole('button', { name: /Piscine · 24,3 °C/ }).click();
  const [l] = await waitCall(page, calls, 'linkIopool');
  assert.equal(l.payload.id, 'io-1');
  await page.getByText('Bassin associé').waitFor();
  assert.ok(!(await page.content()).includes('io-secret-key-123'));
  await page.close();
});

test('(ac) pool list: overview with worst colour, key values, overdue tasks and season', async () => {
  const pools = [{ id: 'p1', name: 'Maison', role: 'admin' }, { id: 'p2', name: 'Gîte', role: 'user' }];
  const { page } = await open((req) => {
    if (req.action === 'me') return okData(me({ pools }));
    if (req.action === 'poolsOverview') return okData([
      { id: 'p1', name: 'Maison', role: 'admin', season_state: 'winter', worst: 'red', reds: 1, oranges: 0, last_at: new Date().toISOString(),
        values: { ph: { value: 7.9, color: 'red' }, temp: { value: 9.5, color: null } }, overdue: 2, due: 0, iopool_problem: true },
      { id: 'p2', name: 'Gîte', role: 'user', season_state: 'in_service', worst: 'green', reds: 0, oranges: 0, last_at: '', values: {}, overdue: 0, due: 1, iopool_problem: false }]);
    return okData({});
  });
  const card = page.locator('.pool-card', { hasText: 'Maison' });
  await card.getByText('À corriger').waitFor();
  assert.match(await card.textContent(), /pH 7,9/);
  assert.match(await card.textContent(), /Eau 9,5 °C/);
  assert.match(await card.textContent(), /2 tâche\(s\) en retard/);
  assert.match(await card.textContent(), /Hivernage passif/);
  assert.match(await card.textContent(), /Sonde iopool à vérifier/);
  assert.ok(await card.locator('.dot.red').count());
  assert.match(await page.locator('#ov-sum').textContent(), /2 piscines · 1 à corriger · 2 tâche\(s\) en retard/);
  await card.click();
  await page.getByRole('heading', { name: 'Maison' }).waitFor();
  await page.close();
});

test('(ad) settings: export a year as three CSV files, formulas neutralised', async () => {
  const { page } = await open(settingsApi('admin', (req) => {
    if (req.action === 'poolYears') return okData([2025, 2026]);
    if (req.action === 'exportPoolYear') return okData({ year: req.payload.year,
      measurements: [{ taken_at: '2026-01-02T10:00:00Z', source: 'manual', values: { ph: 7.1 }, note: '=HYPERLINK("x")' }],
      treatments: [{ done_at: '2026-01-03T10:00:00Z', product_name: 'pH−', quantity: 1.5, unit: 'L', reason: 'catch_up', note: '', obs_d1: '', obs_d2: '' }],
      maintenance: [{ done_at: '2026-02-01T10:00:00Z', type: 'filter_wash', note: '' }] });
    return null;
  }));
  await openSettings(page, 'Données');
  await page.locator('#exp-year option[value="2026"]').waitFor({ state: 'attached' });
  assert.equal(await page.locator('#exp-year').inputValue(), '2026');
  const files = [];
  page.on('download', (d) => files.push(d));
  await page.getByRole('button', { name: 'Exporter', exact: true }).click();
  for (let i = 0; i < 40 && files.length < 3; i++) await page.waitForTimeout(100);
  assert.deepEqual(files.map((f) => f.suggestedFilename()).sort(), ['entretien-Seule-2026.csv', 'mesures-Seule-2026.csv', 'traitements-Seule-2026.csv']);
  const text = readFileSync(await files.find((f) => f.suggestedFilename().startsWith('mesures')).path(), 'utf8');
  assert.match(text, /'=HYPERLINK\(""x""\)/);
  const t = readFileSync(await files.find((f) => f.suggestedFilename().startsWith('traitements')).path(), 'utf8');
  assert.match(t, /1,5;L;Rattrapage/);
  await page.close();
});

test('(ae) admin: backup now', async () => {
  const { page, calls } = await open((req) => {
    if (req.action === 'me') return okData(me({ isOwner: true, pools: [{ id: 'p1', name: 'P', role: 'admin' }] }));
    if (req.action === 'listAccounts') return okData([]);
    if (req.action === 'backupNow') return okData({ folder: 'Hebdo 2026-12-14', files: 3, removed: 1 });
    return okData({});
  });
  await viaMore(page, 'Admin');
  await page.getByRole('button', { name: 'Sauvegardes' }).click();
  await page.getByRole('button', { name: 'Sauvegarder maintenant' }).click();
  await page.getByText(/Hebdo 2026-12-14.*3 classeur/).waitFor();
  assert.equal(calls.filter((c) => c.action === 'backupNow').length, 1);
  await page.close();
});

test('(af) measure: a pasted screenshot (Ctrl+V or « Coller une image ») is attached', async () => {
  const api = dashApi('user', (req) => (req.action === 'getPoolDetails' ? okData({ ...details('user'), ...DASH, ai_enabled: true }) : null));
  const { page, calls } = await open(api);
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: base.slice(0, -1) });
  await add(page, 'Mesure');
  await page.getByRole('heading', { name: 'Nouvelle mesure' }).waitFor();
  const png = readFileSync(ICON).toString('base64');
  // 1. Ctrl+V / Cmd+V : événement de collage avec un fichier image.
  await page.evaluate(async (b64) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const dt = new DataTransfer();
    dt.items.add(new File([bytes], 'capture.png', { type: 'image/png' }));
    document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  }, png);
  for (let i = 0; i < 30 && !calls.some((c) => c.action === 'uploadAttachment'); i++) await page.waitForTimeout(100);
  const up = calls.filter((c) => c.action === 'uploadAttachment');
  assert.equal(up.length, 1);
  assert.equal(up[0].payload.mime, 'image/jpeg');
  // 2. Bouton « Coller une image » (iPhone : pas de Ctrl+V) : lecture du presse-papiers.
  await page.evaluate(async (b64) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': new Blob([bytes], { type: 'image/png' }) })]);
  }, png);
  await page.getByRole('button', { name: 'Coller une image' }).click();
  for (let i = 0; i < 30 && calls.filter((c) => c.action === 'uploadAttachment').length < 2; i++) await page.waitForTimeout(100);
  assert.equal(calls.filter((c) => c.action === 'uploadAttachment').length, 2);
  // 3. Presse-papiers sans image : message clair, rien d'envoyé.
  await page.evaluate(() => navigator.clipboard.writeText('pH 7,3'));
  await page.getByRole('button', { name: 'Coller une image' }).click();
  await page.getByText(/ne contient pas d'image/).waitFor();
  assert.equal(calls.filter((c) => c.action === 'uploadAttachment').length, 2);
  await page.close();
});

test('(ag) a measurement with only a photo and a date is saved; history shows the photo', async () => {
  const rows = [{ id: 'a', taken_at: '2026-12-12T09:00:00.000Z', source: 'spintouch', values: {}, note: '', attachment_id: 'att1', created_by: 'x' }];
  const png = readFileSync(ICON).toString('base64');
  const { page, calls } = await open(dashApi('user', (req) => {
    if (req.action === 'addMeasurement') return okData({ id: 'm1' });
    if (req.action === 'listMeasurements') return okData(rows);
    if (req.action === 'getAttachment') return okData({ mime: 'image/png', base64: png });
    return null;
  }));
  await add(page, 'Mesure');
  await page.getByRole('button', { name: 'Enregistrer la mesure' }).click();
  await page.getByText(/au moins une valeur ou joignez une photo/).waitFor();
  await page.getByLabel('Choisir une image').setInputFiles(ICON);
  for (let i = 0; i < 30 && !calls.some((c) => c.action === 'uploadAttachment'); i++) await page.waitForTimeout(100);
  await page.getByRole('button', { name: 'Hier', exact: true }).click();
  await page.getByRole('button', { name: 'Enregistrer la mesure' }).click();
  for (let i = 0; i < 30 && !calls.some((c) => c.action === 'addMeasurement'); i++) await page.waitForTimeout(100);
  const m = calls.find((c) => c.action === 'addMeasurement').payload.measurement;
  assert.deepEqual(m.values, {});
  assert.equal(m.attachment_id, 'att1');
  assert.ok(Math.abs(new Date(m.taken_at) - (Date.now() - 86400000)) < 5 * 60000);
  await page.getByRole('button', { name: 'Historique' }).click();
  await page.getByRole('button', { name: '📷 Photo' }).click();
  await page.locator('img.history-photo[src^="data:image/png"]').waitFor();
  await page.close();
});

test('(sh) navigation: tab bar only inside a pool; switcher and « Toutes les piscines » only with several pools; reader cannot measure', async () => {
  // Une seule piscine, lecture seule, pas propriétaire.
  let r = await open(settingsApi('reader'));
  let page = r.page;
  await page.locator('#tabbar:not([hidden])').waitFor();
  const tabs = page.locator('#tabbar');
  assert.equal(await tabs.getByRole('button', { name: 'Mesurer' }).count(), 0);
  assert.equal(await page.locator('.pool-switch').count(), 0);
  assert.ok(await tabs.getByRole('button', { name: 'Stock' }).count());
  await page.getByRole('button', { name: "Réglages de l'application" }).click();
  await page.getByRole('heading', { name: 'Réglages', level: 1 }).waitFor();
  assert.equal(await page.getByRole('button', { name: 'Admin' }).count(), 0);
  // Les réglages de la piscine sont dans l'onglet Piscine.
  await tabs.getByRole('button', { name: 'Piscine' }).click();
  await page.getByRole('heading', { name: 'Seule', level: 1 }).waitFor();
  assert.ok(await tabs.locator('button[aria-current="page"]', { hasText: 'Piscine' }).count());
  await page.close();
  // Propriétaire avec deux piscines : sélecteur dans l'en-tête, liste sans barre d'onglets.
  r = await open((req) => {
    if (req.action === 'me') return okData(me({ isOwner: true, pools: [{ id: 'p1', name: 'Un', role: 'admin' }, { id: 'p2', name: 'Deux', role: 'admin' }] }));
    if (req.action === 'getPoolDetails') return okData(details('admin'));
    return okData([]);
  });
  page = r.page;
  await page.evaluate(() => localStorage.setItem('pm.lastPool', 'p2'));
  await page.reload();
  await page.locator('.pool-switch').waitFor();
  assert.match(await page.locator('.pool-switch').textContent(), /Deux/);
  await page.getByRole('button', { name: "Réglages de l'application" }).click();
  assert.ok(await page.getByRole('button', { name: 'Admin' }).count());
  await page.getByRole('button', { name: 'Mes piscines' }).click();
  await page.getByRole('heading', { name: 'Mes piscines' }).waitFor();
  assert.ok(await page.locator('#tabbar').isHidden());
  await page.close();
});

test('(ah) v1.1: health cards, cover toggle, stock restock, test strip, history calendar', async () => {
  const now = new Date().toISOString();
  const health = {
    ...DASH,
    latest: { ph: { value: 7.9, taken_at: now, color: 'red' }, ta: { value: 120, taken_at: now }, th: { value: 450, taken_at: now }, temp: { value: 26, taken_at: now }, fc: { value: 0.5, taken_at: now }, cya: { value: 40, taken_at: now } },
    regime: 'chlorine_liquid',
    equipment: { cover: { subtype: 'bubble_opaque', details: {} }, shelter: { subtype: 'high', details: {} }, robot: null, heat_pump: null, ph_regulation: null, treatment: { subtype: 'chlorine_liquid', details: {} } },
    cover_state: null, shelter_state: { open: false, since: now },
    products: [{ id: 'pr1', name: 'pH− liquide', category: 'ph_minus', form: 'liquid', brand: '', stock_qty: 2, stock_unit: 'L', stock_alert: 5 }],
  };
  const api = dashApi('admin', (req) => {
    if (req.action === 'getPoolDetails') return okData({ ...details('admin'), ...health });
    if (req.action === 'addMaintenance' || req.action === 'addMeasurement') return okData({ id: 'x', warnings: [] });
    if (req.action === 'restockProduct') return okData({ stock_qty: 7 });
    if (req.action === 'listMeasurements') return okData([{ id: 'a', taken_at: '2026-12-10T10:00:00.000Z', source: 'strip', values: { ph: 7.9 }, created_by: 'x' }]);
    return null;
  });
  const { page, calls } = await open(api);
  // Accueil : balance de Taylor, efficacité du chlore (non stabilisé, CYA trop haut), risque d'algues — repliés sous « Plus d'informations ».
  await page.locator('details.fold > summary').click();
  const eq = page.locator('#equilibre');
  await eq.locator('.verdict').waitFor();
  assert.ok(await eq.locator('svg').count());
  assert.match(await eq.textContent(), /entartrante/);
  assert.match(await page.locator('#algues').textContent(), /0,5 < 1,5 mg\/L/);
  assert.match(await page.locator('#chlore').textContent(), /non stabilisé/);
  assert.match(await page.locator('#chlore').textContent(), /Cible 0 à 20 ppm/);
  await page.locator('#algues').waitFor();
  // Et si : baisser le pH change le verdict sans enregistrer.
  await eq.getByText('Et si').click();
  await eq.locator('input[data-k="ph"]').fill('7.2');
  await eq.getByText('Simulation').waitFor();
  // Bâche : « Poser » note une ligne d'entretien.
  await page.locator('#couverture').getByRole('button', { name: 'Poser' }).click();
  const [m] = await waitCall(page, calls, 'addMaintenance');
  assert.equal(m.payload.maintenance.type, 'cover_on');
  // Stock : produit sous le seuil, réapprovisionnement.
  await page.locator('#tabbar').getByRole('button', { name: 'Stock' }).click();
  await page.getByRole('heading', { name: 'Stock de produits' }).waitFor();
  await page.locator('#app').getByText(/Stock bas/).first().waitFor();
  await page.getByLabel('Quantité ajoutée pour pH− liquide').fill('5');
  await page.getByRole('button', { name: '+ Réapprovisionner' }).click();
  const [r] = await waitCall(page, calls, 'restockProduct');
  assert.deepEqual(r.payload.product, { id: 'pr1', quantity: 5, unit: 'L' });
  // Bandelette : une couleur choisie remplit la valeur, source « strip ».
  await add(page, 'Bandelettes');
  await page.getByRole('heading', { name: 'Mesure par bandelette' }).waitFor();
  await page.getByRole('button', { name: 'pH : 7,8' }).click();
  assert.equal(await page.locator('#m-ph').inputValue(), '7,8');
  await page.getByRole('button', { name: 'Enregistrer la mesure' }).click();
  const [mm] = await waitCall(page, calls, 'addMeasurement');
  assert.equal(mm.payload.measurement.source, 'strip');
  assert.equal(mm.payload.measurement.values.ph, 7.8);
  // Historique : onglet Calendrier.
  await page.locator('#tabbar').getByRole('button', { name: 'Historique' }).click();
  await page.getByRole('tab', { name: 'Calendrier' }).click();
  await page.locator('.cal').first().waitFor();
  await page.close();
});

test('(ai) the add sheet is modal: background inert, Tab stays inside, Escape closes', async () => {
  const { page } = await open(dashApi('user'));
  await page.locator('#tabbar').getByRole('button', { name: 'Ajouter' }).click();
  const dlg = page.getByRole('dialog');
  await dlg.waitFor();
  assert.equal(await page.locator('#app').getAttribute('inert'), '');
  for (let i = 0; i < 7; i++) await page.keyboard.press('Tab');
  assert.ok(await page.evaluate(() => !!document.activeElement.closest('.sheet')));
  await page.keyboard.press('Escape');
  await dlg.waitFor({ state: 'detached' });
  assert.equal(await page.locator('#app').getAttribute('inert'), null);
  await page.close();
});

test('(aj) v1.2: quick entry, follow-up card, CSV import preview and send, consumption', async () => {
  const ago = (h) => new Date(Date.now() - h * 3600000).toISOString();
  const prods = [
    { id: 'o', category: 'active_oxygen', form: 'liquid', name: 'Oxygène actif liquide', brand: '' },
    { id: 'm', category: 'ph_minus', form: 'liquid', name: 'pH− liquide', brand: '' },
  ];
  const follow = {
    recent: [{ treatment: { id: 't1', done_at: ago(20), product_name: 'pH− liquide', quantity: 1.5, unit: 'L' }, category: 'ph_minus', form: 'liquid', param: 'ph', direction: -1, before: { value: 7.9 }, after: null, status: 'due' }],
    effects: { ph_minus_liquid: { n: 3, per10m3: 104 } },
  };
  const api = dashApi('admin', (req) => {
    if (req.action === 'getPoolDetails') return okData({ ...details('admin'), ...DASH, products: prods });
    if (req.action === 'treatmentFollowUp') return okData(follow);
    if (req.action === 'addMeasurement') return okData({ id: 'm1' });
    if (req.action === 'addTreatment') return okData({ saved: true, warnings: [] });
    if (req.action === 'importMeasurements') return okData({ imported: req.payload.rows.length, duplicates: 0, errors: [] });
    if (req.action === 'poolYears') return okData([2026]);
    if (req.action === 'consumption') return okData({ year: 2026, months: [{ month: '2026-12', cost: 3.75, items: [{ name: 'Chlore liquide', qty: 2.5, unit: 'L', cost: 3.75 }] }], totals: [{ product_id: 'c', name: 'Chlore liquide', qty: 2.5, unit: 'L', cost: 3.75, priced: true }], total_cost: 3.75, unpriced: 0, electricity: { hours_per_day: 6, kwh_per_month: 135, cost_per_month: 33.75 } });
    return null;
  });
  const { page, calls } = await open(api);
  // Suivi : remesure à faire et effet observé.
  const card = page.locator('#suivi');
  await card.waitFor();
  assert.match(await card.textContent(), /Remesurer le pH/);
  assert.match(await card.textContent(), /1 L de pH− liquide baisse le pH d'environ 0,2/);
  // Saisie rapide.
  await add(page, 'Saisie rapide');
  await page.getByRole('heading', { name: 'Saisie rapide' }).waitFor();
  await page.getByLabel('Tapez ce que vous avez mesuré et versé').fill('pH 7.3, eau 26°C, ajout 1L oxygène actif');
  await page.locator('.quick-preview').getByText('Oxygène actif liquide').waitFor();
  await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  const [t] = await waitCall(page, calls, 'addTreatment');
  const m = calls.find((c) => c.action === 'addMeasurement').payload.measurement;
  assert.deepEqual(m.values, { ph: 7.3, temp: 26 });
  assert.deepEqual([t.payload.treatment.product_id, t.payload.treatment.quantity, t.payload.treatment.unit], ['o', 1, 'L']);
  // Import : aperçu puis envoi.
  await page.locator('#follow').waitFor();
  await openSettings(page, 'Données');
  await page.getByLabel('ou collez le tableau').fill('Date;pH;TAC (ppm);Chlore combiné\n11/08/2026;7,9;;1,11\n31/08/2026;7,4;72;\n01/09/2026;abc;;\n');
  const prev = page.locator('.import-preview');
  await prev.getByText(/2\s*relevé\(s\) prêt/).waitFor();
  assert.match(await prev.textContent(), /Ligne 4/);
  assert.match(await prev.textContent(), /Ignorées : Chlore combiné/);
  await prev.getByRole('button', { name: /Importer 2 relevé/ }).click();
  const [imp] = await waitCall(page, calls, 'importMeasurements');
  assert.equal(imp.payload.source, 'spintouch');
  assert.equal(imp.payload.rows.length, 2);
  await page.getByText(/2<\/strong>|2 relevé\(s\) importé/).first().waitFor();
  // Consommation.
  await page.locator('#tabbar').getByRole('button', { name: 'Stock' }).click();
  await page.getByRole('tab', { name: 'Consommation et coûts' }).click();
  await page.getByText('135 kWh par mois').waitFor();
  assert.match(await page.locator('#panel').textContent(), /3,75 €/);
  await page.close();
});

test('(ak) v1.3: search finds a setting from the header; restart guide ticks steps and pre-fills treatments', async () => {
  let progress = { started: '', done: [] };
  const api = dashApi('admin', (req) => {
    if (req.action === 'getPoolDetails') return okData({ ...details('admin', { season_state: 'restart', restart_threshold: 12, restart_progress: progress }), ...DASH, regime: 'chlorine_liquid' });
    if (req.action === 'setRestartProgress') { const set = new Set(progress.done); if (req.payload.checked) set.add(req.payload.step); else set.delete(req.payload.step); progress = { started: progress.started || '2026-12-16', done: [...set] }; return okData(progress); }
    if (req.action === 'restartEstimate') return okData({ status: 'reached', threshold: 12, last: { value: 13, day: '2026-12-14' } });
    return null;
  });
  const { page, calls } = await open(api);
  // Recherche : loupe de l'en-tête, mot avec accent et pluriel.
  await page.getByRole('button', { name: 'Rechercher dans l\'application' }).click();
  await page.getByLabel('Que cherchez-vous ?').fill('bâches');
  await page.locator('#s-res').getByRole('button', { name: 'Équipements et traitement' }).first().waitFor();
  await page.getByLabel('Que cherchez-vous ?').press('Enter');
  await page.getByRole('heading', { name: /Équipements/ }).first().waitFor();
  // Guide : depuis la carte de saison de l'accueil.
  await page.locator('#tabbar').getByRole('button', { name: 'Accueil' }).click();
  await page.getByRole('button', { name: 'Guide de remise en service' }).click();
  await page.getByRole('heading', { name: 'Remise en service' }).waitFor();
  await page.getByLabel('Retirer et nettoyer la bâche').check();
  const [s] = await waitCall(page, calls, 'setRestartProgress');
  assert.deepEqual([s.payload.step, s.payload.checked], ['cover', true]);
  await page.getByText(/1\s*étape\(s\) sur/).waitFor();
  // pH à 7,9 : la correction est pré-remplie dans la saisie du traitement, motif « remise en route ».
  const ph = page.locator('.restart-steps li', { hasText: 'pH trop haut' });
  await ph.getByRole('button', { name: 'Noter ce traitement' }).click();
  await page.getByRole('heading', { name: /traitement/i }).first().waitFor();
  assert.equal(await page.locator('#t-reason').inputValue(), 'restart');
  await page.close();
});

test('(al) iopool: a saved key is shown as saved; a single basin is linked right away', async () => {
  let linked = false, hasKey = true;
  const { page, calls } = await open(settingsApi('admin', (req) => {
    if (req.action === 'getPoolDetails') return okData({ ...details('admin'), iopool: { has_key: hasKey, linked, title: linked ? 'Ma piscine' : '', last_at: '', mode: '', status: '', stale: false } });
    if (req.action === 'setIopoolKey') return okData({ pools: [{ id: 'io-9', title: 'Ma piscine', mode: 'WINTER', latest: null }] });
    if (req.action === 'linkIopool') { linked = true; return okData({ linked: true }); }
    return null;
  }));
  await page.locator('#tabbar').getByRole('button', { name: 'Piscine' }).click();
  await page.getByText('Clé enregistrée, bassin à choisir').waitFor();
  await page.getByRole('button', { name: 'Sonde iopool', exact: true }).click();
  await page.getByText('Clé enregistrée ✓').waitFor();
  await page.getByLabel('Clé API iopool').fill('io-new-key-456');
  await page.getByRole('button', { name: 'Enregistrer la clé' }).click();
  const [l] = await waitCall(page, calls, 'linkIopool');
  assert.equal(l.payload.id, 'io-9');
  await page.getByText('Bassin associé').waitFor();
  await page.close();
});

test('(am) v1.4: home follows the season and can be customised; Piscine tab in groups; iopool advice', async () => {
  let season = 'in_service';
  const io = { has_key: true, linked: true, title: 'Piscine', last_at: new Date().toISOString(), mode: 'STANDARD', status: 'ok', stale: false, action_required: true, filtration_hours: 9 };
  const api = dashApi('admin', (req) => {
    if (req.action === 'getPoolDetails') return okData({ ...details('admin', { season_state: season, latitude: 45.7, longitude: 4.8 }), ...DASH, iopool: io });
    return null;
  });
  const { page } = await open(api);
  // En saison : valeurs visibles, iopool signale une action ; Taylor/chlore/algues repliés.
  await page.getByText('iopool signale une action à faire.').waitFor();
  const cards = () => page.locator('#home-cards > [data-card]').evaluateAll((ns) => ns.filter((n) => !n.hidden).map((n) => n.dataset.card));
  const top = await cards();
  assert.equal(top[0], 'health');
  assert.ok(top.indexOf('values') < top.indexOf('wx'));
  assert.equal(await page.locator('details.fold [data-card="taylor"]').count(), 1);
  // Personnaliser : masquer la météo, monter les tâches.
  await viaMore(page, 'Personnaliser l\'accueil');
  await page.getByRole('heading', { name: 'Personnaliser l\'accueil' }).waitFor();
  await page.getByLabel('Météo : affichage').selectOption('hide');
  await page.getByRole('button', { name: 'Monter Tâches' }).click();
  await page.locator('#tabbar').getByRole('button', { name: 'Accueil' }).click();
  await page.locator('#home-cards').waitFor();
  assert.equal(await page.locator('[data-card="wx"]').isHidden(), true);
  const after = await cards();
  assert.ok(after.indexOf('tasks') < after.indexOf('values'));
  // Réglage remis par défaut.
  await viaMore(page, 'Personnaliser l\'accueil');
  await page.getByRole('button', { name: /Revenir à l'accueil par défaut/ }).click();
  // Onglet Piscine : groupes.
  await page.locator('#tabbar').getByRole('button', { name: 'Piscine' }).click();
  for (const g of ['Le bassin', 'Le traitement', 'Le suivi', 'Administration']) await page.locator('.section-title', { hasText: g }).waitFor();
  await page.close();
});

test('(an) v1.5: season report opens from Historique', async () => {
  const api = dashApi('admin', (req) => {
    if (req.action === 'listMeasurements') return okData([]);
    if (req.action === 'poolYears') return okData([2026]);
    if (req.action === 'seasonReport') return okData({ year: 2026, generated_at: new Date().toISOString(), pool: { name: 'Piscine', volume_m3: 48, season_state: 'in_service' }, measurements: 3, sources: { manual: 3 }, params: [{ key: 'ph', label: 'pH', unit: '', n: 3, min: 7.2, max: 7.9, avg: 7.47, green_pct: 67 }], days: { green: 1, orange: 0, red: 1 }, treatments: { count: 0, by_reason: {} }, maintenance: { count: 0, by_type: {} }, consumption: [] });
    return null;
  });
  const { page } = await open(api);
  await page.locator('#tabbar').getByRole('button', { name: 'Historique' }).click();
  await page.getByRole('button', { name: 'Fiche de saison' }).click();
  await page.getByRole('heading', { name: 'Fiche de saison 2026' }).waitFor();
  await page.getByRole('cell', { name: '7,47' }).waitFor();
  await page.close();
});

test('(ao) v1.6: alerts screen saves channels, mode and quiet hours; sends a test', async () => {
  const alerts = Object.fromEntries(['task', 'value', 'no_measure', 'iopool', 'stock', 'algae', 'weather', 'restart', 'owner'].map((k) => [k, { email: true, push: false, mode: k === 'value' ? 'now' : 'digest', ...(k === 'value' ? { level: 'red' } : {}), ...(k === 'no_measure' ? { days: 7 } : {}), ...(k === 'weather' ? { heat: 30 } : {}), ...(k === 'algae' ? { level: 'high' } : {}) }]));
  const settings = { prefs: { push_via: 'ntfy', digest_hour: 7, quiet_from: 22, quiet_to: 7, cooldown_h: 24, calendar_alarm_hour: null, muted_pools: [], alerts }, push_topic: 'poolmgmt-abc123', push_server: 'https://ntfy.sh/', email: 'u@gmail.com', is_owner: false, pools: [{ id: 'p1', name: 'Seule', role: 'admin' }] };
  const api = dashApi('admin', (req) => {
    if (req.action === 'getNotifSettings') return okData(settings);
    if (req.action === 'saveNotifSettings') return okData({ ...settings, prefs: req.payload.prefs });
    if (req.action === 'sendTestNotification') return okData({ sent: true });
    return null;
  });
  const { page, calls } = await open(api);
  await page.locator('#home-cards').waitFor();
  await page.getByRole('button', { name: 'Rechercher dans l\'application' }).click();
  await page.getByRole('searchbox').fill('notification');
  await page.getByRole('button', { name: /Alertes et notifications/ }).first().click();
  await page.getByRole('heading', { name: 'Alertes et notifications' }).waitFor();
  assert.equal(await page.getByLabel('Administration : e-mail').count(), 0, 'réservé au propriétaire');
  await page.getByLabel('Valeur hors plage : téléphone').check();
  await page.getByLabel('Valeur hors plage : niveau').selectOption('orange');
  await page.getByLabel('Tâches : quand').selectOption('now');
  await page.getByLabel('Plage de silence').uncheck();
  await page.getByRole('button', { name: 'Envoyer un essai dans ntfy' }).click();
  const [s] = await waitCall(page, calls, 'saveNotifSettings');
  const p = s.payload.prefs;
  assert.equal(p.alerts.value.push, true);
  assert.equal(p.alerts.value.level, 'orange');
  assert.equal(p.alerts.task.mode, 'now');
  assert.equal(p.quiet_from, null);
  const [t] = await waitCall(page, calls, 'sendTestNotification');
  assert.equal(t.payload.channel, 'push');
  await page.getByText('Essai envoyé').waitFor();
  await page.close();
});

test('(ap) v1.7: link ?go=measure opens the measure form; app notifications section and devices', async () => {
  const { page } = await open(dashApi('admin'), { path: '?go=measure' });
  await page.getByRole('heading', { name: /mesure/i }).first().waitFor();
  assert.ok(!page.url().includes('go=measure'), 'le lien est nettoyé');
  await page.close();
  const alerts = Object.fromEntries(['task', 'value', 'no_measure', 'iopool', 'stock', 'algae', 'weather', 'restart', 'owner'].map((k) => [k, { email: true, push: false, mode: 'digest', level: 'red', days: 7, heat: 30 }]));
  const settings = { prefs: { push_via: 'app', digest_hour: 7, quiet_from: 22, quiet_to: 7, cooldown_h: 24, calendar_alarm_hour: null, muted_pools: [], alerts }, push_topic: 'poolmgmt-abc', push_server: 'https://ntfy.sh/', email: 'u@gmail.com', is_owner: false, pools: [] };
  let devices = [{ id: 'd1', label: 'iPhone', created_at: '2026-12-16T10:00:00Z', last_ok: '' }];
  const api = dashApi('admin', (req) => {
    if (req.action === 'getNotifSettings') return okData(settings);
    if (req.action === 'listPushDevices') return okData(devices);
    if (req.action === 'deletePushDevice') { devices = []; return okData(true); }
    if (req.action === 'saveNotifSettings') return okData({ ...settings, prefs: req.payload.prefs });
    return null;
  });
  const o = await open(api);
  await o.page.locator('#home-cards').waitFor();
  await viaMore(o.page, 'Alertes et notifications');
  await o.page.getByRole('heading', { name: 'Application PoolMgmt sur cet appareil' }).waitFor();
  assert.equal(await o.page.getByLabel('Notifications sur le téléphone : passer par').inputValue(), 'app');
  await o.page.getByRole('button', { name: 'Envoyer un essai à mes appareils' }).waitFor();
  await o.page.getByRole('button', { name: 'Retirer iPhone' }).click();
  const [d] = await waitCall(o.page, o.calls, 'deletePushDevice');
  assert.equal(d.payload.id, 'd1');
  await o.page.getByText('Appareil retiré.').waitFor();
  await o.page.close();
});

test('(aq) Scuba3s : bouton « < > », phosphates en mg/L, source Lovibond', async () => {
  const { page, calls } = await open(dashApi('user', (req) => (req.action === 'addMeasurement' ? okData({ id: 'm1' }) : null)));
  await add(page, 'Mesure');
  await page.getByText('Plus de paramètres').click();
  await page.getByLabel('Stabilisant (CYA)').fill('20');
  await page.locator('button.qual[data-k="cya"]').click();
  assert.equal(await page.getByLabel('Stabilisant (CYA)').inputValue(), '<20');
  await page.getByLabel('Phosphates', { exact: true }).fill('0,8');
  await page.getByLabel('Unité : ppb ou mg/L').selectOption('mgl');
  await page.getByLabel('Source').selectOption({ label: 'Lovibond Scuba3s' });
  await page.getByRole('button', { name: 'Enregistrer la mesure' }).click();
  for (let i = 0; i < 30 && !calls.some((c) => c.action === 'addMeasurement'); i++) await page.waitForTimeout(100);
  const m = calls.find((c) => c.action === 'addMeasurement').payload.measurement;
  assert.equal(m.source, 'scuba3s');
  assert.deepEqual(m.values, { cya: '<20', phos: 800 });
  await page.close();
});
