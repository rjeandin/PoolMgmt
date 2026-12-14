// Photos et images (spec § 6.12). Les octets vivent dans le Drive via ctx.files.
var ATTACHMENT_KINDS = ['pool_photo', 'equipment_photo', 'measurement_photo', 'other'];
var ATTACHMENT_MIMES = ['image/jpeg', 'image/png'];
var ATTACHMENT_MAX_BYTES = 5 * 1024 * 1024;
var ATTACHMENT_MAX_PER_POOL = 200;
var ATTACHMENT_MAX_BYTES_PER_DAY = 60 * 1024 * 1024;
// Débuts de fichier attendus (en base64) : JPEG FF D8 FF, PNG 89 50 4E 47.
var ATTACHMENT_MAGIC = { 'image/jpeg': '/9j/', 'image/png': 'iVBORw0KGgo' };

function uploadAttachment(ctx, poolId, payload) {
  requirePoolRole(ctx, poolId, 'user');
  var p = payload || {};
  check(ATTACHMENT_MIMES.indexOf(p.mime) >= 0, 'Seules les images JPEG et PNG sont acceptées');
  check(ATTACHMENT_KINDS.indexOf(p.kind) >= 0, 'Type de pièce jointe inconnu');
  check(typeof p.base64 === 'string' && /^[A-Za-z0-9+/=]+$/.test(p.base64), 'Image illisible');
  var size = Math.floor(p.base64.length * 3 / 4);
  check(size <= ATTACHMENT_MAX_BYTES, 'Image trop lourde (5 Mo au maximum)');
  check(p.base64.indexOf(ATTACHMENT_MAGIC[p.mime]) === 0, 'Le fichier n\'est pas une image ' + (p.mime === 'image/png' ? 'PNG' : 'JPEG'));
  var count = ctx.store.select('attachments', function (x) { return x.pool_id === poolId; }).length;
  var today = nowIso(ctx).slice(0, 10);
  var used = 0;
  ctx.store.select('attachments', function (x) { return x.created_by === ctx.actor && String(x.created_at).slice(0, 10) === today; })
    .forEach(function (x) { used += Number(x.size) || 0; });
  check(used + size <= ATTACHMENT_MAX_BYTES_PER_DAY, 'Volume d\'images du jour atteint (60 Mo) : réessayez demain');
  check(count < ATTACHMENT_MAX_PER_POOL, 'Nombre maximal d\'images atteint pour cette piscine (' + ATTACHMENT_MAX_PER_POOL + ')');
  var id = ctx.uuid();
  var fileId = ctx.files.save(poolId, id + (p.mime === 'image/png' ? '.png' : '.jpg'), p.mime, p.base64);
  ctx.store.insert('attachments', newRow(ctx, {
    id: id, pool_id: poolId, file_id: fileId, mime: p.mime, size: size, kind: p.kind,
    linked_table: String(p.linked_table || '').slice(0, 40), linked_id: String(p.linked_id || '').slice(0, 40),
  }));
  audit(ctx, 'attachment.upload', poolId, id);
  return { id: id };
}

function findAttachment(ctx, poolId, id) {
  var a = ctx.store.select('attachments', function (x) { return x.id === id && x.pool_id === poolId; })[0];
  if (!a) throw new AppError('NOT_FOUND', 'Image introuvable');
  return a;
}

function getAttachment(ctx, poolId, id) {
  requirePoolRole(ctx, poolId, 'reader');
  var a = findAttachment(ctx, poolId, id);
  var f = ctx.files.read(a.file_id);
  return { mime: a.mime, base64: f.base64 };
}

function setPoolPhoto(ctx, poolId, attachmentId) {
  requirePoolRole(ctx, poolId, 'admin');
  findAttachment(ctx, poolId, attachmentId);
  ctx.store.update('pools', poolId, touched(ctx, { photo_id: attachmentId }));
  audit(ctx, 'pool.photo', poolId, attachmentId);
  return true;
}
