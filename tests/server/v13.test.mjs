import { test } from 'node:test';
import assert from 'node:assert/strict';
import { world, OWNER, codeIs } from '../helpers/world.mjs';

test('restart guide progress: users may tick steps, readers may not; values are validated', () => {
  const w = world();
  const { g } = w;
  g.touchLogin(w.as(OWNER));
  const p = g.createPool(w.as(OWNER), { name: 'Desjoyaux', volume_m3: 48 });
  g.inviteAccount(w.as(OWNER), 'u@gmail.com');
  g.inviteMember(w.as(OWNER), p.id, 'u@gmail.com', 'user');
  g.inviteAccount(w.as(OWNER), 'r@gmail.com');
  g.inviteMember(w.as(OWNER), p.id, 'r@gmail.com', 'reader');
  const user = w.as('u@gmail.com');
  assert.equal(JSON.stringify(g.getPoolDetails(user, p.id).pool.restart_progress), '{"started":"","done":[]}');
  const r = g.setRestartProgress(user, p.id, { started: '2026-12-14', done: ['cover', 'level', 'cover'] });
  assert.equal(JSON.stringify(r), '{"started":"2026-12-14","done":["cover","level"]}');
  assert.equal(JSON.stringify(g.getPoolDetails(w.as(OWNER), p.id).pool.restart_progress.done), '["cover","level"]');
  assert.throws(() => g.setRestartProgress(w.as('r@gmail.com'), p.id, { done: [] }), codeIs('FORBIDDEN'));
  assert.throws(() => g.setRestartProgress(user, p.id, { done: ['<b>'] }), codeIs('VALIDATION'));
  assert.throws(() => g.setRestartProgress(user, p.id, { started: 'demain', done: [] }), codeIs('VALIDATION'));
  assert.equal(JSON.stringify(g.setRestartProgress(user, p.id, { started: '', done: [] })), '{"started":"","done":[]}');
});
