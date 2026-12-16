# XENOS Progress Log

## Current milestone: 0.1 — deterministic cellular substrate (implemented prototype)

### Goal
Create a small, dependency-free 2D prototype with deterministic seeds, distinct world physics profiles, cell-local state, inherited mutable neural transition rules, natural/directed experiment modes, and an inspectable canvas UI.

### Constraints
- Target: MacBook Air M1, 8 GB RAM.
- Default grid: 112x80; hard maximum for the first UI: 128x96.
- Vanilla JavaScript + typed arrays for the prototype; simulation core remains isolated for later C++/WASM migration if profiling justifies it.
- Preserve synchronous tick semantics and deterministic replay.

### Work completed
- Created a dependency-free browser app and local static server on port 4178.
- Added seeded PRNG and stable hash utilities. Simulation code does not call `Math.random()`.
- Added four world profiles with distinct combinations of neighborhood, topology, nutrient distribution, diffusion, decay, regeneration, signal coupling, and crowding cost: Bloom, Oasis, Tidal, Relay.
- Added synchronous 2D cellular updates with typed-array state, intracellular chemical channels, nutrient/signal fields, energy costs, density pressure, deterministic division conflict resolution, mutation, and inheritance.
- Added a per-genome 6→4→3 neural transition program. It changes intracellular chemistry and emitted signals instead of selecting predefined agent actions. Signal sensitivity, emission scale, and emission energy cost are part of the seeded world genome.
- Added inheritance and mutation of neural weights and cell traits; expanded the genome bank to 256 slots and preserve parent lineage UIDs when dead genome slots are reused.
- Added natural and directed experiment modes. Directed mode changes the resource field as an environmental selection pressure rather than scripting agent decisions.
- Added Canvas views for lineage identity, nutrients, signals, chemistry, and energy; cell/genome inspector; population chart; grid-size selector; speed/pause/single-step controls.
- Added replay recipe export/import with seed/config, mode-change history, tick count, and expected state hash. Import re-runs the experiment in yielding batches and verifies the final hash.
- Added 12 automated tests covering deterministic replay, seed variance, distinct substrates, reproduction/mutation, directed selection pressure, neighborhood geometry, replay recipes (including Oasis random resource islands), world-parameter hashes, crowding/carrying capacity, and non-decorative signal input.
- Browser smoke test previously confirmed the 2D Canvas, world profile selection, directed mode, and cell inspector rendered correctly. The visual test environment throttled requestAnimationFrame while the tab was backgrounded; single-step action worked. The latest static app assets all respond HTTP 200 on the local server.
- Density tuning fixed the previous full-grid Bloom carpet: with the default Bloom world at seed 424242 / 112x80 / 10,000 ticks (before latest signal-scale calibration), the population stabilized around 6,880 cells (76.8% coverage) with births and deaths both active. The subsequent signal-scale calibration retained this equilibrium at 10,000 ticks: 6,981 cells (77.9% coverage), 206 active lineages, 99,004 births and 92,107 deaths.
- At seed 20261216 / 80x56 / 5,000 ticks after crowding and signal tuning:
  - Bloom: 3,207 cells (71.6%), 116 active lineages, max generation 3.
  - Oasis: 1,990 cells (44.4%), 88 active lineages, max generation 7.
  - Tidal: 2,799 cells (62.5%), 107 active lineages, max generation 5.
  - Relay: 2,438 cells (54.4%), 95 active lineages, max generation 4.
- Signal sensor check at the same seed/profile run showed local signal above 0.02 around 689 Bloom cells, 201 Oasis cells, 406 Tidal cells, and 1,255 Relay cells. Relay showed the strongest collective signal field as expected from its slower signal decay and feedback law.
- Default-grid benchmark after the final signal calibration: seed 424242 / Bloom / 112x80 / 10,000 ticks in 21.27 s, 6,981 live cells (77.9%), 206 active lineages, about 52 MB process RSS and 6 MB JS heap in Node. This is one local benchmark, not a universal browser frame-rate guarantee.

### Next steps
1. Do one final source review, verify the live app endpoint, and commit milestone 0.1.
2. Future milestone: explicit multicellular organism segmentation and reproduction, speciation/novelty search, more evolvable rule structures, and structurally generated world families beyond the four current 2D grid profiles.

### Known limitations
- Organisms are currently represented as cells sharing inherited genome lineages; explicit multicellular organism segmentation, symbiosis, and organism-level reproduction are not implemented yet.
- Neural weights are inherited and mutated; gradient-based learning and online adaptation are not present in v0.1.
- The four initial world profiles differ in substrate laws but still share a 2D regular grid. Graph/continuous substrates and structurally evolved physics are future milestones.
- The replay recipe is a deterministic rerun recipe, not a byte-for-byte memory dump.
- The prototype does not claim open-ended evolution or general intelligence; it is a reproducible experimental substrate.
