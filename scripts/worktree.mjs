#!/usr/bin/env node
// A git worktree that runs its own code, ready in a second (docs/worktrees.md).
//
//   npm run worktree -- <name> [base]   make .claude/worktrees/<name> on branch <name>
//                                       (new from base, default origin/main), with packages linked
//   npm run worktree -- --link          link packages in the worktree you are in (made by hand)
//
// Packages are linked from the main checkout when both lock files match, and
// installed with npm ci otherwise.

import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { foreignModules, linkModules, sameLock } from './link-modules.mjs';

const git = (cwd, ...a) => execFileSync('git', a, { cwd, encoding: 'utf8' }).trim();

/** The main checkout (the one with the real .git folder and installed packages), seen from any worktree. */
const mainRoot = dirname(git(process.cwd(), 'rev-parse', '--path-format=absolute', '--git-common-dir'));

/** Gives `dir` its packages: linked when the lock files match, installed otherwise. */
function ready(dir) {
  if (dir === mainRoot) throw new Error('This is the main checkout; run npm ci here instead.');
  if (!existsSync(resolve(mainRoot, 'node_modules'))) throw new Error(`The main checkout (${mainRoot}) has no packages yet. Run npm ci there first.`);
  if (sameLock(mainRoot, dir)) linkModules(mainRoot, dir);
  else {
    console.info('This branch installs other packages than the main checkout; installing them (once).');
    const r = spawnSync('npm', ['ci', '--no-audit', '--no-fund'], { cwd: dir, stdio: 'inherit' });
    if (r.status !== 0) throw new Error('npm ci failed.');
  }
  const wrong = foreignModules(dir);
  if (wrong) throw new Error(wrong);
}

const [first, base = 'origin/main'] = process.argv.slice(2);
try {
  if (first === '--link') {
    ready(git(process.cwd(), 'rev-parse', '--show-toplevel'));
    console.info('Packages linked; this worktree runs its own code.');
  } else if (first && !first.startsWith('-')) {
    const dir = resolve(mainRoot, '.claude/worktrees', first);
    if (!existsSync(dir)) {
      const branchExists = spawnSync('git', ['rev-parse', '--verify', '--quiet', `refs/heads/${first}`], { cwd: mainRoot }).status === 0;
      git(mainRoot, 'worktree', 'add', ...(branchExists ? [dir, first] : ['-b', first, dir, base]));
    } else {
      // A folder already there must be this repository's worktree, still on its own branch.
      const common = spawnSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: dir, encoding: 'utf8' });
      if (common.status !== 0 || dirname(common.stdout.trim()) !== mainRoot) throw new Error(`${dir} is there but is not a worktree of this repository; move it away first.`);
      const head = spawnSync('git', ['symbolic-ref', '--quiet', 'HEAD'], { cwd: dir, encoding: 'utf8' }).stdout.trim();
      const branch = head.replace(/^refs\/heads\//, '') || 'no branch (detached)';
      if (head !== `refs/heads/${first}`) throw new Error(`${dir} is on branch ${branch}, not ${first}; switch it back or pick another name.`);
    }
    ready(dir);
    console.info(`Ready: ${dir}`);
  } else {
    console.error('Usage: npm run worktree -- <name> [base], or npm run worktree -- --link inside a worktree. See scripts/worktree.mjs.');
    process.exit(2);
  }
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
}
