import { createRng } from './rng.js';

// Every cell carries the same kind of small regulatory circuit. Its inputs are
// local conditions and neighbour composition; its outputs continuously change
// phenotype expression, chemistry, motility and adhesion. There are no role IDs.
export const INPUTS = 20;
export const HIDDEN = 8;
export const OUTPUTS = 16;
export const WEIGHT_COUNT = (INPUTS + 1) * HIDDEN + (HIDDEN + 1) * OUTPUTS;
export const MAX_GENOMES = 256;
export const TRAIT_COUNT = 18;
export const PHENOTYPE_COUNT = 5;
export const INTERACTION_COUNT = PHENOTYPE_COUNT * PHENOTYPE_COUNT;
export const PHENOTYPE_NAMES = Object.freeze(['A', 'B', 'C', 'D', 'E']);

// A cyclic, partly reciprocal interaction field gives neighbouring phenotypes
// reasons to assemble while making non-neighbours less compatible. The matrix
// is only a starting point: each lineage inherits and mutates its own response.
const BASE_INTERACTIONS = Object.freeze([
  [ 0.18,  0.82, -0.58,  0.16,  0.62],
  [ 0.82,  0.12,  0.78, -0.57, -0.20],
  [-0.58,  0.78,  0.18,  0.79, -0.55],
  [ 0.16, -0.57,  0.79,  0.12,  0.76],
  [ 0.62, -0.20, -0.55,  0.76,  0.18],
]);

export const POLARITY_OUTPUT = 9;

export const TRAIT = Object.freeze({
  UPTAKE: 0, DIVISION: 1, MAINTENANCE: 2, REACTION_COST: 3,
  EMISSION: 4, ADHESION: 5, DISPERSAL: 6,
  RESPIRATION: 7, STORAGE: 8, PHOTOPIGMENT: 9, LUMINESCENCE: 10,
  PREDATION: 11, MEMBRANE: 12, FLAGELLA: 13, THERMAL_OPTIMUM: 14,
  THERMAL_TOLERANCE: 15, SIGNAL_RESPONSE: 16, JUNCTION: 17,
});

export const HUNT_OUTPUT = 12;
export const STRESS_OUTPUT = 13;
export const SIGNAL_OUTPUT = 14;
export const JUNCTION_OUTPUT = 15;

export class GenomeBank {
  constructor(seed) {
    this.seed = seed >>> 0;
    this.traits = new Float32Array(MAX_GENOMES * TRAIT_COUNT);
    this.weights = new Float32Array(MAX_GENOMES * WEIGHT_COUNT);
    this.interactions = new Float32Array(MAX_GENOMES * INTERACTION_COUNT);
    this.generation = new Uint16Array(MAX_GENOMES);
    this.parent = new Int16Array(MAX_GENOMES);
    this.parent.fill(-1);
    this.parentUid = new Uint32Array(MAX_GENOMES);
    this.uid = new Uint32Array(MAX_GENOMES);
    this.active = new Uint8Array(MAX_GENOMES);
    this.reserved = new Uint8Array(MAX_GENOMES);
    this.liveCounts = new Uint32Array(MAX_GENOMES);
    this.nextUid = 1;
  }

  _seedGenome(id, rng, parent = -1, generation = 0) {
    const t = id * TRAIT_COUNT;
    this.traits[t + TRAIT.UPTAKE] = 1.02 + rng() * 0.42;
    this.traits[t + TRAIT.DIVISION] = 5.0 + rng() * 1.7;
    this.traits[t + TRAIT.MAINTENANCE] = 0.010 + rng() * 0.009;
    this.traits[t + TRAIT.REACTION_COST] = 0.0006 + rng() * 0.0022;
    this.traits[t + TRAIT.EMISSION] = 0.025 + rng() * 0.16;
    this.traits[t + TRAIT.ADHESION] = 0.28 + rng() * 0.66;
    this.traits[t + TRAIT.DISPERSAL] = 0.025 + rng() * 0.09;
    // Organelle blueprints live in the inherited genome, not in assigned
    // cell-role labels. Different lineages carry different resource trade-offs.
    this.traits[t + TRAIT.RESPIRATION] = 0.18 + rng() * 0.78;
    this.traits[t + TRAIT.STORAGE] = 0.02 + rng() * 0.93;
    this.traits[t + TRAIT.PHOTOPIGMENT] = 0.02 + rng() * 0.93;
    this.traits[t + TRAIT.LUMINESCENCE] = rng() * 0.72;
    // These are continuous strategies, not predefined predator/herbivore
    // classes. Selection acts on their trade-offs after random founder spread.
    // Stratified founder prior: the initial pool spans a broad continuous
    // spectrum so every world can discover hunting and non-hunting strategies,
    // without assigning a fixed predator class or a cell job.
    const predationQuantile = id < PHENOTYPE_COUNT ? (id + rng()) / PHENOTYPE_COUNT : rng();
    this.traits[t + TRAIT.PREDATION] = 0.02 + Math.pow(predationQuantile, 1.35) * 0.82;
    this.traits[t + TRAIT.MEMBRANE] = 0.18 + rng() * 0.78;
    this.traits[t + TRAIT.FLAGELLA] = 0.04 + rng() * 0.94;
    this.traits[t + TRAIT.THERMAL_OPTIMUM] = 10 + rng() * 28;
    this.traits[t + TRAIT.THERMAL_TOLERANCE] = 0.08 + rng() * 0.9;
    // Signed receptor preference: positive cells swim toward this shared
    // extracellular cue; negative cells avoid it. Magnitude sets sensitivity.
    this.traits[t + TRAIT.SIGNAL_RESPONSE] = (rng() * 2 - 1) * 0.9;
    // Connexin-like capacity. This is a quantitative investment: it only
    // creates useful tissue links when neighbouring cells also express them.
    this.traits[t + TRAIT.JUNCTION] = 0.12 + rng() * 0.82;

    const interactionBase = id * INTERACTION_COUNT;
    // Each lineage receives an independently permuted, asymmetric response
    // matrix. The old founders were only cyclic row rotations of one matrix,
    // and every matrix had a +0.18 global mean: initially-uniform cells were
    // therefore biased toward attracting almost every neighbour. Permute both
    // axes and recenter each matrix to zero mean so bonds are selective rather
    // than a universal default. Mutations can then move the balance over time.
    const rowOrder = Uint8Array.from({ length: PHENOTYPE_COUNT }, (_, i) => i);
    const columnOrder = Uint8Array.from({ length: PHENOTYPE_COUNT }, (_, i) => i);
    for (let i = PHENOTYPE_COUNT - 1; i > 0; i -= 1) {
      let j = Math.floor(rng() * (i + 1));
      let value = rowOrder[i]; rowOrder[i] = rowOrder[j]; rowOrder[j] = value;
      j = Math.floor(rng() * (i + 1));
      value = columnOrder[i]; columnOrder[i] = columnOrder[j]; columnOrder[j] = value;
    }
    const matrix = new Float32Array(INTERACTION_COUNT);
    let matrixMean = 0;
    for (let own = 0; own < PHENOTYPE_COUNT; own += 1) {
      const baseRow = BASE_INTERACTIONS[rowOrder[own]];
      for (let other = 0; other < PHENOTYPE_COUNT; other += 1) {
        const index = own * PHENOTYPE_COUNT + other;
        matrix[index] = baseRow[columnOrder[other]] + (rng() - 0.5) * 0.22;
        matrixMean += matrix[index];
      }
    }
    matrixMean /= INTERACTION_COUNT;
    for (let i = 0; i < INTERACTION_COUNT; i += 1) {
      this.interactions[interactionBase + i] = clamp(matrix[i] - matrixMean, -1, 1);
    }

    const base = id * WEIGHT_COUNT;
    for (let i = 0; i < WEIGHT_COUNT; i += 1) {
      this.weights[base + i] = (rng() - 0.5) * 0.5;
    }

    // Weak, randomly signed routes from neighbour composition into phenotype
    // expression. No channel has a hard-coded biological job.
    const firstLayer = base;
    const outputLayer = base + (INPUTS + 1) * HIDDEN;
    for (let k = 0; k < PHENOTYPE_COUNT; k += 1) {
      const hidden = k;
      const hiddenBase = firstLayer + hidden * (INPUTS + 1);
      // A shared morphogen pair (the two local chemical concentrations) gives
      // the same genome positional information. Random signed weights decide
      // how that gradient is interpreted by this lineage.
      this.weights[hiddenBase + 2] += (rng() - 0.5) * 2.8;
      this.weights[hiddenBase + 3] += (rng() - 0.5) * 2.8;
      // Signal concentration is a deliberately strong regulatory input; the
      // signed inherited receptor trait controls direct chemotactic behaviour.
      this.weights[hiddenBase + 4] += (rng() - 0.5) * 3.2;
      // Mechanical shear and contact density provide tissue context to every
      // lineage's developmental circuit.
      this.weights[hiddenBase + 17] += (rng() - 0.5) * 1.8;
      this.weights[hiddenBase + 18] += (rng() - 0.5) * 2.2;
      // Two heritable inputs carry slowly changing developmental memory.
      this.weights[hiddenBase + 11] += (rng() - 0.5) * 1.8;
      this.weights[hiddenBase + 12] += (rng() - 0.5) * 1.8;
      this.weights[hiddenBase + 13] += (rng() - 0.5) * 1.25;
      this.weights[hiddenBase + 14] += (rng() - 0.5) * 1.25;
      this.weights[hiddenBase + 15] += (rng() - 0.5) * 1.25;
      this.weights[hiddenBase + 16] += (rng() - 0.5) * 1.25;
      this.weights[hiddenBase + 6 + k] += (rng() - 0.5) * 2.0;
      this.weights[outputLayer + k * (HIDDEN + 1) + hidden] += 1.65 + rng() * 0.55;
    }
    // Polarity is an active, heritable front/back bias. It is not a job:
    // every expressed state can use it to modulate contact along cell heading.
    const polarityOutputBase = outputLayer + POLARITY_OUTPUT * (HIDDEN + 1);
    for (let h = 0; h < HIDDEN; h += 1) {
      this.weights[polarityOutputBase + h] += (rng() - 0.5) * 2.4;
    }
    for (const output of [HUNT_OUTPUT, STRESS_OUTPUT, SIGNAL_OUTPUT]) {
      const outputBase = outputLayer + output * (HIDDEN + 1);
      for (let h = 0; h < HIDDEN; h += 1) this.weights[outputBase + h] += (rng() - 0.5) * (output === SIGNAL_OUTPUT ? 1.4 : 0.9);
    }
    // A dedicated mechanosensitive hidden route controls junction expression.
    // Sparse routing keeps this one developmental response from silently
    // becoming a fixed role or overwhelming the other circuit outputs.
    const tissueHidden = HIDDEN - 1;
    const tissueHiddenBase = firstLayer + tissueHidden * (INPUTS + 1);
    this.weights[tissueHiddenBase + 5] = 0.20;
    this.weights[tissueHiddenBase + 17] = 0.50;
    this.weights[tissueHiddenBase + 18] = 1.25;
    this.weights[tissueHiddenBase + 19] = 0.45;
    this.weights[tissueHiddenBase + INPUTS] = 0.75;
    const junctionOutputBase = outputLayer + JUNCTION_OUTPUT * (HIDDEN + 1);
    for (let h = 0; h < HIDDEN; h += 1) this.weights[junctionOutputBase + h] = 0;
    this.weights[junctionOutputBase + tissueHidden] = 1.65;
    this.weights[junctionOutputBase + HIDDEN] = -0.08;

    this.generation[id] = generation;
    this.parent[id] = parent;
    this.uid[id] = this.nextUid++;
    this.parentUid[id] = parent >= 0 ? this.uid[parent] : 0;
    this.active[id] = 1;
    return id;
  }

  createFounders(count = PHENOTYPE_COUNT) {
    const rng = createRng(this.seed ^ 0xA341316C);
    const ids = [];
    for (let i = 0; i < count; i += 1) ids.push(this._seedGenome(i, rng));
    return ids;
  }

  beginTick(genomeIds) {
    this.liveCounts.fill(0);
    this.reserved.fill(0);
    for (let i = 0; i < genomeIds.length; i += 1) {
      const id = genomeIds[i];
      if (id >= 0) this.liveCounts[id] += 1;
    }
    for (let i = 0; i < MAX_GENOMES; i += 1) {
      this.active[i] = this.liveCounts[i] > 0 ? 1 : 0;
    }
  }

  mutate(parentId, rng, mutationRate) {
    let slot = -1;
    for (let i = 0; i < MAX_GENOMES; i += 1) {
      if (this.liveCounts[i] === 0 && this.reserved[i] === 0) {
        slot = i;
        break;
      }
    }
    if (slot < 0) return parentId;

    this.reserved[slot] = 1;
    this.active[slot] = 1;
    const sourceTrait = parentId * TRAIT_COUNT;
    const targetTrait = slot * TRAIT_COUNT;
    const sourceWeight = parentId * WEIGHT_COUNT;
    const targetWeight = slot * WEIGHT_COUNT;
    this.traits.set(this.traits.subarray(sourceTrait, sourceTrait + TRAIT_COUNT), targetTrait);
    this.weights.set(this.weights.subarray(sourceWeight, sourceWeight + WEIGHT_COUNT), targetWeight);
    const sourceInteractions = parentId * INTERACTION_COUNT;
    const targetInteractions = slot * INTERACTION_COUNT;
    this.interactions.set(this.interactions.subarray(sourceInteractions, sourceInteractions + INTERACTION_COUNT), targetInteractions);

    for (let i = 0; i < TRAIT_COUNT; i += 1) {
      if (rng() < mutationRate) {
        const sigma = i === TRAIT.DIVISION ? 0.24
          : i === TRAIT.ADHESION ? 0.11
            : i === TRAIT.DISPERSAL ? 0.012
              : i === TRAIT.THERMAL_OPTIMUM ? 1.6
                : i === TRAIT.THERMAL_TOLERANCE ? 0.09
                : i === TRAIT.SIGNAL_RESPONSE ? 0.16
                : i === TRAIT.JUNCTION ? 0.10
                  : i >= TRAIT.PREDATION ? 0.12
                    : i >= TRAIT.RESPIRATION ? 0.10 : 0.075;
        this.traits[targetTrait + i] += (rng() * 2 - 1) * sigma;
      }
    }
    this.traits[targetTrait + TRAIT.UPTAKE] = clamp(this.traits[targetTrait + TRAIT.UPTAKE], 0.35, 1.8);
    this.traits[targetTrait + TRAIT.DIVISION] = clamp(this.traits[targetTrait + TRAIT.DIVISION], 3.2, 9.5);
    this.traits[targetTrait + TRAIT.MAINTENANCE] = clamp(this.traits[targetTrait + TRAIT.MAINTENANCE], 0.008, 0.085);
    this.traits[targetTrait + TRAIT.REACTION_COST] = clamp(this.traits[targetTrait + TRAIT.REACTION_COST], 0.0001, 0.02);
    this.traits[targetTrait + TRAIT.EMISSION] = clamp(this.traits[targetTrait + TRAIT.EMISSION], 0, 0.45);
    this.traits[targetTrait + TRAIT.ADHESION] = clamp(this.traits[targetTrait + TRAIT.ADHESION], 0.08, 1);
    this.traits[targetTrait + TRAIT.DISPERSAL] = clamp(this.traits[targetTrait + TRAIT.DISPERSAL], 0.001, 0.16);
    for (let i = TRAIT.RESPIRATION; i <= TRAIT.THERMAL_TOLERANCE; i += 1) {
      const maximum = i === TRAIT.THERMAL_OPTIMUM ? 40 : 1;
      const minimum = i === TRAIT.THERMAL_OPTIMUM ? 4 : 0;
      this.traits[targetTrait + i] = clamp(this.traits[targetTrait + i], minimum, maximum);
    }
    this.traits[targetTrait + TRAIT.SIGNAL_RESPONSE] = clamp(
      this.traits[targetTrait + TRAIT.SIGNAL_RESPONSE], -1, 1,
    );
    this.traits[targetTrait + TRAIT.JUNCTION] = clamp(this.traits[targetTrait + TRAIT.JUNCTION], 0, 1);

    for (let i = 0; i < WEIGHT_COUNT; i += 1) {
      if (rng() < mutationRate * 2.2) this.weights[targetWeight + i] += (rng() * 2 - 1) * 0.22;
      this.weights[targetWeight + i] = clamp(this.weights[targetWeight + i], -2.8, 2.8);
    }
    for (let k = 0; k < INTERACTION_COUNT; k += 1) {
      if (rng() < mutationRate * 2.4) {
        this.interactions[targetInteractions + k] = clamp(
          this.interactions[targetInteractions + k] + (rng() * 2 - 1) * 0.25, -1, 1,
        );
      }
    }

    this.generation[slot] = Math.min(65535, this.generation[parentId] + 1);
    this.parent[slot] = parentId;
    this.uid[slot] = this.nextUid++;
    this.parentUid[slot] = this.uid[parentId];
    return slot;
  }

  evaluate(id, inputs, hidden, values) {
    const w = this.weights;
    let cursor = id * WEIGHT_COUNT;
    for (let h = 0; h < HIDDEN; h += 1) {
      let sum = w[cursor + INPUTS];
      for (let k = 0; k < INPUTS; k += 1) sum += w[cursor + k] * inputs[k];
      hidden[h] = Math.tanh(sum);
      cursor += INPUTS + 1;
    }
    for (let o = 0; o < OUTPUTS; o += 1) {
      let sum = w[cursor + HIDDEN];
      for (let h = 0; h < HIDDEN; h += 1) sum += w[cursor + h] * hidden[h];
      values[o] = Math.tanh(sum);
      cursor += HIDDEN + 1;
    }
  }

  getInfo(id) {
    if (id < 0 || id >= MAX_GENOMES || !this.active[id]) return null;
    const t = id * TRAIT_COUNT;
    const w = id * WEIGHT_COUNT;
    return {
      slot: id,
      uid: this.uid[id],
      generation: this.generation[id],
      parentUid: this.parentUid[id] || null,
      population: this.liveCounts[id],
      traits: {
        uptake: this.traits[t + TRAIT.UPTAKE],
        divisionThreshold: this.traits[t + TRAIT.DIVISION],
        maintenance: this.traits[t + TRAIT.MAINTENANCE],
        reactionCost: this.traits[t + TRAIT.REACTION_COST],
        signalEmission: this.traits[t + TRAIT.EMISSION],
        adhesion: this.traits[t + TRAIT.ADHESION],
        dispersal: this.traits[t + TRAIT.DISPERSAL],
        respiration: this.traits[t + TRAIT.RESPIRATION],
        respirationComplexes: 1 + Math.round(this.traits[t + TRAIT.RESPIRATION] * 11),
        storage: this.traits[t + TRAIT.STORAGE],
        storageGranules: Math.round(this.traits[t + TRAIT.STORAGE] * 8),
        photopigment: this.traits[t + TRAIT.PHOTOPIGMENT],
        photopigmentComplexes: Math.round(this.traits[t + TRAIT.PHOTOPIGMENT] * 8),
        luminescence: this.traits[t + TRAIT.LUMINESCENCE],
        predation: this.traits[t + TRAIT.PREDATION],
        membraneStrength: this.traits[t + TRAIT.MEMBRANE],
        flagella: this.traits[t + TRAIT.FLAGELLA],
        flagellaCount: this.traits[t + TRAIT.FLAGELLA] > 0.16 ? 1 + Math.round(this.traits[t + TRAIT.FLAGELLA] * 4) : 0,
        thermalOptimum: this.traits[t + TRAIT.THERMAL_OPTIMUM],
        thermalTolerance: this.traits[t + TRAIT.THERMAL_TOLERANCE],
        signalResponse: this.traits[t + TRAIT.SIGNAL_RESPONSE],
        gapJunction: this.traits[t + TRAIT.JUNCTION],
      },
      interactions: Array.from({ length: PHENOTYPE_COUNT }, (_, own) => Array.from(this.interactions.subarray(id * INTERACTION_COUNT + own * PHENOTYPE_COUNT, id * INTERACTION_COUNT + (own + 1) * PHENOTYPE_COUNT))),
      sampleWeights: Array.from(this.weights.subarray(w, w + Math.min(12, WEIGHT_COUNT))),
    };
  }
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}
