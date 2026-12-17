# XENOS Progress Log

## Current milestone: 0.2 — connected multicellular organisms and research UI

### Goal
Replace the original anonymous pixel-colony model with visible circular cells that form identifiable, connected organisms; make organism emergence, heritable morphology, budding and fission explicit while preserving deterministic replay and low-memory operation.

### Constraints
- Target machine: MacBook Air M1, 8 GB RAM.
- Default grid: 112×80; first UI supports 80×56, 112×80 and 128×96.
- Dependency-free JavaScript + typed arrays; keep the simulation core independent from the DOM.
- Synchronous updates, deterministic PRNG/hash decisions, and replayable experiments.

### Work completed
- Replaced four clumped starting colonies with four isolated founder protocells. Founders choose resource-rich positions using seeded tie-breaking.
- Added a separate organism-ID grid. Ordinary daughter cells inherit their parent's organism ID even when mutation creates a new genetic lineage.
- Expanded inherited genomes with adhesion and dispersal traits. Adhesion biases local daughter placement toward same-organism neighbors; dispersal controls whether a mature surface cell can release a propagule.
- Added position-dependent surface/core physiology. Exposed cells have higher nutrient access and higher maintenance; interior cells have lower nutrient access and lower maintenance. Surface cells with sufficient energy are marked as potential buds in the visualization/inspector.
- Added detached spores: a mature organism can place a daughter at a vacant resource-rich site two grid cells away. The spore receives a new organism ID and explicit parent organism ID while inheriting the cell genome.
- Added deterministic connected-component reconciliation after each tick. The largest connected component retains the existing ID; detached fragments receive new child organism IDs. Thus every live organism ID corresponds to exactly one connected body under that world's neighborhood topology.
- Added organism statistics: number alive, multicellular bodies, largest body, spore births, physical fissions and active genetic lineages.
- Changed the main renderer from a raw bitmap to individual circular cells. Same-organism cells share a hue, adjacent cells receive subtle tissue links, and surface/core/budding roles receive different shading.
- Replaced the previous card-heavy dashboard with a quieter research-lab layout: compact world controls, one large living field, restrained ecology/population panels, and a cell/organism inspector.
- Kept the nutrient, signal, chemistry and energy field views; replay recipes are now format version 2 / simulation version 0.2.0 and include organism identity in their state hash.
- Added tests for single-cell founder growth, detached spores, parent identity, deterministic organism hashing, and the invariant that every living organism ID maps to one connected component.
- Browser smoke test passed using the installed Chrome executable: circular-cell canvas rendered; selecting a founder opened its organism/cell/genome inspector; step controls advanced the world; organism and spore metrics updated; nutrient-view toggle and directed-mode toggle worked; no browser JS errors remained.
- After 100 single steps in the browser smoke test, the default world showed 242 living cells, 10 organisms, 9 multicellular bodies, largest body 67 cells and 6 new spores (the page had also advanced before pausing).
- All 16 automated tests pass; `npm run check` and `git diff --check` pass.
- Long-run matched experiments at seed 20261217 / 80×56 / 5,000 ticks after connectivity reconciliation:
  - Bloom: 3,727 cells; 747 organisms; 569 multicellular; largest 275; 663 spores; 395 fissions.
  - Oasis: 1,964 cells; 599 organisms; 349 multicellular; largest 390; 100 spores; 572 fissions.
  - Tidal: 3,315 cells; 773 organisms; 728 multicellular; largest 168; 353 spores; 1,233 fissions.
  - Relay: 2,542 cells; 665 organisms; 573 multicellular; largest 115; 328 spores; 486 fissions.
- Default-grid benchmark at seed 424242 / Bloom / 112×80 / 10,000 ticks: 7,664 cells, 1,399 connected organisms, 1,044 multicellular bodies, largest body 293 cells, 1,726 spores and 1,458 fissions. Node run: 32.7 s, about 47 MB RSS and 7 MB JS heap. This is a local core benchmark, not a browser frame-rate guarantee.

### Known limitations
- Differentiation is currently positional and physiological (surface vs core), not a persistent genetic cell-type program.
- Organisms are clonal bodies; symbiosis, sexual reproduction and multicellular developmental patterning are not implemented.
- The neural network is inherited and mutated, not trained by backpropagation or online gradient descent.
- World families still share a regular 2D grid; graph-based and continuous-field substrates are future work.
- The replay recipe is a deterministic rerun recipe, not a byte-for-byte memory snapshot.
- This is an experimental substrate, not a claim of open-ended evolution or general intelligence.

### Next steps
1. Review the final diff and run the complete verification suite once more.
2. Commit milestone 0.2 with a clean working tree.
3. Future work: persistent cell differentiation programs, colony/organism-level selection and novelty search, lineage trees, and additional world topologies.
