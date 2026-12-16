# Architecture — v0.1

## Design principle

The simulation is not an ecosystem of hand-coded agents. It is a synchronous cellular substrate. Every living cell carries inherited parameters and a tiny neural transition program. The program receives normalized local observations and changes internal chemical state and emitted signal. The world controls resource and signal transport, exposes its own signal sensitivity and emission scale, and applies a local crowding cost that makes dense packing energetically expensive. Reproduction is a substrate-level operation paid for with stored energy; offspring inherit and mutate the parent's program.

## Tick pipeline

1. Count currently occupied cells by genome slot.
2. Read current cell and field buffers only; compute next cell states and division proposals.
3. Resolve contested daughter sites using deterministic priorities derived from `(seed, tick, parent, target)`.
4. Apply successful reproduction and mutation.
5. Diffuse/decay resource and signal fields, then add world-dependent sources.
6. Swap buffers and update deterministic counters.

This separates reads from writes and removes update-order feedback. The contested-site resolver is deterministic and independent of browser frame timing.

## Genome

A genome contains a small trait vector plus a 6-input / 4-hidden / 3-output neural network. Inputs describe the cell's energy, local nutrient, internal chemical state, local signal, and neighborhood occupancy. Outputs alter two internal chemical channels and signal secretion. Neural weights and traits are inherited and mutated on division.

The network is not an action selector. It does not choose from `move/build/attack` actions. It changes the local transition dynamics of its cell.

## World genome

The world genome is generated from a seed and a selectable environmental family. It controls neighborhood topology, boundary behavior, diffusion, decay, replenishment, resource distribution, and signal coupling, and crowding cost. The first families are deliberately few and measurable; later work can introduce new field equations and graph/continuous substrates without rewriting the UI or experiment harness.

## Modes

- **Natural:** resources follow the selected world's natural source law.
- **Directed:** a target basin changes the resource field, making colonization of that region an indirect selectable advantage. It is an experiment condition, not a scripted objective for individual cells.

## Determinism

Simulation randomness comes only from the seeded PRNG or integer hash functions. Cell updates are synchronous. All conflict resolution is stable. UI rendering and wall-clock timing never affect world state. The state hash is intended for regression checks and reproducible experiments.


## Experiment replay

An exported replay recipe stores the seed, profile, dimensions, mutation rate, initial mode, ordered mode changes (at exact ticks), final tick, and expected state hash. Import reconstructs the world from its initial configuration, applies mode changes at their recorded ticks, runs in yielding batches, and compares the resulting hash. It stores a reproducible procedure, not a byte-for-byte memory dump.

## Visualization

The Canvas has separate views for lineage identity, nutrient field, signal field, intracellular chemistry, and stored energy. These are read-only projections of the same simulation state. Rendering does not write into simulation buffers.
