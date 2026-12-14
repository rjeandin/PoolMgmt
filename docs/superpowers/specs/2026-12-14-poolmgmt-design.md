# PoolMgmt — Cahier des charges (conception)

| | |
|---|---|
| Version du document | 1.0.0 |
| Date | 2026-12-14 |
| Statut | Brouillon à valider |
| Dépôt | https://github.com/rjeandin/PoolMgmt (public) |
| Stockage des données | Dossier Google Drive `PoolMgmt` (id `1v85rCAwPi362WX-SEzKRud3NJ7xMxv0S`) |

---

## 1. Intention

Remplacer l'ancien montage (Gemini + Make + WhatsApp + Google Sheets) par **une seule application web**, utilisable sur téléphone au bord du bassin. Elle sert à suivre une ou plusieurs piscines.

Le besoin d'origine est une piscine Desjoyaux de 48–50 m³ sous abri, avec une filtration Solubloc 10, une pompe à chaleur, une régulation pH et une sonde iopool. Elle connaît des **apparitions d'algues récurrentes** et des dérives chimiques. La saison 2026 en a donné plusieurs exemples : biofilm après l'arrêt du traitement, CYA à 5 ppm et ORP à 91 mV, phosphates jusqu'à 4 399 ppb dus aux phosphonates d'un séquestrant, dureté à 900 ppm.

Pourquoi :

- avoir **un historique fiable et unique** des mesures, des traitements et de l'entretien, quelle que soit la source de la mesure ;
- obtenir **un conseil immédiat et un dosage exact**, adaptés au bassin, au traitement en cours, à la météo et à l'historique ;
- **anticiper** : dérives liées à la météo, durée de filtration, date de remise en service après l'hivernage, tâches en retard ;
- partager le suivi entre plusieurs personnes, avec des droits différents.

## 2. Objectifs, non-objectifs, anti-objectifs

**Objectifs (v1)**

1. Saisir une mesure en moins de 30 secondes sur iPhone : saisie manuelle, capture d'écran d'un analyseur, ou import automatique iopool.
2. Afficher l'état de chaque paramètre (vert, orange, rouge) et dire quoi faire, avec une quantité de produit précise.
3. Tenir le journal des traitements et de l'entretien, et les rappels de tâches périodiques.
4. Afficher l'historique : tableau et courbes, 30 jours par défaut.
5. Tenir compte de la météo du jour et des prévisions à 7 jours.
6. Recommander les heures de filtration et les placer dans les heures creuses.
7. Gérer les saisons : hivernage, estimation de la date de remise en service, alerte par e-mail.
8. Gérer plusieurs piscines, plusieurs utilisateurs et trois rôles.
9. Stocker toutes les données dans le Google Drive du propriétaire.

**Non-objectifs (v1)**

- Piloter le matériel (Somfy, Shelly). Le modèle de données prévoit seulement la place pour plus tard (§ 14).
- Application native iOS ou Android. On utilise une page web ajoutée à l'écran d'accueil.
- Notifications push natives. Les alertes partent par e-mail.
- Fonctionnement hors connexion.

**Anti-objectifs** (l'application serait un échec même si elle « marche »)

- **Un conseil de dosage faux ou dangereux.** Un conseil qui mélange des traitements incompatibles, comme le chlore et l'oxygène actif ou le chlore et le PHMB, ou qui donne une quantité aberrante. Tout dosage doit être borné et justifié.
- **Une valeur lue par l'IA enregistrée sans validation humaine.**
- **Une clé ou une donnée personnelle présente dans le dépôt GitHub public.**
- **Une facture d'IA qui dérape**, d'où le plafond journalier obligatoire (§ 9).
- **Une saisie plus lente que le papier.**

## 3. Utilisateurs, rôles, piscines

- **Connexion par compte Google uniquement** (« Se connecter avec Google »). L'application ne stocke aucun mot de passe.
- Un utilisateur peut avoir accès à **plusieurs piscines**, avec **un rôle par piscine** :

| Rôle | Droits |
|---|---|
| **Admin** | Tout. Modifie le profil du bassin, les plages cibles, le catalogue de produits, le traitement automatique et manuel, les heures creuses, les réglages IA et iopool, les e-mails. Invite et retire des utilisateurs, change leurs rôles. Supprime ou corrige n'importe quelle saisie. |
| **Utilisateur** | Saisit des mesures, des traitements et de l'entretien. Coche les tâches. Demande un conseil à l'IA. Corrige ou supprime ses propres saisies pendant 24 h. |
| **Lecture seule** | Consulte tout, ne modifie rien. Pas d'appel à l'IA. |

- **Invitation** : l'admin saisit l'adresse Gmail et le rôle. La personne voit la piscine à sa prochaine connexion.
- **Révocation** : effet immédiat, l'accès est vérifié côté serveur à chaque requête.
- **Accès à l'application sur validation du propriétaire de l'instance.** Le propriétaire est désigné par son adresse, enregistrée dans les propriétés Apps Script. Il est le seul à pouvoir ouvrir l'application à un compte Google. Deux voies d'entrée :
  1. **Demande d'accès** : un compte Google inconnu qui se connecte voit un écran « Demander l'accès » (nom affiché, message facultatif). Le propriétaire reçoit un e-mail et accepte ou refuse dans l'écran **Administration de l'instance**. Tant que la demande n'est pas acceptée, le compte ne voit rien d'autre et ne peut rien créer.
  2. **Invitation par le propriétaire** : il saisit une adresse Gmail. Le compte est validé d'avance et reçoit un e-mail avec le lien de l'application.
- **États d'un compte** : en attente, validé, refusé, suspendu. Le propriétaire peut suspendre un compte à tout moment, avec effet immédiat. Un compte refusé peut refaire une demande au bout de 30 jours *(choix du rédacteur)*.
- **Un compte validé peut créer des piscines** et en devient admin. Il peut en créer 3 au plus, réglable par le propriétaire *(choix du rédacteur, pour protéger les quotas)*.
- **Un admin de piscine invite des membres** par adresse Gmail. Si l'adresse n'est pas encore validée, l'invitation crée une **demande en attente de validation par le propriétaire** *(choix du rédacteur)*. L'accès à la piscine n'est effectif qu'après cette validation.
- **Écran Administration de l'instance** (propriétaire uniquement) : demandes en attente, comptes (états, piscines, dernière connexion), liste de toutes les piscines, plafonds IA globaux, usage IA, journal d'audit.
- Toutes les données, y compris celles des piscines de tiers, sont stockées dans le Drive du propriétaire.
- **Après la connexion** :
  - avec une seule piscine, l'application ouvre son tableau de bord ;
  - avec plusieurs, elle affiche une **vue d'ensemble** : une carte par piscine avec l'état des derniers paramètres, les tâches en retard, la météo et la saison. On touche une carte pour entrer.
  - La dernière piscine ouverte est mémorisée.
- **Traçabilité** : chaque enregistrement porte l'auteur (e-mail), la date de création et la date de modification. Une suppression est logique (marquage), jamais physique.

## 4. Architecture

### 4.1 Approches considérées

| Approche | Pour | Contre | Décision |
|---|---|---|---|
| **A. Page statique sur GitHub Pages + serveur Google Apps Script + Google Sheets/Drive** | Gratuit. Données dans le Drive du propriétaire. Connexion Google native. Icône iOS et plein écran possibles. Clés protégées côté serveur. | Quotas Apps Script. Latence de 1 à 3 s par requête. | **Retenue** |
| B. Tout dans Apps Script (page servie par `HtmlService`) | Un seul déploiement. | Page affichée dans un cadre Google : **pas d'icône ni de nom propres sur l'écran d'accueil iOS**. | Écartée |
| C. Firebase ou Supabase, avec export vers Sheets | Temps réel, plus robuste. | Les données ne sont plus dans le Drive. Un compte et un service de plus. | Écartée |

L'ancien montage (Make + WhatsApp + Gem) est abandonné à la demande du propriétaire.

### 4.2 Architecture retenue

```
iPhone / navigateur
  └─ Page web (HTML/CSS/JS statique, GitHub Pages)
       ├─ Google Identity Services → jeton d'identité (ID token)
       └─ fetch(POST, text/plain) → API Apps Script (Web App)
              ├─ vérifie le jeton (signature, audience, expiration) → e-mail
              ├─ vérifie le rôle de cet e-mail sur la piscine demandée
              ├─ Google Sheets (base de données)
              ├─ Google Drive (images, exports, sauvegardes)
              ├─ Open-Meteo (météo, gratuit et sans clé)
              ├─ iopool API (clé x-api-key, stockée côté serveur)
              ├─ Gemini / Claude API (clé stockée côté serveur)
              └─ MailApp (e-mails) + déclencheurs horaires (tâches de fond)
```

- La Web App Apps Script est déployée **« Exécuter en tant que : moi (propriétaire) »** et **« Accès : tout le monde »**. La sécurité repose entièrement sur la vérification du jeton Google et des rôles dans le code. Les utilisateurs n'ont **pas besoin d'accès direct** au Sheet ni au dossier Drive.
- Les appels de la page vers Apps Script utilisent `Content-Type: text/plain`. Cela évite la requête préalable CORS (*preflight*), qu'Apps Script ne sait pas gérer.
- **Les secrets** (clés IA et iopool, identifiant client OAuth côté serveur) sont stockés dans les `PropertiesService` d'Apps Script. **Ils ne sont jamais dans le dépôt** ni renvoyés à la page. L'identifiant client OAuth web est public par nature et peut figurer dans la configuration de la page.
- **Mobile d'abord**, en français, en unités métriques (°C, m³, mg/L, ppm, ppb, mV, mL, g, L, kg). Pas de traduction en v1 *(choix du rédacteur)*.
- Fuseau horaire par piscine, par défaut `Europe/Paris` *(choix du rédacteur)*.

### 4.3 Page web installable (icône iOS)

- `manifest.webmanifest` : nom « PoolMgmt » (réglable), `display: standalone`, couleurs du thème.
- `apple-touch-icon` en 180×180, plus des favicons. Un **logo SVG simple sera proposé** (goutte ou vague) et pourra être remplacé par une image fournie.
- Balises `apple-mobile-web-app-capable` et `apple-mobile-web-app-title` pour l'ouverture en plein écran depuis l'écran d'accueil.
- Pas de service worker hors ligne en v1 : la page ne fonctionne pas sans connexion.

## 5. Données (Google Sheets + Drive)

### 5.1 Organisation dans Drive

```
PoolMgmt/                       (dossier fourni)
  PoolMgmt-Data                 (Google Sheet maître, toutes piscines)
  pools/<pool_id>/images/       (captures d'analyseur, photos de l'eau)
  exports/                      (CSV générés)
  backups/                      (copie hebdomadaire du Sheet, 12 conservées)
```

**Passage à l'échelle (exigence)** : beaucoup de mesures par an (iopool ≈ 9 000 lignes/an/piscine), plusieurs années, plusieurs piscines.
- Le classeur maître ne contient que les **petites tables** : `_meta`, `accounts`, `pools`, `members`, `treatment_regimes`, `products`, `targets`, `tasks`, `season`, `audit`, `partitions`.
- Les **tables volumineuses** (`measurements`, `measurement_values`, `treatments`, `maintenance`, `events`, `filtration`, `ai_usage`) sont **partitionnées par piscine et par année** : un classeur `PoolMgmt-<pool_id>-<AAAA>` dans `pools/<pool_id>/data/`, créé à la première écriture de l'année et enregistré dans la table `partitions` (pool_id, année, spreadsheet_id). Une lecture ne charge que les années de la période demandée. Une limite de 10 millions de cellules par classeur n'est jamais approchée.
- Une table de synthèse `latest_values` (dernière valeur par piscine et paramètre) évite de relire l'historique pour le tableau de bord ; les agrégats journaliers des courbes longues sont calculés et mis en cache (`CacheService`).
- La couche `Store` route chaque table vers le bon classeur ; le reste du code ignore le partitionnement.
- **Choix de construction (v0.3)** : une mesure est stockée sur **une seule ligne** de `measurements`, ses valeurs dans une colonne JSON (`{"ph":7.3,"fc":1.2,…}`) plutôt qu'une ligne par paramètre dans `measurement_values`. Raison : une lecture et une écriture par séance au lieu de N, deux fois moins d'appels à Google Sheets, et toujours aucun changement de schéma pour ajouter un paramètre. L'export CSV remet une colonne par paramètre.

Hors partitions, Ce choix simplifie la vue multi-piscines et les migrations. Le constructeur peut changer cette organisation s'il en justifie le besoin.

### 5.2 Onglets du classeur maître

Chaque onglet a une ligne d'en-tête fixe. Chaque ligne a un `id` (UUID), `created_at`, `created_by`, `updated_at`, `updated_by` et `deleted` (booléen).

| Onglet | Contenu principal |
|---|---|
| `_meta` | `schema_version`, date de la dernière migration, version du serveur qui l'a faite. |
| `pools` | Nom, adresse, latitude et longitude, fuseau horaire, volume (m³), dimensions, revêtement, abri (oui/non), couverture (aucune, bâche à bulles, volet…), équipements (texte libre structuré), état de saison, heures creuses, réglages des e-mails, réglages IA (fournisseur, modèle, plafond), identifiant de bassin iopool. |
| `accounts` | E-mail, nom affiché, état (en attente, validé, refusé, suspendu), message de la demande, origine (demande, invitation du propriétaire, invitation d'un admin), validé par, date de validation, dernière connexion, nombre maximal de piscines. |
| `members` | `pool_id`, e-mail, rôle, invité par, date. |
| `treatment_regimes` | Historique **daté** du traitement de chaque piscine : principal (chlore stabilisé, chlore non stabilisé, sel, oxygène actif, brome, PHMB…), automatique (régulation pH, injection oxygène actif, électrolyse, rien), manuel (galets, choc, anti-algues, floculant…). Date de début et de fin. |
| `products` | Catalogue par piscine : nom commercial, marque, catégorie (pH−, pH+, chlore choc, chlore lent, oxygène actif, TAC+, anti-algues, floculant, anti-phosphates, séquestrant…), forme (liquide, poudre, galet), principe actif et concentration, dose de référence du fabricant (par exemple « X mL pour 10 m³ pour −0,1 pH »), remarques et incompatibilités. Un catalogue de départ est fourni (§ 7.3). |
| `targets` | Plages cibles par piscine et par paramètre : vert, orange, rouge. Valeurs par défaut au § 7.1, modifiables par l'admin. |
| `measurements` | Une ligne par **séance de mesure** : piscine, date et heure, source (manuel, iopool, SpinTouch, bandelette, photo, autre), lien vers l'image, remarque, météo au moment de la mesure. |
| `measurement_values` | Une ligne par paramètre : `measurement_id`, paramètre, valeur, unité. Ce format long permet d'ajouter des paramètres sans changer le schéma. |
| `treatments` | Produit ajouté : piscine, date et heure, produit (référence au catalogue), quantité et unité, motif (entretien, rattrapage, choc, préventif, hivernage, remise en route), conseil d'origine s'il y en a un, note, observation à J+1 et J+2. |
| `maintenance` | Entretien hors produit : lavage du filtre, nettoyage des paniers, aspiration, brossage, appoint d'eau, ouverture ou fermeture de l'abri, pose ou retrait de la bâche, purge… avec une note et une photo facultative. |
| `tasks` | Tâches périodiques : piscine, intitulé, périodicité (jours ou semaines), saisons concernées, dernière exécution, prochaine échéance, e-mail de rappel (oui/non). Cocher une tâche crée aussi une ligne dans `maintenance`. |
| `events` | Événements qui influencent l'eau : orage, forte pluie, canicule, baignade intense, abri ouvert ou fermé. Ils peuvent être saisis à la main ou déduits de la météo. |
| `filtration` | Recommandation de filtration calculée chaque jour : durée, plages horaires, raisons. Plus le planning réellement appliqué, s'il est saisi. |
| `season` | Changements d'état de saison, relevés de température liés, estimations successives de la date de remise en service. |
| `ai_usage` | Journal des appels IA : date, piscine, utilisateur, fournisseur, modèle, type (lecture d'image, diagnostic, conseil), tokens en entrée et en sortie, coût estimé, statut. Sert au plafond journalier. |
| `audit` | Actions sensibles : changement de rôle, de réglage, de clé (sans la valeur), suppression. |

### 5.3 Paramètres de mesure gérés

pH, chlore libre (FC), chlore total (TC), chlore combiné (CC, calculé si FC et TC sont présents), stabilisant (CYA), ORP (mV), oxygène actif (mg/L), TAC (ppm CaCO₃), dureté calcique (CH) et dureté totale (TH), phosphates (ppb), sel (g/L), cuivre, fer, brome, température de l'eau (°C), turbidité (visuelle 0–3 ou NTU), couleur et aspect (texte), indice de saturation de Langelier (LSI, calculé).

La liste est extensible depuis `targets` sans changer le code.

## 6. Fonctionnalités

### 6.1 Tableau de bord d'une piscine

- **En haut** : l'état de saison, la météo du jour et les 3 jours suivants (icône, minimale et maximale, risque d'orage, UV).
- **Dernières valeurs** de chaque paramètre, avec la pastille verte, orange ou rouge, l'âge de la mesure et sa source.
- **Conseils actifs** : la liste des actions recommandées, la plus urgente d'abord.
- **Tâches** en retard (en rouge) et à venir.
- **Filtration du jour** : la durée recommandée et les plages horaires.
- **Gros boutons** : « + Mesure », « + Traitement », « + Entretien ».

### 6.2 Saisie d'une mesure

- **Formulaire rapide** : date et heure (maintenant par défaut), source, puis les paramètres. Les plus utilisés sont visibles (pH, chlore libre, température), les autres derrière « Plus ». Clavier numérique, virgule acceptée.
- **Couleur immédiate** de chaque valeur dès la saisie.
- **Import d'image** : photo, fichier ou collage du presse-papiers (capture d'écran SpinTouch, application iopool, bandelette, autre analyseur).
  1. L'image est envoyée au serveur, puis à l'IA (§ 9), qui renvoie les paramètres reconnus avec leurs valeurs et unités.
  2. Le formulaire s'ouvre **pré-rempli**, avec les valeurs mises en évidence. L'utilisateur corrige, puis valide. **Rien n'est enregistré sans cette validation.**
  3. L'image est rangée dans `pools/<id>/images/` et liée à la mesure.
- **Import automatique iopool** (§ 8.2).
- **Après l'enregistrement**, les conseils s'affichent tout de suite (§ 7.2).

### 6.3 Journal des traitements et de l'entretien

- **Ajout d'un traitement** : choix du produit dans le catalogue de la piscine, quantité et unité, motif, note.
  - Si un conseil est en cours, il **pré-remplit** le produit et la quantité.
  - L'application **avertit en cas d'incompatibilité** avec le traitement en cours ou un produit récent : chlore et oxygène actif, chlore et PHMB, deux produits dont l'écart de dosage minimal recommandé n'est pas respecté…
- **Observation à J+1 et J+2** : l'application propose de noter l'effet, avec un rappel sur le tableau de bord.
- **Entretien** : type, note et photo facultative.
- **Chronologie unique** de la piscine : mesures, traitements, entretien et événements, filtrables par type.

### 6.4 Rappels et tâches périodiques

- **Tâches par défaut** à la création d'une piscine, modifiables :
  - lavage du filtre : chaque semaine ;
  - nettoyage des paniers : chaque semaine ;
  - analyse complète (SpinTouch) : tous les 15 jours ;
  - contrôle de la sonde pH : chaque mois ;
  - étalonnage de la sonde pH : tous les 3 mois ;
  - remplacement de la bouteille de pH− : selon le niveau.
- **Les tâches en retard** sont mises en avant (rouge, en tête de liste). Elles comptent aussi dans la vue multi-piscines.
- Les tâches sont **liées à la saison** : une tâche « en saison » est suspendue pendant l'hivernage.
- **E-mail** de rappel facultatif par tâche. Un récapitulatif quotidien regroupe toutes les tâches en retard plutôt qu'un e-mail par tâche.

### 6.5 Historique

- **Tableau des mesures** : filtrable par période et par paramètre, triable, avec un export CSV.
- **Courbes** : pH et chlore libre sur 30 jours par défaut. On peut choisir d'autres paramètres (ORP, température, CYA, phosphates, TAC…) et la période (7 jours, 30 jours, 90 jours, saison, tout). Les bandes de la plage cible sont dessinées en fond. Les traitements apparaissent comme des marqueurs sur la courbe pour voir leur effet.

### 6.6 Météo

- **Source** : Open-Meteo (gratuit, sans clé), à partir de la latitude et de la longitude de la piscine. L'adresse est convertie en coordonnées à la création, par géocodage Open-Meteo, puis l'admin la confirme.
- **Données** : aujourd'hui et prévisions sur 7 jours (température de l'air minimale et maximale, ensoleillement et UV, pluie, risque d'orage via les codes météo, vent).
- **Enregistrement** : la météo du moment est stockée avec chaque mesure. Un déclencheur quotidien conserve la météo observée de la veille, pour l'analyse.
- **Usages** : conseils préventifs (« canicule à partir de jeudi : remonter le chlore libre au haut de la plage et filtrer +4 h »), filtration (§ 6.7) et estimation de la remise en service (§ 6.8).

### 6.7 Heures de filtration

- **Durée de base** = température de l'eau ÷ 2, en heures. Elle est bornée :
  - minimum de 2 h par jour (réglable), sauf en hivernage passif où la filtration est à 0 ;
  - maximum de 24 h.
- **Ajustements**, chacun avec sa raison affichée :
  - canicule prévue ;
  - orage ou forte pluie ;
  - baignade intense ;
  - eau hors plage (choc en cours, eau trouble) : filtration continue pendant 24 à 48 h ;
  - abri fermé et forte chaleur.
- **Placement** : les heures sont placées **d'abord dans les heures creuses** (plages réglables par l'admin, par exemple 22 h 30 – 6 h 30), puis aux heures les plus chaudes de la journée si les heures creuses ne suffisent pas. La filtration est découpée en deux plages au plus.
- **v1 = recommandation affichée.** L'utilisateur peut noter le planning réellement appliqué. Le pilotage automatique (Somfy) viendra dans une version suivante (§ 14).

### 6.8 Saisons, hivernage, remise en service

- **États** : En service, Hivernage actif (filtration réduite), Hivernage passif (filtration coupée), Remise en route. Les changements sont faits par l'admin, avec une date. Chaque changement propose une **liste de contrôle** modifiable : purge du Solubloc, traitement d'hivernage, pose de la bâche, nettoyage, choc de remise en route, contrôle complet de l'eau…
- **Estimation de la date de remise en service** :
  - **Entrées** : relevés **manuels** de la température de l'eau (iopool étant en hivernage), prévisions Open-Meteo à 7 jours, puis normales saisonnières au-delà (température de l'air, ensoleillement), configuration (abri ouvert ou fermé, bâche à bulles ou non, couleur de la bâche), volume.
  - **Modèle** : un bilan thermique simple. Chaque jour, la variation de la température de l'eau dépend de l'écart avec l'air, de l'ensoleillement et de coefficients d'abri et de bâche.
    - Il démarre avec des **coefficients par défaut** pour chaque configuration.
    - Il **se recale automatiquement** sur les relevés réels de la piscine, par moindres carrés sur les derniers relevés, dès qu'il y en a au moins trois.
  - **Sortie** : « 12 °C atteint vers le JJ/MM (fourchette ± N jours) ». Le seuil est réglable (12 °C par défaut). Une courbe montre les relevés passés et la projection.
  - **E-mail d'alerte** : envoyé **X jours ou semaines** avant la date estimée (réglable par l'admin), puis le jour où un relevé dépasse le seuil. Il contient la liste de remise en route.
  - **Réalisé en v0.7.0** : états codés `in_service`, `winter_active`, `winter` (hivernage passif, nom conservé pour les données existantes) et `restart`. Coefficients par défaut par abri et bâche, divisés par la profondeur moyenne ; recalage par grille (facteurs sur l'échange et le gain solaire) sur les écarts entre relevés successifs ; fourchette = projections avec l'air à ±1,5 °C et le soleil à ±15 %. Calcul côté serveur, partagé par l'accueil et le résumé quotidien.
  - **Rappel de relevé** pendant l'hivernage : une tâche « relever la température de l'eau » tous les N jours (réglable). Plus elle est fréquente, plus l'estimation est juste.

### 6.9 Paramètres (admin)

Profil du bassin, traitement automatique et manuel (avec historique daté), catalogue de produits, plages cibles, heures creuses, tâches, saison, membres et rôles, e-mails (qui reçoit quoi), IA (fournisseur, modèle, clé, plafonds), iopool (clé, bassin associé, fréquence), export et sauvegarde.

### 6.10 Profil du bassin et équipements (ajout v0.4.0)

- **Renommer** une piscine (admin).
- **Calculateur de volume** : forme + cotes → volume affiché en direct ; saisie manuelle possible. On saisit la **hauteur d'eau** (pas la hauteur du bassin). Formes :
  rectangle fond plat (L×l×h) ; rectangle fond incliné (L×l×(hmin+hmax)/2) ; pentes variables (largeur × Σ longueur de zone × (h début + h fin)/2) ; ronde (π×(D/2)²×h moyenne) ; ovale (π×L/2×l/2×h moyenne) ; forme libre / haricot (L×l×coefficient, 0,85 par défaut, × h moyenne) ; en L (somme de deux rectangles).
- **Équipements**, datés (un changement clôt l'ancien et garde l'historique) :
  couverture (aucune, bâche à bulles, bâche à bulles opaque, volet, bâche d'hiver) ; abri (aucun, bas, mi-haut, haut) ; robot (modèle, durée de cycle, jours prévus → rappels en v0.4) ; pompe à chaleur (aucune, simple, réversible ; puissance ; consigne) ; régulation pH automatique (pompe doseuse + bidon : produit, contenance) ; traitement automatique (oxygène actif liquide, chlore galets / doseur, électrolyse au sel, brome… avec produit et contenance du bidon). Le traitement manuel reste dans le journal.
- **Bidons** : chaque changement de bidon est noté ; l'app en déduit la consommation moyenne et prévient avant qu'il soit vide (v0.4).

### 6.11 Agenda à ajouter aux calendriers (ajout v0.4.0)

- Un lien d'abonnement iCalendar **par utilisateur**, utilisable dans Google Agenda, iPhone, Outlook, etc. Contenu : tâches à faire et relevés prévus de ses piscines ; en option, relevés effectués.
- Les calendriers ne se connectent pas avec Google : le lien contient une **clé secrète** propre à l'utilisateur, régénérable à tout moment (l'ancien lien cesse de marcher). Le lien ne donne accès qu'à l'agenda.
- Risque à lever d'abord par un essai : accepte-t-on un agenda servi par Apps Script (redirection) ? Sinon, fichier `.ics` déposé dans le Drive avec lien de partage.

### 6.12 Photos et images (ajout v0.4.0)

- Partout où une image est utile : **prendre une photo** ou **choisir / coller une image** depuis l'app. L'image est réduite sur le téléphone (≤ 1600 px, JPEG) avant l'envoi, puis rangée dans `pools/<id>/images/` du Drive. Elle n'est jamais publique : l'app la relit via le serveur.
- Usages : photo de la piscine et des équipements (v0.2), captures d'analyseur et photos de l'eau (v0.3+), photos d'entretien (v0.4).

## 7. Moteur de conseils (expertise chimie)

### 7.1 Plages cibles par défaut

À valider par le propriétaire, puis modifiables par piscine.

| Paramètre | Vert | Orange | Rouge |
|---|---|---|---|
| pH | 7,0 – 7,4 | 6,8–7,0 / 7,4–7,6 | < 6,8 / > 7,6 |
| Chlore libre (traitement chlore) | **calculé selon le CYA** : minimum ≈ 7,5 % du CYA, cible ≈ 11,5 % du CYA, avec un plancher de 1 mg/L | au-dessus du minimum mais sous la cible, ou au-dessus de la cible jusqu'à 2× | sous le minimum, ou au-dessus du seuil de baignade |
| Chlore combiné | < 0,2 | 0,2 – 0,5 | > 0,5 |
| CYA (stabilisant) | 20 – 50 ppm | 10–20 / 50–75 | < 10 / > 75 |
| ORP | ≥ 650 mV | 550 – 650 | < 550 |
| TAC | 80 – 120 ppm | 60–80 / 120–150 | < 60 / > 150 |
| Dureté calcique | 150 – 400 ppm | 100–150 / 400–600 | < 100 / > 600 |
| Phosphates | < 100 ppb | 100 – 500 | > 500 |
| Oxygène actif | selon la notice du produit (champ du catalogue) | | |
| LSI | −0,3 à +0,3 | −0,5 à −0,3 / +0,3 à +0,5 | au-delà |
| Température | informative (pas de couleur) | | |

Les plages dépendent du **traitement en vigueur à la date de la mesure** (`treatment_regimes`). Par exemple, en traitement à l'oxygène actif, le chlore libre n'est pas évalué et l'oxygène actif l'est.

### 7.2 Deux niveaux de conseil

1. **Règles déterministes** (toujours disponibles, sans IA, instantanées) :
   - chaque paramètre hors plage déclenche un conseil : *quoi faire*, *quel produit du catalogue*, *quelle quantité* et *dans quel ordre* (par exemple corriger le TAC avant le pH) ;
   - les quantités sont calculées à partir du volume du bassin, de l'écart à la cible et de la dose de référence du produit (§ 5.2). Elles sont **bornées** : jamais plus que la dose maximale par apport indiquée pour le produit, et, au-delà, le conseil devient « fractionner : X maintenant, remesurer dans N h » ;
   - conseils liés à la météo et aux événements (§ 6.6) ;
   - chaque conseil affiche sa **raison** (« pH 7,9 > 7,6 → … ») et peut être converti en traitement en un geste.
2. **Expert IA** (à la demande, bouton « Analyse approfondie », compté dans le plafond) :
   - reçoit le profil du bassin, le traitement en vigueur, le catalogue, les plages, les 30 derniers jours de mesures, de traitements et d'entretien, la météo passée et prévue, la saison ;
   - le prompt système en fait un **expert en chimie de l'eau de piscine** qui connaît les produits du marché et leurs différences : chlore stabilisé ou non, oxygène actif, PHMB, électrolyse, séquestrants et phosphonates, anti-phosphates au lanthane, floculants… ainsi que les spécificités Desjoyaux (filtration sans canalisation, Solubloc) ;
   - rend un diagnostic, les causes probables, un plan d'action daté et les points de vigilance ;
   - **ne contredit pas les bornes de sécurité** des règles déterministes : en cas de désaccord, l'application signale l'écart au lieu de choisir.
   - Le prompt système est **versionné dans le dépôt** (`apps-script/prompts/`).
3. **Fiche automatique d'un produit ou d'un équipement** (ajout v0.5.0 du cahier, livré en v0.6) : l'admin saisit un nom commercial (« Bayrol Chlorilong Summer », « Zodiac Alpha iQ »…) ; l'IA fait une **recherche sur internet** (recherche Google intégrée à Gemini, ou recherche web de Claude) et propose les champs (principe actif, concentration, forme, dose de la notice, incompatibilités ; pour un équipement : puissance, durée de cycle, contenance…). La fiche s'ouvre pré-remplie avec la **source** citée ; rien n'est enregistré sans validation. Chaque recherche compte dans le plafond journalier.

### 7.3 Catalogue de départ

Fourni à la création d'une piscine, éditable : pH− liquide et poudre, pH+, chlore choc (dichlore, hypochlorite de calcium), chlore lent stabilisé (trichlore), oxygène actif liquide et son activateur, TAC+, anti-algues, floculant, anti-phosphates au lanthane, séquestrant calcaire. Le catalogue est générique : les références de marque précises et leurs concentrations sont à saisir ou confirmer par l'admin. Exemples connus en 2026 : Bayrol Chlorilong Summer, Piscimar Phos-Out.

## 8. Intégrations

### 8.1 Open-Meteo

Voir § 6.6. Ni clé ni coût.

### 8.2 iopool

- **API publique** : `GET https://api.iopool.com/v1/pools` (liste des bassins) et `/v1/pool/:id`, avec l'en-tête `x-api-key`. La clé se trouve dans les réglages de l'application iopool.
- **Réglage par piscine** : la clé est saisie par l'admin et stockée côté serveur, puis il associe le bassin iopool.
- **Déclencheur horaire** : récupère la dernière mesure (pH, ORP, température) et crée une mesure de source `iopool` **si elle est nouvelle** (dédoublonnage par horodatage).
- **Pas de mise en pause manuelle nécessaire** : quand la sonde est en hivernage, l'API ne renvoie rien de nouveau et rien n'est créé. Si les données n'ont pas changé depuis plus de N jours en saison, l'application le signale.
- **Réalisé en v0.7.0** : lecture tolérante (`latestMeasure.temperature/ph/orp/isValid/measuredAt`, date ISO ou en secondes), mesures non valides ou hors plage ignorées, sonde muette signalée après 3 jours en saison (sauf si iopool indique `WINTER`). Clé dans `IOPOOL_KEY_<piscine>`. Déclencheur `hourlyIopool`.
- **Si l'API change ou échoue**, on journalise l'erreur et on prévient l'admin par le récapitulatif. Les autres fonctions continuent de marcher.

### 8.3 Fournisseurs d'IA

Voir § 9.

## 9. IA : fournisseur, coût et plafonds

- **Fournisseur réglable** par l'admin, par piscine : **Gemini** (par défaut) ou **Claude**. Le code passe par une interface commune (`analyzeImage`, `expertAdvice`), si bien qu'ajouter un fournisseur ne touche qu'un module.
  - **Gemini, offre gratuite de Google AI Studio** : sans moyen de paiement associé, aucune facturation possible ; au-delà du quota gratuit, les requêtes sont refusées. Google peut utiliser les échanges pour entraîner ses modèles, ce que le propriétaire accepte (données non sensibles).
  - **Claude** : clé de l'API Anthropic, **facturée à l'usage et distincte de l'abonnement Claude Pro**. C'est une option.
- **Plafonds obligatoires**, vérifiés côté serveur **avant** chaque appel, à partir de `ai_usage` :
  - nombre d'appels par jour et par piscine (défaut : 20) ;
  - nombre d'appels par jour, toutes piscines confondues (défaut : 50) ;
  - budget estimé par jour en € (défaut : 0,50 €, utile pour Claude), calculé à partir des tokens et d'un tarif saisi par l'admin ;
  - nombre d'appels par jour et par utilisateur (défaut : 10).
- **Quand un plafond est atteint** : message clair (« quota IA du jour atteint, les conseils de base restent disponibles »). La saisie manuelle et les conseils déterministes **continuent de fonctionner**. L'admin reçoit un e-mail la première fois que le plafond est atteint dans la journée.
- **Écran d'usage** pour l'admin : appels et coût estimé par jour et par mois.
- **Économie** : les images sont redimensionnées côté page avant l'envoi (≤ 1600 px, JPEG). Le contexte envoyé est résumé (agrégats plutôt que toutes les lignes brutes).

## 10. Sécurité et confidentialité

- **Contrôle côté serveur à chaque requête** : vérification du jeton Google (signature, `aud` égal à l'identifiant client de l'app, `exp`, `email_verified`), puis de l'**état du compte (validé)**, puis du rôle sur la piscine. **Aucune décision de droit n'est prise côté page.**
- **Secrets** : uniquement dans `PropertiesService`, jamais renvoyés à la page. L'écran de réglage n'affiche que « clé enregistrée ✓ » et permet de la remplacer.
- **Dépôt public** : un `.gitignore` et une vérification avant chaque commit écartent les fichiers `.clasp.json` contenant des identifiants privés, les `.env` et les exports de données. Le `README` explique comment configurer sa propre instance.
- **Saisies** : validation et bornage côté serveur (types, plages plausibles, tailles d'image ≤ 5 Mo). Les textes sont échappés à l'affichage, contre les injections dans la page.
- **Le Sheet et le dossier Drive** ne sont partagés qu'avec le propriétaire. Les autres utilisateurs n'y ont accès que via l'application.
- **Journal d'audit** des actions sensibles (§ 5.2).
- **Sauvegarde hebdomadaire** du classeur dans `backups/` (12 dernières conservées) et **export CSV** à la demande (admin).

## 11. Versionnement et documentation (exigence)

- **SemVer** (`MAJEUR.MINEUR.CORRECTIF`) **pour tout le projet** : page web, serveur Apps Script, schéma des données, prompts IA.
  - Une version **unique** dans le fichier `VERSION` à la racine, reprise automatiquement dans la page et dans le serveur (script de build ou de copie).
  - `SCHEMA_VERSION` distincte, entière, pour le classeur.
  - Le prompt système de l'expert IA porte sa propre version, enregistrée dans `ai_usage` à chaque appel.
- **Affichage** : la version de la page et celle du serveur figurent dans le pied de page et dans « À propos ». Le serveur répond à `action=version`.
- **Compatibilité** : la page envoie sa version à chaque requête. Si les versions majeures diffèrent, le serveur répond « mise à jour requise » et la page invite à recharger.
- **Migrations** : au démarrage, si `_meta.schema_version` est inférieure à la version attendue, le serveur exécute les migrations de manière ordonnée et idempotente, et le journalise. Une copie du classeur est faite avant.
- **Apps Script** :
  - le code source est dans le dépôt (`apps-script/`), synchronisé avec **clasp** ;
  - chaque mise en production crée une **version Apps Script** dont la description est `vX.Y.Z – résumé` ;
  - le **déploiement Web App reste le même** (URL stable) et pointe vers la nouvelle version ;
  - une procédure de retour à la version précédente est documentée.
- **Git** : une étiquette `vX.Y.Z` par version publiée, des messages de commit explicites, une branche par fonctionnalité.
- **`CHANGELOG.md`** au format *Keep a Changelog* : sections Ajouté, Modifié, Corrigé, Sécurité, Migration, pour chaque version, avec la date. Le serveur et la page ont des entrées communes, préfixées `[web]`, `[server]` ou `[schema]` si utile.
- **Documentation** dans `docs/` :
  - `README` : présentation et installation pas à pas pour un débutant (créer le Sheet, le projet Apps Script, l'identifiant OAuth, GitHub Pages, les clés) ;
  - architecture ;
  - modèle de données ;
  - règles de conseil et formules de dosage ;
  - exploitation (déployer, revenir en arrière, sauvegarder, restaurer).

## 12. Contraintes et quotas connus

- **Quotas Apps Script** (compte Gmail gratuit) :
  - environ 100 destinataires d'e-mail par jour ;
  - environ 20 000 appels `UrlFetch` par jour ;
  - 6 minutes maximum par exécution ;
  - 90 minutes cumulées par jour pour les déclencheurs.
  
  Les déclencheurs doivent rester légers : iopool toutes les heures, météo une fois par jour, rappels et estimations une fois par jour.
- **Latence** de 1 à 3 s par appel au serveur : la page affiche un état de chargement et met en cache la dernière vue en mémoire de session.
- **Google Sheets** reste performant jusqu'à quelques dizaines de milliers de lignes, ce qui suffit largement : à raison d'environ 24 lignes iopool par jour, on reste sous 10 000 par an et par piscine. Au-delà, on archive par année.
- **Navigateurs** : Safari iOS (récent) en priorité, puis Chrome Android et les navigateurs de bureau.

## 13. Découpage en versions (jalons)

| Version | Contenu |
|---|---|
| 0.1 | ✅ Squelette : connexion Google, validation des comptes, piscines, membres, page installable, versions. |
| 0.2 | ✅ Paramètres de la piscine : renommer, calculateur de volume, équipements datés, traitement, catalogue de produits, photos (brique commune). Corrections mineures de la v0.1. |
| 0.3 | ✅ Mesures manuelles et par image, plages et couleurs, tableau de bord, historique et courbes (tables partitionnées par piscine et année). |
| 0.4 | ✅ Journal des traitements et de l'entretien, tâches et rappels (robot, bidons, filtre), e-mails, agenda iCalendar. |
| 0.5 | ✅ Météo, conseils et dosages, filtration et heures creuses. |
| 0.6 | ✅ IA : lecture d'images, expert, plafonds. |
| 0.7 | ✅ iopool, saisons, estimation de la remise en service. |
| 1.0 | ✅ Vue multi-piscines finalisée, sauvegardes, documentation complète, revue de sécurité. |

## 14. Prévu pour plus tard (hors v1)

- **Shelly** (Flood, Plus Plug S) : alertes de fuite et de marche à sec, consommation des pompes. Une table `devices` et des `events` de type `device_alert` sont prévus.
- **Somfy TaHoma / IZYMO** : application automatique du planning de filtration.
- **Notifications push** (Web Push sur iOS 16.4 et plus, pour une page ajoutée à l'écran d'accueil).
- Import de l'historique 2026 (relevés SpinTouch d'août), par import CSV.

## 15. Laissé au constructeur

- **Choix de la bibliothèque de graphiques et du style**, pourvu que la page reste légère et rapide sur iPhone. Pas de framework imposé : du HTML, CSS et JS sans étape de build est préférable, sauf justification.
- **Coefficients par défaut** du modèle thermique et **formules de dosage** exactes, à documenter dans `docs/` avec leurs sources.
- **Fréquence exacte** des déclencheurs dans le respect des quotas.
- **Mise en page** précise des écrans, dans l'esprit des § 6.1 à 6.9.
- **Organisation du code** Apps Script (un fichier par module conseillé).

## 16. Questions ouvertes

- ~~Q1. Qui peut créer une nouvelle piscine ?~~ **Tranché** : tout compte validé par le propriétaire de l'instance (sur demande ou sur invitation du propriétaire). Voir § 3.

## 17. Choix du rédacteur à vérifier

- Plages cibles par défaut (§ 7.1) et plafonds IA par défaut (§ 9).
- Un seul classeur maître pour toutes les piscines (§ 5.1).
- Gemini en offre gratuite comme fournisseur par défaut.
- Utilisateur : correction de ses propres saisies pendant 24 h.
- 3 piscines au plus par compte. L'invitation d'un admin vers une adresse non validée passe par la validation du propriétaire. Un compte refusé peut redemander après 30 jours.
- Français uniquement, fuseau `Europe/Paris` par défaut.
- Pas de fonctionnement hors connexion en v1.
