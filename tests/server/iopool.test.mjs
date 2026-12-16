import { test } from 'node:test';
import assert from 'node:assert/strict';
import { world, OWNER, codeIs } from '../helpers/world.mjs';

const KEY = 'io-test-key-123456';
function setup() {
  const w = world();
  const owner = w.as(OWNER);
  w.g.touchLogin(owner);
  const p = w.g.createPool(owner, { name: 'Desjoyaux', volume_m3: 48 });
  w.g.inviteAccount(owner, 'u@gmail.com');
  w.g.inviteMember(owner, p.id, 'u@gmail.com', 'user');
  w.g.inviteAccount(owner, 'r@gmail.com');
  w.g.inviteMember(owner, p.id, 'r@gmail.com', 'reader');
  // API iopool simulée : un bassin dont on change la dernière mesure.
  const io = { measure: { temperature: 24.3, ph: 7.25, orp: 712, mode: 'standard', isValid: true, measuredAt: '2026-12-14T08:00:00.000Z' }, mode: 'STANDARD', action: false, filt: 4 };
  w.http.handler = (url, o) => {
    if (o.headers?.['x-api-key'] !== KEY) return { status: 401, text: '{"message":"missing api key"}' };
    const pool = { id: 'io-1', title: 'Piscine', mode: io.mode, hasAnActionRequired: io.action, latestMeasure: io.measure, advice: { filtrationDuration: io.filt } };
    if (url === 'https://api.iopool.com/v1/pools') return { status: 200, text: JSON.stringify([pool]) };
    if (url === 'https://api.iopool.com/v1/pool/io-1') return { status: 200, text: JSON.stringify(pool) };
    return { status: 404, text: '' };
  };
  return { ...w, p, owner, io, user: w.as('u@gmail.com'), reader: w.as('r@gmail.com') };
}

test('clé : admin seul, vérifiée auprès d\'iopool, jamais renvoyée', () => {
  const w = setup();
  assert.throws(() => w.g.setIopoolKey(w.user, w.p.id, KEY), codeIs('FORBIDDEN'));
  assert.throws(() => w.g.setIopoolKey(w.owner, w.p.id, 'a b'), codeIs('VALIDATION'));
  assert.throws(() => w.g.setIopoolKey(w.owner, w.p.id, 'wrong-key-0000'), codeIs('IOPOOL_ERROR'));
  assert.equal(w.g.getPoolDetails(w.owner, w.p.id).iopool.has_key, false);
  const r = w.g.setIopoolKey(w.owner, w.p.id, KEY);
  assert.equal(r.pools[0].id, 'io-1');
  assert.equal(r.pools[0].latest.temp, 24.3);
  const call = w.http.calls.at(-1);
  assert.equal(call.method, 'get');
  assert.equal(call.headers['x-api-key'], KEY);
  const d = w.g.handle({ action: 'getPoolDetails', clientVersion: w.g.APP_VERSION, payload: { poolId: w.p.id } }, w.owner, { verify: () => ({ email: OWNER }) });
  assert.equal(d.data.iopool.has_key, true);
  assert.ok(!JSON.stringify(d).includes(KEY));
  const resp = w.g.handle({ action: 'setIopoolKey', clientVersion: w.g.APP_VERSION, payload: { poolId: w.p.id, key: KEY } }, w.owner, { verify: () => ({ email: OWNER }) });
  assert.ok(!JSON.stringify(resp).includes(KEY));
  w.g.setIopoolKey(w.owner, w.p.id, null);
  assert.equal(w.g.getPoolDetails(w.owner, w.p.id).iopool.has_key, false);
});

test('association : import immédiat, source iopool, dédoublonnage par horodatage', () => {
  const w = setup();
  w.g.setIopoolKey(w.owner, w.p.id, KEY);
  assert.throws(() => w.g.linkIopool(w.owner, w.p.id, 'io-9'), codeIs('NOT_FOUND'));
  const v = w.g.linkIopool(w.owner, w.p.id, 'io-1');
  assert.equal(v.linked, true);
  assert.equal(v.title, 'Piscine');
  assert.equal(v.last_at, '2026-12-14T08:00:00.000Z');
  const ms = w.g.listMeasurements(w.reader, w.p.id, {});
  assert.equal(ms.length, 1);
  assert.equal(ms[0].source, 'iopool');
  assert.deepEqual({ ...ms[0].values }, { temp: 24.3, ph: 7.25, orp: 712 });
  assert.equal(w.g.getPoolDetails(w.reader, w.p.id).latest.ph.source, 'iopool');
  // Même mesure : rien de nouveau
  assert.equal(w.g.iopoolSync(w.user, w.p.id).imported, false);
  assert.throws(() => w.g.iopoolSync(w.reader, w.p.id), codeIs('FORBIDDEN'));
  // Nouvelle mesure, horodatage en secondes ; valeur hors plage ignorée
  w.days(1);
  w.io.measure = { temperature: 24.0, ph: 7.3, orp: 5000, isValid: true, measuredAt: Math.floor(Date.parse('2026-12-15T08:00:00Z') / 1000) };
  assert.equal(w.g.runIopoolImport(w.as('system')), 1);
  const last = w.g.listMeasurements(w.reader, w.p.id, {}).find((m) => m.taken_at === '2026-12-15T08:00:00.000Z');
  assert.deepEqual({ ...last.values }, { temp: 24, ph: 7.3 });
  assert.equal(last.created_by, 'system');
  // Mesure invalide ou datée dans le futur : ignorée (sinon réimportée chaque heure)
  w.io.measure = { temperature: 23, ph: 7.2, orp: 700, isValid: false, measuredAt: '2026-12-15T09:00:00Z' };
  assert.equal(w.g.runIopoolImport(w.as('system')), 0);
  w.io.measure = { temperature: 23, ph: 7.2, orp: 700, isValid: true, measuredAt: '2027-01-01T00:00:00Z' };
  assert.equal(w.g.runIopoolImport(w.as('system')), 0);
  assert.equal(w.g.runIopoolImport(w.as('system')), 0);
  assert.equal(w.g.getPoolDetails(w.owner, w.p.id).iopool.last_at, '2026-12-15T08:00:00.000Z');
  // Quelques secondes d'avance d'horloge : acceptée, ramenée à maintenant, une seule fois
  w.io.measure = { temperature: 23, ph: 7.2, orp: 700, isValid: true, measuredAt: new Date(w.clock.t.getTime() + 60000).toISOString() };
  assert.equal(w.g.runIopoolImport(w.as('system')), 1);
  assert.equal(w.g.runIopoolImport(w.as('system')), 0);
});

test('sonde muette ou en erreur : signalée sur la piscine et dans le résumé des admins', () => {
  const w = setup();
  w.g.setIopoolKey(w.owner, w.p.id, KEY);
  w.g.linkIopool(w.owner, w.p.id, 'io-1');
  assert.equal(w.g.getPoolDetails(w.owner, w.p.id).iopool.stale, false);
  w.days(4);
  assert.equal(w.g.runIopoolImport(w.as('system')), 0);
  assert.equal(w.g.getPoolDetails(w.owner, w.p.id).iopool.stale, true);
  w.g.runDailyDigest(w.as('system'));
  const mail = w.mails.find((m) => m.to === OWNER && /Aucune nouvelle mesure/.test(m.body));
  assert.ok(mail);
  assert.match(mail.subject, /Sonde iopool muette/);
  assert.ok(!w.mails.some((m) => m.to === 'u@gmail.com' && /iopool/.test(m.body)), 'pas de message iopool aux non-admins');
  // Hivernage (piscine ou sonde) : pas d'alerte
  w.io.mode = 'WINTER';
  w.g.runIopoolImport(w.as('system'));
  assert.equal(w.g.getPoolDetails(w.owner, w.p.id).iopool.stale, false);
  // Erreur réseau : état enregistré, le déclencheur ne s'arrête pas
  w.http.handler = () => ({ status: 503, text: '' });
  assert.equal(w.g.runIopoolImport(w.as('system')), 0);
  assert.match(w.g.getPoolDetails(w.owner, w.p.id).iopool.status, /iopool indisponible \(503\)/);
  w.mails.length = 0;
  w.g.runDailyDigest(w.as('system'));
  assert.ok(w.mails.some((m) => m.to === OWNER && /iopool indisponible/.test(m.body)));
});

test('dissociation et suppression de la clé', () => {
  const w = setup();
  w.g.setIopoolKey(w.owner, w.p.id, KEY);
  w.g.linkIopool(w.owner, w.p.id, 'io-1');
  assert.equal(w.g.linkIopool(w.owner, w.p.id, null).linked, false);
  // Ré-association : la même mesure n'est pas réimportée
  w.g.linkIopool(w.owner, w.p.id, 'io-1');
  assert.equal(w.g.listMeasurements(w.owner, w.p.id, {}).length, 1);
  w.g.linkIopool(w.owner, w.p.id, null);
  assert.throws(() => w.g.iopoolSync(w.user, w.p.id), codeIs('VALIDATION'));
  w.g.linkIopool(w.owner, w.p.id, 'io-1');
  w.g.setIopoolKey(w.owner, w.p.id, null);
  const v = w.g.getPoolDetails(w.owner, w.p.id).iopool;
  assert.equal(v.linked, false);
  assert.equal(w.secrets.size, 0);
  assert.throws(() => w.g.listIopoolPools(w.owner, w.p.id), codeIs('VALIDATION'));
});

test('conseils iopool : durée de filtration et action requise, e-mail une seule fois', () => {
  const w = setup();
  w.g.setIopoolKey(w.owner, w.p.id, KEY);
  w.g.linkIopool(w.owner, w.p.id, 'io-1');
  let io = w.g.getPoolDetails(w.reader, w.p.id).iopool;
  assert.equal(io.filtration_hours, 4);
  assert.equal(io.action_required, false);
  const before = w.mails.length;
  w.io.action = true; w.io.filt = 6.5;
  w.g.iopoolSync(w.user, w.p.id);
  io = w.g.getPoolDetails(w.reader, w.p.id).iopool;
  assert.equal(io.action_required, true);
  assert.equal(io.filtration_hours, 6.5);
  w.g.runNotifications(w.as('system'));
  const sent = w.mails.slice(before).filter((m) => /action à faire/.test(m.subject));
  assert.equal(sent.length, 2); // propriétaire (admin) et utilisateur, pas le lecteur
  assert.ok(sent.every((m) => m.to !== 'r@gmail.com'));
  w.g.iopoolSync(w.user, w.p.id);
  w.days(2);
  w.g.runNotifications(w.as('system'));
  assert.equal(w.mails.filter((m) => /action à faire/.test(m.subject)).length, 2, 'une seule fois tant qu\'elle reste signalée');
  assert.equal(w.g.poolsOverview(w.owner).find((x) => x.id === w.p.id).iopool_problem, true);
  w.io.action = false;
  w.g.iopoolSync(w.user, w.p.id);
  assert.equal(w.g.getPoolDetails(w.reader, w.p.id).iopool.action_required, false);
});

test('iopool : ré-associer le même bassin ne renvoie pas l\'e-mail d\'action', () => {
  const w = setup();
  w.g.setIopoolKey(w.owner, w.p.id, KEY);
  w.io.action = true;
  w.g.linkIopool(w.owner, w.p.id, 'io-1');
  const n = w.mails.length;
  w.g.linkIopool(w.owner, w.p.id, 'io-1');
  assert.equal(w.mails.length, n);
});
