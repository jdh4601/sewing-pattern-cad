# sewing-pattern-cad — agent rules

Web pattern CAD for Mac (Safari, Chrome). Read `PRD.md`, `PLAN.md` and your brief in `docs/agents/<role>.md` first; task numbers (01–21) and checkpoints (A–G) below refer to PLAN.md §8.

Stack: Vite + React 19 + TypeScript (strict) + Vitest + ESLint. SVG rendering. Everything runs in the browser; no remote server, no analytics (PRD R10). The only exception is the optional local bridge (`bridge/`, PRD §7.3 v0.3) that the user starts on their own Mac; it listens on 127.0.0.1 only and runs the Claude Code CLI.

## Team and file ownership

Several agents work in parallel, each in its own git worktree and branch. **Only edit files you own.** Merge conflicts come from shared files, so ownership is strict.

| Role | Branch | Owns |
|---|---|---|
| Integrator (Claude) | `main` | `src/model/`, `src/main.tsx`, configs, `package.json`, `AGENTS.md`, `PLAN.md`, `PRD.md` |
| Dev (Gemini 4 Neon) | `agent/dev` | `src/core/**` (pure TS, no React, no DOM), `src/ai/**` (bridge client) and `bridge/**` (local Node bridge, no npm dependencies) incl. colocated tests |
| UI (Gemini 4 Neon) | `agent/ui` | `src/App.tsx`, `src/components/**`, `src/ui/**` (React, state, hooks, styles) incl. colocated tests |
| QA (Gemini 4 Neon) | `agent/qa` | `tests/**`, `fixtures/**`, `docs/checks/**` |

- Need a change in a file you do not own (types in `src/model/document.ts`, a new dependency, a core function signature)? Append a request to `docs/contract-requests/<your-role>.md` in your branch, explain why, and continue with a local workaround. The integrator decides and merges.
- `src/core/*.ts` stubs throw `NotImplementedError`. Their exported signatures are the contract: Dev implements them; UI and QA code against them. Dev may add new exports; changing an existing signature needs a contract request.
- Task 23 only: Dev may set `DOCUMENT_VERSION = 2` and make `annotations` required in `src/model/document.ts`, together with the v1 → v2 migration.
- `reference/` is not in git. The original C++ sources are in the main checkout under `reference/FT&CP1_PatternCAD/` (from an agent worktree: `../../pattern-cad/reference/FT&CP1_PatternCAD/`, read-only).

## Workflow

1. TDD: write a failing test, implement the minimum, refactor. QA writes independent acceptance tests; Dev and UI still write their own unit tests.
2. Small conventional commits on your branch: `feat(core): ...`, `feat(ui): ...`, `test(qa): ...`. One logical change per commit. End each commit message with a `Co-Authored-By:` line naming your model.
3. Before each commit run `npm run check` (typecheck, lint, tests, build). On `agent/qa` only, tests may fail **only** with `NotImplementedError` from unimplemented core stubs; everything else must pass.
4. Never push, never rebase `main`, never force anything. The integrator merges your branch into `main`. When told "sync", run `git merge main` and resolve conflicts only in files you own.
5. Do not install dependencies (the sandbox has no network). Ask through a contract request.
6. When a task is done, reply with one status block:
   `STATUS <role> task <nn>: done|blocked — <one line> — commits: <short hashes>`

## Code rules

- TypeScript strict; never `any` (use `unknown` + narrowing); prefer `as const` objects over `enum`; immutable updates.
- Files 200–400 lines (hard limit 800); functions under 50 lines; max 3 nesting levels; guard clauses.
- Internal unit is mm. X grows right, Y grows down (screen); exporters convert.
- Pure calculation lives in `src/core`; React components never compute geometry themselves.
- Never swallow errors; return `Result` values for user-input errors (see `src/model/document.ts`).
- UI copy is Korean. Shapes plus text, not colour alone, show point state (free = circle, formula = diamond, corrected = extra mark).

## Commands

```
npm run dev        # local dev server
npm run check      # typecheck + lint + test + build (must pass before commit)
npx vitest run <path>
```
