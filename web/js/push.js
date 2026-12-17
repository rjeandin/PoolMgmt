// Notifications de l'application installée (Web Push). Sur iPhone : iOS 16.4 ou plus, application ouverte depuis l'icône.
// Le jeton de l'appareil et l'adresse du serveur sont rangés dans un cache que le service worker relit à chaque signal.
import { API_URL } from './config.js';

const CACHE = 'poolmgmt-push';

export const isStandalone = () => window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;
export const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

/** État des notifications sur cet appareil : 'unsupported' | 'install' | 'denied' | 'off' | 'on'. */
export async function pushState() {
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return isIos() && !isStandalone() ? 'install' : 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    return reg && (await reg.pushManager.getSubscription()) ? 'on' : 'off';
  } catch { return 'off'; }
}

export function deviceLabel() {
  const ua = navigator.userAgent;
  if (/iPad/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'iPad';
  if (/iPhone/.test(ua)) return 'iPhone';
  if (/Android/.test(ua)) return 'Android';
  if (/Mac/.test(ua)) return 'Mac';
  if (/Windows/.test(ua)) return 'Windows';
  return 'Appareil';
}

const fromB64url = (s) => {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
};
const randomHex = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => b.toString(16).padStart(2, '0')).join('');

/** Demande l'autorisation (à appeler directement depuis un geste), abonne l'appareil et l'enregistre sur le serveur. */
export async function enablePush(api) {
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error(perm === 'denied' ? 'Notifications refusées : autorisez-les dans Réglages → Notifications → PoolMgmt.' : 'Autorisation non donnée.');
  const reg = await navigator.serviceWorker.ready;
  const { public_key: key } = await api.call('getPushKey');
  let sub = await reg.pushManager.getSubscription();
  if (sub) await sub.unsubscribe().catch(() => {});
  sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: fromB64url(key) });
  const token = randomHex(32);
  const c = await caches.open(CACHE);
  await c.put('push-token', new Response(token));
  await c.put('push-api', new Response(API_URL));
  return api.call('savePushDevice', { endpoint: sub.endpoint, token, label: deviceLabel() });
}

export async function disablePush() {
  const reg = await navigator.serviceWorker?.getRegistration().catch(() => null);
  const sub = reg && await reg.pushManager?.getSubscription().catch(() => null);
  if (sub) await sub.unsubscribe().catch(() => {});
  await caches.delete(CACHE).catch(() => {});
}

/** Efface la pastille de l'icône (alertes lues en ouvrant l'application). */
export async function clearBadge() {
  try { await navigator.clearAppBadge?.(); } catch { /* non pris en charge */ }
  try { const c = await caches.open(CACHE); await c.put('push-unread', new Response('0')); } catch { /* ignoré */ }
}
