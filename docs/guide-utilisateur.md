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

## Accueil d'une piscine

- **+ Mesure**, **+ Traitement**, **+ Entretien** : saisies rapides. La date est « maintenant » par défaut ; *Hier* ou une date passée pour rattraper un oubli.
- **Tâches** : en retard (rouge), bientôt, à jour. **Fait** coche la tâche.
- **Dernières valeurs** : chaque valeur a sa couleur (vert, orange, rouge) selon les plages de la piscine.
- **Remise en service** (pendant l'hivernage) : date estimée où l'eau atteindra 12 °C, avec une fourchette et une courbe.
- **Météo**, **Conseils** (quoi corriger, dose indicative, « Noter ce traitement »), **Filtration** (heures par jour, placées dans les heures creuses).
- **🤖 Analyse approfondie** (si l'IA est activée) : diagnostic, causes probables, plan d'action daté.

## Saisir une mesure

Saisissez les valeurs que vous avez, ou seulement une photo datée (les valeurs pourront être lues plus tard) ; la couleur apparaît pendant la saisie. Source : manuelle, SpinTouch, bandelette, photo… Vous pouvez joindre une photo ou une capture d'écran : **Prendre une photo**, **Choisir une image**, ou **Coller une image** (sur iPhone : faites la capture, touchez « Copier », puis le bouton et « Coller » ; sur ordinateur, Ctrl+V ou Cmd+V suffit) ; avec l'IA, **🤖 Lire les valeurs de la photo** pré-remplit le formulaire (rien n'est enregistré sans votre validation). Les mesures de la sonde iopool arrivent toutes seules.

## Traitements et entretien

- **Traitement** : produit du catalogue, quantité, motif. Une alerte s'affiche si deux produits ne se mélangent pas (chlore et oxygène actif…) ; il faut confirmer.
- **Entretien** : lavage du filtre, robot, bâche, purge… Une tâche du même type est cochée automatiquement.
- **Journal** : tout, dans l'ordre chronologique. L'auteur peut supprimer sa saisie pendant 24 h ; un admin, toujours.

## Historique

Tableau des mesures sur 7, 30 ou 90 jours, courbe d'un paramètre avec ses plages, **Exporter (CSV)**.

## Paramètres (admin)

- **Général** :
  - nom ;
  - **saison** : changer d'état, avec une date et une liste de contrôle ;
  - seuil et alerte de remise en service ;
  - localisation (pour la météo) ;
  - heures creuses ;
  - sonde iopool ;
  - **export de l'année en CSV** (mesures, traitements, entretien) ;
  - photo ;
  - suppression de la piscine.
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

## Réglages personnels (⚙︎)

Taille du texte, lien d'agenda à ajouter à Google Agenda, iPhone ou Outlook (vos tâches de toutes vos piscines), aide.

## En cas de souci

- **« Nouvelle version disponible »** : touchez *Recharger*.
- **« Connexion requise »** : reconnectez-vous ; vous revenez sur la piscine ouverte.
- **Les conseils sont des repères** : la notice du produit fait foi. Ajoutez les produits un par un, filtration en marche.
