# Architecture — XENOS 0.14: mechanosensitive tissue, ATP sharing and energy-limited motility

## Runtime model

The browser creates a dedicated module Worker in src/sim.worker.js. The worker owns ParticleWorld from src/core/particle_world.js; the main thread never steps the simulation directly. It is a continuous 2D toroidal particle system, not a cellular automaton. Each living cell has floating-point position and velocity, energy, age, two internal chemical concentrations, local signal, an inherited genome ID, two slowly varying epigenetic memory marks a five-channel phenotype-expression vector, and a signed inherited signal-receptor preference.

There are no coordinate-to-cell conversions, occupancy arrays or Moore/von Neumann neighborhoods in the active runtime. A spatial hash is only a broad-phase neighbour-search accelerator. Candidate pairs are filtered by true Euclidean distance using the original floating-point positions.

The older src/core/world.js lattice engine is archived and is not imported by the application.

## Random starting population

The engine fallback starting population is 1,200; the UI preselects 1,400. The UI allows any integer population from 120 through 12,000 and independent custom width (520–10,000) and height (360–10,000). Typed-array storage has a hard capacity of 12,000 particles. A world uses five inherited founder genomes in balanced counts, then deterministically shuffles those genome IDs over uniformly random world positions. Each particle receives an independent random heading and small initial velocity. The two internal chemicals begin near baseline with small independent noise.

There are no founder patches, preassembled clusters, hand-authored positions or maternally seeded positional gradients. All cells begin in the same continuous world and must assemble through their interactions. The seed controls both the initial random cloud and all later choices.

## Particle-Life interactions

The genome stores a full 5×5 asymmetric response matrix over the five expressed cell states. Each founder matrix is built from independently shuffled rows and columns plus seeded variation, then recentered to zero global mean. This matters because the previous founder matrices were cyclic row rotations of one matrix with a +0.18 mean; initially uniform expression therefore gave almost every pair a positive average attraction. Zero-mean matrices preserve both attractive and repulsive entries without a universal default pull. Each cell mixes the matrix across its own expression vector. This effective five-value response is calculated once per cell per tick. For a pair, each cell takes a dot product of its effective response with the other cell's expression vector, so the response of A to B can differ from B to A.

The pair force combines:

- a hard contact repulsion when cell centres approach below the 9-unit cell diameter; at this point the gene-coded attraction is suspended;
- a smooth quadratic attraction/repulsion envelope that falls to zero at 18 world units;
- the genome-specific state-pair response;
- heritable adhesion traits and the current adhesion output;
- a front/back multiplier from gene-regulated cell polarity.

All force calculations use true wrapped Euclidean distance. The cell heading's sine and cosine are cached once per tick. Front/back polarity is compressed into cached per-cell x/y vectors, so a pair needs only two dot-like projections rather than repeating heading×polarity products. Neighbour-expression accumulation is unrolled across the five fixed channels in the pair hot path. Movement wraps at the torus boundary; no coordinate is snapped to a grid.

## Inherited developmental regulation

Every cell shares the same genome architecture:

| Part | Size | Meaning |
|---|---:|---|
| Inputs | 20 | Energy, nutrients, two internal chemicals, extracellular signal, neighbour density, five neighbour-state averages, two epigenetic marks, temperature, resource, light, damage, relative-neighbour shear, contact density and local ECM concentration |
| Hidden layer | 8 | Compact inherited regulatory circuit |
| Outputs | 16 | Five expression targets, two chemical controls, motility, adhesion, polarity, two memory writers, hunting, stress response, signal secretion and junction maturation |
| Heritable traits | 18 | Uptake, division, maintenance, reaction cost, secretion, adhesion, dispersal, respiration, storage, photopigment, luminescence, predation, membrane defence, flagella, thermal optimum/tolerance, signed signal preference and gap-junction capacity |
| Interaction matrix | 25 (5×5) | Response indexed by this cell's expressed state and the neighbour's expressed state |

The genome does not encode a permanent cell-role ID. It maps local context to expression and behaviour. Each cell stores a probability-like five-channel expression vector. Local inputs change its target expression; a slower update rate provides temporal continuity. The dominant A–E channel is used for colour and summary counts only. The complete vector is used in the interaction law.

Daughter cells inherit the parent's expression vector, genome and two developmental-memory marks, with a small heritable noise term. The marks integrate two additional regulatory outputs slowly and feed back into the next evaluation. A cell therefore responds not only to its current neighbours and chemistry but also to part of its own developmental history. This memory can be rewritten gradually by regulatory activity; it is not a permanent role or an assigned anatomical identity. Daughter cells can diverge in expression and memory without a genome mutation. Mutation can change metabolic traits, the interaction matrix and regulatory-network weights.

## Chemical fields and movement

The two internal chemicals are initially noisy around a neutral baseline, not seeded with an organism-shaped gradient. Cells exchange chemical context with nearby cells, relax weakly toward baseline and alter chemistry through inherited regulatory outputs and secretion. The regulator also reads local signal and neighbour-averaged chemical concentrations. Its final output controls signal secretion; the inherited receptor trait gives the cell a signed response to the spatial signal gradient (positive values attract, negative values repel). Nutrient uptake is reduced by the local neighbour count using a density-competition divisor `1 + neighbourCount × 0.25`; this is a lightweight local scarcity approximation, not an actual depleted resource field.

Nutrient fields are continuous analytic functions:
- **Bloom:** broad sinusoidal gradients.
- **Oasis:** separated Gaussian resource wells.
- **Tidal:** moving resource bands.
- **Relay:** interference-like resource waves.
- **Directed mode:** adds a Gaussian nutrient basin and indirect selection pressure.

The nutrient sampler returns both value and its analytic spatial gradient in one evaluation. Chemotaxis uses the gradient and cached heading vectors; it does not sample the nutrient function at four additional coordinates or calculate an angle with atan2 per cell.

This remains a minimal chemical system, not a full reaction-diffusion PDE or Hox-like positional cascade. The two developmental-memory marks are a deliberately small first step toward epigenetic state, not a complete epigenetic mechanism.

Active movement has an explicit metabolic budget. Flagellar thrust, chemotaxis, signal following, hunting and escape all contribute to the active drive vector. The cell spends ATP in proportion to active drive, motor investment and quadratic speed/drag work. Current ATP plus a small reserve determine an energy gate; connected, low-shear tissue contacts further suppress autonomous motility. A threatened cell receives a limited escape override, but not free acceleration. Passive displacement from contact forces is damped by the world drag and relative-velocity tissue damping.

## Mechanosensitive tissue and gap-junction physiology

The 18th inherited trait controls potential gap-junction capacity. The 20-input regulatory circuit reads two local mechanical cues: contact density and mean relative-neighbour shear. Its 16th output slowly matures or relaxes each cell's junction state. Stable contacts with low shear therefore tend to strengthen; isolated or highly sheared cells do not automatically become tissue. This is a developmental feedback, not a hard-coded class or a preassigned cell slot. Cells with sufficient tissue integration deposit a scalar ECM quantity into the same periodic 64×48 environmental grid used by the soil field. The ECM diffuses slowly, decays, adds grip to local tissue coupling and reduces motor authority in matrix-rich regions.

A pair can form a tissue link within a 16.5-unit capture radius. The spring-dashpot term pulls the pair toward a nominal 9.72-unit centre spacing and damps relative velocity; hard-disc contact projection still prevents the centres from collapsing below the 9-unit diameter. Tissue integration feeds back into the motor gate, making mature contacts more stationary. When connected cells have different ATP levels, their gap junctions transfer part of the richer cell's surplus to its neighbour. Donors retain a minimum ATP floor and receivers are capped; pair transfers are proportionally scaled so a cell with many contacts cannot overspend its available surplus. Total transfer is energy-conserving in this simplified model.

This is not yet a full tissue model: it has no deformable cell membrane, cytoskeleton, extracellular-matrix concentration field, gap-junction ion selectivity or dedicated cell-cycle checkpoint. The links are mechanical and metabolic approximations that make coordinated, low-motility communities selectable.

## Physical volume exclusion

Cell centres have a nominal radius of 4.5 world units. All pairs found inside the 30-unit perception/collision neighbourhood are retained in the pair list. Gene-coded mechanical attraction acts only within 18 units; a tissue link can begin inside 16.5 units. When centres are closer than the 9-unit diameter, gene-coded attraction is suspended and a fixed contact repulsion is applied; attraction resumes only after separation is restored. After synchronous integration, a deterministic position-based dynamics solver resolves contacts over twelve equal-mass projection passes. It uses wrapped toroidal displacements and rebuilds the spatial hash from corrected positions. The solver is a hard-disc approximation: cells remain point masses with a rendered circular body and do not yet have deformable membranes or internal pressure.

## Inherited organelle blueprints

The heritable metabolic trait vector contains four quantitative organelle traits in addition to uptake, division, maintenance, reaction cost, emission, adhesion and dispersal:

| Trait | Encoded abundance | Current effect |
|---|---|---|
| Mitochondria | 1–12 | Raises metabolic energy yield within a bounded range |
| Vacuoles | 0–7 | Buffers low-resource stress, with a maintenance/uptake trade-off |
| Chromoplasts | 0–6 | Modifies resource harvesting |
| Luminescence | 0–1 | Produces a sparse glow and spends energy |

These values are genome-level blueprints, not simulated organelle particles. Daughter cells inherit them through their lineage genome; mutations can change them and selection can change their frequency. The cell inspector reports exact inherited counts, and the organelle visualization colours each cell by its strongest normalized abundance. There are no assigned "photosynthetic", "storage" or "energy" jobs.

## Spatial index and cluster analysis

The spatial hash uses 15-unit buckets. Pair queries search a 5×5 bucket neighborhood, sufficient for the 30-unit perception/collision radius; the mechanical force envelope ends at 18 units. The 64×48 soil/climate grids add a fixed, population-independent environment update each tick; the per-cell sampling, target selection and physics costs still scale with active cells and nearby pairs. Cluster queries search only a 3×3 bucket neighborhood, sufficient for the 10.2-unit near-contact link distance. The link is only 1.2 units wider than the nominal 9-unit cell diameter, so loose neighbours separated by a several-unit gap no longer become one organism component merely by being nearby. Exact wrapped distance decides whether two particles interact or belong to the same connected component.

Clusters are rebuilt with union-find, scanning each nearby pair once and merging components by size. A direct engine step refreshes them by default; the worker can defer this observational analysis across a batch because cluster IDs do not feed back into the force or regulatory equations. At each published snapshot, the worker rebuilds exact components once. Clusters can split or merge as cells move. A cluster is an observational connected component, not a permanent biological identity. Rendering bonds are a deterministic sample of contact edges; cluster membership uses the full exact contact graph.

The index is built once for the current tick. After positions move, a single rebuild indexes the new positions; newly divided particles are inserted into the index incrementally. Dead particle slots are recycled.

## Tick pipeline

1. Reset preallocated neighbour and force buffers.
2. Compute each live cell's effective five-value response from its inherited 5×5 interaction matrix and current expression; cache its heading sine/cosine.
3. Build pair forces and neighbour chemistry/state mixtures from local spatial-hash buckets.
4. Sample nutrient value and analytic gradient; evaluate each cell's inherited regulatory circuit.
5. Update expression, chemistry, energy, signal, adhesion, polarity, heading and velocity.
6. Swap state buffers; resolve cell contacts over twelve position-projection passes using the force-pair list; rebuild the spatial hash once from corrected positions.
7. Resolve deterministic division proposals at clear floating-point offsets; daughters inherit genome/expression and rare mutations. Each new daughter is inserted into the already-built spatial index.
8. In a direct single-step call, recalculate proximity-connected clusters with union-find; in a multi-step worker batch, defer this observational analysis until the batch boundary.

Division uses an energy threshold, a per-cell recovery interval and free-space checks. Population growth can still increase pair costs substantially as the world becomes dense; the engine does not disguise that by capping cluster sizes or treating distant cells as unrelated.

## Worker, rendering and runtime

The canvas backing resolution follows its CSS size and is capped at 1.25× device scale. The renderer batches phenotype fills and luminescence into combined paths, uses crisp pixel-like square cells at normal zoom and circles at close zoom, culls particles outside the toroidal camera viewport, and only draws sampled structural bonds when zoomed into a small population. It avoids per-cell fill/stroke calls and redundant full-population passes. Heat-map modes use 16 colour bins. At zoom below 1.7×, the renderer builds a transparent raster tile with a maximum of two million pixels, preserving the world-size aspect ratio, and repeats it using drawImage. This bounds display memory for custom 10,000×10,000 domains.

The simulation lives in a dedicated module worker. The UI sends commands (init, start, pause, speed, step, mode, inspect, export, replay) and receives compact transferable snapshots. Typed arrays are sliced only at the publish boundary and their buffers are transferred to the main thread. The worker follows a target simulation clock: 1× requests 30 ticks/s, up to 10× / 300 ticks/s, subject to tick cost. A speed change invalidates any queued timer/MessageChannel wake-up and immediately schedules a new one against the selected rate. The tick-rate label displays actual/target ticks/s. It runs in cooperative ~8 ms slices and uses MessageChannel task handoff for immediately due work, allowing control messages to be processed between slices without relying on zero-delay timers. Speed changes discard stale tick backlog rather than replaying old elapsed time at the new speed. The UI shows measured ticks per second. Snapshots are published at most ~30 times/s. The UI paints only the newest received snapshot via requestAnimationFrame; camera gestures also coalesce to one paint per display frame. Inspector messages and DOM rebuilds are throttled to 4 Hz. Since cluster components are observational analysis and do not feed back into pair forces or gene regulation, the worker defers union-find between snapshots and rebuilds exact components before publishing. Deterministic tests verify that this produces the same final state hash as rebuilding after every tick.

## Replay and determinism

World creation uses a seeded PRNG. Per-tick division and mutation choices use integer hashes of (seed, tick, particle, event). The renderer does not mutate simulation state.

Version-14 replay recipes store seed, domain size, environment profile, initial population, mutation rate, starting mode, exact mode-change ticks, final tick and expected state hash. The current simulation and package version is 0.14.0. Version-13 and earlier replay recipes do not contain the junction gene, expanded regulatory network or updated mechanical semantics and are not accepted as deterministic version-14 replays. The hash includes active particle state, expression vectors, polarity, developmental memory, environment parameters, genome traits, interaction responses and regulatory-network weights. Before hashing, derived proximity-cluster state is rebuilt so a worker snapshot cadence cannot change replay verification.

## Interface

src/main.js owns only presentation state and a read-only copy of the latest render snapshot. The application is vanilla JavaScript, CSS and Canvas 2D without React or another UI framework. The interface uses a flat graphite console with square edges, no glass blur and no decorative shadows. Phenotype A–E colours are distinct and restored. Scatterplot Light/Regular is checked via local installed fonts; the commercial files are not bundled and Cyrillic glyphs fall back to Avenir/Helvetica or system sans-serif. English and Russian dictionaries cover static labels, dynamic status, tooltips, inspector text and accessibility labels. The canvas occupies the full viewport; WORLD, CELL and VIEW panels float above the field and can each be closed/reopened. Left-drag pans; wheel zooms around the pointer; +/- and reset buttons provide camera controls. Selecting a cell draws a single batched halo/outline path around every member of its current contact component after the cached tile pass, so the whole organism remains selected at all zoom levels. The selected root ID is refreshed from each worker snapshot because components may split or merge. Camera coordinates remain unbounded in repeat-tile space; wrapped deltas are reduced modulo the domain size. Every visible tile is repeated, its vertical and horizontal seams are rendered as solid boundaries, and a label identifies its integer repeat coordinates. These seams are a visual map cut only and do not alter toroidal neighbour interactions. Base camera scaling uses cover so the world has no blank letterbox bands at 100%. For zoom below 1.7×, the renderer builds one transparent raster tile per received simulation snapshot and repeats it using drawImage; the cached bitmap is capped at two million pixels. Cells crossing tile boundaries are drawn into the opposite edge of the cached tile so the repeated pattern remains seamless. Close-up views switch back to vector paths for detail.

A small 3D topology button opens a full-screen perspective view. It maps each current 2D world coordinate (x, y) to the standard embedded torus surface using u=2πx/W and v=2πy/H. A perspective projection displays the wireframe and live cells; back-facing particles are dimmed, front-facing particles are opaque and depth-sorted. A virtual trackball updates the complete orientation quaternion from pointer movement; there is no Euler pitch clamp, so users can roll through the top, side and underside of the torus. Wheel zooms. The same worker and world continue running; opening the view does not pause or change simulation state. This is a geometric inspection view, not 3D physics: forces and movement remain the original 2D toroidal calculations. The canvas views include cells, nutrients, signals, morphogens, developmental memory, energy, tissue coupling and organelle abundance. The tissue layer visualizes each cell's current junction coupling. The live ecology strip reports the average motor ATP cost per cell per tick, and the inspector exposes the selected cell's motility gate, motor cost, junction capacity, current tissue strength, near-contact count and signed ATP transfer. The inspector exposes the selected cell's full expression vector, two memory marks, inherited organelle blueprint and genome.


## Version 0.13 signal and injury pathways (retained)

The extracellular signal is a single shared diffusible cue, not a species-specific channel. Each cell emits a basal quantity scaled by its inherited emission trait and regulatory output 14; the field decays multiplicatively each tick. Neighbour-weighted signal concentration feeds the regulatory circuit, while a signed receptor trait independently steers the cell up- or down-gradient. Positive means attractant; negative means repellent; zero means neutral. This separation allows emitters and responders to evolve different strategies.

Predation is a contact interaction between quantitative traits. Attack pressure depends on predator investment, flagellar pursuit, enzyme activity, membrane defence and prey preference. A cell is counted as wounded once accumulated membrane damage exceeds 0.05; current targets are tracked independently from accumulated wounds. Ordinary low-predation cells can therefore display injury without being assigned a predator identity. The predator visualization has four categories: other cells, hunting investment, currently targeted cells and accumulated damage.

## Display modes and world topology

The physical engine remains a continuous 2D torus. By default the renderer displays one fundamental tile; cells crossing an edge re-enter on the opposite edge. The optional repeated-world setting draws visual copies of the same tile and can be changed without touching the simulation state. Copying is presentation only, not extra agents or extra force queries. The interface exposes a persisted 85–150% typographic scale. A–E are dominant regulatory expression channels, not fixed lineages; chemistry, epigenetic marks, signal, nutrients, temperature and energy each use a separately titled scalar colour legend.
