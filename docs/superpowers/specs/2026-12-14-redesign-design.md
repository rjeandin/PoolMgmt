# Refonte de l'interface (v1.1) – conception

Version du document : 1.0 – validée par le propriétaire le 2026-12-14.

## Intention

L'interface est jugée « monotone et pas très user friendly ». L'application sert surtout sur un iPhone,
au bord du bassin, souvent d'une main. La refonte doit répondre en un coup d'œil à « Comment va l'eau ? »
et « Que dois-je faire maintenant ? », et rendre la saisie d'une mesure fluide jusqu'au traitement.

## Objectifs
- Navigation d'application iPhone : barre d'onglets en bas, toujours visible dans une piscine.
- Accueil centré sur l'état de l'eau et l'action à faire.
- Parcours « mesurer → voir le résultat → noter le traitement » sans rupture.
- Identité visuelle : dégradé bleu eau, accent turquoise, couleurs d'état réservées (vert, orange, rouge),
  icônes, gros chiffres, mode sombre.
- Paramètres rangés en rubriques claires.

## Non-objectifs
- Aucune fonction nouvelle côté données, aucun changement du serveur Apps Script ni du schéma
  (pas de Code.gs à recoller).
- Pas de framework ni d'étape de compilation : on garde les modules ES et le CSS à la main.

## Anti-objectifs (échec même si « ça marche »)
- Une fonction existante devient introuvable ou demande plus de gestes qu'avant.
- Texte trop petit ou contraste insuffisant (le réglage de taille du texte doit continuer à agir partout).
- Régression d'accessibilité : chaque bouton garde un nom lisible par VoiceOver.

## Approches envisagées
1. **Refonte de la page actuelle (retenue)** : même architecture (vues ES modules), nouvelle coquille
   (en-tête, barre d'onglets), nouveaux écrans d'accueil, de résultat de mesure et de paramètres, CSS réécrit.
   Peu de risque, aucune dépendance, tests existants adaptables.
2. Bibliothèque de composants (Ionic, Shoelace…) : rendu natif plus poussé, mais dépendance externe
   chargée depuis un CDN, poids, et réécriture de toutes les vues.
3. Retouche du CSS seul : rapide, mais ne règle pas la navigation ni le parcours coupé.

## Conception (telle que validée)

### Coquille
- En-tête en dégradé bleu eau : logo, nom de la piscine courante (bouton pour changer s'il y en a
  plusieurs), rien d'autre.
- Barre d'onglets en bas (zone sûre iPhone respectée) quand une piscine est ouverte :
  **Accueil**, **Journal**, **＋ Mesurer** (bouton central en relief, masqué pour la lecture seule),
  **Historique**, **Plus**.
- Écran **Plus** : Paramètres, Membres, Toutes les piscines, Admin (propriétaire), Réglages et aide,
  Se déconnecter, version.
- Hors piscine (liste des piscines, connexion, demande d'accès) : pas de barre d'onglets.

### Accueil d'une piscine
1. **Bandeau d'état** coloré selon la valeur la plus grave : « Eau correcte » / « À surveiller » /
   « À corriger » / « Aucune mesure », âge de la dernière mesure, saison si hors service.
2. **À faire maintenant** : le premier conseil (le plus grave), sa dose, et **J'ai fait ce traitement**
   (pré-remplit la saisie du traitement). Lien « Tous les conseils ».
3. **Valeurs** : tuiles à gros chiffres, pastille de couleur, jauge de position dans la plage.
4. **Tâches** à cocher (en retard en premier).
5. **Météo** en bande horizontale (4 jours).
6. **Filtration** : durée et frise de 24 h montrant les plages (heures creuses en fond).
7. Remise en service (hivernage), conseils détaillés et analyse IA, raccourcis + Traitement / + Entretien.

### Mesure
- Bloc photo en tête (Prendre, Choisir, Coller, puis Lire avec l'IA).
- pH, chlore (ou oxygène actif), température, redox en gros champs ; le reste replié.
- Après l'enregistrement : **écran de résultat** (couleurs, conseils recalculés, **Noter un traitement**,
  **Retour à l'accueil**).

### Paramètres
- Page d'accueil en liste de rubriques avec icône et résumé : Bassin, Volume, Équipements, Saison,
  Produits, Plages cibles, Tâches, Sonde iopool, Données (export, suppression).
- Chaque rubrique s'ouvre seule, avec « ‹ Paramètres » pour revenir.

### Style
- Variables CSS : `--water` (#0a6fa8), `--water-2` (#18a3c8), `--accent` (#12b5a6), états `--ok`,
  `--warn`, `--bad`, fonds clairs bleutés ; jeu sombre via `prefers-color-scheme: dark`.
- Icônes : petit jeu SVG en ligne (`web/js/icons.js`), pas de police d'icônes.
- Coins 16 px, ombres douces, chiffres en 1,8 rem, cible tactile 44 px minimum.

## Laissé au constructeur
- Détail des espacements, des dégradés et des icônes.
- Libellés exacts secondaires, tant que les noms accessibles restent clairs.
- Adaptation des tests de bout en bout aux nouveaux libellés.

## Version
**1.0.2**. Seule la page change ; la règle de compatibilité (même majeure et même mineure) laisse la page
1.0.2 travailler avec le serveur 1.0.1 déjà installé : pas de Code.gs à recoller.
