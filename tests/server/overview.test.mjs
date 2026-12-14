import { test } from 'node:test';
import assert from 'node:assert/strict';
import { world, OWNER, codeIs } from '../helpers/world.mjs';

function setup() {
  const w = world();
  const owner = w.as(OWNER);
  w.g.touchLogin(owner);
  const a = w.g.createPool(owner, { name: 'Maison', volume_m3: 48 });
  const b = w.g.createPool(owner, { name: 'Gîte', volume_m3: 30 });
  w.g.inviteAccount(owner, 'u@gmail.com');
  w.g.inviteMember(owner, b.id, 'u@gmail.com', 'user');
  return { ...w, a, b, owner, user: w.as('u@gmail.com') };
}

test('vue d\'ensemble : couleur la plus grave, valeurs clés, tâches, seulement mes piscines', () => {
  const w = setup();
  w.g.addMeasurement(w.owner, w.a.id, { source: 'manual', values: { ph: 7.9, temp: 24 } });
  w.g.addMeasurement(w.owner, w.b.id, { source: 'manual', values: { ph: 7.2 } });
  w.days(10);
  const all = w.g.poolsOverview(w.owner);
  assert.deepEqual([...all].map((p) => p.name), ['Maison', 'Gîte']);
  const m = all[0];
  assert.equal(m.worst, 'red');
  assert.equal(m.reds, 1);
  assert.equal(m.values.ph.value, 7.9);
  assert.equal(m.values.temp.value, 24);
  assert.ok(m.overdue >= 1, 'lavage du filtre en retard après 10 jours');
  assert.equal(all[1].worst, 'green');
  const mine = w.g.poolsOverview(w.user);
  assert.deepEqual([...mine].map((p) => [p.name, p.role]), [['Gîte', 'user']]);
});

test('export d\'une année : admin seul, tout le contenu, dans l\'ordre', () => {
  const w = setup();
  w.g.addMeasurement(w.owner, w.b.id, { source: 'manual', taken_at: '2026-03-02T10:00:00Z', values: { ph: 7.4 } });
  w.g.addMeasurement(w.owner, w.b.id, { source: 'manual', taken_at: '2026-01-02T10:00:00Z', values: { ph: 7.1 } });
  w.g.addMaintenance(w.owner, w.b.id, { type: 'filter_wash', taken_at: '2026-02-01T10:00:00Z' });
  assert.deepEqual([...w.g.poolYears(w.user, w.b.id)], [2026]);
  assert.throws(() => w.g.exportPoolYear(w.user, w.b.id, 2026), codeIs('FORBIDDEN'));
  assert.throws(() => w.g.exportPoolYear(w.owner, w.b.id, 'x'), codeIs('VALIDATION'));
  const e = w.g.exportPoolYear(w.owner, w.b.id, 2026);
  assert.deepEqual([...e.measurements].map((m) => m.values.ph), [7.1, 7.4]);
  assert.equal(e.maintenance.length, 1);
  assert.deepEqual([...w.g.exportPoolYear(w.owner, w.b.id, 2019).measurements], []);
});

test('sauvegarde : dossier daté, maître et classeurs récents, 12 gardées, propriétaire seul', () => {
  const w = setup();
  w.g.addMeasurement(w.owner, w.a.id, { source: 'manual', values: { ph: 7.2 } });
  const folders = [];
  for (let i = 0; i < 13; i++) folders.push({ id: 'old' + i, name: 'Hebdo 2026-0' + (1 + (i % 9)) + '-' + String(10 + i).padStart(2, '0') });
  folders.push({ id: 'mig', name: 'PoolMgmt-Data backup 2026-01-01' });
  const copies = [], trashed = [];
  const backups = {
    listFolders: () => folders.filter((f) => !trashed.includes(f.id)),
    createFolder: (name) => { folders.push({ id: 'new', name }); return 'new'; },
    copyMaster: (folder) => copies.push(['master', folder]),
    copy: (id, name, folder) => copies.push([name, folder]),
    trash: (id) => trashed.push(id),
  };
  assert.throws(() => w.g.backupNow({ ...w.user, backups }), codeIs('FORBIDDEN'));
  const r = w.g.backupNow({ ...w.owner, backups });
  assert.equal(r.folder, 'Hebdo 2026-12-14');
  assert.equal(r.files, 2);
  assert.deepEqual(copies[0], ['master', 'new']);
  assert.equal(r.removed, 2);
  assert.ok(!trashed.includes('new') && !trashed.includes('mig'));
});
