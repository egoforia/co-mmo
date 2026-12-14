// Saving a picture's fit from the Studio (asset-fit.ts on the server), or
// putting the picture back where it was painted: players see it at once, and
// it is undone in God's View like any wish.

import { api, toast } from '../gods-view/core.ts';
import type { FitState } from './fit-tool.ts';

/** Saves `state` for `asset`, or with `reset` puts it back where it was painted; `done` runs once saved. */
export function saveFit(asset: string, state: FitState | undefined, reset: boolean, button: HTMLButtonElement, done: () => void): void {
  if (reset && !confirm('Put this picture back where it was painted, for everyone?')) return;
  button.disabled = true;
  const body = reset ? { asset } : { asset, offset: state?.offset, scale: state?.scale, blocks: state?.blocks, light: state?.light, fixed: state?.fixed };
  void api('art/fit', reset ? 'DELETE' : 'POST', body).then(
    () => {
      toast(reset ? 'Back where it was painted. Players see it at once.' : 'Fit saved. Players see it at once; undo it in God\'s View like any wish.');
      done();
    },
    (err: Error) => {
      button.disabled = false;
      toast(err.message);
    },
  );
}
