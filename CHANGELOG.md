# Journal des versions

Toutes les évolutions notables du projet sont consignées ici.
Format : [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/), versions [SemVer](https://semver.org/lang/fr/).
Préfixes : `[web]` page, `[server]` Apps Script, `[schema]` structure des données.

## [Unreleased]

## [0.1.1] – 2026-12-14

### Ajouté
- [web] Page « Règles de confidentialité » (`confidentialite.html`), exigée par Google pour publier l'écran de connexion ; liens depuis la connexion et « À propos ».

## [0.1.0] – 2026-12-14

### Ajouté
- Outillage : version unique (`VERSION`), recopie automatique, contrôle des secrets, intégration continue et publication GitHub Pages.
- [server] Connexion Google vérifiée à chaque requête, comptes validés par le propriétaire (demande ou invitation), piscines (3 par compte par défaut), membres et rôles admin / utilisateur / lecture seule, journal d'audit.
- [schema] Schéma 1 : onglets `_meta`, `accounts`, `pools`, `members`, `audit` ; migrations automatiques avec sauvegarde préalable.
- Installation sans Node : `npm run bundle:gas` produit un fichier unique à copier-coller.
- [web] Page installable sur iPhone (logo, plein écran), connexion Google, demande d'accès, liste et création de piscines, membres et rôles, écran d'administration du propriétaire (demandes, comptes, invitations, piscines), versions page/serveur affichées.

### Sécurité
- Jeton Google vérifié côté serveur à chaque requête (audience, émetteur, expiration, e-mail vérifié) ; état du compte et rôle relus à chaque requête.
- Aucune clé dans le dépôt public : contrôle automatique (`check-secrets`) en local et en CI.
- Textes affichés échappés (protection contre l'injection de HTML).
- Valeurs écrites dans Google Sheets forcées en texte (aucune formule ni conversion), mise à jour cellule par cellule (pas d'écrasement entre requêtes simultanées), contenu HTML de confiance réservé aux gabarits internes.
- Une demande d'accès répétée n'envoie qu'un seul e-mail au propriétaire.
