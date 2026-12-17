# Architecture — v0.3 continuous particle life

## Runtime model

The browser application runs `ParticleWorld` from `src/core/particle_world.js`. It is not a cellular automaton. Each living cell is a particle with floating-point position and velocity, energy, signal, age, genetic-lineage identity, organism identity and a five-channel cell-role expression vector.

The world is a continuous 2D torus. Positions wrap at the domain boundary. There are no coordinate-to-cell conversions, occupancy arrays or Moore/von Neumann neighborhoods in the runtime particle engine.

A spatial hash partitions the domain only to accelerate broad-phase neighbour lookup. A query visits nearby hash buckets and then filters candidates by actual Euclidean distance. Particle coordinates are never rounded to bucket centres, and physics is evaluated using the original floating-point positions.

## Soft-body particle interactions

The particle radius is approximately 4.6 world units, with a preferred same-organism separation of about 10.35 units and an interaction radius of 25 units.

- Same-organism particles repel when too close and attract weakly when outside their preferred separation. Heritable adhesion and membrane expression change the cohesion strength.
- Particles from different organisms repel at short range, helping clusters remain spatially distinct.
- Active movement combines local forces, continuous nutrient gradients, inherited motor bias, local signal and deterministic perturbations.
- Cell divisions propose a small floating-point offset from the parent and are accepted only when the candidate position is clear of nearby particles.

The Canvas draws soft links between nearby same-organism particles. Role-specific colours, radii and internal marks make functional cell types legible; organism-specific outlines and selection halos reveal cluster membership.

## Organisms and genetic lineages

Every world starts with four separated founder clusters. `organismId` and `genomeId` are separate: a cell can acquire a mutated genetic lineage while remaining part of its current organism. A rare reproductive/mutation event can seed a daughter organism with a parent link.

Adhesion, uptake, division threshold, maintenance, signal emission and dispersal are heritable genome traits. Each founder also has a different inherited regulatory bias over the five functional roles. Mutations can carry those biases into descendant lineages.

## Cell-role differentiation

Each cell carries five slowly adapting role-expression channels. Their targets combine inherited biases with local geometry, resource availability, energy, signal and organism size. The strongest expressed channel determines the visible role:

| Role | Observable effect |
|---|---|
| Core | Favoured in crowded interiors; stable, lower-motility tissue |
| Harvester | Increased resource uptake and resource-gradient response |
| Membrane | Favoured at exposed edges; changes soft-body cohesion |
| Motor | Adds active motility and stronger gradient-directed movement |
| Reproductive | Raises the chance of division and carries a greater metabolic cost |

Role expression is inherited by daughter cells, then continues adapting to the daughter cell's own local conditions. It is not a permanent hand-authored cell-type assignment.

## Continuous environmental fields

All resource profiles are analytic continuous functions sampled at particle coordinates:

- **Bloom:** broad sinusoidal resource gradients.
- **Oasis:** a set of Gaussian nutrient wells; founder clusters are placed near wells.
- **Tidal:** moving resource bands.
- **Relay:** an interference-like combination of continuous waves.
- **Directed mode:** adds a Gaussian nutrient basin as an indirect selection pressure.

Signal is carried locally by particles and decays each tick. The resource gradient is sampled around the particle position and contributes to harvesting and motor responses.

## Tick pipeline

1. Recount live organisms and begin a deterministic genome-bank tick.
2. Build the spatial hash from current live particle positions.
3. Evaluate nearby particle pairs and accumulate soft-body forces, same-organism neighbour coverage and local signal.
4. Sample continuous resource and gradient fields at every live particle; update role expression, energy, signal and velocity.
5. Swap state buffers and rebuild the spatial hash for the new positions.
6. Resolve deterministic division proposals at vacant floating-point positions, applying inherited/mutated genomes and organism identity.
7. Update population, ancestry, movement and deterministic counters.

Cell reproduction has both an energy threshold and a per-cell recovery interval after a successful division. This limits exponential colony filling while retaining births and deaths over long experiments.

## Determinism and replay

Simulation decisions use a seeded PRNG during world creation or integer hashes derived from `(seed, tick, particle, event)` during ticks. The renderer does not modify particle state. State hashes include live positions, velocities, energy, signal, organism/genome IDs, role expression, role identity, division cooldowns, inherited traits and weights.

Version-3 replay recipes store the seed, continuous domain size, environment profile, mutation settings, starting mode, exact mode-change ticks, final tick and expected state hash. Import reconstructs the run and verifies the final hash. Older v1/v2 grid replay recipes are intentionally not compatible with this particle engine.

## Interface

`src/main.js` renders the particle world and owns only presentation state. The English/Russian dictionaries cover static labels, dynamic state, inspector text, tooltips, titles and accessibility labels. The language selector persists its choice when browser storage is available.

The old lattice implementation in `src/core/world.js` is retained only to run historical v0.2 regression tests; it is not imported by the browser app.
