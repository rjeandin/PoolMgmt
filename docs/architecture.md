# Architecture

```
iPhone / navigateur
  └─ Page web statique (web/, GitHub Pages)
       ├─ Google Identity Services → jeton d'identité (1 h)
       └─ POST text/plain {action, payload, idToken, clientVersion}
              ↓
         Apps Script Web App (apps-script/src, exécuté en tant que propriétaire)
              ├─ Api.handle : version → compatibilité → jeton → compte → action
              ├─ Store → Google Sheets « PoolMgmt-Data » (dossier Drive PoolMgmt)
              │    └─ un classeur par piscine et par année pour les mesures, traitements, entretien
              ├─ Drive : images, sauvegardes (backups/), exports
              ├─ UrlFetch : Open-Meteo (estimation de remise en service), iopool, Gemini / Claude
              └─ MailApp (demandes d'accès, invitations, rappels, alertes)
  La page appelle aussi Open-Meteo directement (météo et géocodage, sans clé).

Déclencheurs : dailyDigest (quotidien), hourlyIopool (horaire), weeklyBackup (hebdomadaire).
```

## Modules du serveur (apps-script/src)

| Fichier | Rôle |
|---|---|
| `Main.js` | Points d'entrée (doGet, doPost, déclencheurs, setup), contexte `ctx` relié aux services Google |
| `Api.js` | Table des actions, contrôle de version, emballage des réponses (sans secrets) |
| `Auth.js`, `Accounts.js` | Jeton Google, comptes et validation par le propriétaire |
| `Pools.js`, `Members.js` | Piscines, paramètres, membres et rôles |
| `Measurements.js`, `Journal.js`, `Ranges.js` | Mesures, traitements, entretien, plages et couleurs |
| `Partitions.js`, `SheetStore.js`, `MemoryStore.js`, `Schema.js` | Stockage, classeurs annuels, migrations |
| `Equipment.js`, `Products.js`, `Attachments.js` | Équipements datés, catalogue, images |
| `Tasks.js` | Tâches, résumé quotidien, agenda iCalendar |
| `Season.js` | Saisons, estimation et alertes de remise en service |
| `Iopool.js` | Sonde iopool |
| `Ai.js`, `Prompts.js` | IA (Gemini, Claude), plafonds, consignes |
| `Overview.js` | Vue d'ensemble des piscines, export, sauvegardes |

## Une requête, pas à pas

1. La page envoie l'action avec le jeton Google et sa version (`web/js/api.js`).
2. `handle` refuse une page de version incompatible (`UPDATE_REQUIRED`).
3. `verifyIdToken` fait vérifier le jeton par Google (`tokeninfo`) puis contrôle audience (= notre ID client), émetteur, expiration, e-mail vérifié. Résultat gardé 5 min en cache (clé = empreinte SHA-256 du jeton).
4. `touchLogin` charge le compte ; `requireApproved` exige l'état `approved` — **relu à chaque requête**, donc une suspension est immédiate.
5. L'action vérifie le rôle sur la piscine (`requirePoolRole`) ou le statut de propriétaire (`requireOwner`).
6. Écritures sous verrou (`LockService`, 10 s). Toute action sensible est consignée dans `audit`.
7. Une erreur métier renvoie `{code, message}` ; toute autre erreur renvoie `INTERNAL` sans détail (trace dans les journaux Apps Script).

## Pourquoi « Tout le monde » sur la Web App ?

La page appelle le serveur avec `fetch` depuis un autre domaine : Apps Script ne peut pas y exiger une session Google. L'accès est donc ouvert au niveau du déploiement et **fermé dans le code** : sans jeton Google valide pour notre ID client, et sans compte validé par le propriétaire, aucune donnée n'est lue ni écrite.

## Secrets

Uniquement dans les propriétés du script (voir [exploitation](exploitation.md)). Le dépôt est public ; `npm run check-secrets` et la CI refusent clés et fichiers interdits.

## Tests

- Le code serveur est du JS pur qui reçoit un contexte `ctx` (store, horloge, e-mail, configuration) : il est testé sous Node avec `MemoryStore` et une imitation de Google Sheets (`tests/helpers`).
- `Main.js` (seul fichier qui touche aux services Google) n'est pas testé sous Node : à vérifier après chaque déploiement en ouvrant la page.
- La page est testée dans Chromium avec un serveur et un Google simulés (`tests/e2e`).

## Passage à l'échelle

Les tables volumineuses (mesures, traitements, entretien) sont rangées dans un classeur par piscine et par année (`Partitions.js`) ; le classeur principal ne garde que les comptes, piscines, paramètres, tâches et les dernières valeurs (`latest_values`), si bien que l'accueil et la vue d'ensemble ne lisent jamais l'historique. Une année de mesures iopool horaires fait environ 9 000 lignes, bien en dessous des limites de Google Sheets.
