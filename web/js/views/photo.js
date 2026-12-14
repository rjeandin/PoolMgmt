import { html } from '../dom.js';
import { resizeImage } from '../image.js';
import { icon } from '../icons.js';

/** Boutons « Prendre une photo » / « Choisir une image » / « Coller une image ». */
export function photoPicker(name) {
  return html`<div class="row">
    <label class="button">${icon('camera', 20)}Prendre une photo<input type="file" accept="image/*" capture="environment" hidden data-photo="${name}"></label>
    <label class="button secondary">${icon('image', 20)}Choisir une image<input type="file" accept="image/*" hidden data-photo="${name}"></label>
    <button type="button" class="secondary" data-paste="${name}">${icon('clipboard', 20)}Coller une image</button>
  </div>`;
}

/** Première image d'une liste de fichiers ou d'éléments du presse-papiers, ou null. */
export function imageFromClipboardData(data) {
  for (const f of data?.files || []) if (f.type.startsWith('image/')) return f;
  for (const it of data?.items || []) if (it.kind === 'file' && it.type.startsWith('image/')) return it.getAsFile();
  return null;
}

async function readClipboardImage() {
  if (!navigator.clipboard?.read) throw new Error('Collage non pris en charge par ce navigateur : utilisez Ctrl+V (ou Cmd+V), ou « Choisir une image ».');
  let items;
  try { items = await navigator.clipboard.read(); } catch {
    throw new Error('Accès au presse-papiers refusé. Autorisez le collage, ou utilisez Ctrl+V (Cmd+V).');
  }
  for (const it of items) {
    const type = it.types.find((t) => t.startsWith('image/'));
    if (type) return it.getType(type);
  }
  throw new Error('Le presse-papiers ne contient pas d\'image. Copiez d\'abord une capture d\'écran.');
}

/**
 * Relie les sélecteurs : onPick(name, {mime, base64}) reçoit l'image réduite.
 * Une image collée (Ctrl+V / Cmd+V, ou appui long → Coller) va au premier sélecteur de l'écran.
 */
export function bindPhotoPickers(root, onPick, onError) {
  const pick = async (name, blob) => {
    try { await onPick(name, await resizeImage(blob)); } catch (e) { onError(e); }
  };
  root.querySelectorAll('input[data-photo]').forEach((input) => {
    input.addEventListener('change', async () => {
      const file = input.files?.[0];
      if (!file) return;
      await pick(input.dataset.photo, file);
      input.value = '';
    });
  });
  root.querySelectorAll('button[data-paste]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      let blob;
      try { blob = await readClipboardImage(); } catch (e) { onError(e); return; }
      await pick(btn.dataset.paste, blob);
    });
  });
  if (root._pmPaste) document.removeEventListener('paste', root._pmPaste);
  const first = root.querySelector('[data-paste]');
  if (!first) return;
  const onPaste = (e) => {
    if (!first.isConnected) { document.removeEventListener('paste', onPaste); return; }
    if (e.defaultPrevented) return;
    const img = imageFromClipboardData(e.clipboardData);
    if (!img) return; // texte collé dans un champ : comportement normal
    e.preventDefault();
    const near = e.target?.closest?.('[data-kind], form')?.querySelector('[data-paste]');
    pick((near && root.contains(near) ? near : first).dataset.paste, img);
  };
  root._pmPaste = onPaste;
  document.addEventListener('paste', onPaste);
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
