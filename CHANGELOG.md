# Journal des versions

Toutes les évolutions notables du projet sont consignées ici.
Format : [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/), versions [SemVer](https://semver.org/lang/fr/).
Préfixes : `[web]` page, `[server]` Apps Script, `[schema]` structure des données.

## [Unreleased]

### Ajouté
- Outillage : version unique (`VERSION`), recopie automatique, contrôle des secrets, intégration continue et publication GitHub Pages.
- [server] Connexion Google vérifiée à chaque requête, comptes validés par le propriétaire (demande ou invitation), piscines (3 par compte par défaut), membres et rôles admin / utilisateur / lecture seule, journal d'audit.
- [schema] Schéma 1 : onglets `_meta`, `accounts`, `pools`, `members`, `audit` ; migrations automatiques avec sauvegarde préalable.
- Installation sans Node : `npm run bundle:gas` produit un fichier unique à copier-coller.
- [web] Page installable sur iPhone (logo, plein écran), connexion Google, demande d'accès, liste et création de piscines, membres et rôles, écran d'administration du propriétaire (demandes, comptes, invitations, piscines), versions page/serveur affichées.
