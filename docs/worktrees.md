# Worktrees

A git worktree is a second checkout of the repo beside the first, on its own
branch, so an agent can work on one change while another runs in the main
checkout. A bare `git worktree add` has no `node_modules`, and a worktree
inside the repo (as `.claude/worktrees/<name>` is) then quietly runs the main
checkout's game code: Node looks for `@co-mmo/shared` in the folders above
and finds the main checkout's. Tests, shots and the server would show the
main checkout, not the worktree's edits.

## Commands

| Command | What it does |
| --- | --- |
| `npm run worktree -- <name> [base]` | Makes `.claude/worktrees/<name>` on branch `<name>` (new from `base`, default `origin/main`; an existing branch is checked out) and links its packages. |
| `npm run worktree -- --link` | Links packages in the worktree you are in, for one made by hand. |

Packages are linked from the main checkout (`scripts/link-modules.mjs`, the
same links `npm run shots -- --compare` makes for the commit it compares
with) when both lock files match, which takes under a second; otherwise the
worktree gets its own `npm ci`. `@co-mmo/shared`, `server` and `client`
always point at the worktree's own `packages/`, and caches in
`node_modules/.cache` stay apart.

`npm run shots` stops with a plain message when `@co-mmo/*` points at another
checkout. `.claude/worktrees/` is ignored by git.

Remove a worktree with `git worktree remove .claude/worktrees/<name>`.
