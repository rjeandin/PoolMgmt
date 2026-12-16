// Recherche dans l'application : trouver le bon écran ou le bon réglage à partir de mots-clés.
// Tout est calculé dans la page, sans appel au serveur ni à l'IA.

export const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9+]+/g, ' ').trim();
// Pluriels simples : « bâches » → « bache », « produits » → « produit », « eaux » → « eau ».
const stem = (w) => (w.length > 3 && /[sx]$/.test(w) ? w.slice(0, -1) : w);
// Mots trop courants pour départager.
const STOP = new Set(['le', 'la', 'les', 'un', 'une', 'des', 'de', 'du', 'd', 'l', 'et', 'a', 'au', 'aux', 'en', 'pour', 'ma', 'mon', 'mes', 'comment', 'ou', 'quel', 'quelle', 'faire', 'je', 'on']);

/** [titre, description, mots-clés, vue, paramètres, condition] — la condition reçoit { role, isOwner }. */
const PAGES = [
  ['Accueil', 'État de l\'eau, conseils, météo, filtration', 'accueil etat eau sante tableau bord resume conseil a faire risque algue balance taylor equilibre langelier efficacite chlore', 'pool'],
  ['Météo', 'Prévisions sur l\'accueil', 'meteo prevision pluie orage chaleur temps soleil uv', 'pool'],
  ['Filtration conseillée', 'Durée du jour, placée dans les heures creuses (accueil)', 'filtration duree heure pompe tourner frise', 'pool'],
  ['Remise en service guidée', 'Plan jour par jour avec les doses', 'remise service route redemarrage redemarrer printemps fin hivernage ouverture ouvrir piscine guide plan', 'restart'],
  ['Saisie rapide', 'Une phrase : « pH 7,3 eau 26° 1 L chlore »', 'saisie rapide phrase texte vite noter', 'quick', {}, (c) => c.role !== 'reader'],
  ['Ajouter une mesure', 'Valeurs, photo d\'analyseur (SpinTouch), sonde', 'mesure mesurer releve relever analyse analyser ph chlore temperature tac stabilisant phosphate durete spintouch photo capture image analyseur', 'measure', {}, (c) => c.role !== 'reader'],
  ['Bandelettes', 'Choisir les couleurs lues sur la bandelette', 'bandelette test couleur nuancier', 'measure', { mode: 'strip' }, (c) => c.role !== 'reader'],
  ['Noter un traitement', 'Produit ajouté et quantité', 'traitement traiter produit ajouter verser dose choc ph moins plus chlore oxygene', 'treatment', {}, (c) => c.role !== 'reader'],
  ['Noter un entretien', 'Filtre, robot, bâche, abri, nettoyage', 'entretien lavage laver filtre contre robot nettoyage nettoyer aspirateur brosser panier skimmer', 'maintenance', {}, (c) => c.role !== 'reader'],
  ['Historique des mesures', 'Tableau, courbes, export CSV', 'historique courbe graphique evolution tableau ancien releve export csv excel', 'history'],
  ['Fiche de saison', 'Bilan de l\'année à imprimer ou enregistrer en PDF', 'fiche saison bilan annee annuel rapport pdf imprimer impression pisciniste resume', 'report'],
  ['Calendrier de santé', 'Une case par jour, colorée selon l\'eau', 'calendrier jour couleur saison sante', 'history', { tab: 'calendar' }],
  ['Journal des traitements et de l\'entretien', 'Ce qui a été fait, par qui', 'journal traitement entretien fait qui suivi apres', 'history', { tab: 'journal' }],
  ['Stock de produits', 'Quantités, réapprovisionnement, alertes', 'stock reserve quantite reste bidon acheter reapprovisionner reappro', 'stock'],
  ['Consommation et coûts', 'Produits utilisés et dépenses par mois, électricité', 'consommation cout prix euro depense budget electricite kwh facture', 'stock', { tab: 'conso' }],
  ['Bassin : nom, localisation, filtration', 'Renommer, commune pour la météo, heures creuses, pompe', 'bassin nom renommer localisation adresse commune ville position gps meteo heure creuse filtration minimum pompe puissance watt kwh photo', 'settings', { tab: 'general' }],
  ['Volume du bassin', 'Calculateur selon la forme', 'volume calcul calculer calculateur dimension longueur largeur profondeur forme m3 litre', 'settings', { tab: 'volume' }],
  ['Équipements et traitement', 'Bâche, abri, robot, pompe à chaleur, régulation, type de chlore', 'equipement bache bulle couverture geobubble volet abri dome robot pompe chaleur pac regulation regulateur ph bidon traitement chlore stabilise non stabilise oxygene actif sel electrolyse brome', 'settings', { tab: 'equipment' }],
  ['Saison', 'En service, hivernage, remise en route, seuil de température', 'saison hivernage hiver hiverner service remise seuil alerte date estimation', 'settings', { tab: 'season' }],
  ['Produits', 'Catalogue, fiche produit, recherche par IA, prix', 'produit catalogue fiche marque reference ia recherche prix', 'settings', { tab: 'products' }],
  ['Plages cibles', 'Valeurs vertes et orange de chaque mesure', 'plage cible valeur seuil couleur vert orange rouge ideal', 'settings', { tab: 'targets' }],
  ['Tâches et rappels', 'Tâches périodiques, robot, e-mails', 'tache rappel periodique planning programme robot email retard', 'settings', { tab: 'tasks' }],
  ['Sonde iopool', 'Clé API, association du bassin', 'iopool sonde cle api eco connecter action requise conseil', 'settings', { tab: 'probe' }, (c) => c.role === 'admin'],
  ['Données de la piscine', 'Importer d\'anciens relevés, exporter, supprimer la piscine', 'donnee import importer export exporter csv fichier ancien supprimer effacer', 'settings', { tab: 'data' }, (c) => c.role === 'admin'],
  ['Membres', 'Qui a accès, inviter, rôles', 'membre utilisateur inviter invitation partager acces role admin lecture famille', 'members'],
  ['Mes piscines', 'Changer de piscine, vue d\'ensemble, créer', 'piscine changer autre creer nouvelle ensemble liste', 'pools'],
  ['Alertes et notifications', 'Choisir ses alertes, par e-mail, sur le téléphone (ntfy) ou dans l\'agenda', 'alerte alertes notification notifications email e-mail mail telephone téléphone push ntfy rappel agenda silence nuit resume résumé matin prevenir prévenir', 'notifs'],
  ['Personnaliser l\'accueil', 'Cartes affichées, repliées ou masquées, et leur ordre', 'personnaliser accueil carte ordre masquer cacher replier afficher organiser', 'homecfg'],
  ['Affichage, agenda et aide', 'Taille du texte, lien d\'agenda, versions', 'affichage taille texte police grand lisible agenda calendrier google ios iphone outlook aide version', 'about'],
  ['Admin : comptes et demandes', 'Valider les demandes d\'accès, suspendre', 'admin compte demande valider accepter refuser suspendre', 'admin', { tab: 'requests' }, (c) => c.isOwner],
  ['Admin : IA', 'Clé Gemini ou Claude, plafonds, usage', 'ia intelligence artificielle gemini claude cle quota plafond usage cout', 'admin', { tab: 'ai' }, (c) => c.isOwner],
  ['Admin : sauvegardes', 'Sauvegarde hebdomadaire et à la demande', 'sauvegarde backup restaurer copie', 'admin', { tab: 'backup' }, (c) => c.isOwner],
];

/**
 * @param c { role, isOwner, products?, tasks? }
 * @returns [{ title, sub, words, view, params }]
 */
export function buildIndex(c) {
  const items = PAGES.filter((p) => !p[5] || p[5](c)).map(([title, sub, words, view, params = {}]) => ({ title, sub, words, view, params }));
  for (const p of c.products || []) {
    if (p.deleted) continue;
    items.push({ title: p.name, sub: 'Produit · stock et fiche', words: 'produit stock', view: 'stock', params: {} });
  }
  for (const t of c.tasks || []) items.push({ title: t.title, sub: 'Tâche périodique', words: 'tache rappel', view: 'settings', params: { tab: 'tasks' } });
  return items;
}

/** Les meilleurs résultats d'abord ; chaque mot cherché doit apparaître (début de mot, ou dedans s'il fait 4 lettres ou plus). */
export function searchItems(query, items, limit = 12) {
  const terms = norm(query).split(' ').filter((w) => w && !STOP.has(w)).map(stem);
  if (!terms.length) return [];
  const scored = [];
  for (const it of items) {
    const title = norm(it.title).split(' ').map(stem);
    const sub = norm(it.sub).split(' ').map(stem);
    const words = norm(it.words).split(' ').map(stem);
    let score = 0;
    let ok = true;
    for (const t of terms) {
      const hit = (words, w) => words.some((x) => x === t) ? 3 * w : words.some((x) => x.startsWith(t)) ? 2 * w : t.length >= 4 && words.some((x) => x.includes(t)) ? w : 0;
      // Titre d'abord, puis les mots-clés ; la description compte moins.
      const s = Math.max(hit(title, 3), hit(words, 1), hit(sub, 0.5));
      if (!s) { ok = false; break; }
      score += s;
    }
    if (ok) scored.push({ it, score });
  }
  return scored.sort((a, b) => b.score - a.score || a.it.title.localeCompare(b.it.title, 'fr')).slice(0, limit).map((x) => x.it);
}
