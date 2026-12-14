// Libellés français des valeurs codées côté serveur.
export const UNITS = ['mL', 'L', 'g', 'kg', 'galet', 'dose'];
export const REASONS = { maintenance: 'Entretien courant', catch_up: 'Rattrapage', shock: 'Traitement choc', preventive: 'Préventif', wintering: 'Hivernage', restart: 'Remise en route' };
export const MAINTENANCE = {
  filter_wash: 'Lavage du filtre', baskets: 'Nettoyage des paniers', vacuum: 'Aspiration', brush: 'Brossage', robot: 'Passage du robot',
  top_up: "Appoint d'eau", shelter_open: "Ouverture de l'abri", shelter_close: "Fermeture de l'abri", cover_on: 'Pose de la bâche', cover_off: 'Retrait de la bâche',
  probe_check: 'Contrôle de la sonde pH', probe_calibration: 'Étalonnage de la sonde pH', container_change: 'Bidon (niveau / changement)',
  full_analysis: 'Analyse complète', purge: 'Purge', other: 'Autre',
};
export const TASK_TYPES = { ...MAINTENANCE, measure: 'Relevé (mesure)' };
export const TASK_SEASONS = { in_service: 'En saison', winter: 'En hivernage', always: 'Toute l\'année' };
export const SEASON_STATES = { in_service: 'En service', winter: 'Hivernage' };
export const TASK_STATUS = { overdue: 'En retard', due: 'Bientôt', ok: 'À jour', suspended: 'Suspendue' };
export const WEEKDAYS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
export const frDay = (day) => new Date(day + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
export const frDateTime = (iso) => new Date(iso).toLocaleString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
