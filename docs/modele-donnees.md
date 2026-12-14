# Modèle de données — schéma 7

Classeur `PoolMgmt-Data` dans le dossier Drive `PoolMgmt`. Un onglet par table, ligne 1 = noms de colonnes.
Colonnes communes (sauf `_meta` et `audit`) : `id` (UUID), `created_at`, `created_by`, `updated_at`, `updated_by` (dates ISO 8601 UTC, auteurs = e-mails), `deleted` (suppression logique).

| Onglet | Colonnes propres | Notes |
|---|---|---|
| `_meta` | `key`, `value` | `schema_version`, `migrated_at`, `migrated_by_version` |
| `accounts` | `email`, `display_name`, `state`, `request_message`, `origin`, `validated_by`, `validated_at`, `refused_at`, `last_login_at`, `max_pools`, `calendar_token` (schéma 4) | `state` ∈ pending, approved, refused, suspended ; `origin` ∈ request, owner_invite, admin_invite, owner |
| `pools` | `name`, `volume_m3`, `timezone`, `season_state`, `shape`, `dimensions`, `photo_id`, `address`, `latitude`, `longitude`, `offpeak`, `filtration_min_hours`, `season_since`, `restart_threshold`, `restart_alert_days`, `restart_alerts`, `iopool_id`, `iopool_title`, `iopool_last_at`, `iopool_mode`, `iopool_status` | `timezone` = Europe/Paris, `season_state` = in_service ; `shape` ∈ rect_flat, rect_slope, rect_zones, round, oval, l_shape, freeform (ou vide = volume saisi à la main) ; `dimensions` = JSON des cotes (schéma 2) ; `latitude`/`longitude` arrondies à 0,001° (~100 m), `offpeak` = JSON `[{"from":"22:30","to":"06:30"}]` (deux plages au plus), `filtration_min_hours` 0–24 (schéma 5) ; `season_state` ∈ in_service, winter_active, winter (= hivernage passif), restart ; `season_since` = date du dernier changement ; `restart_threshold` °C (12 si vide), `restart_alert_days` (14 si vide), `restart_alerts` = JSON des alertes envoyées pendant l'hivernage en cours ; `iopool_*` = bassin iopool associé, dernière mesure importée, mode de la sonde, dernier état (« ok » ou message d'erreur) (schéma 7) |
| `members` | `pool_id`, `email`, `role`, `status`, `invited_by` | `role` ∈ admin, user, reader ; `status` ∈ active, pending |
| `equipment` | `pool_id`, `kind`, `subtype`, `details`, `valid_from`, `valid_to`, `photo_id` | une ligne par période : la ligne en cours a `valid_to` vide ; changer d'équipement ferme la ligne et en ouvre une autre (historique). `kind` ∈ cover, shelter, robot, heat_pump, ph_regulation, treatment ; `details` = JSON (schéma 2) |
| `products` | `pool_id`, `name`, `brand`, `category`, `form`, `active_ingredient`, `concentration`, `ref_dose`, `notes` | catalogue par piscine, pré-rempli de 12 produits courants à la création (schéma 2) |
| `attachments` | `pool_id`, `file_id`, `mime`, `size`, `kind`, `linked_table`, `linked_id` | images JPEG/PNG ≤ 5 Mo rangées dans `pools/<id>/images/` du Drive ; `kind` ∈ pool_photo, equipment_photo, other (schéma 2) |
| `partitions` | `pool_id`, `year`, `spreadsheet_id`, `schema` | un classeur annuel par piscine pour les tables volumineuses (schéma 3) |
| `targets` | `pool_id`, `param`, `green_min`, `green_max`, `orange_min`, `orange_max` | plages modifiées par l'admin ; case vide = sans limite (schéma 3) |
| `latest_values` | `pool_id`, `param`, `value`, `taken_at`, `measurement_id`, `source` | dernière valeur de chaque paramètre, pour le tableau de bord sans relire l'historique (schéma 3) |
| `tasks` | `pool_id`, `title`, `type`, `every_days`, `weekdays`, `season`, `last_done`, `next_due`, `email`, `enabled` | `weekdays` = JSON `[1,4]` (lundi = 1) ou `[]` ; `season` ∈ in_service, winter, always ; dates `AAAA-MM-JJ` (schéma 4) |
| `ai_usage` | `day`, `pool_id`, `email`, `provider`, `model`, `kind`, `tokens_in`, `tokens_out`, `searches`, `cost_eur`, `status`, `prompt_version` | un appel IA par ligne ; `kind` ∈ image, expert, lookup, test ; `status` = ok ou message d'erreur (schéma 6) |
| `audit` | `id`, `at`, `actor`, `action`, `target`, `details` | jamais de secret dans `details` |

## Classeurs annuels (partitions)

`pools/<id>/data/PoolMgmt-<id>-<année>`, créé à la première mesure de l'année et noté dans `partitions`.

| Onglet | Colonnes propres | Notes |
|---|---|---|
| `treatments` | `pool_id`, `done_at`, `product_id`, `product_name`, `quantity`, `unit`, `reason`, `note`, `obs_d1`, `obs_d2`, `attachment_id` | `unit` ∈ mL, L, g, kg, galet, dose ; `reason` ∈ maintenance, catch_up, shock, preventive, wintering, restart (classeur v2) |
| `maintenance` | `pool_id`, `done_at`, `type`, `note`, `attachment_id`, `task_id` | types : voir `MAINTENANCE_TYPES` dans `apps-script/src/Journal.js` (classeur v2) |
| `measurements` | `pool_id`, `taken_at`, `source`, `values`, `note`, `attachment_id` | une ligne par séance ; `values` = JSON `{"ph":7.3,"fc":1.2,"cc":0.2,…}` (valeurs calculées `cc` et `lsi` incluses) ; `source` ∈ manual, spintouch, iopool, strip, photo, other |

Paramètres : `ph`, `fc`, `tc`, `cc` (calculé), `cya`, `orp`, `ao`, `ta`, `ch`, `th`, `phos`, `salt`, `cu`, `fe`, `br`, `temp`, `turb`, `lsi` (calculé), `aspect` (texte). Liste et bornes : `apps-script/src/Ranges.js` (et `web/js/params.js`, identique).

## Historique des schémas

- **1** (v0.1.0) : `_meta`, `accounts`, `pools`, `members`, `audit`.
- **2** (v0.2.0) : colonnes `shape`, `dimensions`, `photo_id` dans `pools` ; onglets `equipment`, `products`, `attachments` ; catalogue de produits ajouté aux piscines existantes.
- **3** (v0.3.0) : onglets `partitions`, `targets`, `latest_values` ; classeurs annuels de mesures.
- **4** (v0.4.0) : onglet `tasks`, colonne `accounts.calendar_token` ; classeurs annuels v2 (`treatments`, `maintenance`).
- **5** (v0.5.0) : colonnes `address`, `latitude`, `longitude`, `offpeak`, `filtration_min_hours` dans `pools` (localisation pour la météo, heures creuses).
- **6** (v0.6.0) : onglet `ai_usage` (journal des appels IA).
- **7** (v0.7.0) : colonnes de saison (`season_since`, `restart_threshold`, `restart_alert_days`, `restart_alerts`) et iopool (`iopool_id`, `iopool_title`, `iopool_last_at`, `iopool_mode`, `iopool_status`) dans `pools`.

## Règles de migration

- `SCHEMA_VERSION` (dans `apps-script/src/Version.js`) donne la version attendue ; `MIGRATIONS` (dans `Schema.js`) la liste ordonnée.
- À chaque requête, le serveur compare avec `_meta.schema_version` ; s'il reste des migrations : **copie de sauvegarde** dans `backups/`, puis exécution dans l'ordre.
- Une migration doit être idempotente et ne fait qu'**ajouter** (onglets, colonnes à droite). On ne renomme ni ne supprime une colonne : on en ajoute une nouvelle et on migre les valeurs.
- Ne pas modifier les onglets à la main (ordre des colonnes libre, mais les noms d'en-tête font foi).
