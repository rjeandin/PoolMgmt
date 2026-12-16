// Rappels d'entretien conseillés selon l'équipement : étalonnage, bidon, réactifs, analyse, filtre.

/** Rappels à proposer, sans ceux dont le type existe déjà dans les tâches de la piscine. */
export function suggestedReminders(equipment, tasks) {
  const eq = equipment || {};
  const has = (k) => eq[k] && eq[k].subtype && eq[k].subtype !== 'none';
  const list = [
    ...(has('ph_regulation') ? [
      { type: 'probe_calibration', title: 'Étalonner la sonde pH du régulateur', every_days: 30, season: 'in_service', why: 'Une sonde dérive de quelques dixièmes par mois : le régulateur dose alors trop ou pas assez.' },
      { type: 'container_change', title: 'Vérifier le bidon de pH− du régulateur', every_days: 7, season: 'in_service', why: 'Un bidon vide laisse le pH monter en quelques jours, surtout par forte chaleur.' },
    ] : []),
    { type: 'reagents', title: 'Vérifier la péremption des réactifs et disques d\'analyse', every_days: 90, season: 'always', why: 'Des disques SpinTouch ou des bandelettes périmés donnent des valeurs fausses.' },
    { type: 'full_analysis', title: 'Analyse complète (TAC, stabilisant, phosphates, dureté)', every_days: 14, season: 'in_service', why: 'Ces valeurs bougent lentement mais expliquent les dérives du pH et le retour des algues.' },
    { type: 'filter_wash', title: 'Lavage du filtre', every_days: 7, season: 'in_service', why: 'Un filtre encrassé filtre moins et use la pompe.' },
  ];
  const types = new Set((tasks || []).map((t) => t.type));
  return list.filter((r) => !types.has(r.type));
}
