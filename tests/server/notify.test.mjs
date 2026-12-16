import { test } from 'node:test';
import assert from 'node:assert/strict';
import { world, OWNER, codeIs } from '../helpers/world.mjs';

// Juin à Paris : UTC+2. 10:00Z = 12 h locales.
function setup() {
  const w = world('2026-06-15T10:00:00Z');
  const owner = w.as(OWNER);
  w.g.touchLogin(owner);
  const p = w.g.createPool(owner, { name: 'Maison', volume_m3: 48 });
  w.g.inviteAccount(owner, 'u@gmail.com');
  w.g.inviteMember(owner, p.id, 'u@gmail.com', 'user');
  w.g.inviteAccount(owner, 'r@gmail.com');
  w.g.inviteMember(owner, p.id, 'r@gmail.com', 'reader');
  const pushes = [];
  w.http.handler = (url, o) => {
    if (url === 'https://ntfy.sh/') { pushes.push(JSON.parse(o.payload)); return { status: 200, text: '{}' }; }
    return { status: 500, text: '' };
  };
  // Pas de tâche ni de relevé manquant pour ne pas brouiller les essais.
  for (const t of w.g.listTasks(owner, p.id)) w.g.saveTask(owner, p.id, { ...t, email: false });
  const u = w.as('u@gmail.com');
  const prefs = (ctx, change) => {
    const s = w.g.getNotifSettings(ctx);
    const next = JSON.parse(JSON.stringify(s.prefs));
    change(next);
    return w.g.saveNotifSettings(ctx, { prefs: next });
  };
  const measure = (values, at) => w.g.addMeasurement(owner, p.id, { source: 'manual', taken_at: at || w.clock.t.toISOString(), values });
  const run = () => w.g.runNotifications(w.as('system'));
  return { ...w, owner, u, p, pushes, prefs, measure, run };
}

test('réglages : valeurs par défaut, bornes, sujet ntfy propre à chacun et jamais renvoyé ailleurs', () => {
  const w = setup();
  const s = w.g.getNotifSettings(w.u);
  assert.equal(s.prefs.alerts.value.mode, 'now');
  assert.equal(s.prefs.alerts.task.mode, 'digest');
  assert.match(s.push_topic, /^poolmgmt-[a-f0-9]{24}$/);
  assert.notEqual(w.g.getNotifSettings(w.owner).push_topic, s.push_topic);
  const saved = w.g.saveNotifSettings(w.u, { prefs: { digest_hour: 99, quiet_from: 21, cooldown_h: 0, alerts: { value: { email: false, push: true, mode: 'x', level: 'orange' }, nope: {} } } });
  assert.equal(saved.prefs.digest_hour, 7);
  assert.equal(saved.prefs.quiet_from, 21);
  assert.equal(saved.prefs.cooldown_h, 24);
  assert.deepEqual({ ...saved.prefs.alerts.value }, { email: false, push: true, mode: 'now', level: 'orange' });
  assert.equal(saved.prefs.alerts.nope, undefined);
  assert.throws(() => w.g.saveNotifSettings(w.u, {}), codeIs('VALIDATION'));
  const renewed = w.g.renewPushTopic(w.u);
  assert.notEqual(renewed.push_topic, s.push_topic);
  // Le sujet n'apparaît dans aucune autre réponse (liste des comptes de l'admin).
  const r = w.g.handle({ action: 'listAccounts', clientVersion: w.g.APP_VERSION, payload: {} }, w.owner, { verify: () => ({ email: OWNER }) });
  assert.ok(r.ok);
  assert.doesNotMatch(JSON.stringify(r.data), /poolmgmt-[a-f0-9]{24}|notif_state/);
});

test('valeur rouge : alerte tout de suite, une fois par relevé ; orange seulement si demandé', () => {
  const w = setup();
  w.measure({ ph: 8.4 });
  w.mails.length = 0;
  w.run();
  const toUser = w.mails.filter((m) => m.to === 'u@gmail.com');
  assert.equal(toUser.length, 1);
  assert.match(toUser[0].subject, /Maison : pH à corriger : 8.4/);
  assert.ok(!w.mails.some((m) => m.to === 'r@gmail.com'), 'pas d\'alerte aux lecteurs');
  w.mails.length = 0;
  w.run();
  assert.equal(w.mails.length, 0, 'pas de répétition pour le même relevé');
  w.days(0.1);
  w.measure({ ph: 8.5 });
  w.run();
  assert.equal(w.mails.filter((m) => m.to === 'u@gmail.com').length, 1, 'un nouveau relevé rouge repart');
  // Orange : rien par défaut, envoyé quand la personne le demande.
  w.days(0.1);
  w.measure({ ph: 7.5 });
  w.mails.length = 0;
  w.run();
  assert.ok(!w.mails.some((m) => m.to === 'u@gmail.com'));
  w.prefs(w.u, (p) => { p.alerts.value.level = 'orange'; });
  w.run();
  assert.ok(w.mails.some((m) => m.to === 'u@gmail.com' && /à surveiller/.test(m.subject)));
});

test('téléphone (ntfy) seulement, piscine coupée, plage de silence', () => {
  const w = setup();
  const topic = w.g.getNotifSettings(w.u).push_topic;
  w.prefs(w.u, (p) => { p.alerts.value = { email: false, push: true, mode: 'now', level: 'red' }; });
  w.measure({ ph: 8.4 });
  w.mails.length = 0;
  w.run();
  assert.ok(!w.mails.some((m) => m.to === 'u@gmail.com'));
  assert.equal(w.pushes.length, 1);
  assert.equal(w.pushes[0].topic, topic);
  assert.match(w.pushes[0].title, /Maison – pH à corriger/);
  // Piscine coupée : plus rien.
  w.prefs(w.u, (p) => { p.muted_pools = [w.p.id]; });
  w.days(0.1);
  w.measure({ ph: 8.6 });
  w.run();
  assert.equal(w.pushes.length, 1);
  // Silence de 22 h à 7 h : à 23 h rien ne part, à 7 h l'alerte arrive.
  w.prefs(w.u, (p) => { p.muted_pools = []; });
  w.clock.t = new Date('2026-06-15T21:00:00Z');
  w.measure({ ph: 8.7 });
  w.run();
  assert.equal(w.pushes.length, 1);
  w.clock.t = new Date('2026-06-16T05:00:00Z');
  w.run();
  assert.equal(w.pushes.length, 2);
});

test('résumé du matin : une fois par jour, à l\'heure choisie, tâches en retard et stock bas', () => {
  const w = setup();
  const t = w.g.listTasks(w.owner, w.p.id).find((x) => x.type === 'filter_wash');
  w.g.saveTask(w.owner, w.p.id, { ...t, email: true });
  const pr = w.g.listProducts(w.owner, w.p.id)[0];
  w.g.saveProduct(w.owner, w.p.id, { ...pr, stock_qty: 1, stock_unit: pr.stock_unit || 'L', stock_alert: 2 });
  w.prefs(w.u, (p) => { p.digest_hour = 8; });
  w.clock.t = new Date('2026-06-25T05:30:00Z'); // 7 h 30 : avant l'heure choisie
  w.mails.length = 0;
  w.run();
  assert.ok(!w.mails.some((m) => m.to === 'u@gmail.com'));
  w.clock.t = new Date('2026-06-25T06:30:00Z'); // 8 h 30
  w.run();
  const sum = w.mails.filter((m) => m.to === 'u@gmail.com');
  assert.equal(sum.length, 1);
  assert.equal(sum[0].subject, 'PoolMgmt – résumé du jour');
  assert.match(sum[0].body, /En retard : Lavage du filtre/);
  assert.match(sum[0].body, /Stock bas/);
  w.clock.t = new Date('2026-06-25T09:30:00Z');
  w.run();
  assert.equal(w.mails.filter((m) => m.to === 'u@gmail.com').length, 1, 'un seul résumé par jour');
});

test('administration : demande d\'accès au propriétaire par le moyen qu\'il a choisi', () => {
  const w = setup();
  w.prefs(w.owner, (p) => { p.alerts.owner = { email: false, push: true, mode: 'now' }; p.quiet_from = null; p.quiet_to = null; });
  w.mails.length = 0;
  w.g.requestAccess(w.as('new@gmail.com'), { displayName: 'Nouveau' });
  assert.ok(!w.mails.some((m) => m.to === OWNER));
  assert.ok(w.pushes.some((x) => /demande d'accès/.test(x.title)));
});

test('essai : e-mail ou téléphone, dix par jour au plus', () => {
  const w = setup();
  w.mails.length = 0;
  w.g.sendTestNotification(w.u, { channel: 'email' });
  assert.equal(w.mails.filter((m) => m.to === 'u@gmail.com').length, 1);
  w.g.sendTestNotification(w.u, { channel: 'push' });
  assert.equal(w.pushes.length, 1);
  assert.throws(() => w.g.sendTestNotification(w.u, { channel: 'sms' }), codeIs('VALIDATION'));
  for (let i = 0; i < 8; i++) w.g.sendTestNotification(w.u, { channel: 'email' });
  assert.throws(() => w.g.sendTestNotification(w.u, { channel: 'email' }), codeIs('LIMIT_REACHED'));
  w.http.handler = () => ({ status: 500, text: '' });
});

test('agenda : rappel à l\'heure choisie, piscines coupées absentes', () => {
  const w = setup();
  const { token } = w.g.getCalendarLink(w.u, false);
  assert.doesNotMatch(w.g.calendarFeed(w.u, token), /VALARM/);
  w.prefs(w.u, (p) => { p.calendar_alarm_hour = 9; });
  const ics = w.g.calendarFeed(w.u, token);
  assert.match(ics, /BEGIN:VALARM\r\nACTION:DISPLAY/);
  assert.match(ics, /TRIGGER:PT9H/);
  w.prefs(w.u, (p) => { p.muted_pools = [w.p.id]; });
  assert.doesNotMatch(w.g.calendarFeed(w.u, token), /BEGIN:VEVENT/);
});

test('relevé hors plage ancien : pas de répétition chaque jour ; plus de 5 alertes téléphone regroupées', () => {
  const w = setup();
  w.prefs(w.u, (p) => { p.alerts.value = { email: false, push: true, mode: 'now', level: 'orange' }; p.quiet_from = null; p.quiet_to = null; });
  w.measure({ ph: 8.4, orp: 400, cya: 120, ta: 200, ch: 900, phos: 900, cu: 1, fe: 1 });
  w.run();
  assert.equal(w.pushes.length, 5);
  assert.match(w.pushes[4].title, /\d+ autres alertes/);
  w.days(3);
  w.run();
  assert.equal(w.pushes.length, 5, 'le même relevé ne revient pas');
});
