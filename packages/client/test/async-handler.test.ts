import { describe, expect, it } from 'vitest';
import { handler } from '../src/async-handler.ts';

describe('handler', () => {
  it('passes the event on and reports a failure instead of dropping it', async () => {
    const seen: string[] = [];
    const errors: string[] = [];
    const run = handler(async (word: string) => {
      seen.push(word);
      throw new Error(`no ${word}`);
    }, (err) => errors.push(err.message));
    expect(run('bread')).toBeUndefined();
    await Promise.resolve();
    await Promise.resolve();
    expect(seen).toEqual(['bread']);
    expect(errors).toEqual(['no bread']);
  });

  it('turns a thrown non-error into an Error', async () => {
    const errors: Error[] = [];
    handler(() => Promise.reject('plain words'), (err) => errors.push(err))();
    await new Promise((r) => setTimeout(r, 0));
    expect(errors[0]).toBeInstanceOf(Error);
    expect(errors[0].message).toBe('plain words');
  });
});
