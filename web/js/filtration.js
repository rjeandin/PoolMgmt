// Heures de filtration recommandées (spec § 6.7). Recommandation affichée, pas de pilotage.

const toMin = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
const toHHMM = (min) => { const m = ((Math.round(min) % 1440) + 1440) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
const len = (w) => ((toMin(w.to) - toMin(w.from) + 1440) % 1440) || 1440;

/**
 * @param o.waterTemp  température de l'eau (°C) ou null
 * @param o.days       prévisions (weather.js) ; o.days[0] = aujourd'hui
 * @param o.season     'in_service' | 'winter_active' | 'winter' (passif) | 'restart'
 * @param o.minHours   minimum par jour (2 par défaut)
 * @param o.offpeak    [{from:'22:30', to:'06:30'}] (deux au plus)
 * @param o.bathing    baignade intense aujourd'hui
 * @param o.continuous raison d'une filtration continue (eau à corriger) ou ''
 * @param o.shelter    sous-type d'abri ('none', 'low'…)
 */
export function computeFiltration(o) {
  const reasons = [];
  if (o.season === 'winter') return { hours: 0, reasons: ['Hivernage passif : filtration arrêtée'], slots: [] };
  const today = o.days?.[0] || null;
  if (o.season === 'winter_active') {
    // Hivernage actif : environ température ÷ 3, la nuit ; davantage quand il gèle.
    const w = typeof o.waterTemp === 'number' ? o.waterTemp : 9;
    let h = Math.max(2, Math.round((w / 3) * 2) / 2);
    reasons.push(`Hivernage actif : eau à ${String(w).replace('.', ',')} °C ÷ 3 (2 h au moins)`);
    const frost = (o.days || []).slice(0, 2).some((d) => d.tmin !== null && d.tmin !== undefined && d.tmin <= -3);
    if (frost) { h = Math.max(h, 8); reasons.push('Gel annoncé : faites tourner la filtration la nuit (mode hors-gel), 8 h au moins'); }
    return { hours: h, reasons, slots: placeSlots(h, o.offpeak || []) };
  }
  let temp = typeof o.waterTemp === 'number' ? o.waterTemp : null;
  if (temp === null && today && today.tmax !== null && today.tmin !== null) {
    temp = Math.round(((today.tmax + today.tmin) / 2) * 10) / 10;
    reasons.push(`Température de l'eau inconnue : estimée à ${String(temp).replace('.', ',')} °C d'après l'air`);
  }
  if (temp === null) temp = 20;
  let hours = temp / 2;
  reasons.push(`Base : eau à ${String(temp).replace('.', ',')} °C ÷ 2 = ${String(Math.round(hours * 10) / 10).replace('.', ',')} h`);
  const next3 = (o.days || []).slice(0, 3);
  const hot = Math.max(...next3.map((d) => d.tmax ?? -99));
  if (hot >= 33) { hours += 4; reasons.push(`Canicule prévue (${Math.round(hot)} °C) : +4 h`); }
  else if (hot >= 30) { hours += 2; reasons.push(`Forte chaleur prévue (${Math.round(hot)} °C) : +2 h`); }
  if ((o.days || []).slice(0, 2).some((d) => d.code >= 95 || d.rain >= 20)) { hours += 2; reasons.push('Orage ou forte pluie : +2 h'); }
  if (o.bathing) { hours += 2; reasons.push('Baignade intense : +2 h'); }
  if (o.shelter && o.shelter !== 'none' && today && today.tmax >= 28) { hours += 1; reasons.push('Abri et chaleur : +1 h (aérer aux heures chaudes)'); }
  const min = Number.isFinite(o.minHours) ? o.minHours : 2;
  if (hours < min) { hours = min; reasons.push(`Minimum réglé : ${min} h`); }
  if (o.continuous) { hours = 24; reasons.push(`${o.continuous} : filtration continue 24 h à 48 h`); }
  if (o.season === 'restart' && !o.continuous) reasons.push('Remise en route : 24 à 48 h en continu après le traitement choc, puis ce rythme');
  hours = Math.min(24, Math.round(hours * 2) / 2);
  return { hours, reasons, slots: placeSlots(hours, o.offpeak || []) };
}

/** Deux plages au plus : d'abord les heures creuses (la plus longue d'abord), puis autour de 15 h. */
export function placeSlots(hours, offpeak) {
  if (hours >= 24) return [{ from: '00:00', to: '24:00' }];
  let need = hours * 60;
  const slots = [];
  const windows = offpeak.filter((w) => w && w.from && w.to).sort((a, b) => len(b) - len(a)).slice(0, 2);
  for (const w of windows) {
    if (need <= 0 || slots.length >= 2) break;
    const take = Math.min(need, len(w));
    slots.push({ from: w.from, to: toHHMM(toMin(w.from) + take) });
    need -= take;
  }
  if (need > 0) {
    if (slots.length >= 2) {
      // Plus de place pour une 3e plage : on allonge la dernière.
      const last = slots[slots.length - 1];
      last.to = toHHMM(toMin(last.to) + need);
    } else {
      slots.push({ from: toHHMM(15 * 60 - need / 2), to: toHHMM(15 * 60 + need / 2) });
    }
  }
  return slots;
}
