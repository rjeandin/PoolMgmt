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
| **Accueil** | L'état de l'eau et ce qu'il faut faire. |
| **Journal** | Traitements, entretien et mesures, dans l'ordre. |
| **＋ Mesurer** | Nouvelle mesure (absent en lecture seule). |
| **Historique** | Tableau et courbes. |
| **Plus** | Paramètres, Membres, + Traitement, + Entretien, Toutes les piscines, Admin, Réglages et aide, Se déconnecter. |

Avec plusieurs piscines, touchez leur nom en haut de l'écran pour en changer.

## Accueil d'une piscine

- **Bandeau d'état** : vert « Eau correcte », orange « À surveiller », rouge « À corriger », d'après la valeur la plus grave, avec l'âge de la dernière mesure.
- **À faire maintenant** : le conseil le plus important, sa dose, et **J'ai fait ce traitement**, qui ouvre la saisie du traitement déjà remplie.
- **Valeurs** : grosses tuiles avec leur couleur et une jauge qui montre où se situe la valeur dans sa plage.
- **Tâches** : en retard (rouge), bientôt, à jour. Le rond ✓ coche la tâche.
- **Remise en service** (pendant l'hivernage) : date estimée où l'eau atteindra 12 °C, avec une fourchette et une courbe.
- **Météo** sur 4 jours, **Filtration** (heures par jour, frise de 24 h où les heures creuses sont hachurées), **Conseils** détaillés.
- **Analyse approfondie (IA)** (si l'IA est activée) : diagnostic, causes probables, plan d'action daté.
- **+ Traitement**, **+ Entretien**, et la **fiche du bassin** (photo, volume, équipements) en bas de page.

## Saisir une mesure

La photo de l'analyse vient en premier, puis les valeurs. Saisissez les valeurs que vous avez, ou seulement une photo datée (les valeurs pourront être lues plus tard) ; la couleur apparaît pendant la saisie. Source : manuelle, SpinTouch, bandelette, photo… Vous pouvez joindre une photo ou une capture d'écran : **Prendre une photo**, **Choisir une image**, ou **Coller une image** (sur iPhone : faites la capture, touchez « Copier », puis le bouton et « Coller » ; sur ordinateur, Ctrl+V ou Cmd+V suffit) ; avec l'IA, **🤖 Lire les valeurs de la photo** pré-remplit le formulaire (rien n'est enregistré sans votre validation). Les mesures de la sonde iopool arrivent toutes seules.

Après l'enregistrement, un **écran de résultat** montre l'état de l'eau et les conseils ; **Noter un traitement** ouvre la saisie déjà remplie.

## Traitements et entretien

- **Traitement** : produit du catalogue, quantité, motif. Une alerte s'affiche si deux produits ne se mélangent pas (chlore et oxygène actif…) ; il faut confirmer.
- **Entretien** : lavage du filtre, robot, bâche, purge… Une tâche du même type est cochée automatiquement.
- **Journal** : tout, dans l'ordre chronologique. L'auteur peut supprimer sa saisie pendant 24 h ; un admin, toujours.

## Historique

Tableau des mesures sur 7, 30 ou 90 jours, courbe d'un paramètre avec ses plages, **Exporter (CSV)**.

## Paramètres (admin)

**Plus → Paramètres** affiche les rubriques ; chacune s'ouvre sur son écran, et « ‹ Paramètres » ramène à la liste.

- **Bassin** : nom, localisation (pour la météo), heures creuses et durée minimale de filtration, photo.
- **Saison** : changer d'état, avec une date et une liste de contrôle ; seuil et alerte de remise en service.
- **Sonde iopool** : clé et bassin associé.
- **Données** : **export de l'année en CSV** (mesures, traitements, entretien), suppression de la piscine.
- **Volume** : calculateur selon la forme (fond plat, incliné, pentes variables, rond, ovale, en L, forme libre).
- **Équipements** : bâche, abri, robot, pompe à chaleur, régulation pH, traitement, avec leur date. Les plages et les conseils en tiennent compte. **🤖** remplit la fiche d'après la référence.
- **Produits** : le catalogue utilisé pour les traitements et les doses.
- **Plages** : les seuils vert et orange de chaque paramètre.
- **Tâches** : périodicité en jours ou jours de la semaine (robot), saison, rappel par e-mail.

## Saisons

| État | Filtration conseillée | Tâches |
|---|---|---|
| En service | Température de l'eau ÷ 2, ajustée (chaleur, orage, baignade, abri) | Tâches « en saison » |
| Hivernage actif | Température ÷ 3, 2 h au moins, 8 h si gel | Relevé de température |
| Hivernage passif | Arrêtée | Relevé de température |
| Remise en route | Comme en service, 24 à 48 h en continu après le choc | Tâches « en saison » |

Pendant l'hivernage, relevez la température de l'eau toutes les semaines environ : l'estimation de la date de remise en service se cale sur vos relevés dès le troisième. Un e-mail prévient 14 jours avant la date estimée (réglable), puis le jour où un relevé dépasse le seuil.

## Réglages personnels (Plus → Réglages et aide)

Taille du texte, lien d'agenda à ajouter à Google Agenda, iPhone ou Outlook (vos tâches de toutes vos piscines), aide.

## En cas de souci

- **« Nouvelle version disponible »** : touchez *Recharger*.
- **« Connexion requise »** : reconnectez-vous ; vous revenez sur la piscine ouverte.
- **Les conseils sont des repères** : la notice du produit fait foi. Ajoutez les produits un par un, filtration en marche.
