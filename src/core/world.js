import { createRng, hashCell, mix32, normalizeSeed } from './rng.js';
import { GenomeBank, MAX_GENOMES } from './genetics.js';

export const DEFAULT_WIDTH = 112;
export const DEFAULT_HEIGHT = 80;
export const MAX_WIDTH = 128;
export const MAX_HEIGHT = 96;

export const WORLD_PROFILES = Object.freeze({
  BLOOM: Object.freeze({ label: 'Bloom', subtitle: 'Мягкая диффузия · равномерное питание', neighborhood: 'moore', topology: 'torus', nutrientDiffusion: 0.15, nutrientDecay: 0.0025, signalDiffusion: 0.11, signalDecay: 0.13, regeneration: 0.0040, uptakeRate: 0.0115, energyYield: 11.6, reactionRate: 0.025, mutationRate: 0.018, distribution: 'uniform', feedback: 0, crowdingCost: 0.035 }),
  OASIS: Object.freeze({ label: 'Oasis', subtitle: 'Оазисы · слабая диффузия · локальная конкуренция', neighborhood: 'vonNeumann', topology: 'bounded', nutrientDiffusion: 0.045, nutrientDecay: 0.0035, signalDiffusion: 0.07, signalDecay: 0.19, regeneration: 0.0021, uptakeRate: 0.0130, energyYield: 12.4, reactionRate: 0.022, mutationRate: 0.022, distribution: 'oasis', feedback: 0, crowdingCost: 0.025 }),
  TIDAL: Object.freeze({ label: 'Tidal', subtitle: 'Пульсирующий поток ресурсов · шестиугольная окрестность', neighborhood: 'hex', topology: 'torus', nutrientDiffusion: 0.105, nutrientDecay: 0.008, signalDiffusion: 0.17, signalDecay: 0.10, regeneration: 0.0048, uptakeRate: 0.0105, energyYield: 11.0, reactionRate: 0.028, mutationRate: 0.019, distribution: 'tidal', feedback: 0, crowdingCost: 0.05 }),
  RELAY: Object.freeze({ label: 'Relay', subtitle: 'Сигнальная обратная связь · ресурсы следуют за активностью', neighborhood: 'moore', topology: 'torus', nutrientDiffusion: 0.085, nutrientDecay: 0.004, signalDiffusion: 0.34, signalDecay: 0.035, regeneration: 0.0019, uptakeRate: 0.0110, energyYield: 11.8, reactionRate: 0.032, mutationRate: 0.024, distribution: 'relay', feedback: 0.0048, crowdingCost: 0.025 }),
});

const MOORE = [[-1,-1],[0,-1],[1,-1],[-1,0],[1,0],[-1,1],[0,1],[1,1]];
const VON_NEUMANN = [[0,-1],[-1,0],[1,0],[0,1]];
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export class XenosWorld {
  constructor(options = {}) {
    this.seed = normalizeSeed(options.seed ?? 1);
    this.width = clamp(Math.floor(options.width ?? DEFAULT_WIDTH), 24, MAX_WIDTH);
    this.height = clamp(Math.floor(options.height ?? DEFAULT_HEIGHT), 24, MAX_HEIGHT);
    this.profileKey = WORLD_PROFILES[options.profile] ? options.profile : 'BLOOM';
    this.profile = WORLD_PROFILES[this.profileKey];
    this.mode = options.mode === 'directed' ? 'directed' : 'natural';
    this.modeHistory = [{ tick: 0, mode: this.mode }];
    this.size = this.width * this.height;
    this.tick = 0;
    this.totalBirths = 0;
    this.totalDeaths = 0;
    this.mutationRate = clamp(options.mutationRate ?? this.profile.mutationRate, 0, 0.2);

    this.genotype = new Int16Array(this.size); this.genotype.fill(-1);
    this.nextGenotype = new Int16Array(this.size);
    this.energy = new Float32Array(this.size); this.nextEnergy = new Float32Array(this.size);
    this.chemA = new Float32Array(this.size); this.nextChemA = new Float32Array(this.size);
    this.chemB = new Float32Array(this.size); this.nextChemB = new Float32Array(this.size);
    this.nutrient = new Float32Array(this.size); this.nextNutrient = new Float32Array(this.size);
    this.signal = new Float32Array(this.size); this.nextSignal = new Float32Array(this.size);
    this.consumed = new Float32Array(this.size);
    this.emission = new Float32Array(this.size);
    this.winner = new Int32Array(this.size);
    this.winnerPriority = new Uint32Array(this.size);
    this.sourceProfile = new Float32Array(this.size);
    this.targetMask = new Uint8Array(this.size);
    this.oases = [];
    this.inputs = new Float32Array(6);
    this.hidden = new Float32Array(4);
    this.outputs = new Float32Array(3);
    this.rng = createRng(this.seed ^ 0xC8013EA4);
    this.bank = new GenomeBank(this.seed);

    this._buildNeighborhood();
    this._buildWorldGenome(options);
    this._initializeFields();
    this._seedOrganisms();
  }

  _buildNeighborhood() {
    this.neighbors = new Int32Array(this.size * 8);
    this.neighborCount = new Uint8Array(this.size);
    for (let y = 0; y < this.height; y += 1) {
      for (let x = 0; x < this.width; x += 1) {
        const index = y * this.width + x;
        let count = 0;
        const list = this.profile.neighborhood === 'vonNeumann' ? VON_NEUMANN
          : this.profile.neighborhood === 'hex'
            ? ((y & 1) === 0 ? [[-1,0],[1,0],[-1,-1],[0,-1],[-1,1],[0,1]] : [[-1,0],[1,0],[0,-1],[1,-1],[0,1],[1,1]])
            : MOORE;
        for (let k = 0; k < list.length; k += 1) {
          let nx = x + list[k][0];
          let ny = y + list[k][1];
          if (this.profile.topology === 'torus') {
            nx = (nx + this.width) % this.width;
            ny = (ny + this.height) % this.height;
          } else if (nx < 0 || nx >= this.width || ny < 0 || ny >= this.height) continue;
          const neighbor = ny * this.width + nx;
          if (neighbor !== index) this.neighbors[index * 8 + count++] = neighbor;
        }
        this.neighborCount[index] = count;
      }
    }
  }

  _buildWorldGenome(options = {}) {
    const rng = createRng(this.seed ^ 0xAD90777D);
    this.worldGenome = {
      seed: this.seed, profile: this.profileKey, topology: this.profile.topology,
      neighborhood: this.profile.neighborhood,
      nutrientDiffusion: this.profile.nutrientDiffusion * (0.88 + rng() * 0.24),
      nutrientDecay: this.profile.nutrientDecay * (0.85 + rng() * 0.3),
      signalDiffusion: this.profile.signalDiffusion * (0.88 + rng() * 0.24),
      signalDecay: this.profile.signalDecay * (0.85 + rng() * 0.3),
      regeneration: this.profile.regeneration * (0.88 + rng() * 0.24),
      mutationRate: this.mutationRate, resourceLaw: this.profile.distribution,
      signalFeedback: this.profile.feedback,
      signalSensitivity: 24 * (0.9 + rng() * 0.2),
      emissionScale: 1.2 * (0.9 + rng() * 0.2),
      signalEnergyCost: 0.06,
      crowdingCost: this.profile.crowdingCost * (0.88 + rng() * 0.24),
    };
    if (options.crowdingCost !== undefined) this.worldGenome.crowdingCost = clamp(options.crowdingCost, 0, 0.2);
    if (this.profile.distribution === 'oasis') {
      for (let i = 0; i < 4; i += 1) this.oases.push({
        x: Math.floor((0.12 + rng() * 0.76) * this.width),
        y: Math.floor((0.12 + rng() * 0.76) * this.height),
        radius: 5 + rng() * 8,
      });
    }
    this.target = { x: Math.floor(this.width * 0.76), y: Math.floor(this.height * 0.5), rx: Math.max(8, Math.floor(this.width * 0.14)), ry: Math.max(7, Math.floor(this.height * 0.22)) };
  }

  _initializeFields() {
    const rng = createRng(this.seed ^ 0xB5297A4D);
    for (let y = 0; y < this.height; y += 1) {
      for (let x = 0; x < this.width; x += 1) {
        const i = y * this.width + x;
        const nx = x / this.width;
        const ny = y / this.height;
        const noise = rng();
        let resource = 0.45;
        let source = 1;
        if (this.profile.distribution === 'uniform') {
          resource = 0.42 + noise * 0.35; source = 0.88 + noise * 0.24;
        } else if (this.profile.distribution === 'oasis') {
          let oasis = 0;
          for (let k = 0; k < this.oases.length; k += 1) {
            const dx = x - this.oases[k].x; const dy = y - this.oases[k].y; const radius = this.oases[k].radius;
            oasis = Math.max(oasis, Math.exp(-(dx * dx + dy * dy) / (radius * radius * 1.8)));
          }
          resource = 0.025 + oasis * 0.95 + noise * 0.035; source = 0.1 + oasis * 2.8;
        } else if (this.profile.distribution === 'tidal') {
          const band = 0.5 + 0.5 * Math.sin(nx * Math.PI * 4 + ny * Math.PI * 1.5);
          resource = 0.24 + band * 0.42 + noise * 0.08; source = 0.5 + band * 1.25;
        } else {
          const lattice = 0.5 + 0.5 * Math.sin(nx * 17 + Math.sin(ny * 9) * 2) * Math.cos(ny * 15);
          resource = 0.14 + lattice * 0.42 + noise * 0.08; source = 0.55 + lattice * 1.15;
        }
        const dx = (x - this.target.x) / this.target.rx;
        const dy = (y - this.target.y) / this.target.ry;
        this.targetMask[i] = dx * dx + dy * dy <= 1 ? 1 : 0;
        this.sourceProfile[i] = source;
        this.nutrient[i] = clamp(resource, 0, 1.25);
      }
    }
  }

  _seedOrganisms() {
    const founders = this.bank.createFounders(4);
    const centers = [[0.42,0.44],[0.58,0.44],[0.42,0.56],[0.58,0.56]];
    let planted = 0;
    for (let g = 0; g < founders.length; g += 1) {
      const cx = Math.floor(centers[g][0] * this.width);
      const cy = Math.floor(centers[g][1] * this.height);
      for (let oy = -2; oy <= 2; oy += 1) for (let ox = -2; ox <= 2; ox += 1) {
        if (ox * ox + oy * oy > 5) continue;
        const x = cx + ox; const y = cy + oy;
        if (x < 0 || x >= this.width || y < 0 || y >= this.height) continue;
        const i = y * this.width + x;
        if (this.genotype[i] >= 0) continue;
        this.genotype[i] = founders[g];
        this.energy[i] = 3.4 + this.rng() * 0.5;
        this.chemA[i] = 0.36 + this.rng() * 0.18;
        this.chemB[i] = 0.12 + this.rng() * 0.12;
        planted += 1;
      }
    }
    this.initialPopulation = planted;
    this.population = planted;
    this.bank.beginTick(this.genotype);
  }

  setMode(mode) {
    const nextMode = mode === 'directed' ? 'directed' : 'natural';
    if (nextMode === this.mode) return;
    this.mode = nextMode;
    this.modeHistory.push({ tick: this.tick, mode: nextMode });
  }

  _resourceSource(index) {
    let source = this.worldGenome.regeneration * this.sourceProfile[index];
    if (this.profile.distribution === 'tidal') {
      const phase = (this.tick % 280) / 280;
      source *= 0.18 + 0.82 * (0.5 + 0.5 * Math.sin(phase * Math.PI * 2 - Math.PI / 2));
    } else if (this.profile.distribution === 'relay') {
      source += this.signal[index] * this.worldGenome.signalFeedback;
    }
    if (this.mode === 'directed') source *= this.targetMask[index] ? 2.1 : 0.48;
    return source;
  }

  step() {
    const n = this.size;
    const oldType = this.genotype;
    const oldEnergy = this.energy;
    const oldA = this.chemA;
    const oldB = this.chemB;
    const oldNutrient = this.nutrient;
    const oldSignal = this.signal;
    const nextType = this.nextGenotype;
    const nextEnergy = this.nextEnergy;
    const nextA = this.nextChemA;
    const nextB = this.nextChemB;
    const neighbors = this.neighbors;
    const neighborCount = this.neighborCount;
    const bank = this.bank;

    bank.beginTick(oldType);
    nextType.fill(-1);
    this.consumed.fill(0);
    this.emission.fill(0);
    this.winner.fill(-1);
    this.winnerPriority.fill(0xffffffff);

    let survivors = 0;
    let deaths = 0;
    const inputs = this.inputs;
    const hidden = this.hidden;
    const outputs = this.outputs;

    for (let i = 0; i < n; i += 1) {
      const genomeId = oldType[i];
      if (genomeId < 0) continue;
      const start = i * 8;
      const count = neighborCount[i];
      let occupied = 0;
      let signalSum = 0;
      for (let k = 0; k < count; k += 1) {
        const neighbor = neighbors[start + k];
        if (oldType[neighbor] >= 0) occupied += 1;
        signalSum += oldSignal[neighbor];
      }
      const density = count > 0 ? occupied / count : 0;
      const localSignal = count > 0 ? signalSum / count : 0;
      const traitBase = genomeId * 5;
      const uptakeTrait = bank.traits[traitBase];
      const divisionThreshold = bank.traits[traitBase + 1];
      const maintenance = bank.traits[traitBase + 2];
      const reactionCost = bank.traits[traitBase + 3];
      const emissionTrait = bank.traits[traitBase + 4];

      inputs[0] = clamp(oldEnergy[i] / (divisionThreshold * 1.5), 0, 1) * 2 - 1;
      inputs[1] = clamp(oldNutrient[i], 0, 1) * 2 - 1;
      inputs[2] = oldA[i] * 2 - 1;
      inputs[3] = oldB[i] * 2 - 1;
      inputs[4] = clamp(localSignal * this.worldGenome.signalSensitivity, 0, 1) * 2 - 1;
      inputs[5] = density * 2 - 1;
      bank.evaluate(genomeId, inputs, hidden, outputs);

      const a = clamp(oldA[i] + outputs[0] * this.profile.reactionRate, 0, 1);
      const b = clamp(oldB[i] + outputs[1] * this.profile.reactionRate, 0, 1);
      const uptakeCapacity = this.profile.uptakeRate * uptakeTrait * (0.78 + 0.68 * a) / (0.82 + 0.58 * b);
      const uptake = Math.min(oldNutrient[i], uptakeCapacity);
      const crowdingPenalty = this.worldGenome.crowdingCost * density * density;
      const energy = oldEnergy[i] + uptake * this.profile.energyYield - maintenance - crowdingPenalty
        - (Math.abs(outputs[0]) + Math.abs(outputs[1])) * reactionCost
        - this.emission[i] * this.worldGenome.signalEnergyCost;
      this.consumed[i] = uptake;
      this.emission[i] = Math.max(0, outputs[2]) * emissionTrait * this.worldGenome.emissionScale;

      if (energy <= 0.015) {
        deaths += 1;
        continue;
      }
      nextType[i] = genomeId;
      nextEnergy[i] = Math.min(energy, divisionThreshold * 1.7);
      nextA[i] = a;
      nextB[i] = b;
      survivors += 1;

      if (energy < divisionThreshold || count === 0) continue;
      const offset = hashCell(this.seed, this.tick, i, 0x68bc21eb) % count;
      let target = -1;
      for (let attempt = 0; attempt < count; attempt += 1) {
        const neighbor = neighbors[start + ((offset + attempt) % count)];
        if (oldType[neighbor] < 0 && nextType[neighbor] < 0) {
          target = neighbor;
          break;
        }
      }
      if (target < 0) continue;
      const priority = hashCell(this.seed, this.tick, i, target ^ 0x02e5be93);
      if (priority < this.winnerPriority[target]) {
        this.winnerPriority[target] = priority;
        this.winner[target] = i;
      }
    }

    let births = 0;
    for (let target = 0; target < n; target += 1) {
      const parentIndex = this.winner[target];
      if (parentIndex < 0 || nextType[target] >= 0) continue;
      const parentId = nextType[parentIndex];
      if (parentId < 0) continue;
      const traitBase = parentId * 5;
      const threshold = bank.traits[traitBase + 1];
      const parentEnergy = nextEnergy[parentIndex];
      if (parentEnergy < threshold) continue;

      const mutationRoll = hashCell(this.seed, this.tick, parentIndex, target ^ 0x7f4a7c15) / 4294967296;
      let childId = parentId;
      if (mutationRoll < this.mutationRate) {
        const mutationRng = createRng(mix32(hashCell(this.seed, this.tick, parentIndex, target ^ 0x9e3779b9)));
        childId = bank.mutate(parentId, mutationRng, this.mutationRate);
      }
      const childEnergy = Math.min(1.65, parentEnergy * 0.29);
      nextEnergy[parentIndex] = Math.max(0.02, parentEnergy - childEnergy - 0.34);
      nextType[target] = childId;
      nextEnergy[target] = childEnergy;
      nextA[target] = nextA[parentIndex];
      nextB[target] = nextB[parentIndex];
      births += 1;
    }

    const nutrientNext = this.nextNutrient;
    const signalNext = this.nextSignal;
    const nutrientDiffusion = this.worldGenome.nutrientDiffusion;
    const nutrientDecay = this.worldGenome.nutrientDecay;
    const signalDiffusion = this.worldGenome.signalDiffusion;
    const signalDecay = this.worldGenome.signalDecay;
    for (let i = 0; i < n; i += 1) {
      const start = i * 8;
      const count = neighborCount[i];
      let nutrientSum = 0;
      let signalSum = 0;
      for (let k = 0; k < count; k += 1) {
        const neighbor = neighbors[start + k];
        nutrientSum += oldNutrient[neighbor];
        signalSum += oldSignal[neighbor];
      }
      const nutrientAverage = count > 0 ? nutrientSum / count : oldNutrient[i];
      const signalAverage = count > 0 ? signalSum / count : oldSignal[i];
      const nutrient = oldNutrient[i] + nutrientDiffusion * (nutrientAverage - oldNutrient[i])
        - nutrientDecay * oldNutrient[i] + this._resourceSource(i) - this.consumed[i];
      const signal = oldSignal[i] + signalDiffusion * (signalAverage - oldSignal[i])
        - signalDecay * oldSignal[i] + this.emission[i];
      nutrientNext[i] = clamp(nutrient, 0, 1.5);
      signalNext[i] = clamp(signal, 0, 1.5);
    }

    this.genotype = this.nextGenotype; this.nextGenotype = oldType;
    this.energy = this.nextEnergy; this.nextEnergy = oldEnergy;
    this.chemA = this.nextChemA; this.nextChemA = oldA;
    this.chemB = this.nextChemB; this.nextChemB = oldB;
    this.nutrient = nutrientNext; this.nextNutrient = oldNutrient;
    this.signal = signalNext; this.nextSignal = oldSignal;
    this.tick += 1;
    this.totalBirths += births;
    this.totalDeaths += deaths;
    this.lastBirths = births;
    this.lastDeaths = deaths;
    this.population = survivors + births;
    return this.population;
  }

  run(steps) {
    const count = Math.max(0, Math.floor(steps));
    for (let i = 0; i < count; i += 1) this.step();
    return this.getStats();
  }

  getStats() {
    this.bank.beginTick(this.genotype);
    let population = 0;
    let energySum = 0;
    let chemicalSum = 0;
    let targetPopulation = 0;
    for (let i = 0; i < this.size; i += 1) {
      if (this.genotype[i] < 0) continue;
      population += 1;
      energySum += this.energy[i];
      chemicalSum += this.chemA[i] + this.chemB[i];
      if (this.targetMask[i]) targetPopulation += 1;
    }
    let lineages = 0;
    let maxGeneration = 0;
    for (let i = 0; i < MAX_GENOMES; i += 1) {
      if (this.bank.liveCounts[i] > 0) {
        lineages += 1;
        maxGeneration = Math.max(maxGeneration, this.bank.generation[i]);
      }
    }
    return {
      tick: this.tick, population, lineages,
      averageEnergy: population ? energySum / population : 0,
      averageChemistry: population ? chemicalSum / (population * 2) : 0,
      births: this.totalBirths, deaths: this.totalDeaths,
      lastBirths: this.lastBirths ?? 0, lastDeaths: this.lastDeaths ?? 0,
      targetPopulation, maxGeneration, density: population / this.size,
    };
  }

  getCellInfo(x, y) {
    const cx = Math.floor(x);
    const cy = Math.floor(y);
    if (cx < 0 || cx >= this.width || cy < 0 || cy >= this.height) return null;
    const index = cy * this.width + cx;
    const genomeId = this.genotype[index];
    if (genomeId < 0) return { x: cx, y: cy, alive: false, nutrient: this.nutrient[index], signal: this.signal[index] };
    return {
      x: cx, y: cy, alive: true,
      energy: this.energy[index], chemicalA: this.chemA[index], chemicalB: this.chemB[index],
      nutrient: this.nutrient[index], signal: this.signal[index],
      genome: this.bank.getInfo(genomeId),
    };
  }

  getExperimentRecipe() {
    return {
      format: 'xenos-experiment',
      formatVersion: 1,
      simulationVersion: '0.1.0',
      config: { seed: this.seed, profile: this.profileKey, width: this.width, height: this.height, mutationRate: this.mutationRate, crowdingCost: this.worldGenome.crowdingCost, initialMode: this.modeHistory[0].mode },
      modeHistory: this.modeHistory.map((entry) => ({ tick: entry.tick, mode: entry.mode })),
      steps: this.tick,
      expectedStateHash: this.stateHash(),
      note: 'Replay by creating the config, applying mode changes at their recorded ticks, then stepping to the recorded tick count.',
    };
  }

  getWorldInfo() {
    return {
      seed: this.seed, profile: this.profile.label, subtitle: this.profile.subtitle,
      topology: this.worldGenome.topology, neighborhood: this.worldGenome.neighborhood,
      resourceLaw: this.worldGenome.resourceLaw,
      nutrientDiffusion: this.worldGenome.nutrientDiffusion,
      nutrientDecay: this.worldGenome.nutrientDecay,
      signalDiffusion: this.worldGenome.signalDiffusion,
      signalDecay: this.worldGenome.signalDecay,
      signalSensitivity: this.worldGenome.signalSensitivity,
      emissionScale: this.worldGenome.emissionScale,
      signalEnergyCost: this.worldGenome.signalEnergyCost,
      regeneration: this.worldGenome.regeneration,
      crowdingCost: this.worldGenome.crowdingCost,
      mutationRate: this.worldGenome.mutationRate,
      target: this.target, mode: this.mode,
    };
  }

  stateHash() {
    let hash = 2166136261;
    const mix = (value) => { hash ^= value >>> 0; hash = Math.imul(hash, 16777619) >>> 0; };
    mix(this.seed); mix(this.tick); mix(this.width); mix(this.height); mix(this.mode === 'directed' ? 1 : 0);
    for (let i = 0; i < this.profileKey.length; i += 1) mix(this.profileKey.charCodeAt(i));
    mix(Math.round(this.mutationRate * 1000000));
    mix(Math.round(this.worldGenome.nutrientDiffusion * 1000000));
    mix(Math.round(this.worldGenome.nutrientDecay * 1000000));
    mix(Math.round(this.worldGenome.signalDiffusion * 1000000));
    mix(Math.round(this.worldGenome.signalDecay * 1000000));
    mix(Math.round(this.worldGenome.signalSensitivity * 1000000));
    mix(Math.round(this.worldGenome.emissionScale * 1000000));
    mix(Math.round(this.worldGenome.signalEnergyCost * 1000000));
    mix(Math.round(this.worldGenome.regeneration * 1000000));
    mix(Math.round(this.worldGenome.crowdingCost * 1000000));
    for (let i = 0; i < this.size; i += 1) {
      mix(this.genotype[i] + 1);
      mix(Math.round(this.energy[i] * 10000));
      mix(Math.round(this.chemA[i] * 10000));
      mix(Math.round(this.chemB[i] * 10000));
      mix(Math.round(this.nutrient[i] * 10000));
      mix(Math.round(this.signal[i] * 10000));
    }
    this.bank.beginTick(this.genotype);
    for (let id = 0; id < MAX_GENOMES; id += 1) {
      if (this.bank.liveCounts[id] === 0) continue;
      mix(this.bank.uid[id]); mix(this.bank.generation[id]);
      const t = id * 5;
      for (let k = 0; k < 5; k += 1) mix(Math.round(this.bank.traits[t + k] * 100000));
      const w = id * 43;
      for (let k = 0; k < 43; k += 1) mix(Math.round(this.bank.weights[w + k] * 100000));
    }
    return hash.toString(16).padStart(8, '0');
  }
}
