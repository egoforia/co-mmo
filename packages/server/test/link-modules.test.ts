import { existsSync, mkdirSync, rmSync, mkdtempSync, readlinkSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error The linker is a plain script with no type declarations.
import { foreignModules, linkModules, sameLock } from '../../../scripts/link-modules.mjs';

// Worktrees and the commit shots compare with borrow the main checkout's
// packages (scripts/link-modules.mjs), but must run their own game code.

/** A pretend checkout with the game's three packages and a lock file. */
function checkout(lock = '{}'): string {
  const root = mkdtempSync(join(tmpdir(), 'link-modules-'));
  for (const pkg of ['shared', 'server', 'client']) mkdirSync(join(root, 'packages', pkg), { recursive: true });
  writeFileSync(join(root, 'package-lock.json'), lock);
  return root;
}

/** The main checkout: installed packages, its own @co-mmo links and a cache. */
function installed(): string {
  const root = checkout();
  mkdirSync(join(root, 'node_modules/vitest'), { recursive: true });
  mkdirSync(join(root, 'node_modules/.cache/eslint'), { recursive: true });
  mkdirSync(join(root, 'node_modules/.vite'), { recursive: true });
  mkdirSync(join(root, 'packages/client/node_modules/.vite'), { recursive: true });
  mkdirSync(join(root, 'packages/client/node_modules/phaser'), { recursive: true });
  mkdirSync(join(root, 'node_modules/@co-mmo'));
  for (const pkg of ['shared', 'server', 'client']) symlinkSync(join(root, 'packages', pkg), join(root, 'node_modules/@co-mmo', pkg));
  return root;
}

describe('linked packages for a second checkout', () => {
  it("borrows the main checkout's packages but points the game's own at the second checkout, without its caches", () => {
    const main = installed(), tree = checkout();
    expect(sameLock(main, tree)).toBe(true);
    linkModules(main, tree);
    expect(readlinkSync(join(tree, 'node_modules/vitest'))).toBe(join(main, 'node_modules/vitest'));
    expect(realpathSync(join(tree, 'node_modules/@co-mmo/shared'))).toBe(realpathSync(join(tree, 'packages/shared')));
    expect(() => readlinkSync(join(tree, 'node_modules/.cache'))).toThrow();
    expect(() => readlinkSync(join(tree, 'node_modules/.vite'))).toThrow();
    expect(readlinkSync(join(tree, 'packages/client/node_modules/phaser'))).toBe(join(main, 'packages/client/node_modules/phaser'));
    expect(existsSync(join(tree, 'packages/client/node_modules/.vite'))).toBe(false);
    expect(foreignModules(tree)).toBeUndefined();
    expect(foreignModules(main)).toBeUndefined();
  });

  it('finishes a link that was cut short, and leaves a real install alone', () => {
    const main = installed(), tree = checkout();
    linkModules(main, tree);
    rmSync(join(tree, 'node_modules/@co-mmo'), { recursive: true });
    expect(foreignModules(tree)).toBeDefined();
    linkModules(main, tree);
    expect(foreignModules(tree)).toBeUndefined();
    const own = checkout();
    mkdirSync(join(own, 'node_modules/vitest'), { recursive: true });
    linkModules(main, own);
    expect(existsSync(join(own, 'node_modules/@co-mmo'))).toBe(false);
  });

  it('says so when a checkout would run another checkout’s code', () => {
    const main = installed(), tree = checkout();
    expect(foreignModules(tree)).toMatch(/no node_modules\/@co-mmo\/shared/);
    mkdirSync(join(tree, 'node_modules/@co-mmo'), { recursive: true });
    for (const pkg of ['shared', 'server', 'client']) symlinkSync(join(main, 'packages', pkg), join(tree, 'node_modules/@co-mmo', pkg));
    expect(foreignModules(tree)).toMatch(/not this checkout's packages\/shared/);
  });

  it('only links when both checkouts install the same packages', () => {
    expect(sameLock(installed(), checkout('{"other":1}'))).toBe(false);
  });
});
