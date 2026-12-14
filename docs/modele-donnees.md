# Modèle de données — schéma 1

Classeur `PoolMgmt-Data` dans le dossier Drive `PoolMgmt`. Un onglet par table, ligne 1 = noms de colonnes.
Colonnes communes (sauf `_meta` et `audit`) : `id` (UUID), `created_at`, `created_by`, `updated_at`, `updated_by` (dates ISO 8601 UTC, auteurs = e-mails), `deleted` (suppression logique).

| Onglet | Colonnes propres | Notes |
|---|---|---|
| `_meta` | `key`, `value` | `schema_version`, `migrated_at`, `migrated_by_version` |
| `accounts` | `email`, `display_name`, `state`, `request_message`, `origin`, `validated_by`, `validated_at`, `refused_at`, `last_login_at`, `max_pools` | `state` ∈ pending, approved, refused, suspended ; `origin` ∈ request, owner_invite, admin_invite, owner |
| `pools` | `name`, `volume_m3`, `timezone`, `season_state` | `timezone` = Europe/Paris, `season_state` = in_service |
| `members` | `pool_id`, `email`, `role`, `status`, `invited_by` | `role` ∈ admin, user, reader ; `status` ∈ active, pending |
| `audit` | `id`, `at`, `actor`, `action`, `target`, `details` | jamais de secret dans `details` |

## Règles de migration

- `SCHEMA_VERSION` (dans `apps-script/src/Version.js`) donne la version attendue ; `MIGRATIONS` (dans `Schema.js`) la liste ordonnée.
- À chaque requête, le serveur compare avec `_meta.schema_version` ; s'il reste des migrations : **copie de sauvegarde** dans `backups/`, puis exécution dans l'ordre.
- Une migration doit être idempotente et ne fait qu'**ajouter** (onglets, colonnes à droite). On ne renomme ni ne supprime une colonne : on en ajoute une nouvelle et on migre les valeurs.
- Ne pas modifier les onglets à la main (ordre des colonnes libre, mais les noms d'en-tête font foi).
