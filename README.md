# XENOS

**An experimental 2D artificial-life laboratory.** XENOS explores how different environmental laws and inherited local transition programs can produce persistent, reproducing cellular structures.

The first milestone is intentionally small and runs without third-party dependencies. It targets low-memory machines: a 112x80 default world, compact typed-array state, deterministic updates, and a lightweight Canvas renderer.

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

## What exists in v0.1

- Seeded world generation and deterministic replay.
- Several 2D environmental profiles with different resource and signal dynamics.
- Cells with energy and internal chemical state.
- Small neural cellular programs that transform local observations into chemical/signal state changes; signal sensing and emission have seeded world-level parameters and an energy cost.
- Inheritance, weight/trait mutation, division, death, density-dependent crowding, and lineage tracking.
- Natural and directed (target-region colonization) experiments.
- Canvas visualization modes for living lineages, nutrients, signals, chemistry, and energy.
- World-genome inspector, population metrics, cell/genome inspection, and selectable grid sizes.
- Export/import of deterministic replay recipes, including mode-change history and a final state hash.

## What this is not yet

This prototype does not claim to produce open-ended intelligence. It establishes a reproducible substrate on which we can test self-maintaining cellular systems, density-dependent ecology, locally coupled neural cellular rules, evolutionary dynamics, and more radically different world laws.

See [the architecture notes](docs/ARCHITECTURE.md) and [the progress log](AGENT_PROGRESS.md).
