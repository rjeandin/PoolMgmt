// Libellés français des valeurs codées côté serveur.
export const UNITS = ['mL', 'L', 'g', 'kg', 'galet', 'dose'];
export const REASONS = { maintenance: 'Entretien courant', catch_up: 'Rattrapage', shock: 'Traitement choc', preventive: 'Préventif', wintering: 'Hivernage', restart: 'Remise en route' };
export const MAINTENANCE = {
  filter_wash: 'Lavage du filtre', baskets: 'Nettoyage des paniers', vacuum: 'Aspiration', brush: 'Brossage', robot: 'Passage du robot',
  top_up: "Appoint d'eau", shelter_open: "Ouverture de l'abri", shelter_close: "Fermeture de l'abri", cover_on: 'Pose de la bâche', cover_off: 'Retrait de la bâche',
  probe_check: 'Contrôle de la sonde pH', probe_calibration: 'Étalonnage de la sonde pH', container_change: 'Bidon (niveau / changement)',
  full_analysis: 'Analyse complète', reagents: 'Réactifs et disques (péremption)', purge: 'Purge', season: 'Changement de saison', other: 'Autre',
};
export const TASK_TYPES = { ...MAINTENANCE, measure: 'Relevé (mesure)' };
export const TASK_SEASONS = { in_service: 'En saison', winter: 'En hivernage', always: 'Toute l\'année' };
export const SEASON_STATES = { in_service: 'En service', winter_active: 'Hivernage actif (filtration réduite)', winter: 'Hivernage passif (filtration coupée)', restart: 'Remise en route' };
export const isWinter = (s) => s === 'winter' || s === 'winter_active';
// Listes de contrôle proposées à chaque changement d'état (modifiables avant d'enregistrer).
export const CHECKLISTS = {
  winter_active: ['Analyse et équilibrage de l\'eau (pH 7,2)', 'Traitement choc', 'Produit d\'hivernage', 'Nettoyage du filtre et des paniers', 'Baisser le niveau sous les skimmers', 'Pose de la bâche', 'Filtration réduite (quelques heures la nuit, plus par grand froid)'],
  winter: ['Analyse et équilibrage de l\'eau (pH 7,2)', 'Traitement choc', 'Produit d\'hivernage', 'Nettoyage du filtre et des paniers', 'Purge du bloc de filtration et des canalisations', 'Coupure de l\'alimentation électrique', 'Pose de la bâche (bulles côté eau)'],
  restart: ['Purger l\'air et remettre en eau le bloc de filtration', 'Retrait et nettoyage de la bâche', 'Nettoyage du bassin, du filtre et des paniers', 'Ajuster le niveau d\'eau', 'Analyse complète (pH, TAC, stabilisant, phosphates)', 'Corriger le pH, puis traitement choc', 'Filtration en continu 24 à 48 h'],
  in_service: ['Eau claire, valeurs dans le vert', 'Régulation (pH, traitement) remise en marche', 'Robot et pompe à chaleur reprogrammés'],
};
export const TASK_STATUS = { overdue: 'En retard', due: 'Bientôt', ok: 'À jour', suspended: 'Suspendue' };
export const WEEKDAYS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
export const frDay = (day) => new Date(day + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
export const frDateTime = (iso) => new Date(iso).toLocaleString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
