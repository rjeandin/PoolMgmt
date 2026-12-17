/* Notifications « Web Push » de l'application installée (iPhone iOS 16.4+, Android, ordinateur).
 * Le serveur envoie un signal vide signé (VAPID, ECDSA P-256 / SHA-256, RFC 8292) ; l'appareil récupère ensuite
 * le texte des alertes avec son jeton (pushInbox). Pas de chiffrement du contenu : il ne transite pas par le service push.
 * Clé privée dans les propriétés du script (VAPID_PRIVATE), jamais renvoyée à la page.
 */

var P256 = {
  p: BigInt('0xFFFFFFFF00000001000000000000000000000000FFFFFFFFFFFFFFFFFFFFFFFF'),
  n: BigInt('0xFFFFFFFF00000000FFFFFFFFFFFFFFFFBCE6FAADA7179E84F3B9CAC2FC632551'),
  gx: BigInt('0x6B17D1F2E12C4247F8BCE6E563A440F277037D812DEB33A0F4A13945D898C296'),
  gy: BigInt('0x4FE342E2FE1A7F9B8EE7EB4A7C0F9E162BCE33576B315ECECBB6406837BF51F5'),
};
var B0 = BigInt(0), B1 = BigInt(1), B2 = BigInt(2), B3 = BigInt(3), B4 = BigInt(4), B8 = BigInt(8);
// Services de notification acceptés (pas d'envoi vers une adresse quelconque).
var PUSH_HOSTS = /^(web\.push\.apple\.com|fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.notify\.windows\.com)$/;

function bmod(a, m) { var r = a % m; return r < B0 ? r + m : r; }
function binv(a, m) {
  var lm = B1, hm = B0, low = bmod(a, m), high = m;
  while (low > B1) { var r = high / low; var nm = hm - lm * r, nw = high - low * r; hm = lm; high = low; lm = nm; low = nw; }
  return bmod(lm, m);
}
function bytesToBig(b) { var h = '0x'; for (var i = 0; i < b.length; i++) h += (b[i] < 16 ? '0' : '') + b[i].toString(16); return b.length ? BigInt(h) : B0; }
function bigToBytes(x, len) {
  var h = x.toString(16); while (h.length < len * 2) h = '0' + h;
  var out = []; for (var i = 0; i < len; i++) out.push(parseInt(h.substr(i * 2, 2), 16)); return out;
}

/* Points en coordonnées jacobiennes [X, Y, Z] ; Z = 0 : point à l'infini. a = -3 pour P-256. */
function jDouble(P) {
  var p = P256.p, X = P[0], Y = P[1], Z = P[2];
  if (Y === B0 || Z === B0) return [B0, B1, B0];
  var delta = bmod(Z * Z, p), gamma = bmod(Y * Y, p), beta = bmod(X * gamma, p);
  var alpha = bmod(B3 * (X - delta) * (X + delta), p);
  var X3 = bmod(alpha * alpha - B8 * beta, p);
  var Z3 = bmod((Y + Z) * (Y + Z) - gamma - delta, p);
  var Y3 = bmod(alpha * (B4 * beta - X3) - B8 * gamma * gamma, p);
  return [X3, Y3, Z3];
}
function jAdd(P, Q) {
  var p = P256.p;
  if (P[2] === B0) return Q;
  if (Q[2] === B0) return P;
  var Z1s = bmod(P[2] * P[2], p), Z2s = bmod(Q[2] * Q[2], p);
  var U1 = bmod(P[0] * Z2s, p), U2 = bmod(Q[0] * Z1s, p);
  var S1 = bmod(P[1] * Z2s * Q[2], p), S2 = bmod(Q[1] * Z1s * P[2], p);
  if (U1 === U2) return S1 === S2 ? jDouble(P) : [B0, B1, B0];
  var H = bmod(U2 - U1, p), R = bmod(S2 - S1, p), H2 = bmod(H * H, p), H3 = bmod(H2 * H, p);
  var X3 = bmod(R * R - H3 - B2 * U1 * H2, p);
  var Y3 = bmod(R * (U1 * H2 - X3) - S1 * H3, p);
  return [X3, Y3, bmod(H * P[2] * Q[2], p)];
}
function jMul(k, P) {
  var R = [B0, B1, B0];
  var bits = k.toString(2);
  for (var i = 0; i < bits.length; i++) { R = jDouble(R); if (bits[i] === '1') R = jAdd(R, P); }
  return R;
}
function jAffine(P) {
  var p = P256.p, zi = binv(P[2], p), zi2 = bmod(zi * zi, p);
  return [bmod(P[0] * zi2, p), bmod(P[1] * zi2 * zi, p)];
}
function p256Public(d) { var A = jAffine(jMul(d, [P256.gx, P256.gy, B1])); return [4].concat(bigToBytes(A[0], 32), bigToBytes(A[1], 32)); }

/** Signature ECDSA P-256 / SHA-256, nonce déterministe (RFC 6979). Renvoie r||s (64 octets). */
function p256Sign(crypto, d, msg) {
  var n = P256.n, h1 = crypto.sha256(msg), e = bmod(bytesToBig(h1), n);
  var x = bigToBytes(d, 32), h = bigToBytes(e, 32);
  var V = [], K = [], i;
  for (i = 0; i < 32; i++) { V.push(1); K.push(0); }
  K = crypto.hmacSha256(K, V.concat([0], x, h)); V = crypto.hmacSha256(K, V);
  K = crypto.hmacSha256(K, V.concat([1], x, h)); V = crypto.hmacSha256(K, V);
  for (;;) {
    V = crypto.hmacSha256(K, V);
    var k = bytesToBig(V);
    if (k >= B1 && k < n) {
      var r = bmod(jAffine(jMul(k, [P256.gx, P256.gy, B1]))[0], n);
      if (r !== B0) {
        var s = bmod(binv(k, n) * (e + r * d), n);
        if (s !== B0) return bigToBytes(r, 32).concat(bigToBytes(s, 32));
      }
    }
    K = crypto.hmacSha256(K, V.concat([0])); V = crypto.hmacSha256(K, V);
  }
}

var B64URL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
function b64url(bytes) {
  var out = '', i;
  for (i = 0; i + 2 < bytes.length; i += 3) {
    var t = (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2];
    out += B64URL[(t >> 18) & 63] + B64URL[(t >> 12) & 63] + B64URL[(t >> 6) & 63] + B64URL[t & 63];
  }
  if (bytes.length - i === 1) { var a = bytes[i] << 16; out += B64URL[(a >> 18) & 63] + B64URL[(a >> 12) & 63]; }
  else if (bytes.length - i === 2) { var b = (bytes[i] << 16) | (bytes[i + 1] << 8); out += B64URL[(b >> 18) & 63] + B64URL[(b >> 12) & 63] + B64URL[(b >> 6) & 63]; }
  return out;
}
function utf8Bytes(s) { var e = unescape(encodeURIComponent(s)), out = []; for (var i = 0; i < e.length; i++) out.push(e.charCodeAt(i)); return out; }
function hexOf(bytes) { return bytes.map(function (b) { return (b < 16 ? '0' : '') + b.toString(16); }).join(''); }

/** Paire de clés VAPID de l'installation, créée au premier besoin. */
function vapidKeys(ctx) {
  var d = ctx.secrets.get('VAPID_PRIVATE');
  if (!d) {
    var dn = bmod(bytesToBig(ctx.crypto.sha256(ctx.crypto.random(32))), P256.n - B1) + B1;
    ctx.secrets.set('VAPID_PRIVATE', dn.toString(16));
    ctx.secrets.set('VAPID_PUBLIC', b64url(p256Public(dn)));
    d = ctx.secrets.get('VAPID_PRIVATE');
  }
  var dBig = BigInt('0x' + d);
  var pub = ctx.secrets.get('VAPID_PUBLIC') || b64url(p256Public(dBig));
  return { d: dBig, pub: pub };
}

/** En-tête Authorization VAPID pour l'origine du service push. */
function vapidAuth(ctx, endpoint) {
  var keys = vapidKeys(ctx);
  var m = /^(https:\/\/[^/]+)/.exec(endpoint);
  var head = b64url(utf8Bytes(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  var sub = /^https:\/\//.test(ctx.config.appUrl || '') ? ctx.config.appUrl : 'mailto:poolmgmt@example.invalid';
  var claims = b64url(utf8Bytes(JSON.stringify({ aud: m[1], exp: Math.floor(ctx.now().getTime() / 1000) + 12 * 3600, sub: sub })));
  var sig = p256Sign(ctx.crypto, keys.d, utf8Bytes(head + '.' + claims));
  return 'vapid t=' + head + '.' + claims + '.' + b64url(sig) + ', k=' + keys.pub;
}

function validPushEndpoint(url) {
  var m = /^https:\/\/([^/:?#]+)\//.exec(String(url || ''));
  return !!m && String(url).length < 1000 && PUSH_HOSTS.test(m[1].toLowerCase());
}

/** Signal vide vers un appareil ; renvoie le code HTTP (201 attendu ; 404/410 : abonnement expiré). */
function sendWebPush(ctx, endpoint) {
  if (!validPushEndpoint(endpoint)) return 0;
  var res = ctx.http.fetch(endpoint, { method: 'post', headers: { Authorization: vapidAuth(ctx, endpoint), TTL: '86400', Urgency: 'normal' } });
  return res.status;
}

/* ---------- Appareils (une ligne par appareil abonné) ---------- */

var PUSH_INBOX_MAX = 20;
var PUSH_DEVICES_MAX = 10;

function getPushKey(ctx) { requireApproved(ctx); return { public_key: vapidKeys(ctx).pub }; }

function myPushDevices(ctx, email) { return ctx.store.select('push_devices', function (x) { return x.email === email; }); }

function pushDeviceView(x, thisHash) { return { id: x.id, label: String(x.label || ''), created_at: x.created_at, last_ok: x.last_ok || '', this_device: !!thisHash && x.token_hash === thisHash }; }

var PUSH_TOKEN_RE = /^[a-f0-9]{32,64}$/;
function pushTokenHash(ctx, token) { return typeof token === 'string' && PUSH_TOKEN_RE.test(token) ? hexOf(ctx.crypto.sha256(utf8Bytes(token))) : ''; }

/** Appareils de la personne ; « this_device » marque celui dont la page a donné le jeton. */
function listPushDevices(ctx, payload) {
  var a = requireApproved(ctx);
  var h = pushTokenHash(ctx, payload && payload.token);
  return myPushDevices(ctx, a.email).map(function (x) { return pushDeviceView(x, h); });
}

function savePushDevice(ctx, payload) {
  var a = requireApproved(ctx);
  var p = payload || {};
  check(validPushEndpoint(p.endpoint), 'Service de notification non reconnu');
  var hash = pushTokenHash(ctx, p.token);
  check(hash, 'Jeton d\'appareil invalide');
  var label = String(p.label || 'Appareil').slice(0, 60);
  var mine = myPushDevices(ctx, a.email);
  // Même abonnement, ou même appareil (même jeton) réabonné : on met la ligne à jour au lieu d'en créer une.
  var same = mine.filter(function (x) { return x.endpoint === p.endpoint; })[0] || mine.filter(function (x) { return x.token_hash === hash; })[0];
  if (same) {
    ctx.store.update('push_devices', same.id, touched(ctx, { token_hash: hash, label: label, endpoint: String(p.endpoint) }));
    mine.forEach(function (x) { if (x.id !== same.id && x.token_hash === hash) ctx.store.update('push_devices', x.id, { deleted: true, token_hash: '', inbox: '[]' }); });
    return pushDeviceView(ctx.store.select('push_devices', function (x) { return x.id === same.id; })[0], hash);
  }
  if (mine.length >= PUSH_DEVICES_MAX) throw new AppError('LIMIT_REACHED', 'Dix appareils au plus : retirez-en un d\'abord.');
  var row = newRow(ctx, { email: a.email, endpoint: String(p.endpoint), token_hash: hash, label: label, inbox: '[]', last_ok: '' });
  ctx.store.insert('push_devices', row);
  audit(ctx, 'push.device', a.email, label);
  return pushDeviceView(row, hash);
}

function deletePushDevice(ctx, payload) {
  var a = requireApproved(ctx);
  var x = myPushDevices(ctx, a.email).filter(function (d) { return d.id === (payload && payload.id); })[0];
  if (!x) throw new AppError('NOT_FOUND', 'Appareil introuvable');
  ctx.store.update('push_devices', x.id, touched(ctx, { deleted: true, token_hash: '', inbox: '[]' }));
  return true;
}

/** Dépose les alertes dans la boîte de chaque appareil de la personne et lui envoie un signal. */
function deliverApp(ctx, email, msgs) {
  var n = 0;
  myPushDevices(ctx, email).forEach(function (dv) {
    var inbox = parseJsonField(dv.inbox) || [];
    msgs.forEach(function (m) { inbox.push({ title: String(m.title).slice(0, 200), body: String(m.text || '').slice(0, 1000), at: nowIso(ctx) }); });
    inbox = inbox.slice(-PUSH_INBOX_MAX);
    var status = 0;
    try { status = sendWebPush(ctx, dv.endpoint); } catch (e) { console.error('Web Push : ' + (e && e.message)); }
    if (status === 404 || status === 410) { ctx.store.update('push_devices', dv.id, { deleted: true, token_hash: '', inbox: '[]' }); return; }
    var okSend = status >= 200 && status < 300;
    // Échec passager (réseau, 429, 5xx) : on garde les alertes pour le prochain signal ; refus définitif : on ne les empile pas.
    var transient = status === 0 || status === 429 || status >= 500;
    if (okSend) ctx.store.update('push_devices', dv.id, { inbox: JSON.stringify(inbox), last_ok: nowIso(ctx) });
    else if (transient) ctx.store.update('push_devices', dv.id, { inbox: JSON.stringify(inbox) });
    if (okSend) n++;
  });
  return n;
}

/** Appelé par l'appareil (sans connexion Google) quand un signal arrive : ses alertes en attente, puis boîte vidée. */
// Lecture sans verrou ; le verrou (withLock) n'est pris que s'il y a une boîte à vider.
function pushInbox(ctx, payload, withLock) {
  var hash = pushTokenHash(ctx, payload && payload.token);
  if (!hash) return { messages: [] };
  var find = function () { return ctx.store.select('push_devices', function (x) { return x.token_hash === hash; })[0]; };
  var dv = find();
  if (!dv || !(parseJsonField(dv.inbox) || []).length) return { messages: [] };
  var take = function () {
    var cur = find();
    var inbox = cur ? parseJsonField(cur.inbox) || [] : [];
    if (inbox.length) ctx.store.update('push_devices', cur.id, { inbox: '[]' });
    return inbox;
  };
  var inbox = withLock ? withLock(take) : take();
  return { messages: inbox.map(function (m) { return { title: String(m.title || ''), body: String(m.body || '') }; }) };
}
function isPushToken(t) { return typeof t === 'string' && PUSH_TOKEN_RE.test(t); }
