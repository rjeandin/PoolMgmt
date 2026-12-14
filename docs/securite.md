# Sécurité et confidentialité

## Ce qui est protégé, et comment

| Élément | Protection |
|---|---|
| **Accès à l'application** | Connexion Google uniquement. Le serveur contrôle d'abord sur place la forme du jeton d'identité, son destinataire, son émetteur et son expiration (un jeton fantaisiste ne coûte aucun appel extérieur ; un jeton refusé est mémorisé une minute). Il le fait ensuite vérifier par Google (point *tokeninfo*, qui contrôle la signature), puis contrôle le destinataire (l'identifiant client de l'application), l'émetteur, l'expiration et l'adresse vérifiée. |
| **Qui peut entrer** | Tout nouveau compte est « en attente » tant que le propriétaire ne l'a pas validé (ou invité). Un compte refusé ou suspendu ne peut plus rien faire, avec effet immédiat. |
| **Qui voit quoi** | Chaque action vérifie le rôle dans la piscine concernée (lecture seule < utilisateur < admin). Une piscine dont on n'est pas membre est introuvable. |
| **Création de piscines** | Limitée par compte (3 par défaut, réglable par le propriétaire), et au plus deux fois cette limite en créations sur 30 jours, suppressions comprises. |
| **Invitations** | Un admin de piscine invite au plus 10 adresses non validées par jour ; chacune doit être validée par le propriétaire. |
| **Images** | JPEG ou PNG vérifiés, 5 Mo par image, 200 par piscine, 60 Mo par compte et par jour. |
| **Données** | Dans le Google Drive du propriétaire de l'application (classeurs, images). Rien n'est stocké ailleurs, à part le cache de session du navigateur. |
| **Clés** (IA, iopool) | Dans les propriétés du script Apps Script. Jamais dans le classeur, le dépôt ou les réponses envoyées à la page. |
| **Lien d'agenda** | Jeton aléatoire (32 caractères hexadécimaux, environ 122 bits) propre à chaque utilisateur, renouvelable. Il ne donne accès qu'aux titres et dates des tâches. |
| **Affichage** | Tout texte (y compris les réponses de l'IA et d'iopool) est échappé avant affichage. Les liens cités par l'IA sont limités à http(s). |
| **Classeurs et exports** | Les textes commençant par `=`, `+`, `-` ou `@` sont neutralisés, pour qu'ils ne s'exécutent jamais comme une formule dans Google Sheets ou Excel. |
| **Dépôt public** | `npm run check-secrets` refuse les fichiers `.env*`, `.clasp.json`, `.clasprc.json`, `credentials*.json`, `token.json`, `*.pem`, `*.key`, et tout fichier contenant une clé API Google, une clé Anthropic, une clé privée, un code secret de client OAuth, un jeton Google ou une clé de compte de service ; la CI le lance à chaque envoi. Les adresses e-mail réelles ne sont jamais écrites dans le code (les tests utilisent des adresses fictives). |
| **Coûts** | Plafonds d'appels IA par jour (piscine, utilisateur, total, budget en euros), vérifiés avant chaque appel ; chaque appel réserve son coût au départ, si bien que des appels simultanés ne dépassent pas le budget. Les demandes d'accès répétées n'envoient pas plusieurs e-mails. |
| **Localisation** | Arrondie à environ 100 m ; elle ne sert qu'à la météo. |

## Données envoyées à des services extérieurs

| Service | Quoi | Quand |
|---|---|---|
| Open-Meteo | Coordonnées arrondies de la piscine | Météo et estimation de remise en service |
| Gemini ou Claude (si activé) | Profil du bassin, mesures, traitements, photo d'analyse | Boutons « 🤖 » uniquement |
| iopool (si activé) | Clé API du compte iopool | Import des mesures |
| Google (Gmail, Drive, Sheets) | Tout, puisque c'est le stockage | Toujours |

Aucune adresse e-mail n'est envoyée à Open-Meteo, iopool ou l'IA.

## Revue de sécurité de la v1.0

La v1.0 a fait l'objet d'une revue de sécurité de tout le code (authentification, contrôle des rôles sur chaque action, secrets, injections, affichage, abus de ressources). Elle n'a rien trouvé de critique ni de grave ; ses constats et leurs corrections sont listés dans le [journal des versions](../CHANGELOG.md), rubrique 1.0.0.

## Signaler un problème

Ouvrez une *issue* sur le dépôt GitHub, sans y mettre de données personnelles ni de clé. Pour un problème sensible, contactez directement le propriétaire de l'instance.
