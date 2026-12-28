import { describe, expect, it } from 'vitest';
import { addressOf, pictureFrom } from '../src/picture-address.ts';

describe('where a picture can be fetched from again', () => {
  it('knows the file behind a throwaway address, trusts a real one, and has none for a canvas', () => {
    pictureFrom('sanctum-tree', '/art/sanctum-tree.png?v=1');
    expect(addressOf('sanctum-tree', { src: 'blob:http://game/abc' })).toBe('/art/sanctum-tree.png?v=1');
    // Repainted since: the picture itself says where it is from.
    expect(addressOf('sanctum-tree', { src: 'http://game/wished-art/tree.png' })).toBe('http://game/wished-art/tree.png');
    expect(addressOf('unknown', { src: 'blob:http://game/def' })).toBeUndefined();
    expect(addressOf('sanctum-tree', {})).toBeUndefined();
  });
});
