# Journal des versions

Toutes les évolutions notables du projet sont consignées ici.
Format : [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/), versions [SemVer](https://semver.org/lang/fr/).
Préfixes : `[web]` page, `[server]` Apps Script, `[schema]` structure des données.

## [Unreleased]

## [1.8.0] – 2026-12-28
Serveur et page : recoller Code.gs (schéma 14, sauvegarde automatique avant la mise à jour du classeur).
### Ajouté
- Source de mesure « Lovibond Scuba3s » (saisie, import, lecture de photo par l'IA) ; une mesure Scuba3s fait avancer la tâche « analyse complète », comme le SpinTouch.
- Phosphates en ppb ou en mg/L au choix dans la saisie (mg/L × 1000) ; la saisie rapide comprend « phosphates 0,8 mg/L » ; l'IA convertit les mg/L du Scuba3s.
- Valeurs au-delà de la limite de l'appareil (« <20 » pour le stabilisant, « >300 » pour le TAC…) : bouton « < > » à côté de chaque champ, saisie rapide et import CSV. Elles sont gardées avec leur sens, colorées correctement (« <20 » est vert en chlore non stabilisé, rouge pour des galets) et affichées « <20 » ; elles ne sont pas tracées dans les courbes.

### Corrigé (relecture)
- « <20 » gardait sa marque partout : écran de résultat après la saisie, calendrier de santé, fiche de saison, alertes, vue d'ensemble des piscines, contexte de l'IA.
- Le conseil « Stabilisant bas » s'affiche aussi pour « <20 » (chlore stabilisé).
- Import CSV : une colonne « Phosphates (mg/L) » est convertie en ppb.
- Version des consignes de l'IA passée à 1.1.0.

## [1.7.1] – 2026-12-28
Page seulement : rien à recoller dans Apps Script.
### Ajouté
- Pastilles colorées : une couleur par thème, la même partout (eau bleu, chimie violet, météo et coûts orange, filtration turquoise, tâches vert, alertes rouge, réglages gris).
- Une pastille sur chaque titre de carte et de rubrique : Paramètres, Alertes et notifications, Stock, Admin, Fiche de saison, réglages.
- 22 icônes nouvelles (bâche, abri, robot, pompe à chaleur, pH, chlore, stabilisant, phosphates, bidon, agenda, euro, e-mail, téléphone, électricité, horloge, balance, algues, localisation, poubelle, import, clé, historique) ; chaque équipement a la sienne.
- Pictogramme du paramètre sur les tuiles de valeurs de l'accueil.
- Écrans vides illustrés (aucune piscine, aucune mesure, journal vide) avec une phrase d'aide.
- Logo sur l'écran de connexion.
### Corrigé
- Un carré coloré s'affichait derrière la note de la carte « Santé de l'eau ».

## [1.7.0] – 2026-12-17

Application installable améliorée : notifications de l'application, écran de démarrage, raccourcis. **Le serveur change : Code.gs à recoller** (schéma 13).

### Ajouté
- [web] **Notifications de l'application** (iPhone iOS 16.4+ avec PoolMgmt sur l'écran d'accueil, Android, ordinateur) : Alertes et notifications → « Activer sur cet appareil » ; liste des appareils, retrait, essai ; pastille sur l'icône effacée à l'ouverture.
- [web] Choix « Téléphone : passer par l'application PoolMgmt, ntfy ou les deux ».
- [server] Web Push signé (VAPID, ECDSA P-256) depuis Apps Script : signal vide, le texte des alertes est récupéré par l'appareil avec son jeton secret (`pushInbox`) ; clé dans les propriétés du script ; services acceptés : Apple, Google, Mozilla, Microsoft ; appareil retiré quand l'abonnement expire.
- [web] Écran de démarrage de l'iPhone (11 tailles, du SE au 16 Pro Max) et écran d'attente au lancement.
- [web] Raccourcis de l'icône (Android) « Ajouter une mesure » et « Saisie rapide » ; lien direct `?go=measure` ou `?go=quick`.
- [schema] 13 : table `push_devices`.

### Corrigé (relecture)
- Le serveur ne se bloque plus sur les appels anonymes des appareils : jeton vérifié avant tout, verrou pris seulement pour vider une boîte non vide.
- Le téléphone refait un essai si le serveur est occupé, au lieu d'afficher « Nouvelle alerte » sans détail.
- Jeton de l'appareil perdu (cache vidé) : réenregistré tout seul à l'ouverture de l'application.
- Réactiver les notifications ne crée plus de doublon d'appareil.
- Retirer « cet appareil » le désabonne aussi localement ; la liste indique « (cet appareil) ».
- Un envoi refusé définitivement ne laisse plus l'alerte en attente pour une notification suivante.

## [1.6.0] – 2026-12-16

Alertes et notifications réglables par chacun. **Le serveur change : Code.gs à recoller** (schéma 12).

### Ajouté
- [web] Plus → **Alertes et notifications** : pour chaque alerte (tâches, valeur hors plage, pas de relevé, sonde iopool, stock bas, risque d'algues, météo, remise en service, administration), les moyens (e-mail, téléphone) et le moment (tout de suite ou résumé du matin), avec ses réglages (niveau, nombre de jours, seuil de chaleur) ; heure du résumé, silence la nuit, délai avant de répéter une alerte, piscines suivies, rappel d'agenda ; essais par e-mail et sur le téléphone.
- [server] Notifications sur le téléphone par l'application gratuite **ntfy** : un sujet secret par personne, renouvelable.
- [server] Moteur d'alertes au passage horaire (`hourlyIopool`) et quotidien (`dailyDigest`) : alertes « tout de suite », attente de la fin du silence, résumé du matin à l'heure choisie ; les e-mails iopool, remise en service, demandes d'accès et quota IA suivent les réglages de chacun.
- [server] Agenda : rappel à l'heure choisie (VALARM) et piscines coupées retirées.
- [schema] 12 : colonnes `notif_prefs`, `notif_state` et `ntfy_topic` sur les comptes.

### Modifié
- [server] Le résumé du matin remplace l'ancien e-mail « tâches en retard » ; une sonde iopool muette est signalée aux admins tout de suite (réglable).

### Corrigé (relecture)
- [server] L'alerte « action iopool » ne part qu'une fois tant qu'elle reste signalée (elle partait deux fois, puis chaque jour).
- [server] Un relevé hors plage n'est signalé qu'une fois (il revenait chaque jour tant qu'on ne remesurait pas).
- [server] Une condition qui oscille (chaleur autour du seuil, risque d'algues) ne renvoie plus d'alerte avant le délai choisi ; une évaluation en échec ne fait plus repartir les alertes.
- [server] Au-delà de 5 alertes téléphone d'un coup, les suivantes sont regroupées dans une notification au lieu d'être perdues.

## [1.5.0] – 2026-12-16

Saisie hors réseau, rappels conseillés, fiche de saison ; reprend aussi tout le contenu de la 1.4.0 (jamais publiée seule). **Le serveur change : Code.gs à recoller** (schéma 11).

### Ajouté
- [web] **Saisie hors réseau** : une mesure, un traitement, un entretien ou une tâche cochée enregistrés sans réseau sont gardés sur le téléphone (bandeau « saisie(s) en attente d'envoi ») et envoyés dans l'ordre dès que le réseau revient ; les écrans déjà vus restent lisibles hors réseau. Un traitement mis en attente est envoyé sans les avertissements de dose.
- [web] Page gardée en cache pour s'ouvrir sans réseau (service worker, réseau d'abord).
- [web] Piscine → Tâches : **Rappels conseillés** (étalonnage de la sonde et changement de bidon si régulation de pH, péremption des réactifs, analyse complète, lavage du filtre), ajoutés en un geste.
- [server] Type d'entretien « Réactifs et disques (péremption) ».
- [server] `seasonReport` : bilan d'une année (statistiques par mesure, jours verts/orange/rouges, traitements, entretien, consommation).
- [web] Historique → **Fiche de saison** : bilan imprimable ou enregistrable en PDF.

### Corrigé (relecture)
- [web] File hors réseau : une erreur passagère (serveur occupé, mise à jour requise) ne supprime plus les saisies en attente ; elles gardent l'heure où elles ont été faites ; elles ne sont renvoyées que pour leur auteur ; une nouvelle saisie passe derrière celles qui attendent ; un seul onglet vide la file à la fois.
- [server] Une saisie renvoyée avec le même identifiant (réponse perdue après l'enregistrement) n'est enregistrée qu'une fois.
- [server] iopool : l'e-mail « action à faire » ne repart plus si l'import échoue ensuite, ni quand on ré-associe le même bassin.

## [1.4.0] – 2026-12-16

Accueil selon la saison et personnalisable, onglet Piscine en groupes, conseils iopool. Publiée avec la 1.5.0.

### Ajouté
- [web] Accueil rangé selon la saison (en saison, en hivernage, en remise en route) ; cartes détaillées repliées sous « Plus d'informations ».
- [web] ⚙ → **Personnaliser l'accueil** : chaque carte affichée, repliée ou masquée, et son ordre ; réglage gardé sur l'appareil.
- [web] Onglet Piscine en quatre groupes : Le bassin, Le traitement, Le suivi, Administration.
- [server] iopool : durée de filtration conseillée et « action requise » relevées à chaque import ; e-mail aux membres (hors lecteurs) quand une action est signalée, une seule fois tant qu'elle le reste ; la vue d'ensemble signale la sonde à vérifier.
- [web] Accueil : encadré « iopool signale une action à faire » et durée conseillée par iopool dans la carte Filtration.
- [schema] 11 : colonnes `iopool_action` et `iopool_filtration` sur les piscines.

## [1.3.1] – 2026-12-16

Page seule : **pas de Code.gs à recoller** (le serveur reste en 1.3.0).

### Corrigé
- [web] Sonde iopool : une clé enregistrée sans bassin choisi apparaissait comme « Non associée ». Le menu indique maintenant « Clé enregistrée, bassin à choisir » et la fiche « Clé enregistrée ✓ », en rappelant que la clé n'est jamais réaffichée.
- [web] Après l'enregistrement de la clé, un compte iopool qui n'a qu'un bassin est associé tout de suite ; sinon un message invite à toucher le bon bassin.

## [1.3.0] – 2026-12-16

Remise en service guidée et recherche dans l'application. **Le serveur change : Code.gs à recoller** (schéma 10).

### Ajouté
- [web] **Remise en service guidée** : plan jour par jour (préparation, remise en route, équilibrage, choc, contrôle, retour à la normale), doses calculées pour le volume et le type de traitement, corrections tirées de la dernière analyse, étapes selon les équipements ; « Noter ce traitement » pré-rempli (motif « Remise en route »). Accès : carte Remise en service de l'accueil, Piscine → Saison, recherche.
- [web] **Recherche** (loupe de l'en-tête) : trouve l'écran ou le réglage à partir de mots-clés, sans tenir compte des accents ni des pluriels ; produits et tâches trouvés par leur nom ; résultats filtrés selon le rôle.
- [server] `setRestartProgress` : étapes cochées, ouvert aux utilisateurs (pas aux lecteurs) ; avancement renvoyé dans les détails de la piscine.
- [schema] 10 : colonne `restart_progress` sur les piscines.

### Corrigé (relecture)
- Guide : plus de « Dose : 0 mL » pour les phosphates (la dose suit la notice) ; traitement inconnu ou brome : renvoi à la notice au lieu d'une dose de chlore.
- Les coches sont fusionnées côté serveur, étape par étape : deux membres qui cochent en même temps ne s'écrasent plus.
- L'avancement du guide repart de zéro à l'entrée en hivernage.

## [1.2.0] – 2026-12-15

Import de relevés, saisie rapide, suivi après traitement, consommation et coûts. **Le serveur change : Code.gs à recoller** (schéma 9).

### Ajouté
- [web] **Saisie rapide** (Ajouter → Saisie rapide) : une phrase comme « pH 7,3 eau 26° ajout 1 L oxygène actif » devient une mesure et des traitements, avec un aperçu avant l'enregistrement. Analyse locale, sans IA.
- [web] [server] **Import de relevés** (Piscine → Données) : fichier CSV ou tableau collé, colonnes reconnues par leur titre, aperçu, lignes fautives écartées, doublons ignorés, envoi par lots de 500. Action `importMeasurements` (admin).
- [web] [server] **Suivi après traitement** : carte sur l'accueil (remesurer, effet obtenu avant → après), effet observé du pH− et du pH+ sur le bassin. Action `treatmentFollowUp`.
- [web] **Doses de pH ajustées** d'après l'effet observé dès 3 corrections suivies, bornées de ×0,67 à ×1,5.
- [web] [server] **Consommation et coûts** (Stock → Consommation et coûts) : produits par mois et par an, coût, électricité estimée de la filtration. Prix payé au réapprovisionnement, prix par kg ou par litre dans la fiche produit, puissance de la pompe et prix du kWh dans le bassin. Action `consumption`.
- [schema] Schéma 9 : `products.unit_price`, `pools.pump_power_w`, `pools.kwh_price`.

### Corrigé (relecture)
- La puissance de la pompe et le prix du kWh n'étaient pas relus par la page : un enregistrement de la filtration les effaçait.
- Saisie rapide : la confirmation d'un avertissement ne vaut plus que pour le traitement concerné ; modifier le texte repart de zéro ; un mot court comme « ph » ne désigne plus un produit par erreur.
- Prix de référence d'un produit compté en galets ou en doses : il est maintenant par galet ou par dose, plus par kg.
- Import : plusieurs relevés sans heure le même jour ne sont plus pris pour des doublons ; une date impossible avec fuseau est refusée.

## [1.1.0] – 2026-12-15

Santé de l'eau, menus réorganisés, stock, bandelettes, chlore stabilisé ou non, bâche et abri. **Le serveur change : Code.gs à recoller** (schéma 8).

### Ajouté
- [web] **Santé de l'eau** sur l'accueil : note sur 100 avec illustration du bassin, sous-notes (désinfection, équilibre, clarté, algues), mini-courbes de tendance sur 14 jours dans les tuiles.
- [web] **Balance de Taylor** (TAC, pH, dureté) avec le pH d'équilibre, le verdict agressive / équilibrée / entartrante (indice de Langelier corrigé de la température et du stabilisant) et le mode **Et si…**.
- [web] **Efficacité du chlore** (chlore libre / stabilisant, chloramines, redox) et **risque d'algues** avec ses facteurs et les actions préventives.
- [web] **Bâche et abri** : Poser / Retirer, Ouvrir / Fermer depuis l'accueil ; pris en compte dans le risque d'algues et la température prévue. Fiche bâche : modèle, couleur, épaisseur, gain de température, évaporation.
- [web] **Température de l'eau prévue** sur 7 jours.
- [web] **Stock** : onglet dédié, stock bas, réapprovisionnement ; décompte à chaque traitement.
- [web] **Bandelettes** : nuancier à toucher pour chlore libre, chlore total, pH, TAC, stabilisant, dureté.
- [web] **Historique en trois volets** : Mesures, Traitements et entretien, Calendrier coloré.
- [server] `restockProduct`, `waterForecast` ; `getPoolDetails` renvoie l'état de la bâche et de l'abri et la date du dernier choc.
- [schema] Schéma 8 : colonnes de stock des produits ; produits « Chlore liquide (non stabilisé) » et « Chlore choc non stabilisé (hypochlorite de calcium) » ajoutés aux piscines existantes.

### Modifié
- [web] **Navigation** : Accueil, **Piscine** (fiche et paramètres, membres), **＋ Ajouter** (Mesure, Bandelettes, Traitement, Entretien), Historique, **Stock**. Les réglages de l'application passent sous l'icône ⚙.
- [web] [server] **Chlore stabilisé et non stabilisé distingués** : traitements séparés, plages de stabilisant propres (0–20 ppm ou 30–50 ppm), doses avec le bon produit, dilution conseillée au bon seuil, avertissement si un produit stabilisé est utilisé en traitement non stabilisé.

### Corrigé (relecture)
- Le conseil « Chaleur » propose le chlore non stabilisé quand le traitement l'est.
- La migration n'ajoute que les deux nouveaux chlores : un produit supprimé par l'admin ne revient pas.
- Modifier un produit sans toucher à sa quantité ne réécrit plus le stock (décompté entre-temps par un traitement).
- Feuille « Ajouter » vraiment modale (fond inerte, Tab reste dedans).
- Balance de Taylor : dureté calcique à 0 → dureté totale ; ligne et pH d'équilibre tous deux corrigés du sel.
- Pas de carte « Efficacité du chlore » pour le brome ou un traitement non renseigné.

## [1.0.2] – 2026-12-14

Refonte de l'interface (page seulement : le serveur 1.0.1 reste valable, pas de Code.gs à recoller).

### Modifié
- [web] **Barre d'onglets en bas**, comme une application iPhone : Accueil, Journal, **＋ Mesurer** (bouton central), Historique, Plus. Le nom de la piscine est dans l'en-tête ; avec plusieurs piscines, il sert à changer de piscine.
- [web] **Écran « Plus »** : Paramètres, Membres, + Traitement, + Entretien, Toutes les piscines, Admin (propriétaire), Réglages et aide, Se déconnecter.
- [web] **Accueil centré sur l'état de l'eau** : grand bandeau coloré (« Eau correcte », « À surveiller », « À corriger »), carte **À faire maintenant** avec la dose et le bouton **J'ai fait ce traitement**, valeurs en grosses tuiles avec une jauge de position dans la plage, tâches à cocher, météo, **filtration sur une frise de 24 h** (heures creuses en fond), conseils détaillés, fiche du bassin repliée.
- [web] **Mesure** : photo de l'analyse en tête, grandes valeurs principales, bouton d'enregistrement toujours visible. Après l'enregistrement, **écran de résultat** : état de l'eau, conseils recalculés, **Noter un traitement** (pré-rempli) ou retour à l'accueil.
- [web] **Paramètres en rubriques** : Bassin, Volume, Équipements, Saison, Produits, Plages, Tâches, Sonde iopool, Données (export et suppression), chacune sur son écran.
- [web] **Nouvelle identité visuelle** : dégradé bleu eau, accent turquoise, couleurs réservées aux états, icônes, gros chiffres, **mode sombre** automatique.

### Corrigé (relecture)
- Un écran lent ne remplace plus l'écran choisi entre-temps dans la barre d'onglets.
- Les conseils de l'écran de résultat tiennent compte du stabilisant qui vient d'être saisi.
- Compatibilité iPhone sous iOS 16.0 à 16.3 (la page restait blanche).
- La recherche IA d'un produit ou d'un équipement affiche à nouveau son erreur ; la photo de l'historique se replie.
- Retour possible depuis « Réglages et aide » et « Administration ».
- Contrastes en mode sombre et sur le bandeau orange ; barre d'onglets opaque sur les anciens iPhone.
- Nom de la piscine à jour dans l'en-tête après un renommage.
- Image collée rangée sur le bon équipement ; cartes des piscines utilisables au clavier et avec VoiceOver.

## [1.0.1] – 2026-12-14

### Corrigé
- [web] [server] Une mesure faite seulement d'une **photo et d'une date** (capture SpinTouch, bandelette…) était refusée avec « Saisissez au moins une valeur ». Elle est maintenant enregistrée ; il faut au moins une valeur **ou** une photo.

### Ajouté
- [web] Historique : bouton **📷 Photo** sur chaque mesure qui a une photo, pour l'afficher sous la ligne.

## [1.0.0] – 2026-12-14

Première version complète : toutes les fonctions du cahier des charges v1 sont en place.

### Ajouté
- [web] **Vue d'ensemble des piscines** sur l'écran « Mes piscines » : pour chaque piscine, couleur la plus grave (« Eau correcte », « À surveiller », « À corriger »), pH, chlore, température et redox, âge de la dernière mesure, tâches en retard, saison, sonde iopool à vérifier ; avec plusieurs piscines, une ligne de synthèse. Un seul appel au serveur, qui ne lit que les dernières valeurs.
- [web] [server] **Export complet d'une année** (admin, Paramètres → Général) : trois CSV (mesures, traitements, entretien), formules neutralisées.
- [server] **Sauvegarde hebdomadaire** (nouveau déclencheur `weeklyBackup`) et **à la demande** (Admin → Sauvegardes) : dossier `backups/Hebdo AAAA-MM-JJ` avec le classeur principal et les classeurs de mesures de l'année en cours et de la précédente ; les 12 dernières sont gardées.
- [web] **Coller une image** : bouton « Coller une image » à côté de « Prendre une photo » et « Choisir une image », partout où l'on joint une photo (mesure, traitement, entretien, piscine, équipement). Sur iPhone : faire la capture d'écran, la copier, puis toucher le bouton et accepter « Coller ». Sur ordinateur, Ctrl+V (Cmd+V) fonctionne aussi sur tous ces écrans, et plus seulement sur celui des mesures.
- Documentation : [guide d'utilisation](docs/guide-utilisateur.md), [sécurité et confidentialité](docs/securite.md), déclencheurs et restauration dans [exploitation](docs/exploitation.md), modules dans [architecture](docs/architecture.md), dépannage dans le README.

### Modifié
- [web] L'export CSV de l'historique et l'export annuel partagent le même module (`web/js/csv.js`).
- Compatibilité page ↔ serveur : même majeure et même mineure, y compris à partir de 1.0 (la règle prévue « même majeure » aurait laissé une page plus récente appeler des actions inconnues du serveur).

### Sécurité (revue v1.0)
Revue de tout le code : aucun problème critique ni grave. Corrections apportées :
- [server] **Limite de piscines** : supprimer puis recréer des piscines ne la contourne plus (au plus deux fois la limite en créations sur 30 jours glissants, piscines supprimées comprises).
- [server] **Images** : 60 Mo d'images par compte et par jour au plus, en plus des 5 Mo par image et 200 images par piscine.
- [server] **Requêtes anonymes** : la forme, le destinataire, l'émetteur et l'expiration du jeton Google sont contrôlés sur place avant d'interroger Google, et un jeton refusé est mémorisé une minute. Un inconnu ne peut plus épuiser le quota d'appels sortants d'Apps Script.
- [server] **Invitations** : un admin de piscine peut inviter au plus 10 adresses non encore validées par jour (chacune envoie un e-mail au propriétaire). Une panne d'envoi d'e-mail ne fait plus échouer l'invitation ni la demande d'accès.
- [server] **Budget IA en euros** : chaque appel réserve 0,05 € avant de partir, remplacés par le coût réel à la fin. Plusieurs appels simultanés ne peuvent plus dépasser le budget du jour.
- Dépôt : `check-secrets` et `.gitignore` refusent aussi `.env.*`, `.clasprc.json`, `credentials*.json`, `token.json`, `*.pem`, `*.key`, le code secret du client OAuth (`GOCSPX-…`), les jetons d'accès et d'actualisation Google et les clés de compte de service.
- Non retenu pour l'instant : une politique de sécurité du contenu (CSP) sur la page. Elle pourrait bloquer la vraie connexion Google, qui ne peut pas être testée ici ; à revoir dans une version suivante.

## [0.7.0] – 2026-12-14

### Ajouté
- [web] **Quatre états de saison** : En service, Hivernage actif (filtration réduite), Hivernage passif (filtration coupée), Remise en route. Le changement se fait dans Paramètres → Général, avec une date et une **liste de contrôle** propre à chaque état (purge du bloc, bâche, choc de remise en route…). Il est noté au journal d'entretien (« Changement de saison »).
- [web] **Carte « Remise en service »** sur l'accueil pendant l'hivernage et la remise en route : date estimée où l'eau atteindra le seuil (12 °C par défaut), fourchette, courbe des relevés et de la projection.
- [server] **Estimation** par un bilan thermique simple : chaque jour, l'eau se rapproche de la température de l'air et gagne de la chaleur avec l'ensoleillement, selon l'abri, la bâche et la profondeur. Météo Open-Meteo : 92 jours passés et 16 jours de prévisions, puis moyenne des trois dernières années (normales approchées si l'archive est indisponible). Le modèle se **recale sur les relevés** de la piscine dès trois relevés (moindres carrés).
- [server] **E-mails de remise en service** (déclencheur quotidien existant) : un e-mail X jours avant la date estimée (14 par défaut, réglable), puis un e-mail le jour où un relevé dépasse le seuil, avec la liste de remise en route. Une fois par hivernage.
- [web] [server] **Sonde iopool** : l'admin enregistre la clé API de son compte iopool (Paramètres → Général), choisit le bassin, et la dernière mesure (température, pH, redox) est importée comme mesure de source « iopool ». Import à la demande (« Importer maintenant ») et toutes les heures avec le nouveau déclencheur `hourlyIopool`. Une mesure n'est importée qu'une fois (horodatage) ; les mesures non valides ou hors plage sont ignorées.
- [server] Sonde muette plus de 3 jours en saison, ou erreur iopool : signalé sur l'accueil et dans le résumé quotidien des admins.
- [web] Filtration en hivernage actif : environ température ÷ 3 (2 h au moins), 8 h au moins quand il gèle ; rappel du filtrage continu à la remise en route.
- [schema] Schéma 7 : colonnes `season_since`, `restart_threshold`, `restart_alert_days`, `restart_alerts`, `iopool_id`, `iopool_title`, `iopool_last_at`, `iopool_mode`, `iopool_status` dans `pools`.

### Sécurité
- [server] La clé iopool est stockée dans les propriétés du script (`IOPOOL_KEY_<piscine>`), jamais renvoyée à la page.

### Corrigé (relecture)
- [server] Une piscine mise en hivernage avec une eau encore au-dessus du seuil (courant en octobre) déclenchait aussitôt l'e-mail « seuil atteint » et faisait perdre l'alerte du printemps. « Atteint » exige désormais un relevé passé sous le seuil depuis le début de l'hivernage.
- [server] iopool : une mesure datée dans le futur n'est plus réimportée chaque heure ; ré-associer le même bassin ne crée plus de doublon.
- [server] Supprimer une piscine efface aussi sa clé iopool ; une erreur du résumé quotidien n'empêche plus les alertes de saison.
- [web] L'estimation est recalculée quand le seuil, la localisation ou l'équipement change.

### Remarque
- Le format exact des réponses iopool n'a pas pu être vérifié (documentation inaccessible depuis l'environnement de développement) : la lecture est tolérante (`latestMeasure`, `measuredAt` en date ISO ou en secondes).

## [0.6.0] – 2026-12-14

### Ajouté
- [web] **Lecture d'une photo ou d'une capture d'analyse par l'IA** (SpinTouch, iopool, bandelette…) : après avoir joint la photo à une mesure, « 🤖 Lire les valeurs de la photo » pré-remplit le formulaire. Les valeurs lues sont surlignées et rien n'est enregistré sans validation.
- [web] **Analyse approfondie** (carte Conseils) : l'IA reçoit le profil du bassin, le traitement, le catalogue, les plages, les 30 derniers jours de mesures, traitements et entretien, la météo prévue et les conseils automatiques. Elle rend un diagnostic, les causes probables, un plan d'action daté et les points de vigilance ; un désaccord avec les conseils automatiques est signalé, jamais tranché.
- [web] **Fiche automatique** : dans Paramètres → Produits (« Remplir une fiche avec l'IA ») et Équipements (robot, pompe à chaleur, régulation pH, traitement), l'IA cherche la référence sur internet et pré-remplit les champs, avec les sources citées. Rien n'est enregistré sans validation.
- [web] Admin → **IA** (propriétaire) : fournisseur (Gemini gratuit ou Claude), clés, modèles, plafonds par jour (par piscine, par utilisateur, au total, budget en €), tarifs pour l'estimation, bouton « Tester », usage du mois.
- [server] Module IA commun aux deux fournisseurs (`Ai.js`), consignes versionnées (`Prompts.js`, version 1.0.0). Plafonds vérifiés avant chaque appel, e-mail au propriétaire au premier dépassement du jour. Les appels IA ne prennent pas le verrou global.
- [schema] Schéma 6 : onglet `ai_usage`.

### Sécurité
- [server] Les clés IA restent dans les propriétés du script ; elles ne sont jamais renvoyées à la page. Les valeurs lues par l'IA sont bornées comme une saisie manuelle ; les sources citées sont limitées aux liens http(s).

### Corrigé (relecture)
- [server] Un échec d'envoi de l'e-mail d'alerte ne masque plus le message « quota IA atteint » ; les jetons consommés par un appel interrompu en cours de recherche sont comptés dans le budget.

## [0.5.0] – 2026-12-14

### Ajouté
- [web] Carte « Météo » sur l'accueil : aujourd'hui et les 3 jours suivants (Open-Meteo, gratuit et sans clé, interrogé par la page ; mis en cache 1 h).
- [web] Localisation de la piscine (Paramètres → Général) : recherche de la commune ou position actuelle du téléphone. Elle ne sert qu'à la météo et est arrondie à ~100 m.
- [web] Carte « Conseils » : règles fixes, les valeurs à corriger d'abord. pH, TAC, chlore libre selon le stabilisant, chloramines, redox, stabilisant, phosphates, équilibre de Langelier, dureté, turbidité, chaleur et orages prévus, mesure ancienne. Doses indicatives calculées sur le volume, avec le produit du catalogue ; « Noter ce traitement » pré-remplit la saisie.
- [web] Carte « Filtration » : durée conseillée (température de l'eau ÷ 2, ajustée selon la chaleur, les orages, la baignade, l'abri et l'état de l'eau), placée d'abord dans les heures creuses, deux plages au plus. Case « Baignade intense aujourd'hui ».
- [web] Heures creuses (deux plages) et durée minimale de filtration dans Paramètres → Général.
- [server] `updatePool` accepte `location`, `offpeak`, `filtration_min_hours` (contrôlés) ; `getPoolDetails` les renvoie.
- [schema] Schéma 5 : colonnes de localisation et de filtration dans `pools`.

### Corrigé (relecture)
- [web] pH− : la dose est calculée pour la poudre (en kg) quand la piscine n'a pas de pH− liquide.
- [web] Une plage de chlore personnalisée sans maximum ne déclenche plus de fausse alerte « chlore très haut » ; la remontée du chlore vise le bas de la plage verte (moins de produit) ; mise en garde quand le stabilisant est déjà trop haut.
- [server] Coordonnées vides refusées (elles valaient 0,0) ; deux plages d'heures creuses qui se chevauchent refusées.

## [0.4.0] – 2026-12-14

### Ajouté
- [web] Journal de la piscine : chronologie des mesures, traitements et entretiens, filtrable par type et période, suppression (auteur dans les 24 h ou admin).
- [web] « + Traitement » : produit du catalogue, quantité et unité, motif, remarque, photo. Avant d'enregistrer, le serveur signale les incompatibilités (chlore et oxygène actif, pH− puis pH+ en moins de 24 h) ; il faut confirmer pour enregistrer quand même. Effet noté ensuite (J+1, J+2).
- [web] « + Entretien » : lavage du filtre, paniers, robot, bâche, abri, sonde pH, bidon, purge… avec remarque et photo.
- [web] Dates : raccourcis « Maintenant », « Hier », « Avant-hier » sur toutes les saisies (mesure, traitement, entretien) ; date et heure modifiables librement (pas dans le futur).
- [web] Tâches : carte sur l'accueil (en retard en rouge, bientôt en orange, bouton « Fait ») et onglet « Tâches » dans Paramètres (tous les N jours ou certains jours de la semaine, en saison / en hivernage / toute l'année, rappel par e-mail, active). 7 tâches par défaut.
- [web] État de saison (en service / hivernage) dans Paramètres → Général.
- [web] Écran « Réglages et aide » (⚙︎) : taille du texte (A− à A++, propre à l'appareil) et lien d'agenda à ajouter à Google Agenda, iPhone ou Outlook (lien secret renouvelable).
- [server] Résumé quotidien par e-mail des tâches en retard (fonction `dailyDigest`, déclencheur à ajouter une fois, voir `docs/exploitation.md`).
- [server] Agenda iCalendar servi par `…/exec?cal=<jeton>`.
- [schema] Schéma 4 : onglet `tasks`, colonne `calendar_token` dans `accounts`, tâches par défaut pour les piscines existantes. Classeurs annuels : onglets `treatments` et `maintenance` (ajoutés à la première écriture).

### Sécurité
- [server] Le jeton d'agenda de chaque utilisateur n'est plus jamais renvoyé dans les réponses (écran Admin compris), sauf à son titulaire via « Obtenir mon lien ».
- [server] Agenda : un jeton mal formé ou une migration en attente renvoient un agenda vide sans ouvrir le classeur ; textes iCalendar correctement échappés ; caractères de contrôle refusés dans les noms de piscine et les intitulés de tâche.

### Corrigé (relecture)
- [server] Modifier une tâche (ex. cocher l'e-mail) ne déplace plus son échéance ni n'efface son retard ; seule une nouvelle périodicité la recalcule.
- [server] Robot (jours de la semaine) fait la veille : le passage suivant reste celui d'après la date prévue.
- [server] Retour de l'hivernage : les tâches « en saison » repartent d'aujourd'hui au lieu d'apparaître toutes en retard.
- [server] Période invalide dans le journal : message clair au lieu d'« Erreur interne ».

## [0.3.0] – 2026-12-14

### Ajouté
- [web] Tableau de bord de la piscine : dernière valeur de chaque paramètre avec pastille verte, orange ou rouge, âge de la mesure et source ; gros boutons « + Mesure » et « Historique ».
- [web] Saisie d'une mesure : date et heure, source (saisie manuelle, SpinTouch, iopool, bandelette, photo, autre), pH, chlore libre et température d'emblée, 13 autres paramètres sous « Plus de paramètres », aspect de l'eau, remarque. Couleur affichée dès la saisie ; chlore combiné et indice de Langelier calculés. Photo de l'analyse : appareil photo, image ou capture collée.
- [web] Historique : période (7 j à tout), courbes pH et chlore libre (ou un autre paramètre) avec les plages en fond, tableau coloré, export CSV (séparateur « ; », lisible par Excel), suppression d'une mesure.
- [web] Onglet « Plages » dans Paramètres : l'admin modifie les plages vert/orange de chaque paramètre ou revient aux valeurs par défaut.
- [web] Bandeau « Nouvelle version disponible » quand le serveur est plus récent que la page gardée par le navigateur.
- [server] Actions `addMeasurement`, `listMeasurements`, `deleteMeasurement` (auteur dans les 24 h ou admin), `setTarget` ; `getPoolDetails` renvoie les dernières valeurs, leurs couleurs et les plages en vigueur.
- [server] Plages par défaut du cahier des charges ; chlore libre calculé selon le stabilisant ; avec un traitement à l'oxygène actif, le chlore libre devient informatif.
- [schema] Schéma 3 : onglets `partitions`, `targets`, `latest_values`. Les mesures sont rangées dans un classeur par piscine et par année (`pools/<id>/data/PoolMgmt-<id>-<année>`), créé à la première mesure de l'année.

### Amélioré
- [server] Ajouter une ligne ne relit plus que l'en-tête de l'onglet (gros historiques).

### Corrigé
- [server] Un onglet de plus de 1000 lignes (journal d'audit, mesures d'une année chargée) n'empêche plus d'ajouter : la feuille est agrandie automatiquement.
- [server] Supprimer une mesure retrouve la dernière valeur d'un paramètre même si elle date de plusieurs années.

### Sécurité
- [web] Export CSV : un texte commençant par `=`, `+`, `-` ou `@` est neutralisé pour qu'Excel ne l'exécute pas comme une formule.
- [server] Noms de paramètres vérifiés strictement ; les lectures sans verrou n'écrivent plus dans les classeurs annuels.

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
