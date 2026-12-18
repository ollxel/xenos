# XENOS Progress Log

## Current milestone: 0.13 — signals, attack-state clarity and display controls

### v0.13 implementation
- Added a dedicated regulatory output for extracellular signal secretion and an inherited signed receptor-preference trait. Positive values chemotax toward the signal gradient; negative values move away; zero is neutral. Signal has basal secretion, regulatory modulation, decay, neighbour sensing, a movement response and measurable average/maximum statistics.
- Predation now distinguishes current targets from accumulated wounds. Hunter count uses the same threshold as the view; wounds are counted at 0.05 damage. The predator layer uses four colours: other cells, hunters, targeted, wounded.
- Adjusted the contact damage model so membrane defence moderates attack but does not make ordinary cells immune. Added a regression ensuring a low-predation prey cell can be targeted and damaged, and digested biomass enters the predator at lysis.
- A–E labels now describe the palette (Amber, Mint, Cyan, Magenta, Periwinkle) and explain these are dominant expression channels, not species/jobs. Chemistry, epigenetic difference, signal, energy, nutrients and temperature have separately titled scales. Epigenetic marks view is visible and labelled again.
- Added persisted 85–150% typography scale and a persisted repeated-world display toggle. The default renderer shows one fundamental tile; optional copies are presentation only. Physical positions, pair interactions and toroidal wrap semantics are unchanged.
- Photopigment's function was clarified: it converts local light into additional energy, while carrying an equipment maintenance cost. It is useful in lit niches, not a universal advantage.
- Simulation/package version 0.13.0 and deterministic replay schema v13.

### v0.13 verification
- `npm run check`: passes.
- `npm test`: 28/28 pass. New tests cover positive/negative/neutral signal response, signal output-dependent secretion, non-predator injury, biomass transfer on lysis, and v13 replay. Multi-seed ecology checks require viable bounded population, many small near-contact components, non-predator wounds, distinct lineages and expression diversity.
- Chromium/Google Chrome headless browser check at 1440×1000: worker began at tick 0 and advanced to tick 33 with 1,400 cells, no page errors. Tested all nine visual layers; correct exclusive legend visibility verified for cells, soil, temperature, predation, signals, chemistry, epigenetic marks, energy and organelles. Repeated-world switch changed the world hint; single-world switch restored it. Typography scale 130% applied to CSS and persisted to localStorage. Follow-up interaction run reached tick 158 / population 1,437 with no page errors and no failed network requests.
- `git diff --check`: passes. Commit was still pending at the start of the 0.14 work session.

### v0.13 limitations retained
- The signal is one scalar diffusible field with receptor preference, not a family of ligands/receptors or a true reaction-diffusion PDE.
- The current `adhesionState` is a cell-level regulatory variable multiplied into near-field force; there is not yet a durable gap-junction/tissue network, intercellular energy conservation or homeostatic tissue quiescence. These are the next planned biological mechanics.
- The previous `different seeds` test used `clusters > 1000`, a logically impossible predicate when population was below 1,000. It now checks component count as a large fraction of extant population, alongside largest-component bounds.

### Next work: 0.14 — tissue physiology and suppression of the vortex attractor
- Diagnose the persistent high-density swirl and why locomotion barely affects energy budgets. Measure speed and movement expenditure over multiple seeds.
- Make internal mechanical pair forces momentum-conserving. Current genome-specific forces act differently on the two recipients and can inject net momentum into aggregates; preserve selective adhesion but make mechanical reactions equal and opposite.
- Introduce inherited junction/gap-coupling capacity, mechanosensitive regulation, contact-dependent damped springs and shear damping; no fixed roles or hand-placed cell slots.
- Make flagellar propulsion and sustained movement consume meaningful energy. Use contact inhibition of motility and reduce the homeostatic drive in well-connected tissue, while allowing escape/hunting to temporarily override quiescence.
- Add conservative energy transfer between directly connected cells, with donor floors and recipient caps, to allow phototrophic/resource-rich cells to support neighbours. Make junctions costly so sharing and mechanical stability must pay for themselves ecologically.
- Measure tissue persistence, contact lifetime, connected-component distribution, velocity shear, mean speed, energy-transfer balance, population and lineages over several seeds and multi-thousand-tick runs. Reject any implementation that merely pins cells or creates another global attractor.

---

## Current milestone: 0.12 — soil ecology, bacterial apparatus, temperature adaptation, predation and selection

### User direction
- Prioritize real performance and usability fixes; the older interface felt slow, cluttered and difficult to navigate.
- Keep the entire particle field full-screen, with movable/zoomable camera and individually closable side panels.
- No React. Use vanilla JavaScript, CSS and Canvas 2D; a deliberately old-school lab-console UI is acceptable.
- Build toward inherited quantitative organelle traits and natural differentiation, not fixed cell roles.
- Target hardware remains a MacBook Air M1 with 8 GB RAM.

### 2026-12-17 launch regression fix
- User reported the simulation would not start / play appeared unresponsive.
- Reproduced in Chromium at `http://127.0.0.1:4178/`: UI and worker loaded, but the worker's first `ParticleWorld.step()` threw `Cannot read properties of undefined (reading '0')`. This stopped the worker and set the UI to `REPLAY ERROR`, so clicking Play could not make progress.
- Root cause: an unfinished per-hunter best-target resolver referenced `this.bestHuntTarget` and `this.bestHuntScore`, but those typed arrays were never added to the world constructor. The stable preceding attack-pressure path already existed and was covered by predator tests.
- Removed only the incomplete resolver; preserved the working predation implementation. No UI or worker scheduler rewrite was needed.
- Verification after fix: `npm test` 27/27; `npm run check` passes; `git diff --check` passes. Chromium smoke test: initial world advanced from tick 0 to tick 50, Play toggled to PAUSED, toggled back to RUNNING and ticks advanced, Step once paused correctly, Generate created a new 1,400-cell world and resumed it; no page/console errors or failed requests.
- Working tree remains uncommitted; no commit created.

### v0.11 follow-up implementation
- Replaced yaw/pitch Euler rotation in the 3D torus inspector with a virtual-trackball quaternion. Pointer movement rotates freely around all three axes and there is no pitch clamp; users can flip the torus and inspect the underside. Mouse wheel zoom and live worker simulation remain unchanged.
- Restored phenotype colours A–E to the original five-colour palette (`#e6ad62`, `#78c69a`, `#60c6c2`, `#d78bd0`, `#8998c8`) and restored the matching legend. Organelle colours are distinct again.
- Fixed organism selection at cached raster zoom: the whole selected contact component is outlined in a separate batched Path2D overlay after the raster tile pass. The selected component root is refreshed on each worker snapshot as cells merge/split. Browser check selected an 83-cell component at 62% zoom and found the halo after both 62% and 100% views.
- Worker speed changes now cancel the previous timeout/MessageChannel wake-up and schedule immediately using the new target. Generation tokens make stale callbacks no-ops. The bottom readout shows actual/target t/s. Browser: 1× measured 30.7 t/s; 10× measured ~268.9 t/s on the default 1,200-cell world, without JS errors. CPU-heavy worlds may not hit the 300 t/s target.
- Corrected the founder affinity initialization. The old five founder matrices were cyclic row rotations of one pattern with an overall +0.18 mean, biasing initially-uniform cells toward universal attraction. Each founder now gets independently shuffled row/column permutations, per-entry seeded variation, and zero-mean recentering; each matrix still contains both positive and negative entries and is asymmetric. No fixed jobs or hard-coded cell roles were introduced.
- Strengthened local nutrient competition from `1 + neighbourCount×0.026` to `1 + neighbourCount×0.25`, slowing energy intake in crowded areas. Organism graph distance is now 10.2 units (cell diameter 9) instead of 14, so components require near-contact rather than a five-unit gap. This changes observational grouping and reduces spurious crowd percolation; it does not add permanent organism IDs.
- Controlled experiment, eight seeds, Bloom, 1,000×1,000, 1,000 ticks, initial 1,000 each: mean final population 1,584; mean largest component 25.6 cells, median 8.5; mean component count 1,365; mean energy 10.70. Dominant expressed state varied among A, B and E. Same old setup's largest-component mean was ~134.5 under the old universal-attraction matrix/14-unit graph. Four representative seeds are now an automated regression test.
- High-density checks: 4,000 initial cells, Wide 1320×900, tick 600 gave largest components 191 (seed1) and 15 (seed42). 8,000 initial cells, Wide, seed17 at tick300 gave largest near-contact component 145. Dense worlds can still form larger aggregates; these measurements are not a claim of fully open-ended multicellular morphogenesis.
- Replaced rounded/glossy control styling with a flat square-edged graphite console and a more restrained type hierarchy. Added local Scatterplot Light/Regular CSS font hooks plus a font setup note. No font files were bundled: Scatterplot is commercial and not installed on the development machine (`fc-match` falls back to Verdana); actual display requires a valid local install or licensed webfont. Cyrillic falls back because the published language support does not list Cyrillic.
- Bumped package/UI to 0.11.0 and deterministic simulation/replay to 0.10.0 / format v10 because founder-genome initialization, energy competition and component semantics changed.

### v0.10 follow-up implementation
- Added explicit map-like repeat boundaries in both axes. Each world copy receives a `REPEAT x, y` label; solid seam lines mark where a displayed copy ends and the next begins. They are visual cuts only: forces and cells still pass through the toroidal boundary continuously.
- Camera coordinates are now unbounded in repeat space. Wrapped deltas use modulo for arbitrarily distant copies, while world-space selection wraps back to the canonical physical tile. Repeat labels correctly advance when panning beyond one full world width/height.
- Added independent numeric width (520–10,000) and height (360–10,000) inputs and a numeric starting-population field (120–12,000 exact cells). Invalid values show a validation error rather than silently reverting to a preset. Engine dimension clamps were expanded to 10,000×10,000.
- The 2D zoomed-out raster cache is capped at two million pixels and scaled to preserve aspect ratio, so a custom 10,000×10,000 world does not allocate a 100Mpx source canvas.
- Added an 18×18 `3D` button in the persistent top bar. It opens a full-screen interactive torus projection: live cell `(x,y)` coordinates are mapped to torus parameters `u=2πx/W`, `v=2πy/H`; the torus wireframe is projected with perspective, far-side cells are translucent and front-side cells are depth-sorted and opaque. Drag rotates and wheel zooms. The same simulation worker continues ticking; the viewer sends no pause command. This is a geometric view of the existing 2D torus, not a change to 3D physical forces.
- Moved the topology toggle to the persistent top bar after mobile testing found the inspector panel could cover a bottom-positioned button.
- Replaced the green/amber retro palette with a neutral graphite and blue-grey interface. The v0.11 refresh further flattened panel edges and restored distinct biological phenotype colours.
- Bumped package/UI version to 0.10.0. At this stage simulation/replay version was still 0.9.0 / format v9; v0.11 later changes genome initialization and replay semantics.

### v0.9 implementation
- Kept the simulation in a dedicated module Worker. Main thread only owns presentation state and draws transferable snapshots.
- Reworked worker scheduling to a target clock: 1× requests 30 ticks/s; 10× requests up to 300. A cooperative ~8 ms work slice yields between messages. Immediate/due batches use MessageChannel task handoff rather than zero-delay timers, which were throttling high-speed work in browser tests. Speed changes discard stale accumulated backlog.
- Added live diagnostics in the tick-rate tooltip: selected target ticks/s, mean physics-step time, snapshot serialization/stat time, cluster rebuild time and pending tick backlog.
- The previous updateWorldHeader() rewrote profile, world-size and initial-population selects on every snapshot. Removed that behavior; selectors now retain the next experiment's chosen settings until Generate. Recipe import sets them explicitly.
- Renderer now builds phenotype and glow paths in one pass over cells, removes repeated halo/outline/direction passes, uses crisp pixel cells at normal zoom and circles for close inspection, culls off-screen particles, wraps view coordinates across torus seams, and only paints sampled bonds when zoomed in with a small population. Camera gestures coalesce through requestAnimationFrame.
- Fixed the zoom-out floating-rectangle artifact properly: the renderer had only shown one nearest periodic image of the torus, so the complete particle population shrank into a rectangle with empty space around it. The world is now tiled seamlessly across the whole viewport; zooming out reveals more periodic copies, and zooming/panning moves the entire tiled field. Base scale uses cover to avoid letterbox bands. Oasis resource glows and directed targets are repeated at matching torus positions.
- Added a cached raster render tile below 1.7× zoom. It is rebuilt once per worker snapshot and repeated with drawImage; it preserves wrapped cell-edge continuity and prevents the N×visible-tile vector path rebuild from dragging frame rate down. Close-up views remain vector rendered for detail.
- Camera centre is normalized back into torus coordinates after wheel zoom, drag pan and keyboard pan, so repeated multi-world movement cannot accumulate huge camera coordinates.
- Canvas fills the exact viewport. WORLD, CELL and VIEW overlays each have close and reopen controls. Left drag pans; wheel zooms around the pointer; reset/+/- remain. Full-screen and mobile dimensions were browser-checked.
- Default UI is vanilla JavaScript/CSS/Canvas 2D; no React or UI framework dependency.
- Added a dedicated organelle-abundance visualization and legend. Worker snapshots carry inherited mitochondria/vacuole/chromoplast counts. The inspector already exposes exact counts and luminescence; these values come from the inherited genome's quantitative blueprint traits, not fixed roles.
- Organelles remain genome-level traits rather than individually simulated organelle particles. Current effects: mitochondrial abundance modifies energy yield; vacuoles buffer low-resource stress with a trade-off; chromoplast abundance modifies resource harvesting; luminescence produces visible glow at an energy cost.
- Physical contact now suspends all genome-coded attraction when cell centres are closer than the nominal 9-unit diameter and applies hard repulsion. The PBD solver uses all force-neighbour pairs, twelve equal-mass projection passes, toroidal correction and one spatial-index rebuild. This replaced an earlier narrower candidate list that missed chain-induced overlaps.
- getStats() now derives energy/resource/speed/phenotype metrics in one scan and no longer redundantly rebuilds the genome live-count table already maintained at each tick.
- Canonical state hashing rebuilds derived cluster data before hashing. This fixed a real v9 browser export/import mismatch when the worker had deferred cluster analysis between snapshots.
- Bumped app/package version to 0.9.0 and deterministic experiment recipe format to v9.

### Performance measurements
Direct Node engine benchmark, Bloom seed 12345, Wide 1320×900, eight warm-up plus forty measured ticks:
- 600: 2.75 ms/tick; 372 force/contact pairs.
- 1,200: 2.96 ms/tick; 1,755 pairs.
- 1,400: 3.10 ms/tick; 2,324 pairs.
- 2,400: 6.20 ms/tick; 6,953 pairs.
- 4,000: 12.15 ms/tick; 19,009 pairs.
- 6,000: 21.72 ms/tick; 42,008 pairs.
- 8,000: 33.68 ms/tick; 74,495 pairs.

Headless Chrome browser measurements after generating the selected population in Bloom/Wide:
- 1,400 cells: ~259 ticks/s at 10× vs ~29.5 at 1×; worker step ~4.51 ms.
- 4,000 cells: ~77.5 ticks/s at 10× vs ~29 at 1×; worker step ~12.83 ms.
- Target at 10× is 300 ticks/s; actual throughput is capped by the measured cost of one physics step. This is not a guaranteed 10× wall-clock multiplier at high density.
- Snapshot overhead ~0.2–0.3 ms and cluster rebuild ~0.4 ms (1.4k) / ~1.1 ms (4k) in the sampled runs.

### Developmental/contact experiment
Seed 20261217, Bloom, Wide 1320×900, 1,200 initial cells, 1,000 ticks:
- Population 1,999; births 799; deaths 0.
- 716 proximity components; largest component 194.
- 17 live genomes/lineages; maximum generation 1.
- Live-genome organelle-trait ranges: mitochondria 0.368–0.923 (5 distinct founder values); vacuoles 0.055–0.802 (5); chromoplasts 0.186–0.512 (5); luminescence 0.086–0.652 (5).
- Maximum measured penetration 0.101 world units at a nominal 9-unit diameter; 186 pairs had a residual sub-0.101 contact overlap. Pair-list overflow false.
- State hash: 0f4dabca.

### Verification
- npm test: 21/21 active tests pass, including hard-contact repulsion overriding an artificially attractive genome, full force-neighbour collision coverage, <0.2-unit maximum penetration in the bounded long-run regression, organelle inheritance, deferred-cluster deterministic hashing and v9 replay.
- npm run check: passes all syntax checks.
- git diff --check: passes.
- Browser: desktop canvas is exactly 1440×1000; mobile canvas exactly 390×844 with no horizontal/vertical overflow.
- All WORLD/CELL/VIEW panels close and reopen. Wheel zoom changed readout from 100% to 162%; drag pan, organelle view/legend and retained configuration selectors tested.
- Browser export/import: formatVersion 9, simulationVersion 0.9.0, replay verified at tick 88 with matching state hash; no JS errors.
- Performance tests reported no page errors; 1.4k and 4k speed settings produced the measured throughput above.
- Follow-up camera browser test at 1528×1148: 100%, 58% and 30% zoom filled all sixteen sampled viewport quadrants; after multi-world panning the screen remained filled. All seven views (cells, nutrients, signals, morphogens, memory, energy, organelles) showed content across the viewport; no JS errors.
- At 30% zoom with raster tile cache, headless Chrome measured ~25.5 FPS at 1,400 cells and ~23 FPS at 4,000 cells while simulation continued; no long-task events. Pixel sampling showed the full viewport was occupied by repeated world content.
- New browser check: 2,200×1,400 with exactly 900 initial cells created successfully; after dragging across one tile the repeat index changed from TILE 0,0 to TILE 1,0.
- Live 3D viewer: at 4,000 starting cells, population grew to ~4,200; canvas refreshed at ~31.5 FPS at 1440×900, topology tick counter advanced 46→165 over 2 seconds, 0 long-task events, and no JS/console errors.
- Maximum 10,000×10,000 dimensions created successfully at 120 starting cells; zoomed-out raster source remains capped at 2M pixels.
- Mobile 390×844: 3D button remains accessible in topbar at (318,11), viewer opens at 390×748, no horizontal/vertical overflow and no JS errors.
- Custom-world replay round-trip: exported a v9 recipe for 2200×1400 / 900 cells, changed UI fields, imported it, and verified the recipe restored [2200, 1400, 900] with `REPLAY VERIFIED` and no browser errors.
- `npm test`: 24/24; `npm run check` and `git diff --check` pass.
- v0.11 worker browser checks: actual 30.7 t/s at 1× and 268.9 t/s at 10×, with target readout 30/30 and ~259/300 on a subsequent sample (backlog and display averaging account for the difference); no JS errors.
- 3D trackball test: four drags across different quadrants changed the rendered image hash on every drag, including drags through the lower half; simulation tick counter was live and no JS errors occurred.
- Colour/selection test at tick 1,142: A–E legend returned five distinct RGB colours; a selected component of 83 cells retained its highlight at both 62% and 100% zoom; >2,200 bright halo pixels were sampled at each scale. No browser errors.
- Custom-world v10 replay round-trip: exported 2200×1400 / 500-cell configuration; imported after changing the fields and verified formatVersion 10, simulationVersion 0.10.0, restored inputs [2200, 1400, 500] and `REPLAY VERIFIED` with no browser errors.
- Responsive viewport check at 390×844, 820×900 and 1440×900: no horizontal/vertical overflow; 3D button accessible and viewer canvas sized to the viewport in each case.
- v0.11 `npm test`: 24/24, `npm run check` and `git diff --check` pass.
- Working tree contains changes; no commit was created.

### Honest limitations / next steps
1. The 10× setting requests 300 ticks/s, but actual throughput is bounded by the cost of each tick. The default 1,200-cell browser check measured ~269 t/s; larger populations can be materially slower.
2. The 3D topology viewer is a perspective embedding for inspection only. The physical solver remains 2D and toroidal; it is not a 3D particle engine.
3. Nutrient competition is a local density divisor, not a true shared depleted nutrient field or reaction-diffusion PDE. Crowding can still create dense aggregates in high-population worlds.
4. Near-contact components are a more useful organism proxy than the old loose proximity graph, but they are still connected components, not persistent biological individuals with a complete life cycle.
5. Scatterplot commercial font files are not bundled. The app uses locally installed Scatterplot Light/Regular when present; otherwise it falls back to Avenir/Helvetica. User-provided licensed WOFF2 can be added later. Scatterplot's published character support does not list Cyrillic.
6. Hard-disc contact remains a position-projection approximation, not deformable membranes, volume pressure or cytoskeletal mechanics. Slight residual penetrations (~0.1 of 9-unit diameter) may remain in dense contact chains.
7. Organelle counts remain inherited genome blueprints plus metabolic modifiers; individual organelle objects and turnover are not simulated yet. There is still no full reaction-diffusion PDE, positional morphogen cascade or body-plan grammar.

## Prior milestone: 0.7 — worker-isolated particle ecology and developmental memory

### User direction
- Fix persistent lag and make the speed control actually change simulation throughput.
- The particle field itself must fill the viewport, with controls as overlays rather than a dashboard that shrinks the simulation.
- Continue toward emergent organisms and differentiated tissues. Do not assign fixed cell jobs.
- Target hardware remains a MacBook Air M1 with 8 GB RAM.

### v0.7 changes
- Moved ParticleWorld into src/sim.worker.js. The main thread no longer calls step() or runs physics; it receives transferable typed-array snapshots and renders the newest state.
- Worker commands cover world creation, run/pause, speed, single-step, mode changes, cell inspection, export and deterministic replay.
- The speed control requests 1–10 simulation steps per worker batch. A ~36 ms batch deadline gives the worker opportunities to publish frames and process pause/inspection commands. The UI now shows measured ticks/s.
- Removed the old main-thread animation loop's 9 ms cutoff, which had cancelled extra requested steps after a single expensive tick.
- Defers union-find cluster analysis during internal worker substeps and rebuilds exact proximity components once per batch. Cluster IDs are presentation/analysis data, not inputs to forces or gene regulation.
- Cached per-cell front/back polarity x/y vectors and adhesion factors, then unrolled accumulation across the five expression channels in the pair hot path. The exact set of interacting cell pairs and force law remain intact.
- Rebuilt layout as a full-viewport 100vw × 100dvh canvas with translucent fixed overlays for settings, inspector, visualization and playback. Mobile uses a compact settings overlay and hides the inspector; no page overflow.
- Extended inherited gene network from 11-8-10 to 13-8-12. Two slowly changing epigenetic marks are read as regulatory inputs and rewritten by two outputs; daughter cells inherit them with small variation. They participate in the deterministic state hash.
- Added a developmental-memory canvas heatmap and memory values to the cell inspector.
- Bumped app/package version to 0.7.0 and experiment recipe schema to v7.

### v0.6 substrate retained
- Continuous 2D toroidal coordinates; no active cell lattice. A spatial hash is only a neighbour-search accelerator.
- Uniform random starting cloud spread through the entire domain. Five founder genomes are balanced and shuffled over random positions; no preassembled colonies or seeded maternal gradients.
- Five dynamic phenotype-expression channels A–E, no permanent cell jobs, asymmetric heritable 5×5 interaction matrices, metabolic traits, polarity, local chemistry, secretion, chemotaxis, energy and division.
- Physical clusters are proximity-connected components, not persistent organism identities. They can merge and split.
- Environments include Bloom, Oasis, Tidal and Relay, plus directed selection mode.

### Performance measurements
Direct engine benchmark on the Mac workspace, Bloom seed 12345, Wide 1320×900, five warm-up plus forty measured ticks:
- 1,200 cells: 4.88 ms/tick (~205 raw physics ticks/s).
- 2,400 cells: 5.96 ms/tick (~168 raw physics ticks/s).
- 4,000 cells: 12.49 ms/tick (~80 raw physics ticks/s).
- 6,000 cells: 19.87 ms/tick (~50 raw physics ticks/s).
- 8,000 cells: 30.15 ms/tick (~33 raw physics ticks/s).

These are engine-only measurements, not display FPS. The browser is slower because it also transfers snapshots, paints the canvas and updates the UI. With the ~36 ms worker batch cap, a Chrome 4,000-cell check observed about 52 ticks/s at speed 1 and 70 ticks/s at speed 10 (~1.35×). Thus the slider now works, but the selected 10× is a maximum batch request, not a promise of tenfold wall-clock throughput. Pairwise CPU work is still the fundamental scaling ceiling.

Independent 100-tick benchmark (five warm-up ticks; final same state and seed) for cluster-analysis deferral:
- 1,200: per-tick union-find 4.05 ms/tick; every 10 ticks 2.48 ms/tick; identical state hash 34a9dfa8.
- 4,000: 12.69 → 10.95 ms/tick; identical hash 24f75410.
- 8,000: 33.20 → 28.30 ms/tick; identical hash cd7af25d.

### Long-run developmental-memory experiment
Seed 20261217, Bloom, Wide 1320×900, 1,200 initial cells, 1,000 ticks:
- Population 1,833; 636 births; 3 deaths; 272 physical clusters; largest cluster 364; 14 live lineages.
- Memory A quantiles (min/p10/median/p90/max): 0 / 0 / 0 / 0.797 / 1.
- Memory B quantiles: 0 / 0 / 0.157 / 1 / 1.
- State hash: c7178e13.

Memory distributions have begun to diverge, but many cells reach the 0 or 1 boundaries. This is an initial inherited memory mechanism, not a demonstrated epigenetic developmental cascade.

### Verification
- npm test: 17/17 active tests pass.
- npm run check: passes syntax checks for main app, genetics, particle core, worker and server.
- git diff --check: passes.
- Test coverage includes uniform seeding, dynamic expression, asymmetric interactions, gene-regulated polarity, exact union-find clusters, gradients, memory inheritance/hash, batched-cluster hash equivalence, deterministic v7 replay, inspector, cache synchronization, slot recycling and long-run boundedness.
- Browser tests in Chrome: no JS or console errors; desktop 1440×1000, tablet 1100×850 and mobile 390×844 canvas stage exactly matches viewport dimensions; no horizontal/vertical overflow; inspector is visible on desktop/tablet, compact sidebar on mobile; cell inspector shows developmental memory; memory view toggles; run/pause/step work; speed control changes throughput; live ticks/s is visible.
- Export/import browser test on a 600-cell world: formatVersion7, simulationVersion0.7.0, replay verified with matching state hash 16beb0cb.
- All app and worker endpoints return HTTP 200 on http://127.0.0.1:4178/.

### Honest limitations
- The worker isolates the UI; it does not make one CPU-bound physics tick magically cheaper. 8,000 cells remain around 30 ms/tick in the raw engine benchmark, before rendering and transfer.
- The 1–10 slider specifies maximum steps per batch with a ~36 ms deadline. It is not a guaranteed time-scale multiplier; actual measured throughput depends on density and device load.
- Current two-memory-mark implementation can saturate at boundaries. There is no full reaction-diffusion PDE, Hox-like positional cascade, persistent anatomical grammar or cell-cycle program.
- Many lineages still remain one-generation/one-state dominated in shorter runs. Cluster means physical connectivity, not a proven organism. No open-ended evolution or rich stable body plans has been demonstrated.
- The environment remains 2D and toroidal.

### Next engineering steps
1. Profile and reduce pair-loop costs further at 8k–12k without skipping physical neighbours or weakening the interaction law; investigate typed-array layout/SoA access and spatial hash traversal.
2. Replace the saturating memory marks with a better regulated developmental state (bounded relaxation / local chemical feedback) and test whether siblings diversify reproducibly across multiple seeds.
3. Add a genuine local reaction-diffusion / positional-cue layer with no preseeded organism-shaped gradient; let stable boundaries and axes emerge from secretion and feedback.
4. Measure tissue-like structure over multi-generation runs using cluster persistence, branching, cavities, lineage diversity and expression entropy, not just cluster size.
5. Keep deterministic v7 replay stable and test all deeper mechanics against seeded repeatability.

## Prior milestone: 0.6 — scalable random-seeded particle ecology

- Replaced five compact protocell patches and pre-seeded gradients with a uniform random particle cloud spread over the full world.
- Reduced interaction radius to 30 and cluster link distance to 14; adopted 15-unit spatial buckets.
- Replaced cluster flood-fill with union-find, cached headings and analytic nutrient gradients, batched canvas paths, incrementally indexed newborns and recycled dead slots.
- Bumped replay format to v6 and introduced the initial-population selector.
