import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseForecast, getForecast, geocode, weatherLabel, forecastUrl } from '../../web/js/weather.js';

const sample = {
  current: { temperature_2m: 21.3, weather_code: 1 },
  daily: { time: ['2026-12-14', '2026-12-15'], weather_code: [3, 95], temperature_2m_max: [9.1, 12], temperature_2m_min: [2, 4],
    precipitation_sum: [0, 22.5], precipitation_probability_max: [10, 90], uv_index_max: [1, 1.5], wind_speed_10m_max: [12, null] },
};

test('parseForecast', () => {
  const f = parseForecast(sample);
  assert.equal(f.current.temp, 21.3);
  assert.equal(f.days.length, 2);
  assert.equal(f.days[1].rain, 22.5);
  assert.equal(f.days[1].wind, null);
  assert.deepEqual(weatherLabel(95), ['⛈️', 'Orage']);
  assert.match(forecastUrl(45.5, 4.8), /latitude=45.5&longitude=4.8/);
});

test('getForecast : cache 1 h', async () => {
  const mem = new Map();
  const storage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  let calls = 0;
  const fetchImpl = async () => { calls++; return { ok: true, json: async () => sample }; };
  await getForecast(45.5, 4.8, { fetchImpl, storage, now: 0 });
  await getForecast(45.5, 4.8, { fetchImpl, storage, now: 3599000 });
  assert.equal(calls, 1);
  await getForecast(45.5, 4.8, { fetchImpl, storage, now: 3600001 });
  assert.equal(calls, 2);
  await assert.rejects(getForecast(1, 1, { fetchImpl: async () => ({ ok: false }), storage }), /indisponible/);
});

test('geocode', async () => {
  const fetchImpl = async (url) => {
    assert.match(url, /name=Lyon/);
    return { ok: true, json: async () => ({ results: [{ name: 'Lyon', postcodes: ['69001'], admin1: 'Auvergne-Rhône-Alpes', country: 'France', latitude: 45.748457, longitude: 4.84671 }] }) };
  };
  const r = await geocode('Lyon', { fetchImpl });
  assert.deepEqual(r, [{ label: 'Lyon, 69001, Auvergne-Rhône-Alpes, France', latitude: 45.7485, longitude: 4.8467 }]);
});
