import { test } from 'node:test';
import assert from 'node:assert/strict';
import { world, OWNER, codeIs } from '../helpers/world.mjs';

const addDays = (day, n) => { const d = new Date(day + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

// Météo simulée : prévisions (92 jours passés + 16) et archive ; air(day) et sun(day) réglables.
function meteo(w, air = () => 8, sun = () => 4) {
  w.http.handler = (url) => {
    const q = new URL(url).searchParams;
    let from, to;
    if (url.startsWith('https://api.open-meteo.com/v1/forecast')) {
      const today = w.clock.t.toISOString().slice(0, 10);
      from = addDays(today, -Number(q.get('past_days'))); to = addDays(today, Number(q.get('forecast_days')) - 1);
    } else if (url.startsWith('https://archive-api.open-meteo.com/v1/archive')) {
      from = q.get('start_date'); to = q.get('end_date');
    } else return { status: 404, text: '' };
    const time = [];
    for (let d = from; d <= to; d = addDays(d, 1)) time.push(d);
    return { status: 200, text: JSON.stringify({ daily: { time, temperature_2m_mean: time.map(air), shortwave_radiation_sum: time.map(sun) } }) };
  };
}

function setup() {
  const w = world();
  const owner = w.as(OWNER);
  w.g.touchLogin(owner);
  const p = w.g.createPool(owner, { name: 'Desjoyaux', volume_m3: 48 });
  w.g.inviteAccount(owner, 'u@gmail.com');
  w.g.inviteMember(owner, p.id, 'u@gmail.com', 'user');
  w.g.inviteAccount(owner, 'r@gmail.com');
  w.g.inviteMember(owner, p.id, 'r@gmail.com', 'reader');
  return { ...w, p, owner, user: w.as('u@gmail.com'), reader: w.as('r@gmail.com') };
}
const temp = (w, ctx, poolId, iso, v) => w.g.addMeasurement(ctx, poolId, { source: 'manual', taken_at: iso, values: { temp: v } });

test('changement de saison : quatre états, date, entrée au journal, tâches', () => {
  const w = setup();
  assert.throws(() => w.g.updatePool(w.owner, w.p.id, { season_state: 'autumn' }), codeIs('VALIDATION'));
  assert.throws(() => w.g.updatePool(w.user, w.p.id, { season_state: 'winter' }), codeIs('FORBIDDEN'));
  w.g.updatePool(w.owner, w.p.id, { season_state: 'winter_active', season_date: '2026-11-02T09:00:00Z', season_note: 'Fait : bâche posée' });
  const d = w.g.getPoolDetails(w.owner, w.p.id);
  assert.equal(d.pool.season_state, 'winter_active');
  assert.equal(d.pool.season_since, '2026-11-02T09:00:00.000Z');
  // Tâches de saison suspendues, relevé d'hivernage actif
  assert.ok(d.tasks.filter((t) => t.season === 'in_service').every((t) => t.status === 'suspended'));
  assert.ok(d.tasks.some((t) => t.season === 'winter' && t.status !== 'suspended'));
  const j = w.g.listJournal(w.owner, w.p.id, { from: '2026-10-01T00:00:00Z' });
  const entry = j.maintenance.find((m) => m.type === 'season');
  assert.match(entry.note, /En service → Hivernage actif\. Fait : bâche posée/);
  // Même état : rien de plus au journal ; date future refusée
  w.g.updatePool(w.owner, w.p.id, { season_state: 'winter_active' });
  assert.equal(w.g.listJournal(w.owner, w.p.id, { from: '2026-10-01T00:00:00Z' }).maintenance.length, 1);
  assert.throws(() => w.g.updatePool(w.owner, w.p.id, { season_state: 'winter', season_date: '2027-05-01T00:00:00Z' }), codeIs('VALIDATION'));
  // Remise en route : les tâches de saison repartent d'aujourd'hui
  w.days(60);
  w.g.updatePool(w.owner, w.p.id, { season_state: 'restart' });
  assert.ok(w.g.listTasks(w.owner, w.p.id).filter((t) => t.season === 'in_service').every((t) => t.status === 'ok' || t.status === 'due'));
});

test('réglages de remise en service : seuil et délai d\'alerte', () => {
  const w = setup();
  assert.equal(w.g.getPoolDetails(w.owner, w.p.id).pool.restart_threshold, 12);
  assert.equal(w.g.getPoolDetails(w.owner, w.p.id).pool.restart_alert_days, 14);
  w.g.updatePool(w.owner, w.p.id, { restart_threshold: 14, restart_alert_days: 21 });
  const pool = w.g.getPoolDetails(w.owner, w.p.id).pool;
  assert.equal(pool.restart_threshold, 14);
  assert.equal(pool.restart_alert_days, 21);
  assert.throws(() => w.g.updatePool(w.owner, w.p.id, { restart_threshold: 40 }), codeIs('VALIDATION'));
  assert.throws(() => w.g.updatePool(w.owner, w.p.id, { restart_alert_days: 2.5 }), codeIs('VALIDATION'));
});

test('estimation : sans localisation, sans relevé, seuil déjà atteint', () => {
  const w = setup();
  meteo(w);
  assert.equal(w.g.restartEstimate(w.reader, w.p.id).status, 'no_location');
  w.g.updatePool(w.owner, w.p.id, { location: { address: 'Lyon', latitude: 45.76, longitude: 4.84 } });
  assert.equal(w.g.restartEstimate(w.reader, w.p.id).status, 'no_reading');
  temp(w, w.user, w.p.id, '2026-12-01T09:00:00Z', 10.1);
  temp(w, w.user, w.p.id, '2026-12-13T09:00:00Z', 12.4);
  const r = w.g.restartEstimate(w.reader, w.p.id);
  assert.equal(r.status, 'reached');
  assert.equal(r.date, '2026-12-13');
  assert.equal(w.http.calls.length, 0, 'pas d\'appel météo inutile');
});

test('estimation : projection avec fourchette, normales de l\'archive au-delà de 16 jours', () => {
  const w = setup();
  // Air froid jusqu'en février, puis printemps (archive) : l'eau passe 12 °C au printemps.
  meteo(w, (d) => (d.slice(5) >= '03-01' && d.slice(5) <= '09-30' ? 16 : 6), (d) => (d.slice(5) >= '03-01' && d.slice(5) <= '09-30' ? 12 : 3));
  w.g.updatePool(w.owner, w.p.id, { location: { address: 'Lyon', latitude: 45.76, longitude: 4.84 } });
  w.g.setEquipment(w.owner, w.p.id, 'shelter', { subtype: 'high' });
  w.g.setEquipment(w.owner, w.p.id, 'cover', { subtype: 'bubble_opaque' });
  temp(w, w.user, w.p.id, '2026-12-10T09:00:00Z', 8.5);
  const r = w.g.restartEstimate(w.user, w.p.id);
  assert.equal(r.status, 'estimated');
  assert.equal(r.normals, 'archive');
  assert.deepEqual({ ...r.config }, { shelter: 'high', cover: 'bubble_opaque', depth: 1.3 });
  assert.ok(r.date >= '2027-03-01' && r.date <= '2027-06-30', r.date);
  assert.ok(r.early <= r.date && r.date <= r.late, `${r.early} ${r.date} ${r.late}`);
  assert.ok(r.plus_minus >= 2);
  assert.equal(r.model.calibrated, false);
  assert.ok(r.curve.length > 10 && r.curve[0].day === '2026-12-11');
  assert.ok(w.http.calls.some((c) => c.url.includes('archive-api.open-meteo.com')));
});

test('estimation : archive indisponible → normales approchées ; recalage dès trois relevés', () => {
  const w = setup();
  meteo(w);
  const base = w.http.handler;
  w.http.handler = (url, o) => (url.includes('archive-api') ? { status: 500, text: '' } : base(url, o));
  w.g.updatePool(w.owner, w.p.id, { location: { address: 'Lyon', latitude: 45.76, longitude: 4.84 } });
  // Relevés qui baissent vite : l'eau suit l'air (8 °C) plus vite que le modèle par défaut.
  temp(w, w.user, w.p.id, '2026-11-20T09:00:00Z', 14);
  temp(w, w.user, w.p.id, '2026-11-27T09:00:00Z', 11);
  temp(w, w.user, w.p.id, '2026-12-04T09:00:00Z', 9.5);
  temp(w, w.user, w.p.id, '2026-12-11T09:00:00Z', 8.8);
  const r = w.g.restartEstimate(w.user, w.p.id);
  assert.equal(r.normals, 'approx');
  assert.equal(r.model.calibrated, true);
  assert.equal(r.model.n, 3);
  assert.ok(r.model.rmse < 1, String(r.model.rmse));
  assert.ok(['estimated', 'not_soon'].includes(r.status));
  assert.equal(r.readings.length, 4);
});

test('alertes : « X jours avant » puis « seuil atteint », une seule fois par hivernage', () => {
  const w = setup();
  meteo(w, () => 20, () => 10);
  w.g.updatePool(w.owner, w.p.id, { location: { address: 'Lyon', latitude: 45.76, longitude: 4.84 }, season_state: 'winter', season_date: '2026-12-01T09:00:00Z', restart_alert_days: 30 });
  temp(w, w.user, w.p.id, '2026-12-13T09:00:00Z', 10);
  assert.equal(w.g.runSeasonAlerts(w.as('system')), 1);
  const before = w.mails.filter((m) => /remise en service vers le/.test(m.subject));
  assert.deepEqual(before.map((m) => m.to).sort(), [OWNER, 'u@gmail.com']);
  assert.match(before[0].body, /Liste de remise en route/);
  assert.equal(w.g.runSeasonAlerts(w.as('system')), 0);
  temp(w, w.user, w.p.id, '2026-12-14T09:00:00Z', 12.5);
  assert.equal(w.g.runSeasonAlerts(w.as('system')), 1);
  assert.ok(w.mails.some((m) => /12 °C atteints/.test(m.subject)));
  assert.equal(w.g.runSeasonAlerts(w.as('system')), 0);
  // Nouvel hivernage : alertes réarmées, mais l'eau encore à 12,5 °C ne compte pas comme « atteinte »
  w.g.updatePool(w.owner, w.p.id, { season_state: 'in_service' });
  w.g.updatePool(w.owner, w.p.id, { season_state: 'winter_active' });
  assert.equal(w.g.getPoolDetails(w.owner, w.p.id).pool.season_state, 'winter_active');
  assert.equal(w.g.runSeasonAlerts(w.as('system')), 0);
  w.days(1);
  temp(w, w.user, w.p.id, w.clock.t.toISOString(), 11);
  w.days(1);
  temp(w, w.user, w.p.id, w.clock.t.toISOString(), 12.3);
  assert.equal(w.g.runSeasonAlerts(w.as('system')), 1);
});

test('alertes : une erreur météo n\'interrompt pas les autres piscines', () => {
  const w = setup();
  w.http.handler = () => ({ status: 503, text: '' });
  w.g.updatePool(w.owner, w.p.id, { location: { address: 'Lyon', latitude: 45.76, longitude: 4.84 }, season_state: 'winter' });
  temp(w, w.user, w.p.id, '2026-12-13T09:00:00Z', 9);
  assert.equal(w.g.runSeasonAlerts(w.as('system')), 0);
  assert.throws(() => w.g.restartEstimate(w.user, w.p.id), codeIs('WEATHER_ERROR'));
});

test('entrée en hivernage avec une eau encore tiède : pas d\'alerte « atteint », date de printemps', () => {
  const w = setup();
  // Automne froid puis printemps (archive) : l'eau descend sous 12 °C avant de remonter.
  meteo(w, (d) => (d.slice(5) >= '03-15' && d.slice(5) <= '09-30' ? 18 : 4), (d) => (d.slice(5) >= '03-15' && d.slice(5) <= '09-30' ? 14 : 2));
  temp(w, w.user, w.p.id, '2026-12-13T09:00:00Z', 14);
  w.g.updatePool(w.owner, w.p.id, { location: { address: 'Lyon', latitude: 45.76, longitude: 4.84 }, season_state: 'winter', restart_alert_days: 14 });
  const r = w.g.restartEstimate(w.user, w.p.id);
  assert.notEqual(r.status, 'reached');
  assert.ok(r.status === 'not_soon' || r.date >= '2027-03-01', `${r.status} ${r.date}`);
  assert.equal(w.g.runSeasonAlerts(w.as('system')), 0);
  assert.ok(!w.mails.some((m) => /atteints|remise en service vers/.test(m.subject)));
  // Relevé chaud antérieur à l'hivernage, puis froid, puis chaud : atteint
  w.days(120);
  temp(w, w.user, w.p.id, new Date(w.clock.t.getTime() - 20 * 86400000).toISOString(), 9);
  temp(w, w.user, w.p.id, w.clock.t.toISOString(), 12.2);
  assert.equal(w.g.restartEstimate(w.user, w.p.id).status, 'reached');
});
