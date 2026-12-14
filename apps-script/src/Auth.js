var GOOGLE_ISSUERS = ['accounts.google.com', 'https://accounts.google.com'];

/**
 * Vérifie un jeton d'identité Google via le point tokeninfo de Google
 * (signature contrôlée par Google), puis audience, émetteur, expiration et e-mail vérifié.
 * opts = {fetchJson(url) → {status, body}, clientId, now() → Date}
 */
/** Forme JWT, audience, émetteur et expiration lus localement. Renvoie la raison du refus, ou '' si plausible. */
function preCheckIdToken(idToken, clientId, now) {
  if (idToken.length > 4096) return 'jeton trop long';
  var parts = idToken.split('.');
  if (parts.length !== 3 || !parts.every(function (x) { return /^[A-Za-z0-9_-]+$/.test(x); })) return 'jeton mal formé';
  var t;
  try { t = JSON.parse(base64UrlDecode(parts[1])); } catch (e) { return 'jeton illisible'; }
  if (!t || typeof t !== 'object') return 'jeton illisible';
  if (!clientId || t.aud !== clientId) return 'audience';
  if (GOOGLE_ISSUERS.indexOf(t.iss) < 0) return 'émetteur';
  if (!(Number(t.exp) > now.getTime() / 1000)) return 'jeton expiré';
  return '';
}

var B64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
/** Décodage base64url → texte UTF-8, sans dépendre d'Apps Script (testable). */
function base64UrlDecode(s) {
  var bytes = [], buf = 0, bits = 0;
  for (var i = 0; i < s.length; i++) {
    var v = B64_CHARS.indexOf(s.charAt(i));
    if (v < 0) throw new Error('base64');
    buf = (buf << 6) | v; bits += 6;
    if (bits >= 8) { bits -= 8; bytes.push((buf >> bits) & 0xff); }
  }
  var out = '';
  for (var j = 0; j < bytes.length; j++) out += '%' + ('0' + bytes[j].toString(16)).slice(-2);
  return decodeURIComponent(out);
}

function verifyIdToken(idToken, opts) {
  var fail = function (why) { throw new AppError('UNAUTHENTICATED', 'Connexion requise (' + why + ')'); };
  if (!idToken || typeof idToken !== 'string') fail('jeton absent');
  // Contrôle local avant tout appel à Google : un jeton fantaisiste ne consomme pas le quota d'appels sortants.
  var pre = preCheckIdToken(idToken, opts.clientId, opts.now());
  if (pre) fail(pre);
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
