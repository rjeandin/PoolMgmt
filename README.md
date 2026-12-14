# PoolMgmt

Suivi de piscine sur téléphone : mesures, traitements, entretien, conseils, météo, saisons.
Plusieurs piscines, plusieurs utilisateurs (connexion Google), données stockées dans **votre** Google Drive.

- Version actuelle : voir [`VERSION`](VERSION) et le [journal des versions](CHANGELOG.md).
- Cahier des charges : [`docs/superpowers/specs/`](docs/superpowers/specs/).
- Fonctionnement : [architecture](docs/architecture.md), [modèle de données](docs/modele-donnees.md), [exploitation](docs/exploitation.md) (publier, revenir en arrière, sauvegardes).

> Ce dépôt est **public** : il ne contient ni données ni clé. Tout ce qui est secret vit dans les *propriétés du script* Apps Script.

## Installation (une seule fois, ≈ 30 minutes)

Vous aurez besoin : d'un compte Google (le « propriétaire »), du dossier Drive `PoolMgmt`, de ce dépôt GitHub.

### 1. Identifiant de connexion Google

1. Ouvrir <https://console.cloud.google.com/>, créer un projet (ex. `PoolMgmt`).
2. *API et services → Écran de consentement OAuth* : type **Externe**, nom `PoolMgmt`, votre e-mail ; pas de champ d'application à ajouter ; puis **Publier l'application** (sinon seuls les « utilisateurs test » peuvent se connecter).
3. *API et services → Identifiants → Créer des identifiants → ID client OAuth* :
   - type **Application Web** ;
   - *Origines JavaScript autorisées* : `https://rjeandin.github.io`
   - (pour essayer en local, ajouter aussi `http://localhost:8080`).
4. Copier l'**ID client** (`…apps.googleusercontent.com`). Il n'est pas secret.

### 2. Serveur Apps Script

1. Ouvrir <https://script.google.com/> → *Nouveau projet* → le nommer `PoolMgmt`.
2. Mettre le code :
   - **sans outil** : sur un ordinateur avec Node, `npm run bundle:gas` produit `dist/PoolMgmt.gs` ; copier tout son contenu dans `Code.gs` à la place de l'exemple. Dans *Paramètres du projet*, cocher « Afficher le fichier manifeste », puis remplacer `appsscript.json` par celui de [`apps-script/appsscript.json`](apps-script/appsscript.json) ;
   - **avec clasp** : `npm i -g @google/clasp`, `clasp login`, copier `apps-script/.clasp.json.example` en `apps-script/.clasp.json` avec l'ID du script (*Paramètres du projet*), puis `cd apps-script && clasp push`.
3. *Paramètres du projet → Propriétés du script* : ajouter
   | Propriété | Valeur |
   |---|---|
   | `OWNER_EMAIL` | votre adresse Gmail |
   | `OAUTH_CLIENT_ID` | l'ID client de l'étape 1 |
   | `DATA_FOLDER_ID` | `1v85rCAwPi362WX-SEzKRud3NJ7xMxv0S` (dossier `PoolMgmt`) |
   | `APP_URL` | `https://rjeandin.github.io/PoolMgmt/` |
4. Dans l'éditeur, choisir la fonction **`setup`** → *Exécuter* → accepter les autorisations (Google affiche « application non validée » : *Paramètres avancés → Accéder à PoolMgmt*). Le classeur `PoolMgmt-Data` et les dossiers `pools`, `exports`, `backups` apparaissent dans le dossier Drive.
5. *Déployer → Nouveau déploiement* → type **Application Web** :
   - *Exécuter en tant que* : **Moi** ;
   - *Qui a accès* : **Tout le monde** (la sécurité est assurée par la connexion Google et la validation des comptes, voir [architecture](docs/architecture.md)) ;
   - description `v0.1.0`.
   Copier l'**URL de l'application Web** (`…/exec`) et noter l'**ID de déploiement** (pour les mises à jour).

### 3. Page web (GitHub Pages)

1. Dans [`web/js/config.js`](web/js/config.js), renseigner `API_URL` (URL `…/exec`) et `GOOGLE_CLIENT_ID`. Ces deux valeurs sont publiques.
2. GitHub → *Settings → Pages* → *Source* : **GitHub Actions**.
3. Pousser sur la branche `main` : le workflow « CI et publication » teste puis publie `web/`.
4. Ouvrir `https://rjeandin.github.io/PoolMgmt/` : se connecter avec le compte propriétaire, créer la piscine.

### 4. Sur l'iPhone

Safari → ouvrir l'adresse → bouton *Partager* → **Sur l'écran d'accueil**. L'icône PoolMgmt ouvre l'application en plein écran.

### Inviter quelqu'un

*Admin → Inviter* (accès immédiat) ou laisser la personne demander l'accès : vous recevez un e-mail, puis *Admin → Demandes → Accepter*.
Les admins d'une piscine invitent leurs membres depuis *Membres* ; si l'adresse n'a pas encore accès, c'est vous qui validez.

## Dépannage

| Symptôme | Cause probable |
|---|---|
| Le bouton Google n'apparaît pas / « origin_mismatch » | L'origine `https://rjeandin.github.io` manque dans l'ID client OAuth (étape 1.3). |
| « Configuration requise » | `web/js/config.js` n'est pas renseigné. |
| « Connexion impossible » | `API_URL` incorrecte, ou déploiement Apps Script non accessible à « Tout le monde ». |
| « Nouvelle version disponible » en boucle | Page et serveur de versions différentes : publier le serveur (voir [exploitation](docs/exploitation.md)). |
| « Erreur interne » | Voir *Exécutions* dans l'éditeur Apps Script ; souvent une propriété du script manquante ou `setup` non lancé. |

## Développement

Node ≥ 20, aucune dépendance à installer pour les tests unitaires.

```bash
npm test
```
```bash
npm run test:e2e
```
(le test de bout en bout utilise Playwright et Chromium.)

Avant chaque commit : `npm run check-secrets`. Après un changement de `VERSION` : `npm run sync-version`.
