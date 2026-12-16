// Saisie hors réseau : une mesure, un traitement, un entretien ou une tâche cochée qui ne part pas faute de réseau
// est gardé sur l'appareil, puis renvoyé dans l'ordre dès que la connexion revient.

export const QUEUEABLE = ['addMeasurement', 'addTreatment', 'addMaintenance', 'completeTask'];
const KEY = 'pm.queue';
const MAX = 200;

/** Ce que l'écran reçoit à la place de la réponse du serveur. */
export function queuedResult(action) {
  if (action === 'addTreatment') return { queued: true, saved: true, warnings: [] };
  if (action === 'addMeasurement' || action === 'addMaintenance') return { queued: true, id: '', warnings: [] };
  return { queued: true };
}

/**
 * @param o.storage   localStorage (ou équivalent)
 * @param o.send      (action, payload) => Promise ; rejette une ApiError (code 'NETWORK' si pas de réseau)
 * @param o.onChange  (état) => void, état = { pending, failed: [{ action, message }] }
 */
export function createQueue({ storage, send, onChange = () => {}, now = () => Date.now() }) {
  const read = () => { try { const q = JSON.parse(storage.getItem(KEY) || '[]'); return Array.isArray(q) ? q : []; } catch { return []; } };
  const write = (q) => { try { if (q.length) storage.setItem(KEY, JSON.stringify(q)); else storage.removeItem(KEY); } catch { /* stockage plein */ } };
  let failed = [];
  let flushing = null;
  const notify = () => onChange({ pending: read().length, failed });
  const queue = {
    pending: () => read().length,
    add(action, payload) {
      const q = read();
      if (q.length >= MAX) throw new Error('Trop de saisies en attente sur cet appareil');
      // Un traitement envoyé plus tard ne peut plus attendre une confirmation : il part confirmé.
      const p = action === 'addTreatment' && payload?.treatment ? { ...payload, treatment: { ...payload.treatment, confirm: true } } : payload;
      q.push({ id: `${now()}-${Math.random().toString(36).slice(2, 8)}`, action, payload: p, at: new Date(now()).toISOString() });
      write(q);
      notify();
      return queuedResult(action);
    },
    /** Envoie dans l'ordre ; s'arrête au premier échec réseau ; une saisie refusée par le serveur est retirée et signalée. */
    flush() {
      if (flushing) return flushing;
      flushing = (async () => {
        let sent = 0;
        for (;;) {
          const q = read();
          if (!q.length) break;
          const item = q[0];
          try { await send(item.action, item.payload); sent++; }
          catch (e) {
            if (e?.code === 'NETWORK' || e?.code === 'UNAUTHENTICATED') break;
            failed = [...failed, { action: item.action, message: e?.message || 'Refusée' }].slice(-10);
          }
          write(read().filter((x) => x.id !== item.id));
        }
        flushing = null;
        notify();
        return sent;
      })();
      return flushing;
    },
    clearFailed() { failed = []; notify(); },
  };
  return queue;
}
