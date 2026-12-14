// Météo Open-Meteo (gratuit, sans clé), interrogée directement par la page.
const FORECAST = 'https://api.open-meteo.com/v1/forecast';
const GEOCODE = 'https://geocoding-api.open-meteo.com/v1/search';

/** [icône, libellé] d'un code météo WMO. */
export function weatherLabel(code) {
  if (code === 0) return ['☀️', 'Ensoleillé'];
  if (code <= 2) return ['🌤️', 'Éclaircies'];
  if (code === 3) return ['☁️', 'Couvert'];
  if (code === 45 || code === 48) return ['🌫️', 'Brouillard'];
  if (code >= 51 && code <= 57) return ['🌦️', 'Bruine'];
  if (code >= 61 && code <= 67) return ['🌧️', 'Pluie'];
  if (code >= 71 && code <= 77) return ['🌨️', 'Neige'];
  if (code >= 80 && code <= 82) return ['🌦️', 'Averses'];
  if (code >= 85 && code <= 86) return ['🌨️', 'Averses de neige'];
  if (code >= 95) return ['⛈️', code === 95 ? 'Orage' : 'Orage et grêle'];
  return ['❔', 'Inconnu'];
}
export const isStorm = (d) => d.code >= 95 || d.rain >= 20;

export function forecastUrl(lat, lon) {
  const q = new URLSearchParams({
    latitude: String(lat), longitude: String(lon), timezone: 'auto', forecast_days: '7',
    current: 'temperature_2m,weather_code',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,uv_index_max,wind_speed_10m_max',
  });
  return `${FORECAST}?${q}`;
}

/** Réponse Open-Meteo → { current, days[] } (valeurs manquantes = null). */
export function parseForecast(j) {
  const d = j.daily || {};
  const at = (k, i) => (Array.isArray(d[k]) && typeof d[k][i] === 'number' ? d[k][i] : null);
  return {
    current: j.current ? { temp: j.current.temperature_2m ?? null, code: j.current.weather_code ?? null } : null,
    days: (d.time || []).map((date, i) => ({
      date, code: at('weather_code', i), tmax: at('temperature_2m_max', i), tmin: at('temperature_2m_min', i),
      rain: at('precipitation_sum', i), rainProb: at('precipitation_probability_max', i), uv: at('uv_index_max', i), wind: at('wind_speed_10m_max', i),
    })),
  };
}

/** Prévisions avec cache d'une heure dans le navigateur (sessionStorage). */
export async function getForecast(lat, lon, { fetchImpl = (...a) => fetch(...a), storage = globalThis.sessionStorage, now = Date.now() } = {}) {
  const key = `pm.wx.${Number(lat).toFixed(3)},${Number(lon).toFixed(3)}`;
  try {
    const hit = storage && JSON.parse(storage.getItem(key) || 'null');
    if (hit && now - hit.at < 3600000) return hit.data;
  } catch { /* cache illisible : on refait la requête */ }
  const r = await fetchImpl(forecastUrl(lat, lon));
  if (!r.ok) throw new Error('Météo indisponible');
  const data = parseForecast(await r.json());
  try { storage?.setItem(key, JSON.stringify({ at: now, data })); } catch { /* stockage plein : sans importance */ }
  return data;
}

/** Recherche de commune → [{ label, latitude, longitude }]. */
export async function geocode(name, { fetchImpl = (...a) => fetch(...a) } = {}) {
  const q = new URLSearchParams({ name, count: '6', language: 'fr', format: 'json' });
  const r = await fetchImpl(`${GEOCODE}?${q}`);
  if (!r.ok) throw new Error('Recherche indisponible');
  const j = await r.json();
  return (j.results || []).map((x) => ({
    label: [x.name, x.postcodes?.[0], x.admin1, x.country].filter(Boolean).join(', '),
    latitude: Math.round(x.latitude * 1e4) / 1e4, longitude: Math.round(x.longitude * 1e4) / 1e4,
  }));
}
