# Agent Guidelines & Rules for co-MMO

## 1. Asset Generation & API Cost Safety

- **Free-First Art Workflow**:
  - Never make external billable API calls using API keys in `.env` (such as `GEMINI_API_KEY`) without explicit confirmation from the user.
  - When asked to generate visual assets (building art, tiles, walls, furniture, landmarks):
    1. **Extract Prompts**: Inspect prompts or run dry-run without invoking providers:
       ```bash
       npm run building-art -- --dry-run
       ```
    2. **Generate with Free IDE Subagents**: Use the IDE's built-in `image-generator` subagent to generate the raw images, saving them into `assets/buildings/raw/<job-id>.png`.
    3. **Process Locally**: Run the post-processing pipeline locally with zero external API calls:
       ```bash
       npm run building-art -- --process-only
       ```
       This executes chroma-key extraction, isometric diamond transformation, WebP/PNG optimization, and updates `packages/client/public/art/manifest.json` completely locally.

## 2. Git Worktree & Pull Request Workflow

- **Never Work Directly on `main`**: All edits, typechecks, test runs, and commits must take place inside an isolated git worktree (e.g., `.claude/worktrees/<name>`). The main checkout on `main` must remain 100% clean (`git status --porcelain` empty) at all times.
- **Finish with a PR & Verify in GitHub CI**: Conclude every task by pushing the worktree branch to `origin`, creating or updating an open Pull Request, and checking GitHub Actions CI (`gh pr checks` / `gh run view --job <id> --log-failed`).

## 3. Architecture & Code Integrity

- Maintain documentation integrity and preserve existing docstrings/comments.
- **Targeted Local Checks First, Full `npm test` in GitHub CI**:
  - **Do NOT run unfiltered `npm test` locally by default**: Running all 270+ Vitest files locally saturates CPU/I/O, stalls for minutes, and causes false-negative worker timeouts (`5 s–60 s`) that mask real failures.
  - **Locally before pushing**: Run fast static checks (`npm run typecheck`, `npm run lint`, `node scripts/quality-guard.mjs`, and domain checks like `npm run surfaces`) plus **only targeted Vitest files** covering touched modules (`npx vitest run packages/.../test/<name>.test.ts`).
  - **In GitHub CI**: Prioritize GitHub Actions CI after pushing the worktree branch to execute the full `npm test` and coverage matrix on clean runners.
  - **Cancelled/Timed-Out Test Logs**: Never discard a killed or timed-out test run without inspecting its task log: prioritize fast (`< 4500 ms`) assertion failures immediately, and never dismiss `≥ 5000 ms` timeouts by duration alone — confirm via a targeted single-file rerun (`npx vitest run <file>`) or clean GitHub CI so real hangs/deadlocks are distinguished from parallel CPU starvation.
- Adhere to the Style Bible and building kit specifications (`docs/art-pipeline.md`, `docs/buildings-and-walls.md`).
- **Multi-Storey Terraces, Cliff Skirts & Cutaway Visibility**:
  - Open outdoor terraces (`storey.open === true`) use low `WALL_RISE` (`~20px`) stone parapets on exposed rims (`!hasUpperTile`) and downward vertical cliff skirts (`skirt`), never full-height `closedWalls` in `world-scene/below.ts`.
  - Standalone ground-floor buildings not overlapped by the player's current upper storey must remain closed (`v.outside`) when `mine > 0`, cutaway interiors (`v.inside`) only display when the player is on Floor 0 (`mine === 0`), and elevated southern/eastern cliff faces must leave at least a 2-tile ground buffer north/west of ground-floor buildings.
  - Keep above-ground wall and cliff textures (`frostpeak-eyrie-wall`, `frostpeak-whiteledge-house-wall`) distinct from subterranean cavern textures (`frostpeak-sunken-drafts-wall`).
- **Stairs & Vertical Traversal Standardization (`docs/buildings-and-walls.md`)**:
  - All stair assets adhere to standard $256 \times 256\text{px}$ frames, rigid 2:1 isometric diamond rims ($170\text{--}195\text{px}$ height) for descending wells, and minimum solid luminance $L \ge 110$ to prevent dark biome camouflage.
  - Multi-tier directional hierarchy: always support 4 cardinal headings (`north`, `south`, `east`, `west`) via `stairHeading()`.
  - In-game affordances: interactive hover cursor/tint, color-coded floating labels (Golden Amber for Up, Cool Cyan for Down), and high-contrast mini-map navigation badges.
