# Icônes et logos (v1.7.1) – conception courte

**Intention** : rendre l'application plus agréable et plus lisible d'un coup d'œil au bord du bassin. La couleur d'une icône dit le thème ; elle ne décore pas seulement.

**Approches envisagées** (maquette envoyée à l'utilisateur) : A pastilles colorées (icône blanche dans un carré arrondi coloré, style Réglages iPhone) ; B icônes bicolores sur rond pâle ; C émojis. **Choix de l'utilisateur : A.**

**Décidé**
- Une couleur par thème, la même partout : eau/mesures bleu, chimie violet, météo orange, filtration turquoise, tâches/entretien vert, alertes rouge, matériel/réglages gris ardoise. Vert/orange/rouge des **états de l'eau** restent des points et bandeaux, pas des pastilles.
- Thème déduit du nom d'icône (`badge('sun')` → orange), surcharge possible.
- Environ 20 icônes nouvelles dans le même trait (2 px, 24×24) : bâche, abri, robot, pompe à chaleur, pH, chlore, stabilisant, phosphates, bidon, calendrier, euro, e-mail, téléphone, éclair, horloge, balance, algue, repère, poubelle, envoi, clé, historique.
- Pastille sur chaque titre de carte et de rubrique (h2) ; les menus existants (`lm-icon`) passent sur les mêmes thèmes.
- Tuiles de valeurs : pictogramme du paramètre.
- Bandeau d'état : on garde son icône (coche ou alerte). Le dessin du bassin coloré selon l'état existe déjà dans la carte « Santé de l'eau » ; un second dessin aurait fait doublon.
- Écrans vides illustrés (grande pastille pâle + phrase d'aide).
- Logo : goutte et vagues conservées ; logo aussi sur l'écran de connexion.
- Page seulement : pas de Code.gs.

**Contraintes** : icônes décoratives `aria-hidden` ; contraste de l'icône blanche sur la pastille ≥ 3:1 (élément graphique) ; mode sombre ; pas de dépendance externe ; iOS 16.

**Laissé au constructeur** : dessin exact de chaque icône, nuances des dégradés.
