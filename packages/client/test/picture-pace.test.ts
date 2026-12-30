import { describe, expect, it } from 'vitest';
import { CALM_MS, JUDGE_MS, PicturePace, RETRY_MS, SOFT_SHARE } from '../src/picture-pace.ts';

/** Plays frames `apart` ms from each other for `ms`, and says what the last one was drawn at. */
function player() {
  const pace = new PicturePace();
  let now = 0;
  const play = (ms: number, apart: number | ((share: number) => number), heavy = true) => {
    let share = 1;
    for (const end = now + ms; now < end; ) {
      now += typeof apart === 'number' ? apart : apart(share);
      share = pace.frame(now, heavy);
    }
    return share;
  };
  return { pace, play, now: () => now };
}

describe('when the picture is drawn softer', () => {
  it('softens a heavy fight that runs late, and keeps it while it helps', () => {
    const { play } = player();
    expect(play(JUDGE_MS * 1.5, 24)).toBe(SOFT_SHARE);
    expect(play(20_000, 17)).toBe(SOFT_SHARE);
  });

  it('leaves a fight on time, and a slow walk with no fight, sharp', () => {
    expect(player().play(20_000, 16.7)).toBe(1);
    expect(player().play(20_000, 30, false)).toBe(1);
  });

  it('goes back to sharp when it does not help, and waits before trying again', () => {
    const { play } = player();
    expect(play(JUDGE_MS * 1.5, 24)).toBe(SOFT_SHARE);
    expect(play(JUDGE_MS, 24)).toBe(1);
    expect(play(RETRY_MS - JUDGE_MS * 2, 24)).toBe(1);
    expect(play(JUDGE_MS * 2, (share) => (share === 1 ? 24 : 17))).toBe(SOFT_SHARE);
  });

  it('stays soft through a short lull and sharpens once the fight is over', () => {
    const { play } = player();
    play(JUDGE_MS * 1.5, 24);
    play(JUDGE_MS * 2, 17);
    expect(play(CALM_MS - 500, 17, false)).toBe(SOFT_SHARE);
    expect(play(1000, 17, false)).toBe(1);
  });

  it('does not take a pause for a slow fight', () => {
    const { play } = player();
    for (let i = 0; i < 20; i++) {
      expect(play(1000, 16.7)).toBe(1);
      expect(play(1, 600)).toBe(1);
    }
  });

  it('sharpens at once when asked', () => {
    const { play, pace, now } = player();
    play(JUDGE_MS * 1.5, 24);
    pace.sharpen(now());
    expect(play(100, 24)).toBe(1);
  });
});
