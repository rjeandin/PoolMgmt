var ERROR_CODES = [
  'UNAUTHENTICATED', 'ACCOUNT_UNKNOWN', 'ACCOUNT_PENDING', 'ACCOUNT_REFUSED', 'ACCOUNT_SUSPENDED',
  'FORBIDDEN', 'NOT_FOUND', 'VALIDATION', 'LIMIT_REACHED', 'CONFLICT', 'UPDATE_REQUIRED', 'INTERNAL',
];

/** Erreur métier renvoyée telle quelle à la page ({code, message}). */
var AppError = class AppError extends Error {
  constructor(code, message) {
    super(message || code);
    this.name = 'AppError';
    this.code = code;
  }
};
