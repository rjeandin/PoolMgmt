/** Journal des actions sensibles (jamais de secret dans `details`). */
function audit(ctx, action, target, details) {
  ctx.store.insert('audit', {
    id: ctx.uuid(), at: nowIso(ctx), actor: ctx.actor || '', action: action, target: target || '', details: details || '',
  });
}

/** Champs communs d'une nouvelle ligne. */
function newRow(ctx, fields) {
  var at = nowIso(ctx);
  return Object.assign({ id: ctx.uuid(), created_at: at, created_by: ctx.actor || '', updated_at: at, updated_by: ctx.actor || '', deleted: false }, fields);
}

/** Champs de modification. */
function touched(ctx, patch) {
  return Object.assign({ updated_at: nowIso(ctx), updated_by: ctx.actor || '' }, patch);
}
