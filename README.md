# codemaths-leango — Modular Lean 4 & Mathlib Curriculum Graph

Human-readable, schema-validated, graph-structured curriculum repository for **LeanGo** (`codemaths.xyz/leango`), licensed under **GNU AGPL-3.0** ([`LICENSE`](./LICENSE)).

## How the Graph Works
A single root graph file — [`manifest.json`](./manifest.json) — declares:
- **`tracks`**: Distinct tracks (`programming-foundations`, `lean-foundations`, `mathlib-essentials`, and future tracks like Linear Algebra, Group Theory, Topology, Analytic Number Theory).
- **`graph.nodes`**: Every unit JSON file and its prerequisite edges (`requires: ["unit-4"]`), forming an acyclic DAG so learners can start with Programming Basics or Lean 4 Foundations right away and branch into Mathlib fields in parallel.
- **`tacticFiles`**: Modular syntax and tactic reference decks (`tactics/programming-basics.json`, `tactics/core-tactics.json`, `tactics/mathlib-tactics.json`).

Units can inline their lessons in `"lessons": [...]` **or** split large courses into per-lesson JSON files via `"lessonFiles": ["lessons/l1.json", ...]`.

## Content Studio App (`app/`)
This repository ships with a standalone browser editor in [`app/`](./app) built on **`OyrenLeanCodeEditor`** from `@oyren-ai/oyren-ui` with collapsible folders, Lean 4 & JSON Monaco syntax highlighting, live disk persistence (`Cmd/Ctrl+S`), and one-click DAG & schema validation (`Cmd/Ctrl+Enter`).

```bash
npm --prefix app install
npm run app
```

- Opens on `http://localhost:4173` in **Synced to disk** mode, editing `manifest.json`, `tracks/**`, `tactics/**`, and `schemas/**` directly in this repo.
- Set `OYREN_UI_DIR=/path/to/oyren-ui` to develop against a local build of `@oyren-ai/oyren-ui`.
- Build a static sandbox bundle with `npm run build:app`.

## Adding a New Field of Math
1. Create `tracks/<your-field>/unit-XX-<topic>.json` following `schemas/unit.schema.json` (using any of the 6 zero-typing exercise kinds: `assemble`, `tactic_step`, `order_lines`, `fill_sorry`, `predict_goal`, `match_pairs`).
2. Register the track (if new) and add a node to `graph.nodes` in `manifest.json` with its `requires` prerequisites.
3. Validate & compile `dist/content.bundle.json`:
   ```bash
   npm run build
   ```

## Syncing into LeanGo
From the `LeanGo` app repository:
```bash
npm run sync:content   # Compiles ../codemaths-leango into src/data/generated/content.bundle.json
```

The same build writes `dist/editor-exercises.json`. Sync that file into `codemaths-xyz-next/src/data/leango-editor-exercises.json` for the web editor. Each entry contains the starter and solution shown to learners.

CI checks starters, solutions, alternate answers, guidebooks and tactic references in Lean 4.24.0 with Mathlib v4.24.0. To repeat the check in a prepared Mathlib Lake workspace, run `lake env node /path/to/codemaths-leango/scripts/verify-lean.mjs`.

## License
Licensed under the **GNU Affero General Public License v3.0 (AGPL-3.0-only)**. See [`LICENSE`](./LICENSE) for full terms.
