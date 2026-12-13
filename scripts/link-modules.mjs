// Gives a second checkout of the repo (a git worktree, or the commit shots
// compare with) installed packages without installing them again: every
// package is linked from the main checkout's node_modules, except the game's
// own @co-mmo/{shared,server,client}, which point at the second checkout's
// own packages. Without that, Node finds the main checkout's node_modules
// above a worktree inside the repo and runs the main checkout's code.

import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

/** The game's own workspace packages. */
export const OWN_PACKAGES = ['shared', 'server', 'client'];

/** True when both checkouts install exactly the same packages, so links are safe. */
export function sameLock(mainRoot, dir) {
  return readFileSync(resolve(mainRoot, 'package-lock.json'), 'utf8') === readFileSync(resolve(dir, 'package-lock.json'), 'utf8');
}

/** Marks a node_modules this script links, so an interrupted link can be finished later. */
const LINKED = '.co-mmo-linked';

/** Links `from` at `to` unless something is already there. */
function link(from, to) {
  try {
    lstatSync(to);
  } catch {
    symlinkSync(from, to);
  }
}

/**
 * Links `dir/node_modules` to `mainRoot`'s packages, with @co-mmo/* pointing at `dir`'s own.
 * Leaves a real install alone; finishes a link that was cut short.
 */
export function linkModules(mainRoot, dir) {
  const modules = resolve(dir, 'node_modules');
  if (existsSync(modules) && !existsSync(resolve(modules, LINKED))) return;
  mkdirSync(modules, { recursive: true });
  writeFileSync(resolve(modules, LINKED), `Linked from ${mainRoot} by scripts/link-modules.mjs\n`);
  for (const name of readdirSync(resolve(mainRoot, 'node_modules'))) {
    // Caches (ESLint, Vite, shots) stay apart, so two checkouts don't read each other's.
    if (name === '@co-mmo' || name === '.cache' || name === '.vite' || name === LINKED) continue;
    link(resolve(mainRoot, 'node_modules', name), resolve(modules, name));
  }
  mkdirSync(resolve(modules, '@co-mmo'), { recursive: true });
  for (const pkg of OWN_PACKAGES) link(resolve(dir, 'packages', pkg), resolve(modules, '@co-mmo', pkg));
  for (const pkg of OWN_PACKAGES) {
    const own = resolve(mainRoot, 'packages', pkg, 'node_modules');
    const mine = resolve(dir, 'packages', pkg, 'node_modules');
    if (!existsSync(own)) continue;
    // Linked entry by entry so Vite's cache (packages/client/node_modules/.vite) stays this checkout's own.
    mkdirSync(mine, { recursive: true });
    for (const name of readdirSync(own)) {
      if (name === '.cache' || name === '.vite') continue;
      link(resolve(own, name), resolve(mine, name));
    }
  }
}

/**
 * Why `root` would run another checkout's game code, or undefined when it runs its own:
 * its @co-mmo packages must be its own packages.
 */
export function foreignModules(root) {
  for (const pkg of OWN_PACKAGES) {
    const link = resolve(root, 'node_modules', '@co-mmo', pkg);
    if (!existsSync(link)) {
      return `${root} has no node_modules/@co-mmo/${pkg}, so Node would find another checkout's packages above it. In a git worktree, run \`npm run worktree -- --link\` there (or \`npm ci\`).`;
    }
    if (realpathSync(link) !== realpathSync(resolve(root, 'packages', pkg))) {
      return `node_modules/@co-mmo/${pkg} points at ${realpathSync(link)}, not this checkout's packages/${pkg}. Run \`npm ci\` here, or \`npm run worktree -- --link\` in a worktree.`;
    }
  }
  return undefined;
}
