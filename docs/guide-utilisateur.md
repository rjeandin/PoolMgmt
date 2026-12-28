# Guide d'utilisation

Ce guide décrit PoolMgmt du point de vue de la personne qui s'en sert au bord du bassin. L'installation est expliquée dans le [README](../README.md) ; l'exploitation (déclencheurs, sauvegardes, mises à jour) dans [exploitation.md](exploitation.md).

## Se connecter

1. Ouvrir l'adresse de l'application (sur iPhone : Safari, *Partager*, **Sur l'écran d'accueil** pour avoir l'icône).
2. **Se connecter avec Google.**
3. Première fois : soit vous avez été invité et vous entrez directement, soit l'écran « Demander l'accès » s'affiche. Le propriétaire de l'application reçoit un e-mail et valide votre compte.

## Mes piscines

L'écran d'accueil liste vos piscines. Pour chacune :
- une pastille de couleur et « Eau correcte », « À surveiller » ou « À corriger », d'après les dernières mesures ;
- les valeurs principales (pH, chlore, température, redox) et l'âge de la dernière mesure ;
- les tâches en retard, l'état de saison (hivernage, remise en route) et un problème de sonde iopool éventuel.

Avec plusieurs piscines, une ligne résume l'ensemble (« 2 piscines · 1 à corriger · 3 tâches en retard »). Toucher une carte ouvre la piscine. *Créer une piscine* demande un nom et un volume.

## Rôles

| Rôle | Peut |
|---|---|
| Lecture seule | Tout voir. |
| Utilisateur | Voir, saisir des mesures, des traitements, de l'entretien, cocher les tâches. |
| Admin | Tout, plus les paramètres, les membres, les tâches, iopool, l'export. |

Le propriétaire de l'application (écran **Admin**) valide les comptes, règle l'IA et lance les sauvegardes.

## Se déplacer

Dans une piscine, une **barre d'onglets** reste en bas de l'écran :

| Onglet | Contenu |
|---|---|
| **Accueil** | L'état et la santé de l'eau, ce qu'il faut faire, la météo, la température prévue. |
| **Piscine** | La fiche du bassin et ses paramètres, en quatre groupes : **Le bassin** (bassin, volume, équipements et traitement), **Le traitement** (produits, plages), **Le suivi** (saison, tâches, sonde iopool), **Administration** (données, membres). |
| **＋ Ajouter** | **Saisie rapide**, Mesure, **Bandelettes**, Traitement, Entretien (absent en lecture seule). |
| **Historique** | Mesures (tableau, courbes, export), Traitements et entretien, Calendrier coloré de la saison. |
| **Stock** | Quantités de produits, stock bas, réapprovisionnement ; **Consommation et coûts**. |

La **loupe** 🔍 en haut à droite ouvre la **recherche** : tapez un ou deux mots (« bâche », « heures creuses », « inviter », « iopool », « taille du texte »…) et touchez le résultat pour aller directement au bon écran ou au bon réglage. Les accents et les pluriels sont ignorés ; les produits et les tâches de la piscine sont aussi trouvés par leur nom.

L'icône ⚙ en haut à droite ouvre les **réglages de l'application** : Mes piscines (changer, créer), affichage, agenda et aide, Admin (propriétaire), déconnexion. Avec plusieurs piscines, touchez aussi leur nom en haut de l'écran pour en changer.

## Accueil d'une piscine

- **Bandeau d'état** : vert « Eau correcte », orange « À surveiller », rouge « À corriger », d'après la valeur la plus grave, avec l'âge de la dernière mesure.
- **À faire maintenant** : le conseil le plus important, sa dose, et **J'ai fait ce traitement**, qui ouvre la saisie du traitement déjà remplie.
- **Valeurs** : grosses tuiles avec leur couleur et une jauge qui montre où se situe la valeur dans sa plage.
- **Tâches** : en retard (rouge), bientôt, à jour. Le rond ✓ coche la tâche.
- **Remise en service** (pendant l'hivernage) : date estimée où l'eau atteindra 12 °C, avec une fourchette et une courbe.
- **Météo** sur 4 jours, **Filtration** (heures par jour, frise de 24 h où les heures creuses sont hachurées), **Conseils** détaillés.
- **Analyse approfondie (IA)** (si l'IA est activée) : diagnostic, causes probables, plan d'action daté.
- **Température de l'eau prévue** sur 7 jours, calculée avec la météo, la bâche et l'abri, recalée sur vos relevés.


**L'accueil suit la saison.** En saison : santé de l'eau, ce qu'il faut faire, suivi, valeurs, tâches, bâche, météo, filtration et conseils ; les cartes détaillées (température prévue, risque d'algues, balance de Taylor, efficacité du chlore) sont repliées sous **Plus d'informations**. En hivernage : la carte de remise en service passe en haut, la météo, la filtration et les cartes détaillées sont repliées. En remise en route : la carte de saison et son guide suivent la santé de l'eau.

**⚙ → Personnaliser l'accueil** : pour chaque carte, Affichée, Repliée ou Masquée, et son ordre (↑ ↓). Le réglage reste sur votre appareil ; « Revenir à l'accueil par défaut » reprend l'ordre de la saison.

**Conseils iopool.** Quand la sonde est associée, la carte Filtration rappelle la durée conseillée par iopool, et un encadré apparaît sous les valeurs quand iopool signale une action à faire ; les membres (sauf lecteurs) reçoivent alors un e-mail, une seule fois tant que l'action reste signalée.
## Santé de l'eau

- **Note de santé** (sur 100) avec une illustration du bassin dont l'eau prend la couleur de son état, et quatre sous-notes : désinfection, équilibre, clarté, algues.
- **Mini-courbes** dans les tuiles : la tendance sur 14 jours, avec une flèche ↗ ↘.
- **Équilibre de l'eau (balance de Taylor)** : trois échelles, TAC, pH et dureté. La droite entre le TAC et la dureté donne le **pH d'équilibre** (◆) ; votre pH (●) est comparé à la zone équilibrée (± 0,3). Verdict : agressive, équilibrée ou entartrante, avec la correction à faire. Le calcul (indice de Langelier) tient compte de la température et du stabilisant ; il prend la dureté calcique si elle est saisie, sinon la dureté totale (TH), et le dit. **Et si…** : faites glisser le pH, le TAC, la dureté ou la température pour voir l'effet d'une correction avant de doser.
- **Efficacité du chlore** : rapport chlore libre / stabilisant (7,5 % au moins), stabilisant, chlore combiné, redox. Les cibles dépendent du type de chlore (voir plus bas).
- **Risque d'algues** (faible, moyen, élevé) : barres des facteurs (désinfection, phosphates, chaleur, météo à venir, filtration, dernier choc), effet de la bâche et de l'abri, et les actions préventives.

## Bâche et abri

La carte **Bâche et abri** de l'accueil note d'un geste **Poser / Retirer** la bâche et **Ouvrir / Fermer** l'abri (une ligne d'entretien est enregistrée). Ces états servent :
- au **risque d'algues** : une bâche opaque posée (type GeoBubble EnergyGuard noire) bloque la lumière, donc la photosynthèse ; un abri fermé chauffe l'eau (effet de serre) et protège le chlore du soleil ;
- à la **température prévue** et à l'estimation de remise en service (gain de chaleur de la bâche, abri fermé).

Dans **Piscine → Équipements et traitement → Bâche**, renseignez le modèle, la couleur, l'épaisseur (µm), le gain de température (°C) et la réduction d'évaporation (%). Pour une GeoBubble EnergyGuard 500 µm noire : opaque, noire, 500, 7, 90.

## Chlore stabilisé ou non stabilisé

Les deux cas sont distincts ; choisissez le vôtre dans **Piscine → Équipements et traitement → Traitement** :

| | Chlore **non stabilisé** (liquide, hypochlorite de calcium, pompe doseuse) | Chlore **stabilisé** (galets, dichlore, trichlore) |
|---|---|---|
| Stabilisant visé | 0 à 20 ppm (orange jusqu'à 40) | 30 à 50 ppm (orange de 20 à 80) |
| Produit conseillé | Chlore liquide ou choc non stabilisé | Galets ou dichlore |
| Point d'attention | Se dégrade au soleil : convient bien sous abri | Le stabilisant s'accumule : dilution conseillée au-delà de 75 ppm |

Utiliser un produit stabilisé avec un traitement non stabilisé déclenche un avertissement (« ajoute du stabilisant »).

## Saisie rapide

**Ajouter → Saisie rapide** : tapez une phrase, par exemple « pH 7,3 chlore 1,2 eau 26° ajout 1 L oxygène actif ». L'application reconnaît les valeurs (pH, chlore libre ou total, eau ou 26°, TAC, TH, dureté calcique, stabilisant, phosphates, redox, sel…) et les traitements (une quantité, son unité mL, L, g, kg ou galet, puis le nom du produit). Un aperçu montre ce qui sera enregistré et ce qui n'a pas été compris ; rien n'est enregistré avant **Enregistrer**. Cette analyse se fait sur le téléphone, **sans IA** : elle ne consomme aucune demande.

## Saisir une mesure

**Ajouter → Mesure** : la photo de l'analyse vient en premier, puis les valeurs. Saisissez les valeurs que vous avez, ou seulement une photo datée (les valeurs pourront être lues plus tard) ; la couleur apparaît pendant la saisie. Source : manuelle, SpinTouch, bandelette, photo… Vous pouvez joindre une photo ou une capture d'écran : **Prendre une photo**, **Choisir une image**, ou **Coller une image** (sur iPhone : faites la capture, touchez « Copier », puis le bouton et « Coller » ; sur ordinateur, Ctrl+V ou Cmd+V suffit) ; avec l'IA, **🤖 Lire les valeurs de la photo** pré-remplit le formulaire (rien n'est enregistré sans votre validation). Les mesures de la sonde iopool arrivent toutes seules.

**Ajouter → Bandelettes** : pour chaque case de la bandelette (chlore libre, chlore total, pH, TAC, stabilisant, dureté), touchez la couleur la plus proche ; la valeur se reporte dans le formulaire et reste modifiable. La source est « Bandelette ».

Après l'enregistrement, un **écran de résultat** montre l'état de l'eau et les conseils ; **Noter un traitement** ouvre la saisie déjà remplie.

## Suivi après traitement

Après un traitement (pH−, pH+, TAC+, chlore, oxygène actif, anti-phosphates), la carte **Suivi des traitements** de l'accueil indique quand remesurer (6 h après au plus tôt) puis l'effet obtenu, par exemple « pH 7,9 → 7,4 (−0,5) ». Si la valeur a bougé dans le mauvais sens, elle le signale.

Avec la mesure d'avant (48 h au plus) et celle d'après (2 à 72 h), l'application apprend l'effet réel du pH− et du pH+ sur votre bassin : « 1 L de pH− liquide baisse le pH d'environ 0,2 sur 48 m³ ». **Dès 3 corrections suivies**, les doses de pH conseillées en tiennent compte, dans une limite de ×0,67 à ×1,5 de la dose de référence, et le conseil le précise.

## Traitements et entretien

- **Traitement** : produit du catalogue, quantité, motif. Une alerte s'affiche si deux produits ne se mélangent pas (chlore et oxygène actif…) ; il faut confirmer.
- **Entretien** : lavage du filtre, robot, bâche, purge… Une tâche du même type est cochée automatiquement.
- **Historique → Traitements et entretien** : tout, dans l'ordre chronologique. L'auteur peut supprimer sa saisie pendant 24 h ; un admin, toujours.

## Alertes et notifications

Plus → **Alertes et notifications**. Chacun règle ses propres alertes :

- **Quoi** : tâches, valeur hors plage (dès l'orange ou dès le rouge), pas de relevé depuis N jours, sonde iopool, stock bas, risque d'algues, météo (orage, chaleur au-dessus d'un seuil), remise en service, et pour le propriétaire les demandes d'accès et le quota IA.
- **Comment** : par e-mail et/ou sur le téléphone. Pour le téléphone, installez l'application gratuite **ntfy**, abonnez-vous au sujet affiché (il est secret : ne le partagez pas), puis touchez « Envoyer un essai ».
- **Quand** : « tout de suite » (au plus tard dans l'heure, si le déclencheur horaire `hourlyIopool` est installé) ou dans le **résumé du matin** à l'heure choisie. La nuit, une plage de silence retient les alertes jusqu'au matin. Une même alerte ne revient pas avant le délai choisi.
- **Notifications de l'application** : sur iPhone, ajoutez d'abord PoolMgmt à l'écran d'accueil (Safari → Partager → Sur l'écran d'accueil, iOS 16.4 ou plus), ouvrez-le depuis son icône, puis Alertes et notifications → **Activer sur cet appareil** et acceptez. Chaque appareil s'active à part. « Passer par » choisit l'application PoolMgmt, ntfy ou les deux. Une pastille sur l'icône compte les alertes reçues ; elle s'efface à l'ouverture.
- **Agenda** : un rappel à l'heure choisie le jour de chaque tâche (agenda de l'iPhone ; Google Agenda ignore ces rappels pour un agenda ajouté par lien).

## Application sur l'écran d'accueil

Safari → **Partager** → **Sur l'écran d'accueil** : PoolMgmt s'ouvre en plein écran avec son icône et son écran de démarrage. Sur Android, un appui long sur l'icône propose « Ajouter une mesure » et « Saisie rapide » (iOS ne propose pas ces raccourcis pour une application web). Le lien `https://rjeandin.github.io/PoolMgmt/?go=measure` ouvre directement la saisie d'une mesure.

## Sans réseau

Au fond du jardin, le réseau manque parfois. Une mesure, un traitement, un entretien ou une tâche cochée enregistrés sans réseau restent sur le téléphone : un bandeau indique « N saisie(s) en attente d'envoi ». Ils partent tout seuls dès que le réseau revient (ou avec « Envoyer maintenant »). La connexion Google, elle, demande du réseau. Un traitement envoyé plus tard l'est sans les avertissements de dose : vérifiez-le dans le journal.

## Fiche de saison

Historique → **Fiche de saison** : le bilan d'une année (valeurs minimales, moyennes et maximales, part du temps dans le vert, jours verts, orange et rouges, traitements, entretien, coûts). « Imprimer ou enregistrer en PDF » ouvre l'impression ; sur iPhone, choisissez « Enregistrer dans Fichiers » ou partagez le PDF.

## Historique

- **Mesures** : tableau sur 7, 30 ou 90 jours, courbe d'un paramètre avec ses plages, **Exporter (CSV)**.
- **Traitements et entretien** : le journal.
- **Calendrier** : quatre mois, une case par jour colorée selon la valeur la plus grave mesurée ce jour-là.

## Stock

L'onglet **Stock** liste les produits suivis, ceux sous leur seuil d'alerte en premier (« Stock bas : à racheter »). **+ Réapprovisionner** ajoute une quantité (unités compatibles : g/kg, mL/L…). Chaque traitement noté décompte la quantité utilisée. Pour suivre un produit, saisissez sa quantité dans « Produits sans stock suivi » ou dans **Piscine → Produits** (quantité, unité, seuil d'alerte).

## Consommation et coûts

**Stock → Consommation et coûts** : pour l'année choisie, les produits utilisés (quantité et coût), le coût par mois, et une estimation de l'électricité de la filtration.
- Le coût d'un produit vient du **prix payé** saisi en réapprovisionnant (onglet Stock, champ « Prix € »), ou du **prix par kg ou par litre** de sa fiche (Piscine → Produits).
- L'électricité est estimée avec la **puissance de la pompe** et le **prix du kWh** (Piscine → Bassin → Filtration) et la durée minimale de filtration.

## Importer d'anciens relevés (admin)

**Piscine → Données → Importer des relevés** : choisissez un fichier CSV (export SpinTouch, iopool, ou tableur enregistré en CSV) ou collez un tableau copié depuis Excel ou Google Sheets.
- Une colonne **Date** est nécessaire (jour/mois/année ou année-mois-jour, avec ou sans heure ; une colonne Heure séparée est acceptée).
- Les colonnes sont reconnues par leur titre : pH, Chlore libre, Chlore total, Température, TAC, TH ou Dureté, Dureté calcique, Stabilisant, Phosphates, Redox, Sel, Commentaire… Les unités entre parenthèses sont ignorées. Le chlore combiné et l'indice de Langelier sont recalculés, pas importés.
- Un aperçu montre les colonnes reconnues, les premières lignes et les lignes écartées (date illisible, valeur hors plage) avant l'envoi.
- Un relevé déjà présent (même date à la minute, même source) n'est pas importé deux fois : on peut relancer l'import du même fichier sans risque.

## Paramètres (admin)

L'onglet **Piscine** affiche la fiche du bassin puis les rubriques ; chacune s'ouvre sur son écran, et le bouton retour (nom de la piscine) ramène à la liste.

- **Bassin** : nom, localisation (pour la météo), heures creuses et durée minimale de filtration, puissance de la pompe et prix du kWh, photo.
- **Saison** : changer d'état, avec une date et une liste de contrôle ; seuil et alerte de remise en service.
- **Sonde iopool** : clé et bassin associé.
- **Données** : **import d'anciens relevés**, **export de l'année en CSV** (mesures, traitements, entretien), suppression de la piscine.
- **Volume** : calculateur selon la forme (fond plat, incliné, pentes variables, rond, ovale, en L, forme libre).
- **Équipements et traitement** : bâche, abri, robot, pompe à chaleur, régulation pH, traitement (chlore stabilisé ou non, oxygène actif…), avec leur date. Les plages et les conseils en tiennent compte. **🤖** remplit la fiche d'après la référence.
- **Produits** : le catalogue utilisé pour les traitements et les doses, avec le stock (quantité, unité, seuil d'alerte).
- **Plages** : les seuils vert et orange de chaque paramètre.
- **Tâches** : périodicité en jours ou jours de la semaine (robot), saison, rappel par e-mail.

## Rappels conseillés

Piscine → Tâches propose des rappels utiles qui manquent encore : étalonnage de la sonde de pH et changement de bidon (si une régulation de pH est déclarée), péremption des réactifs et disques d'analyse, analyse complète, lavage du filtre. « Ajouter ces rappels » les crée d'un geste ; vous pouvez ensuite changer leur fréquence.

## Saisons

| État | Filtration conseillée | Tâches |
|---|---|---|
| En service | Température de l'eau ÷ 2, ajustée (chaleur, orage, baignade, abri) | Tâches « en saison » |
| Hivernage actif | Température ÷ 3, 2 h au moins, 8 h si gel | Relevé de température |
| Hivernage passif | Arrêtée | Relevé de température |
| Remise en route | Comme en service, 24 à 48 h en continu après le choc | Tâches « en saison » |

Pendant l'hivernage, relevez la température de l'eau toutes les semaines environ : l'estimation de la date de remise en service se cale sur vos relevés dès le troisième. Un e-mail prévient 14 jours avant la date estimée (réglable), puis le jour où un relevé dépasse le seuil.

## Remise en service guidée

Quand l'eau approche du seuil (12 °C par défaut), ouvrez le **guide de remise en service** depuis la carte « Remise en service » de l'accueil, depuis **Piscine → Saison**, ou en cherchant « printemps ». Il déroule le plan jour par jour :

| Quand | Étapes |
|---|---|
| Avant de commencer | Température de l'eau, produits à acheter |
| Jour 1 | Bâche, niveau d'eau, remise en eau et purge du bloc de filtration, nettoyage, filtration en continu, analyse complète |
| Jour 1 à 2 | TAC, puis pH, phosphates (et stabilisant trop haut en traitement non stabilisé), d'après la dernière analyse |
| Jour 2 | Traitement choc le soir, dose calculée pour le volume et le type de traitement |
| Jour 3 à 4 | Contrôle, régulation du pH (si équipée), sonde iopool |
| Jour 5 à 7 | Filtration normale, pompe à chaleur et robot (si équipés), traitement d'entretien, passage « En service » |

Les doses se recalculent après chaque mesure ; **Noter ce traitement** pré-remplit la saisie (motif « Remise en route »). Les étapes cochées sont partagées entre les membres ; les lecteurs voient l'avancement sans pouvoir cocher.

## Réglages personnels (⚙ → Affichage, agenda et aide)

Taille du texte, lien d'agenda à ajouter à Google Agenda, iPhone ou Outlook (vos tâches de toutes vos piscines), aide.

## En cas de souci

- **« Nouvelle version disponible »** : touchez *Recharger*.
- **« Connexion requise »** : reconnectez-vous ; vous revenez sur la piscine ouverte.
- **Les conseils sont des repères** : la notice du produit fait foi. Ajoutez les produits un par un, filtration en marche.

## Photomètre Lovibond Scuba3s
- Choisissez la source **Lovibond Scuba3s** dans « Quand et comment ».
- **Dureté** : le Scuba3s mesure la dureté calcique (CaH) ; saisissez-la dans « Dureté calcique ».
- **Phosphates** : l'appareil affiche des mg/L ; choisissez **mg/L** à côté du champ, PoolMgmt convertit en ppb. Au-delà de 3 mg/L, diluez l'échantillon (moitié eau du robinet) et multipliez le résultat.
- **Stabilisant sous 20** : l'appareil ne mesure pas sous 20 mg/L. Saisissez 20 puis touchez **< >** pour obtenir « <20 ». En saisie rapide : « stabilisant <20 ».
