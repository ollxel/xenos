# XENOS

**A continuous-space artificial-life and morphogenesis experiment.** XENOS combines Particle-Life-style particle interactions with an inherited gene-regulatory circuit. Cells have no permanent jobs such as “motor”, “membrane” or “harvester”. Their five-channel expression vector changes with local context; its dominant channel is only a visual shorthand.

The active runtime is src/core/particle_world.js. It contains no cell lattice or occupancy grid. Cells move at floating-point coordinates in a continuous 2D torus. A spatial hash accelerates neighbour search but never quantizes the physics.

## Run

~~~sh
npm start
~~~

Open http://127.0.0.1:4178.

English is the default. Use the language selector in the top bar to switch to Russian; the selection persists across reloads.

## Test

~~~sh
npm test
npm run check
~~~

The active tests exercise the particle engine. tests/legacy_lattice_world.archived.js is an archived suite for the superseded grid simulation and is intentionally not run by the default command.

## What exists in v0.14

- **Particle-Life-style starting population:** cells spawn at uniformly random coordinates across the entire world. Five founder genomes are balanced and shuffled among those positions. Their starting chemistry has only small independent noise; there are no prebuilt colonies, maternal gradients or hand-placed organisms.
- **Custom world dimensions and population:** set width from 520 to 10,000 and height from 360 to 10,000 world units, and choose any integer starting population from 120 to 12,000. The simulation storage supports up to 12,000 living particles; cell division can grow the population beyond the starting count.
- **Continuous mechanics:** free floating-point movement, genome-coded asymmetric 5×5 recognition, local chemistry, secretion, polarity and nutrient-gradient response. Pair forces are averaged into equal-and-opposite reactions, so genome asymmetry changes pair preference without injecting net momentum. Mechanical attraction is restricted to 18 world units; chemical sensing and the collision candidate list still see the 30-unit neighbourhood. A deterministic position-based solver enforces the 9-unit cell diameter over twelve equal-mass projection passes.
- **No fixed cell roles:** every cell uses the same five-channel expression vocabulary (A–E), but the expression vector changes over time. The genome does not store a permanent A/B/C/D/E identity.
- **Local gene regulation:** an inherited 20-input, 8-hidden, 16-output circuit reads energy, nutrients, two local chemicals, neighbour chemistry, extracellular signals, density, nearby expression, two developmental-memory marks, temperature, light, membrane damage, local contact density, neighbour shear and extracellular-matrix concentration. Output 15 regulates gap-junction maturation; no input is a permanent cell-role label.
- **Emergent assembly:** founder genomes now start with independently row/column-permuted, asymmetric 5×5 matrices whose mean response is zero. This removes the old universal positive-attraction bias while preserving both selective attraction and repulsion. Local nutrient uptake is divided by a density-competition factor (`1 + nearbyCells × 0.25`). Organism components use a 10.2-unit near-contact graph (cell diameter 9), not the old loose 14-unit link that joined cells across large gaps. Components are observational, can split/merge and have no permanent organism ID.
- **Clonal development:** daughter cells inherit genome, expression state and two slowly changing epigenetic memory marks, then respond to their own local environment. The two memory marks feed back into the regulatory circuit and can diverge among related cells. Rare mutations alter network weights, interaction preferences and metabolic traits.
- **Mechanosensitive tissue physiology:** the inherited genome carries a quantitative gap-junction capacity. Stable, low-shear contacts mature junction state; spring-dashpot links pull connected cells toward a 9.72-unit rest distance inside a 16.5-unit capture radius, damp relative motion and suppress autonomous motility. Connected cells deposit a coarse extracellular-matrix field on the 64×48 soil grid; it diffuses slowly, decays and increases local grip. Junctions redistribute ATP from cells above a donor reserve floor to low-energy neighbours, with a receiver cap. A cell can become more tissue-integrated or remain motile through heritable regulation and local conditions; there are no assigned tissue roles.
- **Motility economics:** flagellar propulsion, chemotaxis, signal-guided movement, pursuit and escape are all subject to an ATP/energy gate. Active drive and quadratic drag consume energy; low-energy cells lose motor authority. The live ecology strip and cell inspector expose average motor cost, per-cell cost and motility gate.
- **Continuous environments:** Bloom gradients, Oasis resource wells, Tidal moving bands, Relay interference-like resources and a directed nutrient basin.
- **Inherited organelle blueprints:** mitochondrial abundance, vacuole capacity, chromoplast abundance and luminescence are encoded as inherited genome traits. Mitochondria affect energy yield; vacuoles buffer low-resource stress; chromoplasts modify resource harvesting; luminescence has an energy cost and a visible glow. Mutation and selection can change these quantities; they are not hard-coded cell roles.
- **Inspection and visualization:** select a cell to inspect its expression vector, two chemicals, energy, movement, tissue coupling, gap-junction transfer, motor cost, local cluster, inherited organelle counts and genome. Canvas modes include cells, nutrients, signals, morphogens, developmental memory, energy, tissue coupling and organelle abundance.
- **Repeated-map view:** the torus is presented as numbered rectangular repeat tiles. Solid seam lines mark where a copy ends and the next begins; labels show `REPEAT x, y`. Panning can cross any number of copies without wrapping the camera position back to zero. These seams are only a map cut; particles and forces pass through them continuously.
- **Physical topology view:** a tiny `3D` button opens a full-screen perspective rendering of the torus as a surface. Each cell's live 2D torus coordinates are embedded on that surface; far-side cells are translucent and near-side cells are drawn over a wireframe. Virtual-trackball quaternion controls rotate freely around all three axes, including below/under the torus; the wheel zooms. The Worker keeps simulating while this view is open. This is a 3D visualization of the same 2D toroidal physics, not a switch to 3D force calculations.
- **Viewport and interface:** the canvas fills the viewport, with left-drag pan, wheel zoom, reset/+/- controls, and closable WORLD/CELL/VIEW panels. The interface is a flat, square-edged graphite console rather than glossy rounded panels. The A–E palette is restored to five distinct colours. Selecting a cell outlines every member of its current near-contact component at every zoom level, including over the raster cache. Scatterplot Light/Regular local-font hooks are configured; the commercial font files are not bundled, so the browser uses the licensed local install when present and falls back per glyph otherwise. The torus is tiled seamlessly when zooming out; a cached raster tile is capped at two million pixels and rebuilt at worker snapshots, then repeated with `drawImage`. The app is vanilla JavaScript, CSS and Canvas 2D; it has no React or UI framework.
- **Predation and injury semantics:** hunters, currently targeted cells and accumulated membrane damage are separate states. A cell can be under attack before visible damage builds up; lytic damage accumulates from contact pressure against membrane defence. The predator view and statistics share the same thresholds.
- **Extracellular chemical signalling:** output 14 controls signal secretion, while a signed inherited receptor preference determines attraction to or avoidance of neighbouring signal sources. The field decays, affects movement and feeds the local regulatory circuit. It is not a hard-coded team or species channel.
- **Layer-specific colour semantics:** A–E are labelled Amber, Mint, Cyan, Magenta and Periwinkle and described as dominant expression channels, not species or jobs. Chemistry, epigenetic marks, energy, nutrients, temperature and signal have titled colour scales. The Epigenetic marks layer visualizes the difference between the two inherited state variables.
- **World presentation:** the app defaults to one physical world tile. A setting optionally draws repeated visual copies; either way, positions and forces remain toroidal. This is purely a view choice and does not duplicate simulation particles or physics work. Interface text scale is adjustable from 85% to 150% and persists across reloads.
- **Photopigment economics:** photopigment converts local light availability into a direct metabolic energy contribution (`light × photopigment × 0.026` per tick in current energy units). More pigment helps in lit niches, but the machinery has a maintenance cost; it does not create energy in dark regions. It is an inherited quantitative option, not an assigned photosynthetic role.
- **Reproducible experiments:** deterministic seed/hash state and version-14 replay recipes record the initial population and selection-mode changes. The simulation and package versions are 0.14.0. Version-13 and earlier replay files are not compatible with the new founder genetics and near-contact component semantics.
- **Bilingual research UI:** English/Russian labels, dynamic statuses, tooltips and accessibility text.

## Performance work

The benchmark table below is the historical 0.10 particle-core baseline, not a promise of 0.14 throughput. Version 0.12 added a 64×48 soil update, environmental sampling and predator target selection per tick; actual/target ticks per second are shown live in the bottom control bar and depend on population density and device speed.

The simulation hot path computes each cell's effective five-value interaction response once per tick rather than recalculating the full 5×5 matrix for every pair. Heading vectors and per-cell polarity/adhesion terms are cached; nutrient value and analytic gradient are evaluated together; spatial queries use 15-unit buckets; physical components use union-find. Worker snapshots are transferred to the main thread at most ~30 times/s. Inspector queries/DOM reconstruction are throttled to 4 Hz, and camera gestures coalesce paints with requestAnimationFrame. The renderer uses batched phenotype paths, a single pass for cells and glow, pixel-style cells at normal zoom, toroidal viewport culling and no decorative connection mesh unless zoomed in.

The collision force now has a strict contact state: when two centres are within the 9-unit cell diameter, the gene-coded attractive force is suspended and a fixed repulsion is applied. After synchronous integration, a deterministic position-based dynamics solver resolves contacts over twelve equal-mass projection passes. It uses wrapped toroidal displacements and rebuilds the spatial hash once for the resulting positions. This is a hard-disc approximation; cells do not yet have deformable membranes or internal pressure.

The speed control is a target simulation clock: 1× requests 30 ticks/s and 10× requests up to 300 ticks/s, subject to the actual cost of a tick. Changing speed cancels and re-arms the worker's scheduled wake-up immediately, and the UI displays actual/target throughput (for example `259/300 t/s`). The worker runs in cooperative ~8 ms work slices and uses MessageChannel for immediately due work so zero-delay timers cannot throttle the high-speed loop. Snapshots are published independently of simulation tick rate. Changing speed discards stale backlog rather than playing it back at the new speed. It is not a guaranteed 10× wall-clock multiplier when physics becomes CPU-bound. The live tick-rate hover text exposes target speed, mean worker-step time, snapshot time, cluster time and scheduler backlog.

A direct engine benchmark (Mac workspace, Bloom, seed 12345, Wide 1320×900; eight warm-up plus forty measured ticks) after the contact-force and renderer changes measured:

| Starting cells | Physics ms/tick | Force/contact pairs per tick |
|---:|---:|---:|
| 600 | 2.75 ms | 372 |
| 1,200 | 2.96 ms | 1,755 |
| 1,400 | 3.10 ms | 2,324 |
| 2,400 | 6.20 ms | 6,953 |
| 4,000 | 12.15 ms | 19,009 |
| 6,000 | 21.72 ms | 42,008 |
| 8,000 | 33.68 ms | 74,495 |

These are engine-only measurements, not display FPS. In headless Chrome on the Mac workspace, the 1,400-cell world reached about 259 ticks/s at 10× versus 29.5 at 1×; a 4,000-cell world reached about 77.5 ticks/s versus 29. At four thousand cells the CPU is already the throughput limit: the slider correctly requests 300 ticks/s, but the measured worker step takes around 12.8 ms and caps actual throughput near 78 ticks/s. Browser measurements vary with the active profile, density, rendering load and whether the tab is foregrounded. There were no JavaScript errors or long-task events in these checks. A 1,000-tick Bloom run (seed 20261217, Wide, 1,200 initial cells) ended at 1,999 cells, 716 proximity components, largest component 194, 17 live genomes/lineages and no pair-list overflow. The maximum measured overlap was 0.101 world units (nominal diameter 9).

The 0.10 release browser integration check rendered the live 3D torus at 4,000 starting cells (population grew to ~4,200): about 31 FPS at 1440×900, 0 long-task events, and the 3D tick counter advanced while open. A 10,000×10,000 world with 120 starting cells also initialized; the zoomed-out raster cache remained memory-capped.

For the 0.11 biology tuning, eight deterministic 1,000-cell seeds in a 1,000×1,000 Bloom world were each run for 1,000 ticks. Mean population was 1,584; mean largest contact component was 25.6 cells, median 8.5; the mean number of components was 1,365. The dominant expression state varied by seed (A, B and E all occurred), rather than all runs converging to the same founder preference. A 4,000-cell Wide run reached largest component 191 at tick 600 for seed 1 and 15 for seed 42. An 8,000-cell Wide run (seed 17) had largest near-contact component 145 at tick 300. These are observational connected-component sizes, not a claim that every dense particle cloud forms a bounded organism.

The 0.11 browser checks measured ~30.7 t/s at 1× and ~268.9 t/s at 10× on the default 1,200-cell world; the UI target is 30/300 t/s and actual throughput remains CPU-limited. Free-orbit quaternion drags changed the 3D rendering in all tested directions, including drags across the lower half. At 1,000 cells/1,000×1,000 after 1,142 ticks, selecting a cell revealed a component of 83 cells; the component halo remained visible at 62% and 100% zoom. Legend colours were verified as five distinct RGB values, with no browser errors.

## What this is not yet

This is a more useful substrate for morphogenesis, not a finished artificial organism. It has a compact neural regulatory circuit and five generic expression channels, not a full developmental grammar, Hox-like positional cascade, spatial reaction-diffusion PDE, explicit cell-cycle program or organ formation grammar. Tissue mechanics are an approximation built from contact springs, shear damping, a coarse scalar extracellular-matrix field and conservative ATP transfer; there are no deformable membranes, explicit cytoskeletal fibres, ECM fibre architecture or gap-junction channel chemistry yet. The two epigenetic memory marks are a small inherited state variable, not a full epigenetic system. The world now begins as a random particle population rather than preassembled protocells; positional patterns must emerge from local chemistry and interactions. The current “clusters” are proximity-connected groups, not persistent biological individuals with a complete life cycle. Signal is now a genuine local chemotactic cue, but there is not yet a multi-molecule receptor network or a spatial reaction-diffusion PDE. Organelle values are inherited genome blueprints and quantitative metabolic modifiers, not individually simulated mitochondria/vacuoles/chromoplast particles yet.

The simulation is still 2D and toroidal. The 3D torus viewer is a geometric embedding of the live 2D world, not a 3D physics engine. The memory marks can saturate; they are not yet a full epigenetic or reaction-diffusion developmental system. It has not yet demonstrated open-ended evolution or the rich body plans shown in more mature artificial-life experiments. Those remain goals, not claims about v0.14.

See docs/ARCHITECTURE.md and AGENT_PROGRESS.md for details and measured long-run results.
