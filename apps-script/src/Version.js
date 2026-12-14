var APP_VERSION = '0.1.1';
// Version de la structure du classeur (voir Schema.js).
var SCHEMA_VERSION = 2;

/** Compatibilité page ↔ serveur : même majeure (et même mineure tant qu'on est en 0.x). */
function isCompatible(clientVersion, serverVersion) {
  var c = String(clientVersion || '').split('.');
  var s = String(serverVersion || '').split('.');
  if (c.length !== 3 || s.length !== 3) return false;
  if (c[0] !== s[0]) return false;
  return c[0] !== '0' || c[1] === s[1];
}
