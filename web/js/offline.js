// Saisie hors réseau : une mesure, un traitement, un entretien ou une tâche cochée qui ne part pas faute de réseau
// est gardé sur l'appareil, puis renvoyé dans l'ordre dès que la connexion revient.

export const QUEUEABLE = ['addMeasurement', 'addTreatment', 'addMaintenance', 'completeTask'];
const KEY = 'pm.queue';
const MAX = 200;
// Refus définitifs : la saisie est retirée et signalée. Toute autre erreur la garde pour plus tard.
const FINAL = ['VALIDATION', 'FORBIDDEN', 'NOT_FOUND', 'CONFLICT', 'LIMIT_REACHED'];
const MAX_TRIES = 5; // erreur serveur qui se répète : abandon au bout de 5 essais

/** Identifiant de saisie : le serveur ignore un second envoi du même identifiant. */
export function requestId() { return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`; }

/** Ce que l'écran reçoit à la place de la réponse du serveur. */
export function queuedResult(action) {
  if (action === 'addTreatment') return { queued: true, saved: true, warnings: [] };
  if (action === 'addMeasurement' || action === 'addMaintenance') return { queued: true, id: '', warnings: [] };
  return { queued: true };
}

/** Date de la saisie gardée : envoyée plus tard, elle reste datée du moment où elle a été faite. */
function stamp(action, payload, at) {
  const p = { ...payload };
  const field = { addMeasurement: 'measurement', addTreatment: 'treatment', addMaintenance: 'maintenance' }[action];
  if (field && p[field] && !p[field].taken_at) p[field] = { ...p[field], taken_at: at };
  if (action === 'completeTask' && !p.taken_at) p.taken_at = at;
  // Un traitement envoyé plus tard ne peut plus attendre une confirmation : il part confirmé.
  if (action === 'addTreatment' && p.treatment) p.treatment = { ...p.treatment, confirm: true };
  return p;
}

/**
 * @param o.storage   localStorage (ou équivalent)
 * @param o.send      (action, payload) => Promise ; rejette une ApiError (code 'NETWORK' si pas de réseau)
 * @param o.user      () => adresse de l'utilisateur connecté (chaque saisie n'est renvoyée que pour son auteur)
 * @param o.onChange  (état) => void, état = { pending, failed: [{ action, message }] }
 */
export function createQueue({ storage, send, user = () => '', onChange = () => {}, now = () => Date.now(), locks = globalThis.navigator?.locks }) {
  const read = () => { try { const q = JSON.parse(storage.getItem(KEY) || '[]'); return Array.isArray(q) ? q : []; } catch { return []; } };
  const write = (q) => { try { if (q.length) storage.setItem(KEY, JSON.stringify(q)); else storage.removeItem(KEY); } catch { /* stockage plein */ } };
  const mine = () => { const u = user(); return read().filter((x) => (x.user || '') === (u || '')); };
  let failed = [];
  let flushing = null;
  const notify = () => onChange({ pending: mine().length, failed });
  const update = (id, fn) => write(read().map((x) => (x.id === id ? fn(x) : x)).filter(Boolean));
  async function run() {
    let sent = 0;
    for (;;) {
      const item = mine()[0];
      if (!item) break;
      try { await send(item.action, item.payload); sent++; update(item.id, () => null); }
      catch (e) {
        const code = e?.code;
        if (FINAL.includes(code)) {
          failed = [...failed, { action: item.action, message: e?.message || 'Refusée' }].slice(-10);
          update(item.id, () => null);
          continue;
        }
        if (code === 'INTERNAL') {
          const tries = (item.tries || 0) + 1;
          if (tries >= MAX_TRIES) {
            failed = [...failed, { action: item.action, message: e?.message || 'Erreur du serveur' }].slice(-10);
            update(item.id, () => null);
            continue;
          }
          update(item.id, (x) => ({ ...x, tries }));
        }
        break; // réseau, session expirée, mise à jour requise, serveur occupé : on réessaiera plus tard
      }
    }
    return sent;
  }
  const queue = {
    pending: () => mine().length,
    add(action, payload) {
      const q = read();
      if (q.length >= MAX) throw new Error('Trop de saisies en attente sur cet appareil');
      const at = new Date(now()).toISOString();
      const p = stamp(action, payload || {}, at);
      if (!p.request_id) p.request_id = requestId();
      q.push({ id: p.request_id, action, payload: p, at, user: user() || '' });
      write(q);
      notify();
      return queuedResult(action);
    },
    /** Envoie dans l'ordre ; s'arrête au premier échec passager ; une saisie refusée par le serveur est retirée et signalée. */
    flush() {
      if (flushing) return flushing;
      // Un seul onglet vide la file à la fois (sinon la même saisie partirait deux fois).
      const go = () => run();
      flushing = (locks ? locks.request('pm-queue', go) : go())
        .finally(() => { flushing = null; notify(); });
      return flushing;
    },
    clearFailed() { failed = []; notify(); },
    /** Met le bandeau à jour (après un changement d'utilisateur). */
    refresh: () => notify(),
  };
  return queue;
}
