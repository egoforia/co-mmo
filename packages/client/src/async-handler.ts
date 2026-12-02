/**
 * Turns async work into an event or timer handler. The browser ignores what a
 * handler returns, so a failure the work does not catch itself would vanish as
 * an unhandled rejection; here it goes to `onError`, by default the console.
 */
export function handler<A extends unknown[]>(work: (...args: A) => Promise<unknown>, onError: (err: Error) => void = report): (...args: A) => void {
  return (...args) => {
    work(...args).catch((err: unknown) => onError(err instanceof Error ? err : new Error(String(err))));
  };
}

function report(err: Error): void {
  console.error('Something went wrong:', err);
}
