var GOOGLE_ISSUERS = ['accounts.google.com', 'https://accounts.google.com'];

/**
 * Vérifie un jeton d'identité Google via le point tokeninfo de Google
 * (signature contrôlée par Google), puis audience, émetteur, expiration et e-mail vérifié.
 * opts = {fetchJson(url) → {status, body}, clientId, now() → Date}
 */
function verifyIdToken(idToken, opts) {
  var fail = function (why) { throw new AppError('UNAUTHENTICATED', 'Connexion requise (' + why + ')'); };
  if (!idToken || typeof idToken !== 'string') fail('jeton absent');
  var res = opts.fetchJson('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(idToken));
  if (!res || res.status !== 200 || !res.body) fail('jeton refusé');
  var t = res.body;
  if (!opts.clientId || t.aud !== opts.clientId) fail('audience');
  if (GOOGLE_ISSUERS.indexOf(t.iss) < 0) fail('émetteur');
  if (!(Number(t.exp) > opts.now().getTime() / 1000)) fail('jeton expiré');
  if (!(t.email_verified === true || t.email_verified === 'true')) fail('e-mail non vérifié');
  var email = normalizeEmail(t.email);
  if (!isValidEmail(email)) fail('e-mail');
  return { email: email, name: t.name || '' };
}
