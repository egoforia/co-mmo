// The "+ Queue" button that stages a paint in the Up Next queue (queue.ts),
// on its own so a card can show it without importing the whole queue page.

import type { Facing } from '@co-mmo/shared';
import { type UpNextEntry, artState, esc } from './state.ts';

/** One-click button to stage any paint/view/clip/sound/normal/sheet request into the "Up Next" queue. */
export function queueButtonHtml(
  entry: {
    kind: UpNextEntry['kind'];
    targetId: string;
    label: string;
    category: string;
    direction?: Facing;
    body?: string;
    estimateUsd: number;
  },
  text = '+ Queue',
): string {
  const staged = artState.upNext?.items.some(
    (i) => i.kind === entry.kind && i.targetId === entry.targetId && i.direction === entry.direction && i.status === 'staged',
  );
  return `<button type="button" class="quiet queue-add-btn${staged ? ' staged' : ''}" data-queue-add="${esc(JSON.stringify(entry))}">${staged ? '✓ In Queue' : esc(text)}</button>`;
}
