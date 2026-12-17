# XENOS Progress Log

## Current milestone: 0.3 — continuous Particle Life and bilingual research UI

### Goal
Replace the fixed-lattice cellular automaton with a true continuous-space particle model. Cells must move and cluster freely, interact through soft-body physics, differentiate into observable roles, and reproduce into free space. The interface must use one consistent language at a time (English or Russian).

### Constraints
- Target machine: MacBook Air M1, 8 GB RAM.
- Default continuous domain: 1040×700 world units; compact/standard/wide domains are selectable.
- Dependency-free JavaScript + typed arrays; keep the physics core independent from the DOM.
- No lattice-based cell coordinates. Spatial hashing is permitted only for broad-phase neighbour search.
- Deterministic PRNG/hash decisions and reproducible replay.

### Work completed
- Added `src/core/particle_world.js` and switched the browser runtime from `XenosWorld` (lattice) to `ParticleWorld` (continuous).
- Particle positions and velocities use floating-point typed arrays. A continuous toroidal domain wraps coordinates; no particle is snapped to a fixed cell or pixel grid.
- Added spatial-hash neighbour search with 10-unit buckets and radius filtering. The hash is only a lookup acceleration structure, never a simulation lattice.
- Added soft-body interactions: same-organism attraction toward a preferred separation, short-range repulsion, inter-organism separation, tissue bonds, active motility and resource-gradient response.
- Added four separated founder clusters. Oasis founders are seeded near independent Gaussian resource wells.
- Kept organism identity separate from genetic lineage. Daughter cells inherit both organism identity and regulatory expression; mutations may create new genetic lineages or rare daughter organisms.
- Added five inherited/regulatory cell roles with visible colour, radius and glyph differences: core, harvester, membrane, motor and reproductive. Their actual behaviour differs: resource uptake, cohesion, movement, and division/metabolic costs are role-dependent.
- Environmental fields are continuous functions: Bloom gradients, Oasis wells, Tidal bands, Relay interference-like waves and a directed Gaussian resource basin.
- Added energy-gated division into open continuous space and a per-cell division recovery interval. This prevents a single colony from exponentially filling the entire world.
- The particle inspector now selects a cell and highlights every particle in its organism; it reports organism role composition, energy, speed, resource, signal, ancestry, genetic lineage, inherited traits and per-cell role expression.
- Replaced the old grid-resolution control with continuous world extents. Canvas labels explicitly state that positions are continuous and there is no cell lattice.
- Rebuilt the interface with a persistent top-bar English/Russian selector. Static labels, dynamic state, inspector values, tooltips, version text and accessibility labels are localized. English is the default when no saved preference exists.
- Added particle replay recipe version 3 and deterministic state hashing for continuous positions, velocities, role expression and division cooldowns.
- Added `tests/particle_world.test.js` with checks for floating-point positions, separated founder clusters, soft-body repulsion, continuous resource gradients, differentiated cell roles, free-space division, deterministic replay, nearest-particle inspection and long-run bounded ecology.
- Preserved the v0.2 lattice core/tests in `src/core/world.js` for historical regression coverage. It is not imported by the browser application.

### Verification
- All **25 automated tests pass**: 16 historical regression tests plus 9 continuous-particle tests.
- `npm run check` and `git diff --check` pass after the final code edits.
- Chrome browser smoke test: no JavaScript page errors; particle canvas renders; founder selection opens the inspector and reveals the organism composition; all five role counters update; step, view and environment controls work.
- RU/EN browser test: language selector updates the page, tooltip, status, version and canvas accessibility label. The chosen language survives reload. No visible RU/EN mixture remains apart from proper names such as Bloom/Oasis/Tidal/Relay and XENOS.
- Mobile viewport test at 390 px: document scroll width equals viewport width; no horizontal overflow; inspector is hidden as intended.
- Replay UI test: exported a directed-mode v3 recipe and re-imported it. The final state hash verified successfully (`d60111f9` in that browser run).
- Matched 5,000-tick long-run experiments, seed 20261217:
  - Bloom: 593 live cells, 3 organisms, largest 337; role counts core 517 / harvester 36 / membrane 19 / motor 0 / reproductive 21; 568 births, 7 deaths; ~7.3 s.
  - Oasis: 637 live cells, 5 organisms, largest 398; role counts core 267 / harvester 52 / membrane 18 / motor 10 / reproductive 290; 605 births, 0 deaths; ~8.7 s.
  - Tidal: 145 live cells, 3 organisms, largest 97; role counts core 97 / harvester 41 / membrane 1 / motor 0 / reproductive 6; 304 births, 191 deaths; ~1.5 s.
  - Relay: 108 live cells, 2 organisms, largest 99; role counts core 77 / harvester 22 / membrane 0 / motor 9 / reproductive 0; 282 births, 206 deaths; ~1.7 s.
- The benchmark is intentionally reported by environment rather than presenting all worlds as equally stable: Tidal and Relay undergo larger die-off waves and have less cell-role diversity at this seed. Bloom and Oasis retain more persistent clusters.

### Known limitations
- The world is 2D and toroidal. It does not yet support 3D space or graph/continuous non-Euclidean topologies.
- Cell roles are regulatory phenotypes from a compact set of inherited biases and local conditions, not a full genome encoding arbitrary developmental programs.
- Cluster morphology is generated by soft-body particle forces and role composition. There is not yet a high-level organ/tissue developmental grammar, symbiosis or sexual reproduction.
- Tidal and Relay can experience strong population die-off at some seeds; further ecological tuning and multi-seed statistical experiments are needed.
- The particle replay format is version 3; old grid replay formats are not compatible.
- The previous lattice engine remains for historical tests only; the browser application no longer uses it.

### Next steps
1. Run multi-seed experiments across all environments and quantify morphology/role distributions rather than relying on one seed.
2. Add organism-level visual selection, lineage trees and role-composition comparisons across clusters.
3. Evolve more expressive cell-role/developmental programs and interactions between neighboring organisms.
