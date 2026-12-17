# XENOS

**An experimental 2D artificial-life laboratory.** XENOS explores how environmental laws and inherited local transition programs can produce connected, multicellular bodies that grow, differentiate, split and reproduce.

The project targets low-memory machines: a 112×80 default world, compact typed-array state, deterministic synchronous updates, and a lightweight Canvas renderer. Individual cells are drawn as circles; adjacent clonal cells share an organism identity, a coherent colour and subtle tissue links.

## Run

```sh
npm start
```

Open <http://127.0.0.1:4178>.

## Test

```sh
npm test
npm run check
```

## What exists in v0.2

- Four distinct 2D environmental families: Bloom, Oasis, Tidal and Relay.
- Four isolated protocell founders per world; ordinary daughter cells inherit the parent organism ID.
- Genetic lineage and organism identity are separate concepts: a mutated cell can remain part of the same body.
- Heritable adhesion biases growth toward neighboring cells from the same body. Nutrient availability also influences the growth front.
- Position-dependent surface/core physiology: exposed cells obtain more nutrients, while interior cells pay lower maintenance costs.
- A small inherited neural program (6→4→3) modifies intracellular chemistry and emitted signals.
- Mature organisms can release detached propagules that seed new organisms. When cell death disconnects a body, the largest component retains its identity and detached fragments become parent-linked daughter organisms.
- Deterministic identity, ancestry, population and fission statistics; reproducible replay recipes (format version 2).
- A clean research interface with circular cell rendering, organism-level inspection, environment views, and experiment controls.

## Current limitations

This prototype does not claim to produce open-ended intelligence. Morphology emerges from grid-based clonal growth and heritable placement bias; cell roles are currently position-dependent rather than permanently specialized cell types. There is no symbiosis, sexual reproduction, or learned gradient-based adaptation yet. The four world families still share a regular 2D grid.

See [the architecture notes](docs/ARCHITECTURE.md) and [the progress log](AGENT_PROGRESS.md).
