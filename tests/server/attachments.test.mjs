import { test } from 'node:test';
import assert from 'node:assert/strict';
import { world, OWNER, codeIs } from '../helpers/world.mjs';

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]).toString('base64');

function setup() {
  const w = world();
  w.g.touchLogin(w.as(OWNER));
  const owner = w.as(OWNER);
  const p = w.g.createPool(owner, { name: 'A', volume_m3: 48 });
  const q = w.g.createPool(owner, { name: 'B', volume_m3: 30 });
  w.g.inviteAccount(owner, 'r@gmail.com');
  w.g.inviteMember(owner, p.id, 'r@gmail.com', 'reader');
  return { ...w, owner, p, q, reader: w.as('r@gmail.com') };
}

test('upload then read returns the same bytes', () => {
  const { g, owner, p } = setup();
  const { id } = g.uploadAttachment(owner, p.id, { mime: 'image/jpeg', base64: JPEG, kind: 'pool_photo' });
  const r = g.getAttachment(owner, p.id, id);
  assert.equal(r.mime, 'image/jpeg');
  assert.equal(r.base64, JPEG);
});

test('a PDF or an unknown kind is refused', () => {
  const { g, owner, p } = setup();
  assert.throws(() => g.uploadAttachment(owner, p.id, { mime: 'application/pdf', base64: JPEG, kind: 'other' }), codeIs('VALIDATION'));
  assert.throws(() => g.uploadAttachment(owner, p.id, { mime: 'image/jpeg', base64: JPEG, kind: 'virus' }), codeIs('VALIDATION'));
});

test('an image over 5 MB is refused', () => {
  const { g, owner, p } = setup();
  const big = 'A'.repeat(Math.ceil(6 * 1024 * 1024 * 4 / 3));
  assert.throws(() => g.uploadAttachment(owner, p.id, { mime: 'image/jpeg', base64: big, kind: 'other' }), codeIs('VALIDATION'));
});

test('a reader cannot upload', () => {
  const { g, reader, p } = setup();
  assert.throws(() => g.uploadAttachment(reader, p.id, { mime: 'image/jpeg', base64: JPEG, kind: 'other' }), codeIs('FORBIDDEN'));
});

test('an attachment of another pool is NOT_FOUND', () => {
  const { g, owner, p, q } = setup();
  const { id } = g.uploadAttachment(owner, q.id, { mime: 'image/jpeg', base64: JPEG, kind: 'other' });
  assert.throws(() => g.getAttachment(owner, p.id, id), codeIs('NOT_FOUND'));
  assert.throws(() => g.setPoolPhoto(owner, p.id, id), codeIs('NOT_FOUND'));
});

test('setPoolPhoto shows in the pool details; equipment accepts a photo', () => {
  const { g, owner, p, reader } = setup();
  const { id } = g.uploadAttachment(owner, p.id, { mime: 'image/jpeg', base64: JPEG, kind: 'pool_photo' });
  g.setPoolPhoto(owner, p.id, id);
  assert.equal(g.getPoolDetails(reader, p.id).pool.photo_id, id);
  assert.equal(g.getAttachment(reader, p.id, id).base64, JPEG);
  assert.equal(g.setEquipment(owner, p.id, 'heat_pump', { subtype: 'reversible', details: { power_kw: 9 }, photo_id: id }).photo_id, id);
});

test('bytes that are not a JPEG or PNG are refused, whatever the declared mime', () => {
  const { g, owner, p } = setup();
  const gif = Buffer.from('GIF89a....').toString('base64');
  assert.throws(() => g.uploadAttachment(owner, p.id, { mime: 'image/jpeg', base64: gif, kind: 'other' }), codeIs('VALIDATION'));
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]).toString('base64');
  assert.throws(() => g.uploadAttachment(owner, p.id, { mime: 'image/jpeg', base64: png, kind: 'other' }), codeIs('VALIDATION'));
  assert.ok(g.uploadAttachment(owner, p.id, { mime: 'image/png', base64: png, kind: 'other' }).id);
});

test('a pool holds at most ATTACHMENT_MAX_PER_POOL images', () => {
  const { g, owner, p } = setup();
  for (let i = 0; i < g.ATTACHMENT_MAX_PER_POOL; i++) g.uploadAttachment(owner, p.id, { mime: 'image/jpeg', base64: JPEG, kind: 'other' });
  assert.throws(() => g.uploadAttachment(owner, p.id, { mime: 'image/jpeg', base64: JPEG, kind: 'other' }), codeIs('VALIDATION'));
});

test('each account may upload at most 60 MB of images per day', () => {
  const { g, owner, p, q, days } = setup();
  const big = Buffer.alloc(5_000_000, 1);
  big.set([0xff, 0xd8, 0xff, 0xe0]);
  const b64 = big.toString('base64');
  for (let i = 0; i < 12; i++) g.uploadAttachment(owner, i % 2 ? p.id : q.id, { mime: 'image/jpeg', base64: b64, kind: 'other' });
  assert.throws(() => g.uploadAttachment(owner, p.id, { mime: 'image/jpeg', base64: b64, kind: 'other' }), codeIs('VALIDATION'));
  days(1);
  assert.ok(g.uploadAttachment(owner, p.id, { mime: 'image/jpeg', base64: b64, kind: 'other' }).id);
});
