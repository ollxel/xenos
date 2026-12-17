# XENOS

**A continuous-space artificial-life laboratory.** XENOS is a small Particle-Life-inspired simulation in which cells move as free particles, form soft-body clusters, differentiate into functional roles, and reproduce into open space.

There is no cell lattice. Particle positions and velocities are floating-point values in a continuous 2D toroidal world. A spatial hash is used only as a broad-phase neighbour-search accelerator; it never snaps or quantizes particle coordinates.

## Run

```sh
npm start
```

Open <http://127.0.0.1:4178>.

The interface starts in English. Use the language selector in the top bar to switch to Russian; the selection is remembered across reloads.

## Test

```sh
npm test
npm run check
```

## What exists in v0.3

- **Continuous particle physics:** floating-point positions/velocities, toroidal wrapping, soft-body cohesion, short-range repulsion, active motility and nutrient-gradient movement.
- **Spatial organisms:** four separated protocell founders seed independent clusters. Same-organism cells adhere at a preferred distance; different organisms repel at very short range.
- **Five visible cell roles:** core, harvester, membrane, motor and reproductive. Roles have distinct visuals and affect energy uptake, adhesion, motility and division.
- **Inherited regulation:** founders have different regulatory biases; daughter cells inherit expression state and genomes, while mutations can alter their future behaviour.
- **Continuous environments:** Bloom's broad resource field, Oasis nutrient wells, Tidal moving bands and Relay interference-like fields. Directed mode adds a continuous nutrient basin.
- **Growth into free space:** cells divide at deterministic floating-point offsets only when there is room; an energy requirement and post-division recovery interval prevent runaway filling.
- **Organism inspection:** select a particle to highlight its whole cluster and inspect its role, energy, movement, ancestry, genetic traits and the role composition of its organism.
- **Reproducible experiments:** deterministic seed/hash state and version-3 particle replay recipes with recorded mode changes.
- **Bilingual research UI:** a complete English/Russian interface, including dynamic status and accessibility labels.

## Current limitations

This is an experimental 2D substrate, not a claim of open-ended evolution or general intelligence. The five roles are regulatory phenotypes driven by inherited biases, local signals, resources and energy; they are not yet a full developmental genome that can build arbitrary body plans. Organisms are still primarily clonal, with no symbiosis or sexual reproduction. The world is toroidal and two-dimensional; 3D space and non-Euclidean environments are future work.

The older lattice prototype remains in `src/core/world.js` for its historical regression tests. **The browser application uses `src/core/particle_world.js`, not the lattice engine.**

See [the architecture notes](docs/ARCHITECTURE.md) and [the progress log](AGENT_PROGRESS.md).
