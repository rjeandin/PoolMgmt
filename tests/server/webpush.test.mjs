import { test } from 'node:test';
import assert from 'node:assert/strict';
import nodeCrypto from 'node:crypto';
import { world, OWNER, codeIs } from '../helpers/world.mjs';

const APPLE = 'https://web.push.apple.com/QGuQyavXutnMH-abc';
const b64u = (s) => Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64');

function setup() {
  const w = world('2026-06-15T10:00:00Z');
  const owner = w.as(OWNER);
  w.g.touchLogin(owner);
  const p = w.g.createPool(owner, { name: 'Maison', volume_m3: 48 });
  w.g.inviteAccount(owner, 'u@gmail.com');
  w.g.inviteMember(owner, p.id, 'u@gmail.com', 'user');
  const sent = [];
  let status = 201;
  w.http.handler = (url, o) => {
    if (url.startsWith('https://web.push.apple.com/')) { sent.push({ url, ...o }); return { status, text: '' }; }
    return { status: 500, text: '' };
  };
  return { ...w, owner, p, u: w.as('u@gmail.com'), sent, setStatus: (s) => { status = s; } };
}

test('signature ECDSA P-256 vérifiée par une autre implémentation (Node)', () => {
  const { g } = world();
  const crypto = { sha256: (b) => [...nodeCrypto.createHash('sha256').update(Buffer.from(b)).digest()], hmacSha256: (k, d) => [...nodeCrypto.createHmac('sha256', Buffer.from(k)).update(Buffer.from(d)).digest()] };
  for (let i = 0; i < 5; i++) {
    const d = BigInt('0x' + nodeCrypto.randomBytes(31).toString('hex')) + 1n;
    const pub = Buffer.from(g.p256Public(d));
    const key = nodeCrypto.createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: pub.subarray(1, 33).toString('base64url'), y: pub.subarray(33).toString('base64url') }, format: 'jwk' });
    const msg = [...Buffer.from('message ' + i)];
    const sig = Buffer.from(g.p256Sign(crypto, d, msg));
    assert.equal(sig.length, 64);
    assert.ok(nodeCrypto.verify('sha256', Buffer.from(msg), { key, dsaEncoding: 'ieee-p1363' }, sig));
  }
});

test('VAPID : clé créée une fois, en-tête JWT ES256 valide pour l\'origine du service', () => {
  const w = setup();
  const { public_key } = w.g.getPushKey(w.u);
  assert.equal(b64u(public_key).length, 65);
  assert.equal(w.g.getPushKey(w.owner).public_key, public_key);
  assert.ok(w.secrets.get('VAPID_PRIVATE'));
  const auth = w.g.vapidAuth(w.as('system'), APPLE);
  const m = /^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=(.+)$/.exec(auth);
  assert.ok(m);
  assert.equal(m[4], public_key);
  const claims = JSON.parse(b64u(m[2]).toString());
  assert.equal(claims.aud, 'https://web.push.apple.com');
  assert.equal(claims.sub, 'https://app.example');
  const pub = b64u(public_key);
  const key = nodeCrypto.createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: pub.subarray(1, 33).toString('base64url'), y: pub.subarray(33).toString('base64url') }, format: 'jwk' });
  assert.ok(nodeCrypto.verify('sha256', Buffer.from(m[1] + '.' + m[2]), { key, dsaEncoding: 'ieee-p1363' }, b64u(m[3])));
});

test('appareils : service reconnu seulement, jeton secret, essai, boîte vidée à la lecture, abonnement expiré retiré', () => {
  const w = setup();
  const token = 'a'.repeat(32);
  assert.throws(() => w.g.savePushDevice(w.u, { endpoint: 'https://evil.example/x', token }), codeIs('VALIDATION'));
  assert.throws(() => w.g.savePushDevice(w.u, { endpoint: APPLE, token: 'court' }), codeIs('VALIDATION'));
  assert.throws(() => w.g.sendTestNotification(w.u, { channel: 'app' }), codeIs('VALIDATION'));
  const dv = w.g.savePushDevice(w.u, { endpoint: APPLE, token, label: 'iPhone' });
  assert.equal(w.g.savePushDevice(w.u, { endpoint: APPLE, token, label: 'iPhone' }).id, dv.id, 'même appareil : mis à jour');
  assert.equal(JSON.stringify(w.g.listPushDevices(w.u).map((x) => x.label)), '["iPhone"]');
  assert.equal(w.g.listPushDevices(w.owner).length, 0);
  // La ligne en base ne garde que l'empreinte du jeton.
  assert.ok(!JSON.stringify(w.store.select('push_devices', () => true)).includes(token));
  w.g.sendTestNotification(w.u, { channel: 'app' });
  assert.equal(w.sent.length, 1);
  assert.match(w.sent[0].headers.Authorization, /^vapid t=/);
  assert.equal(w.sent[0].payload, undefined, 'signal vide');
  assert.equal(JSON.stringify(w.g.pushInbox(w.as(null), { token: 'b'.repeat(32) })), '{"messages":[]}');
  const box = w.g.pushInbox(w.as(null), { token });
  assert.equal(box.messages.length, 1);
  assert.match(box.messages[0].title, /essai/);
  assert.equal(w.g.pushInbox(w.as(null), { token }).messages.length, 0);
  // Abonnement expiré chez Apple : l'appareil disparaît.
  w.setStatus(410);
  assert.throws(() => w.g.sendTestNotification(w.u, { channel: 'app' }), codeIs('PUSH_ERROR'));
  assert.equal(w.g.listPushDevices(w.u).length, 0);
});

test('alertes : « Téléphone » passe par l\'application quand elle est choisie', () => {
  const w = setup();
  const token = 'c'.repeat(32);
  w.g.savePushDevice(w.u, { endpoint: APPLE, token, label: 'iPhone' });
  const s = w.g.getNotifSettings(w.u);
  const prefs = JSON.parse(JSON.stringify(s.prefs));
  prefs.push_via = 'app';
  prefs.quiet_from = null; prefs.quiet_to = null;
  prefs.alerts.value = { email: false, push: true, mode: 'now', level: 'red' };
  w.g.saveNotifSettings(w.u, { prefs });
  for (const t of w.g.listTasks(w.owner, w.p.id)) w.g.saveTask(w.owner, w.p.id, { ...t, email: false });
  w.g.addMeasurement(w.owner, w.p.id, { source: 'manual', values: { ph: 8.4 } });
  w.g.runNotifications(w.as('system'));
  assert.equal(w.sent.length, 1);
  const box = w.g.pushInbox(w.as(null), { token });
  assert.match(box.messages[0].title, /Maison – pH à corriger/);
});

test('relecture : réabonnement sans doublon, appareil courant repéré, refus définitif non empilé, lecture sans verrou si boîte vide', () => {
  const w = setup();
  const tok = 'c'.repeat(64);
  w.g.savePushDevice(w.u, { endpoint: APPLE + '1', token: tok, label: 'iPhone' });
  // Même appareil (même jeton), nouvel abonnement : la ligne est mise à jour, pas dupliquée.
  w.g.savePushDevice(w.u, { endpoint: APPLE + '2', token: tok, label: 'iPhone' });
  const list = JSON.parse(JSON.stringify(w.g.listPushDevices(w.u, { token: tok })));
  assert.equal(list.length, 1);
  assert.equal(list[0].this_device, true);
  assert.equal(JSON.parse(JSON.stringify(w.g.listPushDevices(w.u, {})))[0].this_device, false);
  // Refus définitif (403) : l'essai n'est pas gardé pour plus tard.
  w.setStatus(403);
  assert.equal(w.g.deliverApp(w.u, 'u@gmail.com', [{ title: 'Essai', text: 'x' }]), 0);
  // Échec passager (503) : gardé.
  w.setStatus(503);
  w.g.deliverApp(w.u, 'u@gmail.com', [{ title: 'Pluie', text: 'y' }]);
  let locks = 0;
  const lock = (fn) => { locks++; return fn(); };
  const got = JSON.parse(JSON.stringify(w.g.pushInbox(w.u, { token: tok }, lock)));
  assert.deepEqual(got.messages.map((m) => m.title), ['Pluie']);
  assert.equal(locks, 1);
  // Boîte vide ou jeton inconnu : aucun verrou pris.
  w.g.pushInbox(w.u, { token: tok }, lock);
  w.g.pushInbox(w.u, { token: 'd'.repeat(64) }, lock);
  w.g.pushInbox(w.u, { token: 'pas-un-jeton' }, lock);
  assert.equal(locks, 1);
  assert.equal(w.g.isPushToken('pas-un-jeton'), false);
});
