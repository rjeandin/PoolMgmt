import { html } from '../dom.js';
import { resizeImage } from '../image.js';

/** Boutons « Prendre une photo » / « Choisir une image » (deux champs fichier cachés). */
export function photoPicker(name) {
  return html`<div class="row">
    <label class="button">Prendre une photo<input type="file" accept="image/*" capture="environment" hidden data-photo="${name}"></label>
    <label class="button secondary">Choisir une image<input type="file" accept="image/*" hidden data-photo="${name}"></label>
  </div>`;
}

/** Relie les sélecteurs : onPick(name, {mime, base64}) reçoit l'image réduite. */
export function bindPhotoPickers(root, onPick, onError) {
  root.querySelectorAll('input[data-photo]').forEach((input) => {
    input.addEventListener('change', async () => {
      const file = input.files?.[0];
      if (!file) return;
      try { await onPick(input.dataset.photo, await resizeImage(file)); } catch (e) { onError(e); }
      input.value = '';
    });
  });
}

/** Affiche une image de la piscine dans <img data-attachment="id">. */
export async function loadImages(root, app, poolId) {
  for (const img of root.querySelectorAll('img[data-attachment]')) {
    try {
      const a = await app.api.call('getAttachment', { poolId, id: img.dataset.attachment });
      img.src = `data:${a.mime};base64,${a.base64}`;
    } catch { img.alt = 'Image indisponible'; }
  }
}
