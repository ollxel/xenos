# Architecture — v0.2

## Design principle

The simulation is not an ecosystem of hand-coded agents. It is a synchronous 2D cellular substrate with an explicit organism layer. Every living cell carries inherited parameters and a tiny neural transition program. The program receives normalized local observations and changes internal chemical state and emitted signal. The world controls resource and signal transport, exposes its own signal sensitivity and emission scale, and applies a local crowding cost that makes dense packing energetically expensive. Reproduction is a substrate-level operation paid for with stored energy; offspring inherit and mutate the parent's program. Genetic lineage and organism identity are deliberately separate: a mutated child can remain part of its parent body.

## Organisms and morphogenesis

Each founder begins as one protocell with its own organism ID. Ordinary daughter cells inherit that ID and are placed in one of the parent's vacant neighboring sites. The heritable adhesion trait weights placement toward sites with more same-organism neighbors; lower adhesion allows nutrient-rich vacancies to influence the growth front. Thus shape follows local growth, not a pre-authored body plan.

Surface/core differentiation is position-dependent. Cells with fewer same-organism neighbors are considered exposed: they get greater nutrient access and pay higher maintenance. Cells in the interior get lower maintenance and reduced nutrient access. An energetic surface cell in a mature body can release a propagule to a vacant site two cells away. The propagule inherits the parent's genome but receives a new organism ID and parent link.

After each synchronous update, a deterministic connected-component pass checks every organism ID using the world's actual neighborhood topology. The largest connected component keeps its identity; disconnected fragments are reclassified as daughter organisms with a parent link. This ensures that one organism ID always describes one spatially connected body. These fission events are counted separately from spore births.

## Tick pipeline

1. Count occupied genome slots and organism IDs.
2. Read current cell and field buffers only; compute cell-local neural transitions and division/spore proposals.
3. Resolve contested daughter sites using deterministic priorities derived from `(seed, tick, parent, target)`.
4. Apply successful reproduction, inheritance and mutation.
5. Diffuse/decay resource and signal fields, then add world-dependent sources.
6. Swap buffers, then reconcile organism connectivity and classify physical fissions.
7. Update deterministic counters and statistics.

This separates reads from writes and removes update-order feedback. The contested-site resolver is deterministic and independent of browser frame timing.

## Genome

A genome contains a small trait vector plus a 6-input / 4-hidden / 3-output neural network. Inputs describe the cell's energy, local nutrient, internal chemical state, local signal, and same-organism neighbor density. Outputs alter two internal chemical channels and signal secretion. Neural weights and traits are inherited and mutated on division.

The network is not an action selector. It does not choose from `move/build/attack` actions. It changes the local transition dynamics of its cell.

## World genome

The world genome is generated from a seed and a selectable environmental family. It controls neighborhood topology, boundary behavior, diffusion, decay, replenishment, resource distribution, signal coupling, signal sensitivity, and crowding cost. The first families are deliberately few and measurable; later work can introduce new field equations and graph/continuous substrates without rewriting the UI or experiment harness.

## Modes

- **Natural:** resources follow the selected world's natural source law.
- **Directed:** a target basin changes the resource field, making colonization of that region an indirect selectable advantage. It is an experiment condition, not a scripted objective for individual cells.

## Determinism

Simulation randomness comes only from the seeded PRNG or integer hash functions. Cell updates are synchronous. All conflict resolution is stable. UI rendering and wall-clock timing never affect world state. The state hash is intended for regression checks and reproducible experiments.


## Experiment replay

An exported v2 replay recipe stores the seed, profile, dimensions, mutation/crowding settings, initial mode, ordered mode changes (at exact ticks), final tick, and expected state hash. It is intentionally versioned; v1 recipes predate organism identity and are not compatible. Import reconstructs the world from its initial configuration, applies mode changes at their recorded ticks, runs in yielding batches, and compares the resulting hash. It stores a reproducible procedure, not a byte-for-byte memory dump.

## Visualization

The main Canvas renders each cell as a circle. Adjacent cells with the same organism ID receive a shared hue and subtle tissue links; membrane, core and high-energy budding cells receive different lightness. Other views show nutrient, signal, chemistry and energy fields. These are read-only projections of the same simulation state. Rendering does not write into simulation buffers.
