#!/usr/bin/env node
// Keeps the code base from getting harder to work on (docs/ci.md, Quality
// guard). CLAUDE.md asks for small modules, no dead code and a clean split
// between shared, server and client; this checks those rules on every pull
// request, so they hold no matter which person or agent wrote the change.
//
//   node scripts/quality-guard.mjs            check against the baseline
//   node scripts/quality-guard.mjs --update   write today's numbers as the baseline
//
// It is a ratchet: code that already breaks a rule is recorded in
// scripts/quality-baseline.json and may not get worse, everything else must
// follow the rule, and when a number goes down, --update locks it in. Rules:
//
// - size: a source file stays under NEW_FILE_LINES lines; a file already over
//   may grow by at most LINE_SLACK lines past its baseline.
// - cycles: no file may join an import cycle it isn't in today.
// - layers: shared never imports server or client; server and client never
//   import each other.
// - unused: no file gets more unused locals or parameters (tsc --noUnusedLocals
//   --noUnusedParameters) than its baseline.
// - any / console: no file gets more `any` types or `console.log` calls.
// - doc paths: every `packages/...` path that docs, CLAUDE.md and skills name
//   exists, apart from the stale ones in the baseline.

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(import.meta.url), '../..');
const BASELINE = join(root, 'scripts/quality-baseline.json');
const PACKAGES = ['shared', 'server', 'client'];

/** Lines a source file may have before it must be split (CLAUDE.md: new files under ~400). */
export const NEW_FILE_LINES = 400;
/** Lines a file already over the limit may still grow past its baseline, so a bug fix isn't blocked. */
export const LINE_SLACK = 20;

/** Every .ts file under packages/<pkg>/src, as repo-relative paths. */
export function sourceFiles(base = root) {
  const files = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) walk(full);
      else if (name.endsWith('.ts') && !name.endsWith('.d.ts')) files.push(relative(base, full));
    }
  };
  for (const p of PACKAGES) if (existsSync(join(base, 'packages', p, 'src'))) walk(join(base, 'packages', p, 'src'));
  return files.sort();
}

/** Repo-relative paths a file imports at run time (type-only imports don't make cycles). */
export function importsOf(file, text, known) {
  const out = [];
  const re = /^\s*(?:import|export)\s+(?!type\b)(?:[^'";]*?\sfrom\s+)?['"]([^'"]+)['"]/gm;
  for (const m of text.matchAll(re)) {
    const spec = m[1];
    if (spec === '@co-mmo/shared') { out.push('packages/shared/src/index.ts'); continue; }
    if (!spec.startsWith('.')) continue;
    const target = join(dirname(file), spec);
    for (const c of [target, target.replace(/\.js$/, '.ts'), `${target}.ts`, join(target, 'index.ts')]) {
      if (known.has(c)) { out.push(c); break; }
    }
  }
  return out;
}

/** Files that sit in an import cycle (Tarjan's strongly connected components of size > 1). */
export function filesInCycles(graph) {
  let index = 0;
  const idx = new Map(), low = new Map(), stack = [], on = new Set(), result = new Set();
  const visit = (v) => {
    idx.set(v, index); low.set(v, index); index++; stack.push(v); on.add(v);
    for (const w of graph.get(v) ?? []) {
      if (!idx.has(w)) { visit(w); low.set(v, Math.min(low.get(v), low.get(w))); }
      else if (on.has(w)) low.set(v, Math.min(low.get(v), idx.get(w)));
    }
    if (low.get(v) === idx.get(v)) {
      const group = [];
      let w;
      do { w = stack.pop(); on.delete(w); group.push(w); } while (w !== v);
      if (group.length > 1) group.forEach((f) => result.add(f));
    }
  };
  for (const v of graph.keys()) if (!idx.has(v)) visit(v);
  return [...result].sort();
}

/** Imports that cross a layer they must not: shared → server/client, server ↔ client. */
export function layerBreaks(file, text) {
  const pkg = file.split('/')[1];
  const banned = { shared: ['server', 'client'], server: ['client'], client: ['server'] }[pkg] ?? [];
  const breaks = [];
  for (const m of text.matchAll(/^\s*(?:import|export)\s[^'";]*?['"]([^'"]+)['"]/gm)) {
    const spec = m[1];
    const target = spec.startsWith('.') ? join(dirname(file), spec) : spec;
    for (const other of banned) {
      if (target.startsWith(`packages/${other}/`) || spec === `@co-mmo/${other}` || spec.startsWith(`@co-mmo/${other}/`)) {
        breaks.push(`${file} imports ${spec}, but ${pkg} code may not use ${other} code.`);
      }
    }
  }
  return breaks;
}

/** Counts `any` types and console.log calls in a file's text, ignoring comments. */
export function looseCounts(text) {
  const code = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
  return {
    any: (code.match(/(?::\s*any\b|\bas\s+any\b|<any>|\bany\[\])/g) ?? []).length,
    console: (code.match(/\bconsole\.log\(/g) ?? []).length,
  };
}

/** Unused locals and parameters per file, from tsc with those checks on. */
function unusedByFile() {
  const counts = {};
  for (const p of PACKAGES) {
    let out = '';
    try {
      out = execFileSync(process.execPath, [join(root, 'node_modules/typescript/bin/tsc'), '-p', `packages/${p}`, '--noUnusedLocals', '--noUnusedParameters', '--pretty', 'false'], { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    } catch (err) {
      out = `${err.stdout ?? ''}`;
    }
    for (const m of out.matchAll(/^(.+?)\(\d+,\d+\): error TS(6133|6192|6196|6198|6199|6205)/gm)) {
      const file = relative(root, resolve(root, m[1]));
      if (!file.includes('/src/')) continue;
      counts[file] = (counts[file] ?? 0) + 1;
    }
  }
  return counts;
}

/** `packages/...` paths named in docs, CLAUDE.md and skills that don't exist (patterns skipped). */
function staleDocPaths() {
  const docs = [join(root, 'CLAUDE.md'), ...readdirSync(join(root, 'docs')).filter((f) => f.endsWith('.md')).map((f) => join(root, 'docs', f))];
  const skills = join(root, '.claude/skills');
  if (existsSync(skills)) for (const s of readdirSync(skills)) if (existsSync(join(skills, s, 'SKILL.md'))) docs.push(join(skills, s, 'SKILL.md'));
  // Judged against git, not the disk: CI checks out a lean copy, and build
  // output (packages/client/dist) is ignored by git but named on purpose.
  const tracked = execFileSync('git', ['ls-files'], { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).split('\n');
  const known = new Set(tracked);
  for (const f of tracked) for (let i = f.indexOf('/'); i > 0; i = f.indexOf('/', i + 1)) known.add(f.slice(0, i));
  const ignored = (path) => {
    try { execFileSync('git', ['check-ignore', '-q', '--no-index', path], { cwd: root }); return true; } catch { return false; }
  };
  const stale = new Set();
  for (const doc of docs) {
    for (const m of readFileSync(doc, 'utf8').matchAll(/`(packages\/[^`\s]+)`/g)) {
      const path = m[1].replace(/[:#].*$/, '').replace(/[.,]$/, '').replace(/\/$/, '');
      if (/[*<>{}$]|\.\.\./.test(m[1])) continue;
      if (!known.has(path) && !ignored(path) && !ignored(`${path}/`)) stale.add(`${relative(root, doc)}: ${path}`);
    }
  }
  return [...stale].sort();
}

/** Measures everything the guard checks. */
export function measure() {
  const files = sourceFiles();
  const known = new Set(files);
  const graph = new Map();
  const lines = {}, any = {}, consoleLogs = {}, layers = [];
  for (const f of files) {
    const text = readFileSync(join(root, f), 'utf8');
    graph.set(f, importsOf(f, text, known));
    const n = text.split('\n').length;
    if (n > NEW_FILE_LINES) lines[f] = n;
    const loose = looseCounts(text);
    if (loose.any) any[f] = loose.any;
    if (loose.console) consoleLogs[f] = loose.console;
    layers.push(...layerBreaks(f, text));
  }
  return { lines, cycles: filesInCycles(graph), layers, unused: unusedByFile(), any, console: consoleLogs, docPaths: staleDocPaths() };
}

/** Compares a measurement with the baseline; returns the problems in plain words. */
export function compare(now, base) {
  const problems = [];
  for (const [f, n] of Object.entries(now.lines)) {
    const was = base.lines?.[f];
    if (was === undefined) problems.push(`${f} has ${n} lines; keep files under ${NEW_FILE_LINES} by splitting it (CLAUDE.md, Conventions).`);
    else if (n > was + LINE_SLACK) problems.push(`${f} grew to ${n} lines (baseline ${was}, ${LINE_SLACK} lines of slack). Put the new code in a focused submodule instead.`);
  }
  const oldCycles = new Set(base.cycles ?? []);
  const joined = now.cycles.filter((f) => !oldCycles.has(f));
  if (joined.length) problems.push(`These files joined an import cycle: ${joined.join(', ')}. Move what both sides need into a module both can import.`);
  problems.push(...now.layers);
  const counted = [['unused', 'unused locals or parameters'], ['any', '`any` types'], ['console', 'console.log calls']];
  for (const [key, what] of counted) {
    for (const [f, n] of Object.entries(now[key])) {
      const was = base[key]?.[f] ?? 0;
      if (n > was) problems.push(`${f} has ${n} ${what} (baseline ${was}).`);
    }
  }
  const oldDocs = new Set(base.docPaths ?? []);
  for (const d of now.docPaths) if (!oldDocs.has(d)) problems.push(`${d.replace(': ', ' names ')}, which doesn't exist. Fix the path or the doc.`);
  return problems;
}

/** Numbers that went down since the baseline, so --update can lock them in. */
export function improvements(now, base) {
  let better = 0;
  for (const key of ['lines', 'unused', 'any', 'console']) {
    for (const [f, was] of Object.entries(base[key] ?? {})) if ((now[key][f] ?? 0) < was) better++;
  }
  better += (base.cycles ?? []).filter((f) => !now.cycles.includes(f)).length;
  better += (base.docPaths ?? []).filter((d) => !now.docPaths.includes(d)).length;
  return better;
}

function main() {
  const now = measure();
  if (process.argv.includes('--update')) {
    const { layers, ...rest } = now;
    writeFileSync(BASELINE, `${JSON.stringify(rest, null, 2)}\n`);
    console.log('Wrote scripts/quality-baseline.json.');
    if (layers.length) console.error(`Layer rules have no baseline; fix these:\n- ${layers.join('\n- ')}`);
    return;
  }
  const base = JSON.parse(readFileSync(BASELINE, 'utf8'));
  const total = (o) => Object.values(o).reduce((a, b) => a + b, 0);
  console.log(`Files over ${NEW_FILE_LINES} lines: ${Object.keys(now.lines).length} (baseline ${Object.keys(base.lines).length})`);
  console.log(`Files in import cycles: ${now.cycles.length} (baseline ${base.cycles.length})`);
  console.log(`Unused locals/parameters: ${total(now.unused)} (baseline ${total(base.unused)})`);
  console.log(`any types: ${total(now.any)} (baseline ${total(base.any)}); console.log calls: ${total(now.console)} (baseline ${total(base.console)})`);
  console.log(`Stale paths in docs: ${now.docPaths.length} (baseline ${base.docPaths.length})`);
  const problems = compare(now, base);
  if (problems.length) {
    console.error(`\nThe quality guard found ${problems.length} problem${problems.length === 1 ? '' : 's'}:\n- ${problems.join('\n- ')}`);
    console.error('\nFix them in this change. The baseline (scripts/quality-baseline.json) only records debt that was already there.');
    process.exit(1);
  }
  const better = improvements(now, base);
  console.log(better ? `\nPassed, and ${better} number${better === 1 ? '' : 's'} went down: run \`node scripts/quality-guard.mjs --update\` to lock that in.` : '\nPassed.');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
