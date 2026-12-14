# Journal des versions

Toutes les évolutions notables du projet sont consignées ici.
Format : [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/), versions [SemVer](https://semver.org/lang/fr/).
Préfixes : `[web]` page, `[server]` Apps Script, `[schema]` structure des données.

## [Unreleased]

## [0.2.1] – 2026-12-14

### Ajouté
- [web] [server] Supprimer une piscine (admin de la piscine ou propriétaire), en saisissant son nom pour confirmer. Suppression logique : les données et les photos restent archivées dans le Drive.

### Amélioré
- [web] Réaction immédiate des boutons : le bouton cliqué se grise (« … ») et ignore les clics répétés tant que le serveur travaille ; une barre animée en haut de l'écran signale chaque échange.
- [web] Les données d'une piscine et les photos sont gardées en mémoire pendant la session : passer d'un onglet ou d'un écran à l'autre ne rappelle plus le serveur (rafraîchies après chaque modification ou au bout de 2 minutes).
- [web] L'accueil de la piscine s'affiche tout de suite, les détails arrivent ensuite.
- [server] Moins d'accès au classeur par requête : heure de connexion écrite au plus une fois par heure, version du schéma mémorisée dans les propriétés du script (`SCHEMA_APPLIED`), lectures sans verrou.

## [0.2.0] – 2026-12-14

### Ajouté
- [web] Écran « Paramètres » de la piscine, en quatre onglets : Général (renommer, photo), Volume, Équipements, Produits. Lecture seule pour les rôles utilisateur et lecture.
- [web] Calculateur de volume : rectangle à fond plat, à fond incliné, à plusieurs zones de pente, rond, ovale, en L, forme libre ; virgule décimale acceptée ; volume saisi à la main possible.
- [web] Équipements : couverture (bâche à bulles, opaque, volet, hiver), abri (bas, mi-haut, haut), robot (modèle, durée, jours), pompe à chaleur (simple, réversible), régulation pH automatique (produit et contenance du bidon), traitement principal (oxygène actif, chlore, sel, brome…), avec historique des changements.
- [web] Photos : prendre une photo ou choisir une image depuis le téléphone ; réduction automatique (1600 px, JPEG) avant envoi.
- [web] Accueil de la piscine : photo, volume et résumé des équipements.
- [server] Actions `getPoolDetails`, `updatePool`, `setEquipment`, `listEquipmentHistory`, `listProducts`, `saveProduct`, `deleteProduct`, `uploadAttachment`, `getAttachment`, `setPoolPhoto`.
- [schema] Schéma 2 : colonnes `shape`, `dimensions`, `photo_id` dans `pools` ; onglets `equipment`, `products` (catalogue pré-rempli de 12 produits), `attachments`. Migration automatique avec sauvegarde.

### Corrigé
- [server] Une panne côté Google s'affiche « Erreur interne » et non plus « Connexion impossible ».
- [server] Le verrou n'est pris qu'après la vérification du jeton (requêtes simultanées plus fluides).
- [server] Un admin dont le compte est suspendu ne compte plus comme admin de sa piscine.
- [server] Inviter un compte refusé ou suspendu le réactive et le note dans le journal d'audit.
- CI : actions GitHub mises à jour (fin de Node 20).

### Sécurité
- [server] Images : contenu vérifié (vrai JPEG ou PNG, quel que soit le type annoncé) et 200 images au plus par piscine.
- [server] Détails des équipements contrôlés champ par champ (jours, nombres bornés, produit du catalogue de la piscine).
- [server] Enregistrer un équipement inchangé ou lui ajouter une photo ne crée plus de nouvelle période dans l'historique.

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
