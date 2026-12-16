# XENOS — Agent Instructions

## Project intent
Build a deterministic, resource-conscious 2D artificial-life laboratory. The world is a cellular substrate; organisms are spatially connected populations of cells with inherited, evolvable local transition programs. Avoid introducing hand-authored agent action trees.

## Engineering constraints
- Target the user's MacBook Air M1 with 8 GB RAM. Keep the default world at or below 128x96 cells, avoid large dependencies, and prefer typed arrays and preallocated buffers in simulation hot paths.
- Determinism is a core feature: same version + seed + world genome + mode + step count must reproduce the same state hash. Do not use `Math.random()` inside simulation code.
- Simulation updates are synchronous: read from the current buffers and write to next buffers. Resolve competing division proposals deterministically.
- Keep simulation core independent from the DOM. UI rendering must not influence simulation state.
- No runtime dependencies unless there is a measured need. Node built-ins are sufficient for tests and the local static server.
- Never silently change saved-world semantics; version the world genome when it changes.

## Verification
- Run `npm test` and `npm run check` after core changes.
- For simulation behavior changes, run a seeded long-run experiment and record population, lineage count, and hash in `AGENT_PROGRESS.md`.
- Run `git diff --check` before considering a batch complete.
- Keep `AGENT_PROGRESS.md` updated after every major step and before ending a work session.
