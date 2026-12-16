import { test } from 'node:test';
import assert from 'node:assert/strict';
import { world, OWNER, codeIs } from '../helpers/world.mjs';

function setup() {
  const w = world('2026-06-15T10:00:00Z');
  const owner = w.as(OWNER);
  w.g.touchLogin(owner);
  const p = w.g.createPool(owner, { name: 'Maison', volume_m3: 48 });
  w.g.inviteAccount(owner, 'u@gmail.com');
  w.g.inviteMember(owner, p.id, 'u@gmail.com', 'user');
  const task = (type) => w.g.listTasks(w.as(OWNER), p.id).find((t) => t.type === type);
  return { ...w, owner, p, u: w.as('u@gmail.com'), task };
}

test('a new pool gets default tasks, due from today', () => {
  const { g, owner, p, task } = setup();
  const list = g.listTasks(owner, p.id);
  assert.ok(list.length >= 6);
  assert.equal(task('filter_wash').every_days, 7);
  assert.equal(task('filter_wash').next_due, '2026-06-22');
  assert.equal(task('filter_wash').status, 'ok');
});

test('completing a task logs maintenance and moves the due date', () => {
  const { g, u, p, task, clock } = setup();
  clock.t = new Date('2026-06-25T10:00:00Z');
  assert.equal(task('filter_wash').status, 'overdue');
  g.completeTask(u, p.id, task('filter_wash').id, {});
  assert.equal(task('filter_wash').next_due, '2026-07-02');
  assert.equal(task('filter_wash').status, 'ok');
  assert.equal(g.listJournal(u, p.id, {}).maintenance[0].type, 'filter_wash');
});

test('a maintenance entry of the same type, or a measurement, advances the task', () => {
  const { g, u, p, task } = setup();
  g.addMaintenance(u, p.id, { type: 'baskets', taken_at: '2026-06-14T18:00:00Z' });
  assert.equal(task('baskets').next_due, '2026-06-21');
  g.addMeasurement(u, p.id, { source: 'spintouch', values: { ph: 7.2 } });
  assert.equal(task('full_analysis').last_done, '2026-06-15');
});

test('winter suspends in-season tasks and enables winter ones', () => {
  const { g, owner, p, task, clock } = setup();
  g.updatePool(owner, p.id, { season_state: 'winter' });
  clock.t = new Date('2026-07-30T10:00:00Z');
  assert.equal(task('filter_wash').status, 'suspended');
  assert.notEqual(task('measure').status, 'suspended');
  assert.throws(() => g.updatePool(owner, p.id, { season_state: 'party' }), codeIs('VALIDATION'));
});

test('admins edit tasks with days or weekdays; users cannot', () => {
  const { g, owner, u, p } = setup();
  assert.throws(() => g.saveTask(u, p.id, { title: 'Robot', type: 'robot', weekdays: [1, 4], season: 'in_service', email: false, enabled: true }), codeIs('FORBIDDEN'));
  assert.throws(() => g.saveTask(owner, p.id, { title: 'X', type: 'robot', season: 'in_service' }), codeIs('VALIDATION'));
  const t = g.saveTask(owner, p.id, { title: 'Robot', type: 'robot', weekdays: [1, 4], season: 'in_service', email: false, enabled: true });
  assert.equal(t.next_due, '2026-06-18');
  g.deleteTask(owner, p.id, t.id);
  assert.ok(!g.listTasks(owner, p.id).some((x) => x.id === t.id));
});

test('morning summary: one e-mail per member listing overdue tasks with e-mail on', () => {
  const { g, owner, p, task, mails, clock } = setup();
  const t = task('filter_wash');
  g.saveTask(owner, p.id, { ...t, email: true });
  clock.t = new Date('2026-06-25T06:00:00Z');
  const n = g.runDailyDigest(owner);
  assert.equal(n, 2);
  const m = mails.find((x) => x.to === 'u@gmail.com' && /résumé du jour/.test(x.subject));
  assert.match(m.body, /Maison/);
  assert.match(m.body, /Lavage du filtre/);
  assert.doesNotMatch(m.body, /paniers/);
});

test('calendar feed: valid iCalendar for the token owner only', () => {
  const { g, u, p } = setup();
  const { token } = g.getCalendarLink(u, false);
  assert.match(token, /^[a-f0-9]{32}$/);
  assert.equal(g.getCalendarLink(u, false).token, token);
  const ics = g.calendarFeed(u, token);
  assert.match(ics, /^BEGIN:VCALENDAR\r\n/);
  assert.match(ics, /SUMMARY:Maison – Lavage du filtre/);
  assert.match(ics, /RRULE:FREQ=DAILY;INTERVAL=7/);
  assert.match(ics, /DTSTART;VALUE=DATE:20260622/);
  assert.match(ics, /END:VCALENDAR\r\n$/);
  const renewed = g.getCalendarLink(u, true).token;
  assert.notEqual(renewed, token);
  assert.equal(g.calendarFeed(u, token), null);
  assert.equal(g.calendarFeed(u, ''), null);
});

test('editing a task keeps its due date unless the period changes', () => {
  const { g, owner, p, task, clock } = setup();
  clock.t = new Date('2026-06-30T10:00:00Z');
  const t = task('filter_wash');
  assert.equal(t.status, 'overdue');
  g.saveTask(owner, p.id, { ...t, email: true });
  assert.equal(task('filter_wash').status, 'overdue');
  g.saveTask(owner, p.id, { ...t, every_days: 3 });
  assert.equal(task('filter_wash').next_due, '2026-06-18');
});

test('a weekday task done the day before counts from the planned day', () => {
  const { g, owner, u, p, clock } = setup();
  const t = g.saveTask(owner, p.id, { title: 'Robot', type: 'robot', weekdays: [1], season: 'always', email: false, enabled: true });
  assert.equal(t.next_due, '2026-06-22');
  clock.t = new Date('2026-06-21T10:00:00Z');
  g.completeTask(u, p.id, t.id, {});
  assert.equal(g.listTasks(owner, p.id).find((x) => x.id === t.id).next_due, '2026-06-29');
});

test('back to service reschedules in-season tasks from today', () => {
  const { g, owner, p, task, clock } = setup();
  g.updatePool(owner, p.id, { season_state: 'winter' });
  clock.t = new Date('2027-04-01T10:00:00Z');
  g.updatePool(owner, p.id, { season_state: 'in_service' });
  assert.equal(task('filter_wash').next_due, '2027-04-08');
  assert.equal(task('filter_wash').status, 'ok');
});

test('calendar tokens never leave the server except through getCalendarLink', () => {
  const { g, owner, u } = setup();
  g.getCalendarLink(u, false);
  const res = g.handle({ action: 'listAccounts', payload: {}, clientVersion: g.APP_VERSION, idToken: 'x' }, owner, { verify: () => ({ email: OWNER }) });
  assert.equal(res.ok, true);
  assert.ok(!JSON.stringify(res).includes('calendar_token'));
});

test('iCalendar text escapes semicolons and bare carriage returns; titles reject control characters', () => {
  const { g, owner, u, p } = setup();
  assert.equal(g.icsText('a;b\rc,d'), 'a\\;b\\nc\\,d');
  assert.throws(() => g.saveTask(owner, p.id, { title: 'x\rURL:evil', type: 'brush', every_days: 7, season: 'always' }), codeIs('VALIDATION'));
  assert.throws(() => g.listJournal(u, p.id, { from: 'nope' }), codeIs('VALIDATION'));
});
