import { createRng } from './rng.js';

export const INPUTS = 6;
export const HIDDEN = 4;
export const OUTPUTS = 3;
export const WEIGHT_COUNT = (INPUTS + 1) * HIDDEN + (HIDDEN + 1) * OUTPUTS;
export const MAX_GENOMES = 256;
export const TRAIT_COUNT = 7;

const TRAIT = Object.freeze({ UPTAKE: 0, DIVISION: 1, MAINTENANCE: 2, REACTION_COST: 3, EMISSION: 4, ADHESION: 5, DISPERSAL: 6 });

export class GenomeBank {
  constructor(seed) {
    this.seed = seed >>> 0;
    this.traits = new Float32Array(MAX_GENOMES * TRAIT_COUNT);
    this.weights = new Float32Array(MAX_GENOMES * WEIGHT_COUNT);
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

  _trait(id, trait) { return this.traits[id * TRAIT_COUNT + trait]; }
  trait(id, trait) { return this._trait(id, trait); }

  _seedGenome(id, rng, parent = -1, generation = 0) {
    const t = id * TRAIT_COUNT;
    this.traits[t + TRAIT.UPTAKE] = 0.82 + rng() * 0.36;
    this.traits[t + TRAIT.DIVISION] = 5.2 + rng() * 1.2;
    this.traits[t + TRAIT.MAINTENANCE] = 0.034 + rng() * 0.012;
    this.traits[t + TRAIT.REACTION_COST] = 0.0015 + rng() * 0.004;
    this.traits[t + TRAIT.EMISSION] = 0.035 + rng() * 0.13;
    this.traits[t + TRAIT.ADHESION] = 0.38 + rng() * 0.5;
    this.traits[t + TRAIT.DISPERSAL] = 0.045 + rng() * 0.055;

    const base = id * WEIGHT_COUNT;
    for (let i = 0; i < WEIGHT_COUNT; i += 1) this.weights[base + i] = (rng() - 0.5) * 0.22;
    // Slightly bias the initial network toward stable internal chemistry.
    const outputBase = base + (INPUTS + 1) * HIDDEN;
    this.weights[outputBase + HIDDEN] *= 0.3;
    this.weights[outputBase + HIDDEN + 1] *= 0.3;

    this.generation[id] = generation;
    this.parent[id] = parent;
    this.uid[id] = this.nextUid++;
    this.parentUid[id] = parent >= 0 ? this.uid[parent] : 0;
    this.active[id] = 1;
    return id;
  }

  createFounders(count = 4) {
    const rng = createRng(this.seed ^ 0xA341316C);
    const ids = [];
    for (let i = 0; i < count; i += 1) ids.push(this._seedGenome(i, rng));
    return ids;
  }

  beginTick(genotypeGrid) {
    this.liveCounts.fill(0);
    this.reserved.fill(0);
    for (let i = 0; i < genotypeGrid.length; i += 1) {
      const id = genotypeGrid[i];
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

    for (let i = 0; i < TRAIT_COUNT; i += 1) {
      if (rng() < mutationRate) {
        const sigma = i === TRAIT.DIVISION ? 0.22 : i === TRAIT.ADHESION ? 0.10 : i === TRAIT.DISPERSAL ? 0.009 : 0.075;
        this.traits[targetTrait + i] += (rng() * 2 - 1) * sigma;
      }
    }
    this.traits[targetTrait + TRAIT.UPTAKE] = clamp(this.traits[targetTrait + TRAIT.UPTAKE], 0.45, 1.65);
    this.traits[targetTrait + TRAIT.DIVISION] = clamp(this.traits[targetTrait + TRAIT.DIVISION], 3.5, 9.5);
    this.traits[targetTrait + TRAIT.MAINTENANCE] = clamp(this.traits[targetTrait + TRAIT.MAINTENANCE], 0.018, 0.09);
    this.traits[targetTrait + TRAIT.REACTION_COST] = clamp(this.traits[targetTrait + TRAIT.REACTION_COST], 0.0002, 0.018);
    this.traits[targetTrait + TRAIT.EMISSION] = clamp(this.traits[targetTrait + TRAIT.EMISSION], 0, 0.4);
    this.traits[targetTrait + TRAIT.ADHESION] = clamp(this.traits[targetTrait + TRAIT.ADHESION], 0.12, 0.98);
    this.traits[targetTrait + TRAIT.DISPERSAL] = clamp(this.traits[targetTrait + TRAIT.DISPERSAL], 0.002, 0.12);

    for (let i = 0; i < WEIGHT_COUNT; i += 1) {
      if (rng() < mutationRate * 2.8) this.weights[targetWeight + i] += (rng() * 2 - 1) * 0.24;
      this.weights[targetWeight + i] = clamp(this.weights[targetWeight + i], -2.5, 2.5);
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
      },
      sampleWeights: Array.from(this.weights.subarray(w, w + 8)),
    };
  }
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}
