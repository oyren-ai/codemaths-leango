# codemaths-leango — Modular Lean 4 & Mathlib Curriculum Graph

Human-readable, schema-validated, graph-structured curriculum repository for **LeanGo** (`codemaths.xyz/leango`).

## How the Graph Works
A single root graph file — [`manifest.json`](./manifest.json) — declares:
- **`tracks`**: Distinct fields of mathematics (e.g. `lean-foundations`, `mathlib-essentials`, and future tracks like Linear Algebra, Group Theory, Topology, Analytic Number Theory).
- **`graph.nodes`**: Every unit JSON file and its prerequisite edges (`requires: ["unit-4"]`), forming an acyclic DAG so learners can branch into different Mathlib fields in parallel.
- **`tacticFiles`**: Modular tactic reference decks (`core-tactics.json`, `mathlib-tactics.json`).

Units can inline their lessons in `"lessons": [...]` **or** split large courses into per-lesson JSON files via `"lessonFiles": ["lessons/l1.json", ...]`.

## Adding a New Field of Math (2 Steps)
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
