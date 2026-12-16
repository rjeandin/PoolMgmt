var APP_VERSION = '1.4.0';
// Version de la structure du classeur (voir Schema.js).
var SCHEMA_VERSION = 11;

/** Compatibilité page ↔ serveur : même majeure et même mineure (les deux sont publiés ensemble ; une page plus récente appellerait des actions inconnues). */
function isCompatible(clientVersion, serverVersion) {
  var c = String(clientVersion || '').split('.');
  var s = String(serverVersion || '').split('.');
  if (c.length !== 3 || s.length !== 3) return false;
  if (c[0] !== s[0]) return false;
  return c[1] === s[1];
}
