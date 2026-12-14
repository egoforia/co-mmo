// The ? key's list of every Studio key (keys.ts KEY_LIST), in a dialog that
// Esc or a click outside closes.

import { escapeHtml } from '../ui.ts';
import { KEY_LIST } from './keys.ts';

/** The list's rows. */
export function keysHtml(): string {
  const rows = KEY_LIST.map(([key, what]) => `<tr><th scope="row"><kbd>${escapeHtml(key)}</kbd></th><td>${escapeHtml(what)}</td></tr>`).join('');
  return `<header><h2>Studio keys</h2><button type="button" data-keys-close aria-label="Close">×</button></header><table class="keys-table">${rows}</table>`;
}

/** Opens the list over the Studio. */
export function showKeys(): void {
  let dialog = document.querySelector<HTMLDialogElement>('dialog.keys-dialog');
  if (!dialog) {
    dialog = document.createElement('dialog');
    dialog.className = 'keys-dialog';
    dialog.addEventListener('click', (e) => {
      const t = e.target as HTMLElement;
      if (t === dialog || t.closest('[data-keys-close]')) dialog!.close();
    });
    document.body.append(dialog);
  }
  dialog.innerHTML = keysHtml();
  dialog.showModal();
}
