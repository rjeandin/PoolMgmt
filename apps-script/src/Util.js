function uuid() {
  if (typeof Utilities !== 'undefined') return Utilities.getUuid().toLowerCase();
  return crypto.randomUUID();
}

function nowIso(ctx) {
  return ctx.now().toISOString();
}

function normalizeEmail(s) {
  return String(s == null ? '' : s).trim().toLowerCase();
}

function isValidEmail(s) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(s || ''));
}

/** Lève VALIDATION si la condition est fausse. */
function check(cond, message) {
  if (!cond) throw new AppError('VALIDATION', message);
}
