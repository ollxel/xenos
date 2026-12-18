import { createRng, hashCell, mix32, normalizeSeed } from './rng.js';
import {
  GenomeBank, MAX_GENOMES, TRAIT_COUNT, PHENOTYPE_COUNT, PHENOTYPE_NAMES,
  INPUTS, HIDDEN, OUTPUTS, WEIGHT_COUNT, INTERACTION_COUNT, POLARITY_OUTPUT,
  TRAIT, HUNT_OUTPUT, STRESS_OUTPUT, SIGNAL_OUTPUT, JUNCTION_OUTPUT,
} from './genetics.js';

export const PARTICLE_PHENOTYPES = PHENOTYPE_NAMES;
export const DEFAULT_SPACE = Object.freeze({ width: 1040, height: 700 });
export const DEFAULT_INITIAL_POPULATION = 1200;
export const MAX_PARTICLES = 12000;

const CELL_RADIUS = 4.5;
const CONTACT_DIAMETER = CELL_RADIUS * 2;
const MAX_PARTICLE_SPEED = 2.0;
const REPULSION_RADIUS = 9.5;
const INTERACTION_RADIUS = 30;
const MECHANICAL_RADIUS = 18;
// Reuse the complete force-neighbour list for contact projection. A narrower
// one-tick lookahead missed pairs pushed together by crowded contact chains.
const COLLISION_LOOKAHEAD = INTERACTION_RADIUS;
const COLLISION_LOOKAHEAD_SQ = COLLISION_LOOKAHEAD * COLLISION_LOOKAHEAD;
const CLUSTER_LINK_DISTANCE = 10.2; // near-contact adhesion graph; prevents loose crowd percolation
const PREDATION_RADIUS = 14;
const JUNCTION_RADIUS = 16.5;
const TISSUE_REST_DISTANCE = CONTACT_DIAMETER + 0.22;
const HUNTER_DISPLAY_THRESHOLD = 0.45;
const WOUND_DISPLAY_THRESHOLD = 0.05;
const SOIL_COLS = 64;
const SOIL_ROWS = 48;
const SOIL_COUNT = SOIL_COLS * SOIL_ROWS;
const HASH_CELL_SIZE = 15;
const INTERACTION_RANGE = Math.ceil(INTERACTION_RADIUS / HASH_CELL_SIZE);
const CLUSTER_RANGE = Math.ceil(CLUSTER_LINK_DISTANCE / HASH_CELL_SIZE);
const DIVISION_RANGE = 1;
const MAX_HEADING_TURN_SINE = Math.sin(0.065);
const TAU = Math.PI * 2;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const wrap = (value, extent) => ((value % extent) + extent) % extent;
const wrapAngle = (angle) => angle < 0 ? angle + TAU : angle >= TAU ? angle - TAU : angle;
const deltaWrapped = (delta, extent) => delta > extent * 0.5 ? delta - extent : delta < -extent * 0.5 ? delta + extent : delta;
const phenotypeOffset = (index) => index * PHENOTYPE_COUNT;

export const PARTICLE_PROFILES = Object.freeze({
  BLOOM: { label: 'Bloom', subtitle: 'A broad, gently varying nutrient field.', law: 'uniform', mutationRate: 0.018, regeneration: 1.0 },
  OASIS: { label: 'Oasis', subtitle: 'Separated nutrient wells create ecological niches.', law: 'oasis', mutationRate: 0.022, regeneration: 0.92 },
  TIDAL: { label: 'Tidal', subtitle: 'Moving nutrient bands reward changing local strategies.', law: 'tidal', mutationRate: 0.02, regeneration: 1.08 },
  RELAY: { label: 'Relay', subtitle: 'Interference-like resource waves and chemical signalling.', law: 'relay', mutationRate: 0.025, regeneration: 0.96 },
});

/**
 * XENOS 0.14 — tissue mechanics, homeostatic motility and contact energy sharing.
 *
 * The genome does not assign a cell role or permanent species. It encodes a
 * local regulatory circuit and quantitative ecological traits. Resource
 * patches can be depleted and regenerate; cells compete for soil chemistry,
 * light and temperature niches. Hunting, membrane defence and motility are
 * heritable continuous strategies, not predefined predator/prey roles. A
 * cell's phenotype remains a context-dependent expression vector.
 */
export class ParticleWorld {
  constructor(options = {}) {
    this.seed = normalizeSeed(options.seed ?? 424242);
    this.width = clamp(Number(options.width ?? DEFAULT_SPACE.width), 520, 10000);
    this.height = clamp(Number(options.height ?? DEFAULT_SPACE.height), 360, 10000);
    this.profileKey = PARTICLE_PROFILES[options.profile] ? options.profile : 'BLOOM';
    this.profile = PARTICLE_PROFILES[this.profileKey];
    this.mode = options.mode === 'directed' ? 'directed' : 'natural';
    this.modeHistory = [{ tick: 0, mode: this.mode }];
    this.mutationRate = clamp(options.mutationRate ?? this.profile.mutationRate, 0, 0.2);
    this.tick = 0;
    this.capacity = MAX_PARTICLES;
    this.initialPopulation = clamp(Math.floor(options.initialPopulation ?? DEFAULT_INITIAL_POPULATION), 120, this.capacity);
    this.count = 0;
    this.freeCount = 0;
    this.freeSlots = new Int32Array(this.capacity);
    this.population = 0;
    this.totalBirths = 0;
    this.totalDeaths = 0;
    this.totalMutations = 0;
    this.totalPhenotypeTransitions = 0;
    this.totalEnergyHarvested = 0;
    this.totalPredationKills = 0;
    this.totalPredationEnergy = 0;
    this.totalEnergyTransferred = 0;
    this.lastEnergyShared = 0;
    this.totalMotilityEnergySpent = 0;
    this.lastMotilityEnergySpent = 0;
    this.tissueLinks = 0;
    this.nearbyPairs = 0;
    this.clusterCount = 0;
    this.multicellularCount = 0;
    this.largestCluster = 0;
    this.rng = createRng(this.seed ^ 0xC8013EA4);
    this.bank = new GenomeBank(this.seed);

    this.x = new Float32Array(this.capacity); this.nextX = new Float32Array(this.capacity);
    this.y = new Float32Array(this.capacity); this.nextY = new Float32Array(this.capacity);
    this.vx = new Float32Array(this.capacity); this.nextVx = new Float32Array(this.capacity);
    this.vy = new Float32Array(this.capacity); this.nextVy = new Float32Array(this.capacity);
    this.fx = new Float32Array(this.capacity); this.fy = new Float32Array(this.capacity);
    this.heading = new Float32Array(this.capacity); this.nextHeading = new Float32Array(this.capacity);
    this.nextHeadingCos = new Float32Array(this.capacity);
    this.nextHeadingSin = new Float32Array(this.capacity);
    this.energy = new Float32Array(this.capacity); this.nextEnergy = new Float32Array(this.capacity);
    this.reserve = new Float32Array(this.capacity); this.nextReserve = new Float32Array(this.capacity);
    this.damage = new Float32Array(this.capacity); this.nextDamage = new Float32Array(this.capacity);
    this.attackPressure = new Float32Array(this.capacity);
    this.attackStrength = new Float32Array(this.capacity);
    this.huntX = new Float32Array(this.capacity);
    this.huntY = new Float32Array(this.capacity);
    this.attackSource = new Int32Array(this.capacity); this.attackSource.fill(-1);
    this.predationGain = new Float32Array(this.capacity);
    this.enzymeActivity = new Float32Array(this.capacity); this.nextEnzymeActivity = new Float32Array(this.capacity);
    this.temperatureAtCell = new Float32Array(this.capacity);
    this.lightAtCell = new Float32Array(this.capacity);
    this.moistureAtCell = new Float32Array(this.capacity);
    this.signal = new Float32Array(this.capacity); this.nextSignal = new Float32Array(this.capacity);
    this.chemA = new Float32Array(this.capacity); this.nextChemA = new Float32Array(this.capacity);
    this.chemB = new Float32Array(this.capacity); this.nextChemB = new Float32Array(this.capacity);
    this.memoryA = new Float32Array(this.capacity); this.nextMemoryA = new Float32Array(this.capacity);
    this.memoryB = new Float32Array(this.capacity); this.nextMemoryB = new Float32Array(this.capacity);
    this.adhesionState = new Float32Array(this.capacity); this.nextAdhesionState = new Float32Array(this.capacity);
    this.junctionState = new Float32Array(this.capacity); this.nextJunctionState = new Float32Array(this.capacity);
    this.lastEnergyTransfer = new Float32Array(this.capacity);
    this.lastMotilityCost = new Float32Array(this.capacity);
    this.tissueStrength = new Float32Array(this.capacity);
    this.motilityScale = new Float32Array(this.capacity);
    this.neighborShear = new Float32Array(this.capacity);
    this.contactCount = new Uint8Array(this.capacity);
    this.energyTransferOut = new Float32Array(this.capacity);
    this.energyTransferIn = new Float32Array(this.capacity);
    this.energyTransferOutScale = new Float32Array(this.capacity);
    this.energyTransferInScale = new Float32Array(this.capacity);
    this.polarity = new Float32Array(this.capacity); this.nextPolarity = new Float32Array(this.capacity);

    this.genomeId = new Int16Array(this.capacity); this.genomeId.fill(-1);
    this.phenotype = new Uint8Array(this.capacity);
    this.phenotypeExpression = new Float32Array(this.capacity * PHENOTYPE_COUNT);
    this.alive = new Uint8Array(this.capacity);
    this.age = new Uint32Array(this.capacity);
    this.nextDivisionTick = new Uint32Array(this.capacity);
    this.neighborCount = new Uint8Array(this.capacity);
    this.neighborWeight = new Float32Array(this.capacity);
    this.neighborPhenotype = new Float32Array(this.capacity * PHENOTYPE_COUNT);
    this.localSignal = new Float32Array(this.capacity);
    this.signalGradientX = new Float32Array(this.capacity);
    this.signalGradientY = new Float32Array(this.capacity);
    this.localChemA = new Float32Array(this.capacity);
    this.localChemB = new Float32Array(this.capacity);
    this.interactionResponse = new Float32Array(this.capacity * PHENOTYPE_COUNT);
    this.adhesionFactor = new Float32Array(this.capacity);
    this.polarityX = new Float32Array(this.capacity);
    this.polarityY = new Float32Array(this.capacity);
    this.headingCos = new Float32Array(this.capacity);
    this.headingSin = new Float32Array(this.capacity);
    this.gradientScratch = new Float32Array(2);
    this.resourceAtCell = new Float32Array(this.capacity);
    this.soilCols = SOIL_COLS; this.soilRows = SOIL_ROWS;
    this.soilCellWidth = this.width / this.soilCols;
    this.soilCellHeight = this.height / this.soilRows;
    this.soilResource = new Float32Array(SOIL_COUNT);
    this.nextSoilResource = new Float32Array(SOIL_COUNT);
    this.soilCapacity = new Float32Array(SOIL_COUNT);
    this.soilMoisture = new Float32Array(SOIL_COUNT);
    this.temperatureField = new Float32Array(SOIL_COUNT);
    this.lightField = new Float32Array(SOIL_COUNT);
    this.soilDrain = new Float32Array(SOIL_COUNT);
    // Slow extracellular matrix is a true environmental field: cells deposit it
    // when junctions are integrated; it diffuses locally and decays gradually.
    this.matrixField = new Float32Array(SOIL_COUNT);
    this.nextMatrixField = new Float32Array(SOIL_COUNT);
    this.matrixDeposit = new Float32Array(SOIL_COUNT);
    this.matrixAtCell = new Float32Array(this.capacity);
    this.divisionCandidates = new Int32Array(this.capacity);
    this.divisionCount = 0;

    this.clusterId = new Int32Array(this.capacity);
    this.clusterSizes = new Uint16Array(this.capacity);
    this.clusterParent = new Int32Array(this.capacity);
    this.clusterWeight = new Uint16Array(this.capacity);

    this.hashCols = Math.ceil(this.width / HASH_CELL_SIZE);
    this.hashRows = Math.ceil(this.height / HASH_CELL_SIZE);
    this.hashHeads = new Int32Array(this.hashCols * this.hashRows);
    this.hashNext = new Int32Array(this.capacity);
    this.bondA = new Int32Array(this.capacity * 6);
    this.bondB = new Int32Array(this.capacity * 6);
    this.bondCount = 0;
    // Reuse the exact neighbour pairs found by the force pass for contact PBD.
    this.pairCapacity = this.capacity * 64;
    this.pairA = new Int32Array(this.pairCapacity);
    this.pairB = new Int32Array(this.pairCapacity);
    this.pairTransfer = new Float32Array(this.pairCapacity);
    this.pairCount = 0;
    this.pairOverflow = false;

    this.rngWorld = createRng(this.seed ^ 0xAD90777D);
    this.oases = [];
    this.target = { x: this.width * 0.77, y: this.height * 0.5, radius: Math.min(this.width, this.height) * 0.16 };
    this.inputs = new Float32Array(INPUTS);
    this.hidden = new Float32Array(HIDDEN);
    this.outputs = new Float32Array(OUTPUTS);
    this.targetExpression = new Float32Array(PHENOTYPE_COUNT);

    this._buildWorldGenome();
    this._initializeEnvironment();
    this.hashHeads.fill(-1);
    this._seedFounders();
    this._buildSpatialIndex();
    this._rebuildClusters();
  }

  _buildWorldGenome() {
    if (this.profile.law === 'oasis') {
      for (let i = 0; i < 5; i += 1) {
        this.oases.push({
          x: this.width * (0.12 + this.rngWorld() * 0.76),
          y: this.height * (0.12 + this.rngWorld() * 0.76),
          radius: Math.min(this.width, this.height) * (0.075 + this.rngWorld() * 0.055),
          strength: 0.8 + this.rngWorld() * 0.45,
        });
      }
    }
    this.worldGenome = {
      seed: this.seed,
      profile: this.profileKey,
      law: this.profile.law,
      regeneration: this.profile.regeneration * (0.9 + this.rngWorld() * 0.2),
      // Momentum should decay quickly unless cells keep paying for propulsion.
      // A low drag coefficient was the missing half of the old "free motor".
      friction: 0.91 + this.rngWorld() * 0.025,
      signalDecay: 0.90 + this.rngWorld() * 0.07,
      interactionStrength: 0.095 + this.rngWorld() * 0.035,
      mutationRate: this.mutationRate,
      reactionRate: 0.0045 + this.rngWorld() * 0.0035,
      target: this.target,
    };
  }

  _seedFounders() {
    const founders = this.bank.createFounders(PHENOTYPE_COUNT);
    const founderOrder = new Uint8Array(this.initialPopulation);
    for (let i = 0; i < founderOrder.length; i += 1) founderOrder[i] = i % founders.length;
    // Shuffle founder genomes independently of positions. Every lineage begins
    // scattered throughout the whole world, like a Particle Life experiment.
    for (let i = founderOrder.length - 1; i > 0; i -= 1) {
      const j = Math.floor(this.rng() * (i + 1));
      const value = founderOrder[i]; founderOrder[i] = founderOrder[j]; founderOrder[j] = value;
    }
    for (let i = 0; i < this.initialPopulation; i += 1) {
      const genomeId = founders[founderOrder[i]];
      const x = this.rng() * this.width;
      const y = this.rng() * this.height;
      const index = this._addParticle(
        x, y, genomeId, 7.1 + this.rng() * 0.5, this.rng() * TAU, -1, 0,
      );
      // Tiny independent chemical fluctuations replace the old five maternal
      // gradients. Interactions and diffusion must create spatial patterns.
      this.chemA[index] = 0.5 + (this.rng() - 0.5) * 0.16;
      this.chemB[index] = 0.5 + (this.rng() - 0.5) * 0.16;
    }
    this.bank.beginTick(this.genomeId.subarray(0, this.count));
    this.population = this.count;
  }

  _addParticle(x, y, genomeId, energy, direction = 0, parentIndex = -1, initialPhenotype = 0) {
    let i;
    if (this.freeCount > 0) i = this.freeSlots[--this.freeCount];
    else if (this.count < this.capacity) i = this.count++;
    else return -1;

    this.x[i] = wrap(x, this.width);
    this.y[i] = wrap(y, this.height);
    this.heading[i] = wrapAngle(parentIndex >= 0 ? this.heading[parentIndex] + (this.rng() - 0.5) * 0.8 : direction);
    this.headingCos[i] = Math.cos(this.heading[i]);
    this.headingSin[i] = Math.sin(this.heading[i]);
    this.vx[i] = parentIndex >= 0 ? this.vx[parentIndex] * 0.45 + Math.cos(direction) * 0.08 : Math.cos(direction) * 0.035;
    this.vy[i] = parentIndex >= 0 ? this.vy[parentIndex] * 0.45 + Math.sin(direction) * 0.08 : Math.sin(direction) * 0.035;
    this.energy[i] = energy;
    this.reserve[i] = parentIndex >= 0 ? this.reserve[parentIndex] * 0.22 : 0;
    this.damage[i] = 0;
    this.nextDamage[i] = 0;
    this.attackPressure[i] = 0;
    this.attackStrength[i] = 0;
    this.attackSource[i] = -1;
    this.predationGain[i] = 0;
    this.enzymeActivity[i] = parentIndex >= 0 ? this.enzymeActivity[parentIndex] * 0.82
      : this.bank.traits[genomeId * TRAIT_COUNT + TRAIT.PREDATION] * 0.50;
    this.nextEnzymeActivity[i] = this.enzymeActivity[i];
    this.resourceAtCell[i] = this._sampleGrid(this.soilResource, this.x[i], this.y[i]);
    this.temperatureAtCell[i] = this._sampleGrid(this.temperatureField, this.x[i], this.y[i]);
    this.lightAtCell[i] = this._sampleGrid(this.lightField, this.x[i], this.y[i]);
    this.moistureAtCell[i] = this._sampleGrid(this.soilMoisture, this.x[i], this.y[i]);
    this.matrixAtCell[i] = this._sampleGrid(this.matrixField, this.x[i], this.y[i]);
    this.signal[i] = parentIndex >= 0 ? this.signal[parentIndex] * 0.45 : 0.04;
    this.chemA[i] = parentIndex >= 0 ? this.chemA[parentIndex] * 0.9 : 0.48 + this.rng() * 0.08;
    this.chemB[i] = parentIndex >= 0 ? this.chemB[parentIndex] * 0.9 : 0.42 + this.rng() * 0.08;
    this.memoryA[i] = parentIndex >= 0
      ? clamp(this.memoryA[parentIndex] * 0.94 + (this.rng() - 0.5) * 0.025, 0, 1)
      : 0.48 + (this.rng() - 0.5) * 0.08;
    this.memoryB[i] = parentIndex >= 0
      ? clamp(this.memoryB[parentIndex] * 0.94 + (this.rng() - 0.5) * 0.025, 0, 1)
      : 0.48 + (this.rng() - 0.5) * 0.08;
    this.adhesionState[i] = parentIndex >= 0 ? this.adhesionState[parentIndex] : 0.5;
    this.junctionState[i] = parentIndex >= 0 ? this.junctionState[parentIndex] * 0.58 : 0.30 + this.rng() * 0.20;
    this.nextJunctionState[i] = this.junctionState[i];
    this.lastEnergyTransfer[i] = 0;
    this.lastMotilityCost[i] = 0;
    this.tissueStrength[i] = 0;
    this.motilityScale[i] = 1;
    this.polarity[i] = parentIndex >= 0 ? this.polarity[parentIndex] : (this.rng() - 0.5) * 0.12;
    this.genomeId[i] = genomeId;
    this.alive[i] = 1;
    this.age[i] = 0;
    this.nextDivisionTick[i] = this.tick + (parentIndex >= 0 ? 160 : 60);

    const base = phenotypeOffset(i);
    if (parentIndex >= 0) {
      const parentBase = phenotypeOffset(parentIndex);
      for (let k = 0; k < PHENOTYPE_COUNT; k += 1) {
        this.phenotypeExpression[base + k] = this.phenotypeExpression[parentBase + k];
      }
      this.phenotype[i] = this.phenotype[parentIndex];
    } else {
      // Protocells begin chemically equivalent but not numerically identical.
      // Tiny inherited-state fluctuations seed spontaneous symmetry breaking;
      // spatial context, not a founder role, decides the eventual phenotype.
      let sum = 0;
      for (let k = 0; k < PHENOTYPE_COUNT; k += 1) {
        const value = 0.2 + (this.rng() - 0.5) * 0.055;
        this.phenotypeExpression[base + k] = value;
        sum += value;
      }
      let best = 0;
      for (let k = 0; k < PHENOTYPE_COUNT; k += 1) {
        this.phenotypeExpression[base + k] /= sum;
        if (this.phenotypeExpression[base + k] > this.phenotypeExpression[base + best]) best = k;
      }
      this.phenotype[i] = best;
    }
    return i;
  }

  setMode(mode) {
    const next = mode === 'directed' ? 'directed' : 'natural';
    if (next === this.mode) return;
    this.mode = next;
    const previous = this.modeHistory[this.modeHistory.length - 1];
    if (previous?.tick === this.tick) previous.mode = next;
    else this.modeHistory.push({ tick: this.tick, mode: next });
  }

  _sampleNutrient(x, y) {
    return this._sampleNutrientGradient(x, y, this.gradientScratch);
  }

  _sampleBaseNutrientGradient(x, y, gradient) {
    const nx = x / this.width;
    const ny = y / this.height;
    let value;
    let gx = 0;
    let gy = 0;
    if (this.profile.law === 'uniform') {
      const a = nx * 6.4 + 0.3;
      const b = ny * 5.1 - 0.7;
      const c = nx * 15.1 + ny * 8.3 + 0.8;
      const sa = Math.sin(a); const ca = Math.cos(a);
      const sb = Math.sin(b); const cb = Math.cos(b);
      const sc = Math.sin(c); const cc = Math.cos(c);
      value = 0.56 + 0.14 * sa * cb + 0.07 * sc;
      gx = (0.14 * 6.4 * ca * cb + 0.07 * 15.1 * cc) / this.width;
      gy = (-0.14 * 5.1 * sa * sb + 0.07 * 8.3 * cc) / this.height;
    } else if (this.profile.law === 'oasis') {
      value = 0.42;
      for (const oasis of this.oases) {
        const dx = deltaWrapped(x - oasis.x, this.width);
        const dy = deltaWrapped(y - oasis.y, this.height);
        const denom = oasis.radius * oasis.radius * 1.9;
        const contribution = oasis.strength * 0.42 * Math.exp(-(dx * dx + dy * dy) / denom);
        value += contribution;
        const slope = -2 * contribution / denom;
        gx += slope * dx;
        gy += slope * dy;
      }
    } else if (this.profile.law === 'tidal') {
      const phase = nx * TAU * 2.1 - this.tick * 0.009 + Math.sin(ny * 7) * 0.6;
      const wave = Math.sin(phase);
      value = 0.18 + (wave + 1) * 0.41;
      const slope = 0.41 * Math.cos(phase);
      gx = slope * TAU * 2.1 / this.width;
      gy = slope * Math.cos(ny * 7) * 4.2 / this.height;
    } else {
      const phaseA = nx * 18 + Math.sin(ny * 9 + this.tick * 0.002) * 2.2;
      const phaseB = ny * 14 - this.tick * 0.003;
      const sa = Math.sin(phaseA); const ca = Math.cos(phaseA);
      const sb = Math.sin(phaseB); const cb = Math.cos(phaseB);
      value = 0.16 + 0.42 * (1 + sa * cb);
      gx = 0.42 * ca * 18 * cb / this.width;
      gy = 0.42 * (ca * Math.cos(ny * 9 + this.tick * 0.002) * 19.8 * cb
        - sa * sb * 14) / this.height;
    }
    const scaled = value * this.worldGenome.regeneration;
    if (scaled <= 0.025 || scaled >= 1.12) {
      gradient[0] = 0; gradient[1] = 0;
      return clamp(scaled, 0.025, 1.12);
    }
    gradient[0] = gx * this.worldGenome.regeneration;
    gradient[1] = gy * this.worldGenome.regeneration;
    return scaled;
  }

  _initializeEnvironment() {
    const cols = this.soilCols;
    const rows = this.soilRows;
    const phase = this.rngWorld() * TAU;
    for (let row = 0; row < rows; row += 1) {
      const ny = (row + 0.5) / rows;
      for (let col = 0; col < cols; col += 1) {
        const nx = (col + 0.5) / cols;
        const index = row * cols + col;
        const x = nx * this.width;
        const y = ny * this.height;
        const base = this._sampleBaseNutrientGradient(x, y, this.gradientScratch);
        const geologicalPatch = 0.84
          + 0.12 * Math.sin(nx * TAU * 3.1 + phase)
          + 0.10 * Math.cos(ny * TAU * 2.7 - phase * 0.7)
          + (this.rngWorld() - 0.5) * 0.10;
        const capacity = clamp(base * geologicalPatch, 0.12, 1.28);
        this.soilCapacity[index] = capacity;
        this.soilResource[index] = capacity * (0.72 + this.rngWorld() * 0.18);
        const moisturePattern = 0.5
          + 0.22 * Math.sin(nx * TAU * 1.15 + phase)
          + 0.16 * Math.cos(ny * TAU * 1.55 - phase * 0.7)
          + (this.rngWorld() - 0.5) * 0.18;
        this.soilMoisture[index] = clamp(moisturePattern, 0.04, 1);
        const climatePattern = 0.48
          + 0.21 * Math.sin(nx * TAU * 1.1 + phase * 0.6)
          + 0.15 * Math.cos(ny * TAU * 1.4 - phase)
          + 0.10 * Math.sin((nx + ny) * TAU * 2.2 + phase)
          + (this.rngWorld() - 0.5) * 0.12;
        this.temperatureField[index] = 7 + clamp(climatePattern, 0, 1) * 32;
        const sunlight = 0.52
          + 0.23 * Math.sin(nx * TAU * 1.3 + phase)
          + 0.18 * Math.cos(ny * TAU * 0.8 - phase * 0.4)
          + (this.rngWorld() - 0.5) * 0.12;
        this.lightField[index] = clamp(sunlight, 0.04, 1);
      }
    }
    this.nextSoilResource.set(this.soilResource);
  }

  _sampleGrid(field, x, y, gradient = null) {
    const gx = wrap(x, this.width) / this.soilCellWidth;
    const gy = wrap(y, this.height) / this.soilCellHeight;
    const rawCol = Math.floor(gx);
    const rawRow = Math.floor(gy);
    const col0 = rawCol % this.soilCols;
    const row0 = rawRow % this.soilRows;
    const col1 = (col0 + 1) % this.soilCols;
    const row1 = (row0 + 1) % this.soilRows;
    const tx = gx - rawCol;
    const ty = gy - rawRow;
    const index00 = row0 * this.soilCols + col0;
    const index10 = row0 * this.soilCols + col1;
    const index01 = row1 * this.soilCols + col0;
    const index11 = row1 * this.soilCols + col1;
    const v00 = field[index00];
    const v10 = field[index10];
    const v01 = field[index01];
    const v11 = field[index11];
    const top = v00 + (v10 - v00) * tx;
    const bottom = v01 + (v11 - v01) * tx;
    if (gradient) {
      gradient[0] = ((v10 - v00) * (1 - ty) + (v11 - v01) * ty) / this.soilCellWidth;
      gradient[1] = ((v01 - v00) * (1 - tx) + (v11 - v10) * tx) / this.soilCellHeight;
    }
    return top + (bottom - top) * ty;
  }

  _sampleNutrientGradient(x, y, gradient) {
    let value = this._sampleGrid(this.soilResource, x, y, gradient);
    if (this.mode === 'directed') {
      const dx = deltaWrapped(x - this.target.x, this.width);
      const dy = deltaWrapped(y - this.target.y, this.height);
      const radiusSq = this.target.radius * this.target.radius;
      const contribution = 0.65 * Math.exp(-(dx * dx + dy * dy) / radiusSq);
      value += contribution;
      const slope = -2 * contribution / radiusSq;
      gradient[0] += slope * dx;
      gradient[1] += slope * dy;
    }
    return clamp(value, 0.02, 1.35);
  }

  _stepEnvironment() {
    const cols = this.soilCols;
    const rows = this.soilRows;
    const resource = this.soilResource;
    const next = this.nextSoilResource;
    const capacity = this.soilCapacity;
    const moisture = this.soilMoisture;
    const drain = this.soilDrain;
    const matrix = this.matrixField;
    const nextMatrix = this.nextMatrixField;
    const matrixDeposit = this.matrixDeposit;
    for (let row = 0; row < rows; row += 1) {
      const rowUp = (row > 0 ? row - 1 : rows - 1) * cols;
      const rowDown = (row + 1 < rows ? row + 1 : 0) * cols;
      const rowBase = row * cols;
      for (let col = 0; col < cols; col += 1) {
        const left = col > 0 ? col - 1 : cols - 1;
        const right = col + 1 < cols ? col + 1 : 0;
        const index = rowBase + col;
        const current = resource[index];
        const neighbourMean = (resource[rowBase + left] + resource[rowBase + right]
          + resource[rowUp + col] + resource[rowDown + col]) * 0.25;
        const diffusion = (neighbourMean - current) * 0.006;
        const regeneration = (capacity[index] - current)
          * (0.00065 + moisture[index] * 0.0009) * this.worldGenome.regeneration;
        next[index] = clamp(current - drain[index] + diffusion + regeneration, 0.015, capacity[index]);
        const matrixCurrent = matrix[index];
        const matrixMean = (matrix[rowUp + col] + matrix[rowDown + col]
          + matrix[rowBase + left] + matrix[rowBase + right]) * 0.25;
        nextMatrix[index] = clamp(matrixCurrent - matrixCurrent * 0.0022
          + (matrixMean - matrixCurrent) * 0.014 + matrixDeposit[index], 0, 1.5);
      }
    }
    this.soilResource = next;
    this.nextSoilResource = resource;
    this.soilDrain.fill(0);
    this.matrixField = nextMatrix;
    this.nextMatrixField = matrix;
    this.matrixDeposit.fill(0);
  }

  _bucketIndex(x, y) {
    const bx = Math.min(this.hashCols - 1, Math.floor(wrap(x, this.width) / HASH_CELL_SIZE));
    const by = Math.min(this.hashRows - 1, Math.floor(wrap(y, this.height) / HASH_CELL_SIZE));
    return by * this.hashCols + bx;
  }

  _buildSpatialIndex() {
    this.hashHeads.fill(-1);
    for (let i = 0; i < this.count; i += 1) {
      if (!this.alive[i]) continue;
      const bucket = this._bucketIndex(this.x[i], this.y[i]);
      this.hashNext[i] = this.hashHeads[bucket];
      this.hashHeads[bucket] = i;
    }
  }

  _forNearby(x, y, callback, range = INTERACTION_RANGE) {
    const bx = Math.floor(wrap(x, this.width) / HASH_CELL_SIZE);
    const by = Math.floor(wrap(y, this.height) / HASH_CELL_SIZE);
    for (let oy = -range; oy <= range; oy += 1) {
      let row = by + oy;
      if (row < 0) row += this.hashRows;
      else if (row >= this.hashRows) row -= this.hashRows;
      for (let ox = -range; ox <= range; ox += 1) {
        let col = bx + ox;
        if (col < 0) col += this.hashCols;
        else if (col >= this.hashCols) col -= this.hashCols;
        let j = this.hashHeads[row * this.hashCols + col];
        while (j >= 0) {
          callback(j);
          j = this.hashNext[j];
        }
      }
    }
  }

  _insertIntoSpatialIndex(index) {
    const bucket = this._bucketIndex(this.x[index], this.y[index]);
    this.hashNext[index] = this.hashHeads[bucket];
    this.hashHeads[bucket] = index;
  }

  _resolveCellCollisions(iterations = 4) {
    // Sequential position-based dynamics over the neighbour pairs already
    // discovered by the force loop. No second spatial search is required.
    const minDistanceSq = CONTACT_DIAMETER * CONTACT_DIAMETER;
    const minDistance = CONTACT_DIAMETER;
    const xs = this.x; const ys = this.y;
    const pairA = this.pairA; const pairB = this.pairB;
    const alive = this.alive;
    for (let pass = 0; pass < iterations; pass += 1) {
      let contacts = 0;
      for (let p = 0; p < this.pairCount; p += 1) {
        const i = pairA[p]; const j = pairB[p];
        if (!alive[i] || !alive[j]) continue;
        let dx = deltaWrapped(xs[j] - xs[i], this.width);
        let dy = deltaWrapped(ys[j] - ys[i], this.height);
        const distanceSq = dx * dx + dy * dy;
        if (distanceSq >= minDistanceSq) continue;
        let distance;
        if (distanceSq < 1e-8) {
          const angle = (hashCell(this.seed, this.tick, i, j) / 4294967296) * TAU;
          dx = Math.cos(angle); dy = Math.sin(angle); distance = 0;
        } else {
          distance = Math.sqrt(distanceSq);
          dx /= distance; dy /= distance;
        }
        // Equal-mass position correction: split the overlap between cells
        // without the old >100% overshoot that caused dense-body jitter.
        const correction = (minDistance - distance) * 0.5;
        const cx = dx * correction; const cy = dy * correction;
        xs[i] = wrap(xs[i] - cx, this.width); ys[i] = wrap(ys[i] - cy, this.height);
        xs[j] = wrap(xs[j] + cx, this.width); ys[j] = wrap(ys[j] + cy, this.height);
        this.vx[i] -= cx * 0.12; this.vy[i] -= cy * 0.12;
        this.vx[j] += cx * 0.12; this.vy[j] += cy * 0.12;
        contacts += 1;
      }
      if (!contacts) break;
    }
    this._buildSpatialIndex();
  }

  _rebuildClusters() {
    const count = this.count;
    const parent = this.clusterParent;
    const weight = this.clusterWeight;
    this.clusterId.fill(0, 0, count);
    this.clusterSizes.fill(0, 0, count);
    this.bondCount = 0;

    for (let i = 0; i < count; i += 1) {
      if (this.alive[i]) {
        parent[i] = i;
        weight[i] = 1;
      } else {
        parent[i] = -1;
        weight[i] = 0;
      }
    }

    const linkSq = CLUSTER_LINK_DISTANCE * CLUSTER_LINK_DISTANCE;
    const cols = this.hashCols;
    const rows = this.hashRows;
    const heads = this.hashHeads;
    const next = this.hashNext;
    const xs = this.x;
    const ys = this.y;
    const alive = this.alive;
    const bondA = this.bondA;
    const bondB = this.bondB;
    const bondLimit = bondA.length;

    // Scan each nearby pair once. The old connected-component flood fill
    // walked 49 buckets per visited cell; this needs only 25 and uses union-find.
    for (let i = 0; i < count; i += 1) {
      if (!alive[i]) continue;
      const bx = Math.floor(xs[i] / HASH_CELL_SIZE);
      const by = Math.floor(ys[i] / HASH_CELL_SIZE);
      for (let oy = -CLUSTER_RANGE; oy <= CLUSTER_RANGE; oy += 1) {
        let row = by + oy;
        if (row < 0) row += rows;
        else if (row >= rows) row -= rows;
        for (let ox = -CLUSTER_RANGE; ox <= CLUSTER_RANGE; ox += 1) {
          let col = bx + ox;
          if (col < 0) col += cols;
          else if (col >= cols) col -= cols;
          let j = heads[row * cols + col];
          while (j >= 0) {
            if (j > i && alive[j]) {
              const dx = deltaWrapped(xs[j] - xs[i], this.width);
              const dy = deltaWrapped(ys[j] - ys[i], this.height);
              if (dx * dx + dy * dy <= linkSq) {
                let rootA = i;
                while (parent[rootA] !== rootA) {
                  parent[rootA] = parent[parent[rootA]];
                  rootA = parent[rootA];
                }
                let rootB = j;
                while (parent[rootB] !== rootB) {
                  parent[rootB] = parent[parent[rootB]];
                  rootB = parent[rootB];
                }
                if (rootA !== rootB) {
                  if (weight[rootA] < weight[rootB] || (weight[rootA] === weight[rootB] && rootA > rootB)) {
                    const temp = rootA; rootA = rootB; rootB = temp;
                  }
                  parent[rootB] = rootA;
                  weight[rootA] += weight[rootB];
                }
                // Keep a deterministic, representative subset of bonds for
                // drawing; component topology does not depend on this list.
                if (bondLimit > this.bondCount && ((i * 3 + j * 7) & 3) === 0) {
                  bondA[this.bondCount] = i;
                  bondB[this.bondCount] = j;
                  this.bondCount += 1;
                }
              }
            }
            j = next[j];
          }
        }
      }
    }

    let clusters = 0;
    let multicellular = 0;
    let largest = 0;
    for (let i = 0; i < count; i += 1) {
      if (!alive[i]) continue;
      let root = i;
      while (parent[root] !== root) {
        parent[root] = parent[parent[root]];
        root = parent[root];
      }
      this.clusterId[i] = root + 1;
      this.clusterSizes[root] += 1;
    }
    for (let i = 0; i < count; i += 1) {
      const size = this.clusterSizes[i];
      if (!size) continue;
      clusters += 1;
      if (size > 1) multicellular += 1;
      if (size > largest) largest = size;
    }
    this.clusterCount = clusters;
    this.multicellularCount = multicellular;
    this.largestCluster = largest;
  }

  _mutateGenome(parentGenome, parentIndex) {
    const rng = createRng(mix32(hashCell(this.seed, this.tick, parentIndex, 0x9e3779b9)));
    return this.bank.mutate(parentGenome, rng, this.mutationRate);
  }

  _shareTissueEnergy(count = this.count) {
    // Two-pass conservative exchange over the exact pair list from the force
    // broad phase. First compute every potential transfer from the same frozen
    // energy state, then scale each donor/receiver to respect ATP floors/caps.
    const out = this.energyTransferOut;
    const incoming = this.energyTransferIn;
    const outScale = this.energyTransferOutScale;
    const inScale = this.energyTransferInScale;
    out.fill(0, 0, count);
    incoming.fill(0, 0, count);
    outScale.fill(1, 0, count);
    inScale.fill(1, 0, count);
    this.lastEnergyShared = 0;
    this.tissueLinks = 0;
    const traits = this.bank.traits;
    const junction = this.junctionState;
    const adhesion = this.adhesionState;
    for (let k = 0; k < this.pairCount; k += 1) {
      const i = this.pairA[k];
      const j = this.pairB[k];
      if (!this.alive[i] || !this.alive[j]) { this.pairTransfer[k] = 0; continue; }
      const dx = deltaWrapped(this.x[j] - this.x[i], this.width);
      const dy = deltaWrapped(this.y[j] - this.y[i], this.height);
      const distance = Math.hypot(dx, dy);
      if (distance > JUNCTION_RADIUS) { this.pairTransfer[k] = 0; continue; }
      const traitA = this.genomeId[i] * TRAIT_COUNT;
      const traitB = this.genomeId[j] * TRAIT_COUNT;
      const effectiveA = traits[traitA + TRAIT.JUNCTION] * junction[i];
      const effectiveB = traits[traitB + TRAIT.JUNCTION] * junction[j];
      const connection = Math.sqrt(Math.max(0, effectiveA * effectiveB))
        * (0.62 + 0.38 * Math.sqrt(Math.max(0, adhesion[i] * adhesion[j])));
      if (connection < 0.015) { this.pairTransfer[k] = 0; continue; }
      const contactBand = clamp((JUNCTION_RADIUS - distance) / (JUNCTION_RADIUS - CONTACT_DIAMETER), 0, 1);
      const conductance = 0.009 * connection * contactBand;
      const difference = this.energy[i] - this.energy[j];
      const flow = difference * conductance; // positive means i donates to j
      this.pairTransfer[k] = flow;
      if (flow > 0) { out[i] += flow; incoming[j] += flow; }
      else if (flow < 0) { out[j] -= flow; incoming[i] -= flow; }
      this.tissueLinks += 1;
    }

    for (let i = 0; i < count; i += 1) {
      if (!this.alive[i]) continue;
      if (out[i] > 0) outScale[i] = Math.min(1, Math.max(0, this.energy[i] - 4.2) / out[i]);
      if (incoming[i] > 0) inScale[i] = Math.min(1, Math.max(0, 12 - this.energy[i]) / incoming[i]);
    }

    for (let k = 0; k < this.pairCount; k += 1) {
      const flow = this.pairTransfer[k];
      if (flow === 0) continue;
      const i = this.pairA[k];
      const j = this.pairB[k];
      const scale = flow > 0 ? Math.min(outScale[i], inScale[j]) : Math.min(outScale[j], inScale[i]);
      const transfer = flow * scale;
      this.energy[i] -= transfer;
      this.energy[j] += transfer;
      this.lastEnergyTransfer[i] -= transfer;
      this.lastEnergyTransfer[j] += transfer;
      this.lastEnergyShared += Math.abs(transfer);
    }
    this.totalEnergyTransferred += this.lastEnergyShared;
  }

  step({ refreshClusters = true } = {}) {
    const count = this.count;
    this.fx.fill(0, 0, count);
    this.fy.fill(0, 0, count);
    this.neighborCount.fill(0, 0, count);
    this.neighborWeight.fill(0, 0, count);
    this.neighborPhenotype.fill(0, 0, count * PHENOTYPE_COUNT);
    this.localSignal.fill(0, 0, count);
    this.neighborShear.fill(0, 0, count);
    this.contactCount.fill(0, 0, count);
    this.signalGradientX.fill(0, 0, count);
    this.signalGradientY.fill(0, 0, count);
    this.localChemA.fill(0, 0, count);
    this.localChemB.fill(0, 0, count);
    this.bondCount = 0;
    this.nearbyPairs = 0;
    this.pairCount = 0;
    this.pairOverflow = false;
    this.attackPressure.fill(0, 0, count);
    this.attackStrength.fill(0, 0, count);
    this.huntX.fill(0, 0, count);
    this.huntY.fill(0, 0, count);
    this.attackSource.fill(-1, 0, count);
    this.predationGain.fill(0, 0, count);
    this.lastEnergyTransfer.fill(0, 0, count);
    this.lastMotilityCost.fill(0, 0, count);
    this.lastMotilityEnergySpent = 0;
    this.lastEnergyShared = 0;
    this.tissueLinks = 0;

    const interactions = this.bank.interactions;
    const traits = this.bank.traits;
    const expression = this.phenotypeExpression;
    const genomes = this.genomeId;
    const polarityX = this.polarityX;
    const polarityY = this.polarityY;
    const neighborPhenotype = this.neighborPhenotype;
    const neighborWeight = this.neighborWeight;
    const localSignal = this.localSignal;
    const localChemA = this.localChemA;
    const localChemB = this.localChemB;
    const cellSignal = this.signal;
    const cellChemA = this.chemA;
    const cellChemB = this.chemB;
    const interactionStrength = this.worldGenome.interactionStrength;

    // Collapse each cell's 5x5 matrix across its current expression once.
    // The pair hot loop then needs two five-term dot products, not 50 products.
    for (let i = 0; i < count; i += 1) {
      if (!this.alive[i]) continue;
      const genomeBase = genomes[i] * INTERACTION_COUNT;
      const traitBase = genomes[i] * TRAIT_COUNT;
      const expressionBase = phenotypeOffset(i);
      this.adhesionFactor[i] = (0.74 + traits[traitBase + TRAIT.ADHESION] * 0.42)
        * (0.78 + this.adhesionState[i] * 0.42);
      this.tissueStrength[i] = traits[traitBase + TRAIT.JUNCTION] * this.junctionState[i];
      this.matrixAtCell[i] = this._sampleGrid(this.matrixField, this.x[i], this.y[i]);
      // Compress heading and front/back polarity into a reusable 2D vector.
      polarityX[i] = this.headingCos[i] * this.polarity[i] * 0.9;
      polarityY[i] = this.headingSin[i] * this.polarity[i] * 0.9;
      const responseBase = expressionBase;
      for (let other = 0; other < PHENOTYPE_COUNT; other += 1) {
        let response = 0;
        for (let own = 0; own < PHENOTYPE_COUNT; own += 1) {
          response += expression[expressionBase + own]
            * interactions[genomeBase + own * PHENOTYPE_COUNT + other];
        }
        this.interactionResponse[responseBase + other] = response;
      }
    }

    // Each genome reads the other cell's expressed phenotype mixture. The two
    // responses are independent: attraction need not be reciprocal.
    for (let i = 0; i < count; i += 1) {
      if (!this.alive[i]) continue;
      const xi = this.x[i];
      const yi = this.y[i];
      const bx = Math.floor(xi / HASH_CELL_SIZE);
      const by = Math.floor(yi / HASH_CELL_SIZE);
      const exprA = phenotypeOffset(i);
      const responseA = exprA;
      const responseScratch = this.interactionResponse;
      const polarXi = polarityX[i];
      const polarYi = polarityY[i];
      for (let oy = -INTERACTION_RANGE; oy <= INTERACTION_RANGE; oy += 1) {
        let row = by + oy;
        if (row < 0) row += this.hashRows;
        else if (row >= this.hashRows) row -= this.hashRows;
        for (let ox = -INTERACTION_RANGE; ox <= INTERACTION_RANGE; ox += 1) {
          let col = bx + ox;
          if (col < 0) col += this.hashCols;
          else if (col >= this.hashCols) col -= this.hashCols;
          let j = this.hashHeads[row * this.hashCols + col];
          while (j >= 0) {
            if (j > i && this.alive[j]) {
              const dx = deltaWrapped(this.x[j] - xi, this.width);
              const dy = deltaWrapped(this.y[j] - yi, this.height);
              const distanceSq = dx * dx + dy * dy;
              if (distanceSq <= INTERACTION_RADIUS * INTERACTION_RADIUS) {
                const relativeVx = this.vx[j] - this.vx[i];
                const relativeVy = this.vy[j] - this.vy[i];
                const relativeSpeed = Math.hypot(relativeVx, relativeVy);
                // Collision PBD needs only pairs close enough to touch after
                // this tick's maximum relative travel, not every force neighbour
                // out to the full 30-unit interaction radius.
                if (distanceSq <= COLLISION_LOOKAHEAD_SQ) {
                  if (this.pairCount < this.pairCapacity) {
                    this.pairA[this.pairCount] = i;
                    this.pairB[this.pairCount] = j;
                    this.pairCount += 1;
                  } else this.pairOverflow = true;
                }
                let distance;
                let nx; let ny;
                if (distanceSq < 1e-8) {
                  const angle = (hashCell(this.seed, this.tick, i, j) / 4294967296) * TAU;
                  nx = Math.cos(angle); ny = Math.sin(angle); distance = 0;
                } else {
                  distance = Math.sqrt(distanceSq);
                  nx = dx / distance; ny = dy / distance;
                }
                // Contact predation is a quantitative contest, not a predator
                // class. Hunting investment, flagellar pursuit and secreted
                // lytic activity compete against the target's membrane defence.
                if (distance <= PREDATION_RADIUS && genomes[i] !== genomes[j]) {
                  const traitA = genomes[i] * TRAIT_COUNT;
                  const traitB = genomes[j] * TRAIT_COUNT;
                  const predationA = traits[traitA + TRAIT.PREDATION];
                  const predationB = traits[traitB + TRAIT.PREDATION];
                  if (predationA > 0.22) {
                    const pursuit = 0.28 + traits[traitA + TRAIT.FLAGELLA] * 0.72;
                    const enzyme = 0.42 + this.enzymeActivity[i] * 0.58;
                    const resistance = 1 - traits[traitB + TRAIT.MEMBRANE] * 0.55;
                    const preyPreference = 0.25 + (1 - predationB) * 0.85;
                    const proximity = 1 - distance / PREDATION_RADIUS;
                    const attack = predationA * pursuit * enzyme * resistance * preyPreference * proximity;
                    if (attack > 0.05) {
                      this.attackPressure[j] = Math.min(3.5, this.attackPressure[j] + attack);
                      this.huntX[i] += nx * attack;
                      this.huntY[i] += ny * attack;
                      if (attack > this.attackStrength[j]) {
                        this.attackStrength[j] = attack;
                        this.attackSource[j] = i;
                      }
                    }
                  }
                  if (predationB > 0.22) {
                    const pursuit = 0.28 + traits[traitB + TRAIT.FLAGELLA] * 0.72;
                    const enzyme = 0.42 + this.enzymeActivity[j] * 0.58;
                    const resistance = 1 - traits[traitA + TRAIT.MEMBRANE] * 0.55;
                    const preyPreference = 0.25 + (1 - predationA) * 0.85;
                    const proximity = 1 - distance / PREDATION_RADIUS;
                    const attack = predationB * pursuit * enzyme * resistance * preyPreference * proximity;
                    if (attack > 0.05) {
                      this.attackPressure[i] = Math.min(3.5, this.attackPressure[i] + attack);
                      this.huntX[j] -= nx * attack;
                      this.huntY[j] -= ny * attack;
                      if (attack > this.attackStrength[i]) {
                        this.attackStrength[i] = attack;
                        this.attackSource[i] = j;
                      }
                    }
                  }
                }

                // A real soft-disc contact law: attraction never wins while
                // two cell bodies overlap. Positional projection below enforces
                // the hard minimum distance after integration.
                // Chemistry and quorum sensing see the full 30-unit
                // neighbourhood; mechanical attraction is short-range only.
                let curveT = (distance - CONTACT_DIAMETER) / (MECHANICAL_RADIUS - CONTACT_DIAMETER);
                if (curveT < 0) curveT = 0;
                else if (curveT > 1) curveT = 1;
                const curve = 4 * curveT * (1 - curveT);
                const exprB = phenotypeOffset(j);
                const responseB = exprB;
                const otherExpressionA = exprA;
                // PHENOTYPE_COUNT is fixed at five. Keep the pair's two
                // response dot-products branch-free and fully unrolled.
                const forceResponseA = responseScratch[responseA] * expression[exprB]
                  + responseScratch[responseA + 1] * expression[exprB + 1]
                  + responseScratch[responseA + 2] * expression[exprB + 2]
                  + responseScratch[responseA + 3] * expression[exprB + 3]
                  + responseScratch[responseA + 4] * expression[exprB + 4];
                const forceResponseB = responseScratch[responseB] * expression[otherExpressionA]
                  + responseScratch[responseB + 1] * expression[otherExpressionA + 1]
                  + responseScratch[responseB + 2] * expression[otherExpressionA + 2]
                  + responseScratch[responseB + 3] * expression[otherExpressionA + 3]
                  + responseScratch[responseB + 4] * expression[otherExpressionA + 4];
                const polarA = 1 + polarXi * nx + polarYi * ny;
                const polarB = 1 - polarityX[j] * nx - polarityY[j] * ny;
                const adhesiveA = this.adhesionFactor[i];
                const adhesiveB = this.adhesionFactor[j];
                // Contact is a hard exclusion state: gene-coded attraction is
                // suspended until the two rendered cell bodies stop overlapping.
                let forceA = distance < CONTACT_DIAMETER
                  ? -1.45
                  : distance <= MECHANICAL_RADIUS
                    ? forceResponseA * interactionStrength * curve * adhesiveA * polarA : 0;
                let forceB = distance < CONTACT_DIAMETER
                  ? -1.45
                  : distance <= MECHANICAL_RADIUS
                    ? forceResponseB * interactionStrength * curve * adhesiveB * polarB : 0;
                // Predatory attraction is not applied to every neighbour.
                // The selected best target is pursued by the movement layer
                // below, keeping hunting selective rather than a global glue.
                if (forceA < -1.45) forceA = -1.45; else if (forceA > 0.48) forceA = 0.48;
                if (forceB < -1.45) forceB = -1.45; else if (forceB > 0.48) forceB = 0.48;

                // Adhesion preferences are lineage-specific, but a passive
                // mechanical contact must obey equal-and-opposite reactions.
                // Active asymmetry belongs in motility, signalling and hunting,
                // not in a pair force that can create free system momentum.
                let pairForce = (forceA + forceB) * 0.5;
                const matrixGrip = (this.matrixAtCell[i] + this.matrixAtCell[j]) * 0.5;
                const tissueCoupling = Math.sqrt(Math.max(0, this.tissueStrength[i] * this.tissueStrength[j]))
                  * (0.62 + 0.38 * Math.sqrt(Math.max(0, this.adhesionState[i] * this.adhesionState[j])))
                  * (1 + clamp(matrixGrip / 1.2, 0, 1) * 0.28);
                let tissueDragX = 0;
                let tissueDragY = 0;
                if (distance <= JUNCTION_RADIUS && tissueCoupling > 0.001) {
                  const contactBand = clamp((JUNCTION_RADIUS - distance) / (JUNCTION_RADIUS - CONTACT_DIAMETER), 0, 1);
                  const spring = clamp((distance - TISSUE_REST_DISTANCE) * 0.58, -0.5, 0.92)
                    * tissueCoupling * contactBand;
                  pairForce = clamp(pairForce + spring, -1.45, 0.9);
                  // Dashpots oppose relative radial and tangential shear. They
                  // dissipate motion inside a tissue without pinning its centre.
                  const damping = tissueCoupling * contactBand * 0.24;
                  tissueDragX = relativeVx * damping;
                  tissueDragY = relativeVy * damping;
                  this.contactCount[i] = Math.min(255, this.contactCount[i] + 1);
                  this.contactCount[j] = Math.min(255, this.contactCount[j] + 1);
                }
                this.fx[i] += nx * pairForce + tissueDragX;
                this.fy[i] += ny * pairForce + tissueDragY;
                this.fx[j] -= nx * pairForce + tissueDragX;
                this.fy[j] -= ny * pairForce + tissueDragY;

                let weight = 1 - distance / INTERACTION_RADIUS;
                if (weight < 0.04) weight = 0.04;
                this.neighborShear[i] += relativeSpeed * weight;
                this.neighborShear[j] += relativeSpeed * weight;
                neighborWeight[i] += weight;
                neighborWeight[j] += weight;
                localSignal[i] += cellSignal[j] * weight;
                localSignal[j] += cellSignal[i] * weight;
                this.signalGradientX[i] += nx * cellSignal[j] * weight;
                this.signalGradientY[i] += ny * cellSignal[j] * weight;
                this.signalGradientX[j] -= nx * cellSignal[i] * weight;
                this.signalGradientY[j] -= ny * cellSignal[i] * weight;
                localChemA[i] += cellChemA[j] * weight;
                localChemA[j] += cellChemA[i] * weight;
                localChemB[i] += cellChemB[j] * weight;
                localChemB[j] += cellChemB[i] * weight;
                const np = neighborPhenotype;
                np[exprA] += expression[exprB] * weight; np[exprB] += expression[exprA] * weight;
                np[exprA + 1] += expression[exprB + 1] * weight; np[exprB + 1] += expression[exprA + 1] * weight;
                np[exprA + 2] += expression[exprB + 2] * weight; np[exprB + 2] += expression[exprA + 2] * weight;
                np[exprA + 3] += expression[exprB + 3] * weight; np[exprB + 3] += expression[exprA + 3] * weight;
                np[exprA + 4] += expression[exprB + 4] * weight; np[exprB + 4] += expression[exprA + 4] * weight;
                this.neighborCount[i] = Math.min(255, this.neighborCount[i] + 1);
                this.neighborCount[j] = Math.min(255, this.neighborCount[j] + 1);
                this.nearbyPairs += 1;
              }
            }
            j = this.hashNext[j];
          }
        }
      }
    }

    // Neighbouring junctions distribute mechanical load: a connected cell is
    // harder to tear apart than an isolated one. This is a graded tissue shield,
    // not immunity, and it is computed after the complete local contact graph.
    for (let i = 0; i < count; i += 1) {
      if (!this.alive[i] || this.attackPressure[i] <= 0) continue;
      const contactSupport = clamp(this.contactCount[i] / 2, 0, 1);
      const shield = clamp(this.tissueStrength[i] * contactSupport * 0.28, 0, 0.28);
      this.attackPressure[i] *= 1 - shield;
    }

    this.divisionCount = 0;
    let energyHarvested = 0;
    let deaths = 0;
    let survivors = 0;
    let phenotypeTransitions = 0;

    for (let i = 0; i < count; i += 1) {
      if (!this.alive[i]) {
        this.nextX[i] = this.x[i]; this.nextY[i] = this.y[i];
        this.nextVx[i] = 0; this.nextVy[i] = 0;
        this.nextHeading[i] = this.heading[i];
        this.nextHeadingCos[i] = this.headingCos[i];
        this.nextHeadingSin[i] = this.headingSin[i];
        this.nextEnergy[i] = this.energy[i]; this.nextReserve[i] = this.reserve[i];
        this.nextDamage[i] = this.damage[i]; this.nextEnzymeActivity[i] = this.enzymeActivity[i];
        this.nextSignal[i] = this.signal[i];
        this.nextChemA[i] = this.chemA[i]; this.nextChemB[i] = this.chemB[i];
        this.nextMemoryA[i] = this.memoryA[i]; this.nextMemoryB[i] = this.memoryB[i];
        this.nextAdhesionState[i] = this.adhesionState[i];
        this.nextJunctionState[i] = this.junctionState[i];
        this.nextPolarity[i] = this.polarity[i];
        continue;
      }

      const genome = genomes[i];
      const trait = genome * TRAIT_COUNT;
      const resource = this._sampleNutrientGradient(this.x[i], this.y[i], this.gradientScratch);
      const temperature = this._sampleGrid(this.temperatureField, this.x[i], this.y[i]);
      const light = this._sampleGrid(this.lightField, this.x[i], this.y[i]);
      const moisture = this._sampleGrid(this.soilMoisture, this.x[i], this.y[i]);
      const matrix = this.matrixAtCell[i];
      const neighbourWeight = this.neighborWeight[i];
      const expressionBase = phenotypeOffset(i);
      const neighbourMixBase = expressionBase;
      const neighbourChemA = neighbourWeight > 0 ? this.localChemA[i] / neighbourWeight : this.chemA[i];
      const neighbourChemB = neighbourWeight > 0 ? this.localChemB[i] / neighbourWeight : this.chemB[i];
      const localSignal = neighbourWeight > 0 ? this.localSignal[i] / neighbourWeight : 0;
      const localShear = neighbourWeight > 0 ? this.neighborShear[i] / neighbourWeight : 0;
      const divisionThreshold = traits[trait + TRAIT.DIVISION];
      const energyRatio = (this.energy[i] + this.reserve[i] * 0.42) / divisionThreshold;
      this.resourceAtCell[i] = resource;
      this.temperatureAtCell[i] = temperature;
      this.lightAtCell[i] = light;
      this.moistureAtCell[i] = moisture;

      this.inputs[0] = clamp(energyRatio / 1.8, 0, 1) * 2 - 1;
      this.inputs[1] = clamp(resource, 0, 1) * 2 - 1;
      this.inputs[2] = clamp((this.chemA[i] * 0.38 + neighbourChemA * 0.62), 0, 1) * 2 - 1;
      this.inputs[3] = clamp((this.chemB[i] * 0.38 + neighbourChemB * 0.62), 0, 1) * 2 - 1;
      this.inputs[4] = clamp(localSignal * 12, 0, 1) * 2 - 1;
      this.inputs[5] = clamp(this.neighborCount[i] / 14, 0, 1) * 2 - 1;
      for (let k = 0; k < PHENOTYPE_COUNT; k += 1) {
        const ownMix = this.phenotypeExpression[expressionBase + k];
        const neighbourMix = neighbourWeight > 0 ? this.neighborPhenotype[neighbourMixBase + k] / neighbourWeight : ownMix;
        this.inputs[6 + k] = clamp(neighbourMix, 0, 1) * 2 - 1;
      }
      this.inputs[11] = this.memoryA[i] * 2 - 1;
      this.inputs[12] = this.memoryB[i] * 2 - 1;
      this.inputs[13] = clamp((temperature - 23) / 17, -1, 1);
      this.inputs[14] = clamp(resource * 2 - 1, -1, 1);
      this.inputs[15] = light * 2 - 1;
      this.inputs[16] = this.damage[i] * 2 - 1;
      this.inputs[17] = clamp(localShear / 0.55, 0, 1) * 2 - 1;
      this.inputs[18] = clamp(this.contactCount[i] / 2, 0, 1) * 2 - 1;
      this.inputs[19] = clamp(matrix / 1.2, 0, 1) * 2 - 1;

      this.bank.evaluate(genome, this.inputs, this.hidden, this.outputs);
      // These heritable epigenetic marks integrate regulatory output over
      // many ticks, so developmental history influences future expression.
      const memoryA = clamp(this.memoryA[i] + this.outputs[10] * 0.0045
        + (0.5 - this.memoryA[i]) * 0.0007, 0, 1);
      const memoryB = clamp(this.memoryB[i] + this.outputs[11] * 0.0045
        + (0.5 - this.memoryB[i]) * 0.0007, 0, 1);
      const junctionTarget = clamp(0.5 + this.outputs[JUNCTION_OUTPUT] * 0.5, 0, 1);
      const junctionState = clamp(this.junctionState[i]
        + (junctionTarget - this.junctionState[i]) * 0.055, 0, 1);
      this.nextJunctionState[i] = junctionState;

      // A tissue is not a hard-coded class. It is the local product of an
      // inherited junction capacity, current circuit expression and actual
      // near-contact neighbours. Isolated cells remain motile.
      const junctionCapacity = traits[trait + TRAIT.JUNCTION];
      const tissueStrength = junctionCapacity * junctionState;
      this.tissueStrength[i] = tissueStrength;
      const contactSaturation = clamp(this.contactCount[i] / 2, 0, 1);
      const tissueIntegration = clamp(tissueStrength * contactSaturation, 0, 1);
      const matrixGrip = clamp(matrix / 1.2, 0, 1);

      const predatorInvestment = traits[trait + TRAIT.PREDATION];
      const pursuitCue = Math.hypot(this.huntX[i], this.huntY[i]);
      const urgency = clamp(this.attackPressure[i] * 0.46 + pursuitCue * 0.10, 0, 0.84);
      const energyGate = clamp((this.energy[i] + this.reserve[i] * 0.22 - 1.25) / 2.65, 0, 1);
      const tissueMobility = Math.max(1 - tissueIntegration * 1.25, 0.10 + urgency * 0.90);
      // Cells with little ATP cannot keep running. Threat response retains a
      // small escape reserve, but never grants unlimited acceleration.
      const motilityScale = clamp(tissueMobility * (0.10 + energyGate * 0.90)
        * (1 - matrixGrip * 0.26), 0.035, 1);
      this.motilityScale[i] = motilityScale;

      // Five continuously expressed cell states. The winning state is a visual
      // shorthand only; the full mixture controls physical interactions.
      let maxLogit = -Infinity;
      for (let k = 0; k < PHENOTYPE_COUNT; k += 1) maxLogit = Math.max(maxLogit, this.outputs[k]);
      let expressionSum = 0;
      const targetExpression = this.targetExpression;
      for (let k = 0; k < PHENOTYPE_COUNT; k += 1) {
        const value = Math.exp((this.outputs[k] - maxLogit) * 4.2);
        targetExpression[k] = value;
        expressionSum += value;
      }
      const expressionRate = 0.032 + Math.abs(this.outputs[8]) * 0.026;
      let normalizedSum = 0;
      let bestPhenotype = this.phenotype[i];
      let bestExpression = -1;
      for (let k = 0; k < PHENOTYPE_COUNT; k += 1) {
        const target = targetExpression[k] / expressionSum;
        const next = this.phenotypeExpression[expressionBase + k]
          + (target - this.phenotypeExpression[expressionBase + k]) * expressionRate;
        this.phenotypeExpression[expressionBase + k] = Math.max(0, next);
        normalizedSum += this.phenotypeExpression[expressionBase + k];
        if (this.phenotypeExpression[expressionBase + k] > bestExpression) {
          bestExpression = this.phenotypeExpression[expressionBase + k];
          bestPhenotype = k;
        }
      }
      for (let k = 0; k < PHENOTYPE_COUNT; k += 1) this.phenotypeExpression[expressionBase + k] /= Math.max(0.0001, normalizedSum);
      const previousPhenotype = this.phenotype[i];
      const previousStrength = this.phenotypeExpression[expressionBase + previousPhenotype];
      if (bestPhenotype !== previousPhenotype && this.phenotypeExpression[expressionBase + bestPhenotype] < previousStrength + 0.035) {
        bestPhenotype = previousPhenotype;
      }
      this.phenotype[i] = bestPhenotype;
      if (bestPhenotype !== previousPhenotype) phenotypeTransitions += 1;

      const chemA = clamp(this.chemA[i] + (neighbourChemA - this.chemA[i]) * 0.028 + this.outputs[5] * this.worldGenome.reactionRate + (0.5 - this.chemA[i]) * 0.006, 0, 1);
      const chemB = clamp(this.chemB[i] + (neighbourChemB - this.chemB[i]) * 0.028 + this.outputs[6] * this.worldGenome.reactionRate + (0.5 - this.chemB[i]) * 0.006, 0, 1);
      const signalDrive = clamp(0.5 + this.outputs[SIGNAL_OUTPUT] * 0.5, 0, 1);
      // Signal output 14 gates a dedicated inherited emission trait. A small
      // basal release keeps the field alive; the regulatory circuit controls
      // whether a lineage increases or suppresses secretion in response to cues.
      const secretion = traits[trait + TRAIT.EMISSION] * (0.015 + signalDrive * 0.18);
      const uptakeModulation = (0.62 + chemA * 0.74) / (0.78 + chemB * 0.48);
      const crowdCompetition = 1 + this.neighborCount[i] * 0.25;
      const respirationEfficiency = 0.72 + traits[trait + TRAIT.RESPIRATION] * 0.58;
      const phototrophicGain = light * traits[trait + TRAIT.PHOTOPIGMENT] * 0.026;
      const membraneStrength = traits[trait + TRAIT.MEMBRANE];
      const thermalOptimum = traits[trait + TRAIT.THERMAL_OPTIMUM];
      const thermalTolerance = 3.5 + traits[trait + TRAIT.THERMAL_TOLERANCE] * 13 + membraneStrength * 2.5;
      let thermalStress = clamp((Math.abs(temperature - thermalOptimum) - thermalTolerance) / 17, 0, 1);
      thermalStress *= 1 - Math.max(0, this.outputs[STRESS_OUTPUT]) * membraneStrength * 0.42;
      const temperatureEfficiency = clamp(1 - thermalStress * 0.82, 0.12, 1);
      const moistureEfficiency = 0.72 + moisture * 0.56;
      const soilUptake = resource * traits[trait + TRAIT.UPTAKE] * 0.095 * uptakeModulation
        * respirationEfficiency * moistureEfficiency * temperatureEfficiency
        * (1 - predatorInvestment * 0.28) / crowdCompetition;
      const uptake = soilUptake + phototrophicGain;
      const storageCapacity = 0.2 + traits[trait + TRAIT.STORAGE] * 4.8;
      let reserve = this.reserve[i];
      let energy = this.energy[i] + uptake;
      const activityCost = (Math.abs(this.outputs[5]) + Math.abs(this.outputs[6]))
        * traits[trait + TRAIT.REACTION_COST];
      const huntingCost = predatorInvestment * (0.0009 + this.enzymeActivity[i] * 0.0021);
      const equipmentCost = traits[trait + TRAIT.RESPIRATION] * 0.00022
        + traits[trait + TRAIT.PHOTOPIGMENT] * 0.00055;
      const flagella = traits[trait + TRAIT.FLAGELLA];
      const motor = this.outputs[7];
      const maintenance = traits[trait + TRAIT.MAINTENANCE]
        * (0.72 + (chemA + chemB) * 0.11) * (1 + thermalStress * 1.65)
        * (1 + flagella * 0.12) * (1 + membraneStrength * 0.22) * (1 + traits[trait + TRAIT.THERMAL_TOLERANCE] * 0.045);
      const glowCost = traits[trait + TRAIT.LUMINESCENCE] * 0.0007;
      const matrixProduction = tissueIntegration * clamp((energy - 1.5) / 5.0, 0, 1)
        * (0.0010 + junctionCapacity * 0.0008);
      const matrixCost = tissueIntegration * (0.0007 + matrixGrip * 0.00045);
      const junctionCost = tissueStrength * 0.00125 + tissueIntegration * 0.0004;
      energy -= maintenance + activityCost + huntingCost + equipmentCost + secretion * 0.045
        + junctionCost + matrixCost + glowCost;
      const soilCol = Math.min(this.soilCols - 1, Math.floor(this.x[i] / this.soilCellWidth));
      const soilRow = Math.min(this.soilRows - 1, Math.floor(this.y[i] / this.soilCellHeight));
      const environmentIndex = soilRow * this.soilCols + soilCol;
      this.soilDrain[environmentIndex] += soilUptake * 0.07;
      this.matrixDeposit[environmentIndex] += matrixProduction;
      energyHarvested += uptake;
      const signal = this.signal[i] * this.worldGenome.signalDecay + secretion;
      const enzymeActivity = clamp(predatorInvestment * (0.42 + Math.max(0, this.outputs[HUNT_OUTPUT]) * 0.58), 0, 1);
      this.nextEnzymeActivity[i] = enzymeActivity;
      const tissueRepair = tissueIntegration * 0.0016;
      const attackDamage = clamp(this.damage[i] * 0.9995 + this.attackPressure[i] * 0.12 - 0.0007 - tissueRepair, 0, 1);
      this.nextDamage[i] = attackDamage;
      if (attackDamage >= 1 && this.attackSource[i] >= 0) {
        const predator = this.attackSource[i];
        const biomass = Math.max(0.35, this.energy[i] * 0.34 + this.reserve[i] * 0.26);
        this.predationGain[predator] += Math.min(2.5, biomass);
        this.totalPredationKills += 1;
        this.totalPredationEnergy += Math.min(2.5, biomass);
        this.alive[i] = 0;
        this.genomeId[i] = -1;
        if (this.freeCount < this.capacity) this.freeSlots[this.freeCount++] = i;
        deaths += 1;
        this.nextEnergy[i] = 0;
        this.nextReserve[i] = 0;
        continue;
      }
      const gradientX = this.gradientScratch[0];
      const gradientY = this.gradientScratch[1];
      const chemotaxis = traits[trait + TRAIT.DISPERSAL] * 5.5 * motilityScale;
      const gradientMagnitude = Math.hypot(gradientX, gradientY);
      let gradientTurn = 0;
      if (gradientMagnitude > 1e-8) {
        const cross = this.headingCos[i] * gradientY - this.headingSin[i] * gradientX;
        const dot = this.headingCos[i] * gradientX + this.headingSin[i] * gradientY;
        const turnSine = cross / gradientMagnitude;
        const limitedTurn = dot < 0
          ? Math.sign(turnSine || this.polarity[i] || 1) * MAX_HEADING_TURN_SINE
          : clamp(turnSine, -MAX_HEADING_TURN_SINE, MAX_HEADING_TURN_SINE);
        gradientTurn = limitedTurn * chemotaxis;
      }
      const signalMagnitude = Math.hypot(this.signalGradientX[i], this.signalGradientY[i]);
      const signalResponseGene = traits[trait + TRAIT.SIGNAL_RESPONSE];
      const signalStrength = clamp(signalMagnitude * 18, 0, 1) * Math.abs(signalResponseGene) * motilityScale;
      const signalSign = Math.sign(signalResponseGene);
      const signalDirX = signalMagnitude > 1e-7 ? this.signalGradientX[i] / signalMagnitude * signalSign : 0;
      const signalDirY = signalMagnitude > 1e-7 ? this.signalGradientY[i] / signalMagnitude * signalSign : 0;
      let signalTurn = 0;
      if (signalStrength > 1e-5) {
        const signalCross = this.headingCos[i] * signalDirY - this.headingSin[i] * signalDirX;
        signalTurn = clamp(signalCross, -0.5, 0.5) * signalStrength * 0.34;
      }
      const huntMagnitude = Math.hypot(this.huntX[i], this.huntY[i]);
      let huntDirX = 0;
      let huntDirY = 0;
      let huntTurn = 0;
      if (huntMagnitude > 1e-7) {
        huntDirX = this.huntX[i] / huntMagnitude;
        huntDirY = this.huntY[i] / huntMagnitude;
        const huntCross = this.headingCos[i] * huntDirY - this.headingSin[i] * huntDirX;
        huntTurn = clamp(huntCross, -0.5, 0.5) * predatorInvestment
          * (1.3 + flagella * 2.6) * motilityScale;
      }
      let escapeDirX = 0;
      let escapeDirY = 0;
      let escapeTurn = 0;
      let escapeImpulse = 0;
      const attacker = this.attackSource[i];
      if (attacker >= 0 && attacker < count && this.alive[attacker]) {
        const awayX = deltaWrapped(this.x[i] - this.x[attacker], this.width);
        const awayY = deltaWrapped(this.y[i] - this.y[attacker], this.height);
        const awayLength = Math.hypot(awayX, awayY);
        if (awayLength > 1e-7) {
          escapeDirX = awayX / awayLength;
          escapeDirY = awayY / awayLength;
          const cross = this.headingCos[i] * escapeDirY - this.headingSin[i] * escapeDirX;
          const response = membraneStrength * clamp(this.attackPressure[i] * 2.2, 0, 1);
          escapeTurn = clamp(cross, -0.5, 0.5) * response * 1.35 * motilityScale;
          escapeImpulse = response * 0.14 * motilityScale;
        }
      }
      const nextHeading = wrapAngle(this.heading[i] + (chemA - chemB) * 0.014
        + gradientTurn + huntTurn + escapeTurn + signalTurn);
      const propulsion = motor * 0.048 * (0.12 + flagella * 1.22) * motilityScale;
      const headingCos = this.headingCos[i];
      const headingSin = this.headingSin[i];
      const chaseImpulse = predatorInvestment * flagella * 0.17 * motilityScale;
      const signalImpulse = signalStrength * (0.018 + flagella * 0.035);
      const activeDriveX = headingCos * propulsion + gradientX * chemotaxis * 1.1
        + huntDirX * chaseImpulse + escapeDirX * escapeImpulse + signalDirX * signalImpulse;
      const activeDriveY = headingSin * propulsion + gradientY * chemotaxis * 1.1
        + huntDirY * chaseImpulse + escapeDirY * escapeImpulse + signalDirY * signalImpulse;
      let vx = (this.vx[i] + this.fx[i] + activeDriveX) * this.worldGenome.friction;
      let vy = (this.vy[i] + this.fy[i] + activeDriveY) * this.worldGenome.friction;
      const speed = Math.hypot(vx, vy);
      if (speed > MAX_PARTICLE_SPEED) {
        vx *= MAX_PARTICLE_SPEED / speed;
        vy *= MAX_PARTICLE_SPEED / speed;
      }

      // The motor pays for all active drive (flagella, chemotaxis, hunting and
      // escape) plus quadratic drag work. This is coupled to energy gating
      // above, so exhausted cells genuinely slow down instead of coasting at
      // full speed with an almost-free ATP bill.
      const activeDrive = Math.hypot(activeDriveX, activeDriveY);
      const actualSpeed = Math.hypot(vx, vy);
      const motorWork = Math.abs(motor) * flagella
        * (0.22 + traits[trait + TRAIT.DISPERSAL] * 1.8) * motilityScale;
      const movementCost = activeDrive * (0.15 + flagella * 0.10)
        + motorWork * 0.018
        + actualSpeed * actualSpeed * (0.0025 + flagella * 0.006);
      energy -= movementCost;
      this.lastMotilityCost[i] = movementCost;
      this.lastMotilityEnergySpent += movementCost;
      this.totalMotilityEnergySpent += movementCost;

      // Storage is evaluated after movement. This prevents a cell from
      // spending the same ATP on locomotion and then withdrawing it again.
      if (energy < 6.4 && reserve > 0) {
        const withdrawal = Math.min(6.4 - energy, reserve * 0.13);
        energy += withdrawal;
        reserve -= withdrawal;
      } else if (energy > 8.4 && reserve < storageCapacity) {
        const deposit = Math.min((energy - 8.4) * 0.26, storageCapacity - reserve);
        energy -= deposit;
        reserve += deposit;
      }
      reserve = clamp(reserve - storageCapacity * 0.000025, 0, storageCapacity);
      this.nextReserve[i] = reserve;

      const movedX = this.x[i] + vx;
      const movedY = this.y[i] + vy;
      this.nextX[i] = movedX < 0 ? movedX + this.width : movedX >= this.width ? movedX - this.width : movedX;
      this.nextY[i] = movedY < 0 ? movedY + this.height : movedY >= this.height ? movedY - this.height : movedY;
      this.nextVx[i] = vx; this.nextVy[i] = vy;
      this.nextHeading[i] = nextHeading;
      this.nextHeadingCos[i] = Math.cos(nextHeading);
      this.nextHeadingSin[i] = Math.sin(nextHeading);
      this.nextEnergy[i] = Math.min(12, energy);
      this.nextSignal[i] = clamp(signal, 0, 1.5);
      this.nextChemA[i] = chemA;
      this.nextChemB[i] = chemB;
      this.nextMemoryA[i] = memoryA;
      this.nextMemoryB[i] = memoryB;
      this.nextAdhesionState[i] = clamp(0.5 + this.outputs[8] * 0.5, 0, 1);
      this.nextPolarity[i] = clamp(this.polarity[i] + (clamp(this.outputs[POLARITY_OUTPUT] * 1.6, -1, 1) - this.polarity[i]) * 0.06, -1, 1);
      this.age[i] += 1;

      survivors += 1;

      const chance = 0.00018 + Math.max(0, energyRatio - 1.10) * 0.00042;
      if (this.tick >= this.nextDivisionTick[i] && energy > divisionThreshold * 1.08
        && chance > 0.00019 && this.divisionCount < this.capacity) {
        const roll = hashCell(this.seed, this.tick, i, 0x1f83d9ab) / 4294967296;
        if (roll < Math.min(0.0015, chance)) this.divisionCandidates[this.divisionCount++] = i;
      }
    }

    let tmp = this.x; this.x = this.nextX; this.nextX = tmp;
    tmp = this.y; this.y = this.nextY; this.nextY = tmp;
    tmp = this.vx; this.vx = this.nextVx; this.nextVx = tmp;
    tmp = this.vy; this.vy = this.nextVy; this.nextVy = tmp;
    tmp = this.heading; this.heading = this.nextHeading; this.nextHeading = tmp;
    tmp = this.headingCos; this.headingCos = this.nextHeadingCos; this.nextHeadingCos = tmp;
    tmp = this.headingSin; this.headingSin = this.nextHeadingSin; this.nextHeadingSin = tmp;
    tmp = this.energy; this.energy = this.nextEnergy; this.nextEnergy = tmp;
    tmp = this.reserve; this.reserve = this.nextReserve; this.nextReserve = tmp;
    tmp = this.damage; this.damage = this.nextDamage; this.nextDamage = tmp;
    tmp = this.enzymeActivity; this.enzymeActivity = this.nextEnzymeActivity; this.nextEnzymeActivity = tmp;
    tmp = this.signal; this.signal = this.nextSignal; this.nextSignal = tmp;
    tmp = this.chemA; this.chemA = this.nextChemA; this.nextChemA = tmp;
    tmp = this.chemB; this.chemB = this.nextChemB; this.nextChemB = tmp;
    tmp = this.memoryA; this.memoryA = this.nextMemoryA; this.nextMemoryA = tmp;
    tmp = this.memoryB; this.memoryB = this.nextMemoryB; this.nextMemoryB = tmp;
    tmp = this.adhesionState; this.adhesionState = this.nextAdhesionState; this.nextAdhesionState = tmp;
    tmp = this.junctionState; this.junctionState = this.nextJunctionState; this.nextJunctionState = tmp;
    tmp = this.polarity; this.polarity = this.nextPolarity; this.nextPolarity = tmp;
    this.tick += 1;

    // The pair force pass recorded a conservative contact candidate set. PBD
    // resolves it, then rebuilds the spatial hash once for division queries.
    this._resolveCellCollisions(12);
    // Digested prey biomass becomes ATP for the strongest successful hunter.
    for (let i = 0; i < count; i += 1) {
      const gain = this.predationGain[i];
      if (!gain || !this.alive[i]) continue;
      const trait = this.genomeId[i] * TRAIT_COUNT;
      const capacity = 0.2 + this.bank.traits[trait + TRAIT.STORAGE] * 4.8;
      const energyRoom = 12 - this.energy[i];
      const intoEnergy = Math.min(energyRoom, gain);
      this.energy[i] += intoEnergy;
      this.reserve[i] = Math.min(capacity, this.reserve[i] + gain - intoEnergy);
    }
    this._shareTissueEnergy(count);
    // Cells that have exhausted both current ATP and local gap-junction help
    // now die. Delaying this check by one contact-transfer phase lets a tissue
    // keep a neighbour alive instead of deleting it before help can arrive.
    for (let i = 0; i < count; i += 1) {
      if (!this.alive[i] || this.energy[i] > 0.01) continue;
      this.alive[i] = 0;
      this.genomeId[i] = -1;
      this.energy[i] = 0;
      this.reserve[i] = 0;
      if (this.freeCount < this.capacity) this.freeSlots[this.freeCount++] = i;
      deaths += 1;
      survivors -= 1;
    }
    let births = 0;
    for (let c = 0; c < this.divisionCount; c += 1) {
      const parent = this.divisionCandidates[c];
      if (!this.alive[parent]) continue;
      const parentGenome = this.genomeId[parent];
      const threshold = this.bank.traits[parentGenome * TRAIT_COUNT + 1];
      if (this.energy[parent] < threshold * 1.04) continue;

      const angleJitter = (hashCell(this.seed, this.tick, parent, 0x428a2f98) / 4294967296 - 0.5) * 0.8;
      const angleBase = this.heading[parent] + angleJitter;
      let found = false;
      let childX = 0; let childY = 0; let childAngle = angleBase;
      for (let attempt = 0; attempt < 12; attempt += 1) {
        const angle = angleBase + attempt * 2.399963229728653;
        const distance = CONTACT_DIAMETER * (1.06 + attempt * 0.022);
        const candidateX = wrap(this.x[parent] + Math.cos(angle) * distance, this.width);
        const candidateY = wrap(this.y[parent] + Math.sin(angle) * distance, this.height);
        let clear = true;
        this._forNearby(candidateX, candidateY, (j) => {
          if (!clear || !this.alive[j]) return;
          const dx = deltaWrapped(this.x[j] - candidateX, this.width);
          const dy = deltaWrapped(this.y[j] - candidateY, this.height);
          if (dx * dx + dy * dy < (CONTACT_DIAMETER * 1.04) ** 2) clear = false;
        }, DIVISION_RANGE);
        if (clear) { found = true; childX = candidateX; childY = candidateY; childAngle = angle; break; }
      }
      if (!found) continue;

      const mutationRoll = hashCell(this.seed, this.tick, parent, 0x71374491) / 4294967296;
      const childGenome = mutationRoll < this.mutationRate ? this._mutateGenome(parentGenome, parent) : parentGenome;
      if (childGenome !== parentGenome) this.totalMutations += 1;
      const childEnergy = Math.min(2.4, this.energy[parent] * 0.29);
      const divisionCost = 0.36;
      if (this.energy[parent] < childEnergy + divisionCost + 0.1) continue;
      this.energy[parent] = Math.max(0.05, this.energy[parent] - childEnergy - divisionCost);
      const parentReserve = this.reserve[parent];
      const child = this._addParticle(childX, childY, childGenome, childEnergy, childAngle, parent);
      if (child >= 0) {
        this.reserve[child] = parentReserve * 0.22;
        this.reserve[parent] = parentReserve - this.reserve[child];
        this.nextDivisionTick[parent] = this.tick + 160;
        this._insertIntoSpatialIndex(child);
        births += 1;
      }
    }

    this.totalBirths += births;
    this.totalDeaths += deaths;
    this.totalPhenotypeTransitions += phenotypeTransitions;
    this.totalEnergyHarvested += energyHarvested;
    this._stepEnvironment();
    this.population = survivors + births;
    this.bank.beginTick(this.genomeId.subarray(0, this.count));
    if (refreshClusters) this._rebuildClusters();
    return this.population;
  }

  run(steps) {
    const count = Math.max(0, Math.floor(steps));
    for (let i = 0; i < count; i += 1) this.step();
    return this.getStats();
  }

  getStats() {
    // Genome live counts are maintained at construction and once at the end
    // of every tick. Rebuilding them again for a presentation snapshot was a
    // redundant O(N) pass. Accumulate all per-cell display metrics together.
    let population = 0;
    let energySum = 0;
    let reserveSum = 0;
    let resourceSum = 0;
    let speedSum = 0;
    let temperatureSum = 0;
    let lightSum = 0;
    let predatorCount = 0;
    let woundedCount = 0;
    let underAttackCount = 0;
    let signalSum = 0;
    let maxSignal = 0;
    let junctionSum = 0;
    let tissueCells = 0;
    let motilityScaleSum = 0;
    let matrixSum = 0;
    let motilityCostSum = 0;
    const phenotypeCounts = Array(PHENOTYPE_COUNT).fill(0);
    for (let i = 0; i < this.count; i += 1) {
      if (!this.alive[i]) continue;
      population += 1;
      energySum += this.energy[i];
      reserveSum += this.reserve[i];
      resourceSum += this.resourceAtCell[i];
      speedSum += Math.hypot(this.vx[i], this.vy[i]);
      temperatureSum += this.temperatureAtCell[i];
      lightSum += this.lightAtCell[i];
      const trait = this.genomeId[i] * TRAIT_COUNT;
      if (this.bank.traits[trait + TRAIT.PREDATION] > HUNTER_DISPLAY_THRESHOLD) predatorCount += 1;
      if (this.damage[i] > WOUND_DISPLAY_THRESHOLD) woundedCount += 1;
      if (this.attackSource[i] >= 0) underAttackCount += 1;
      signalSum += this.signal[i];
      maxSignal = Math.max(maxSignal, this.signal[i]);
      junctionSum += this.tissueStrength[i];
      motilityScaleSum += this.motilityScale[i];
      matrixSum += this.matrixAtCell[i];
      motilityCostSum += this.lastMotilityCost[i];
      if (this.contactCount[i] >= 1 && this.tissueStrength[i] > 0.45) tissueCells += 1;
      phenotypeCounts[this.phenotype[i]] += 1;
    }
    let lineages = 0;
    let maxGeneration = 0;
    for (let id = 0; id < MAX_GENOMES; id += 1) {
      if (!this.bank.liveCounts[id]) continue;
      lineages += 1;
      maxGeneration = Math.max(maxGeneration, this.bank.generation[id]);
    }
    return {
      tick: this.tick,
      population,
      organisms: this.multicellularCount,
      multicellular: this.multicellularCount,
      clusters: this.clusterCount,
      largestOrganism: this.largestCluster,
      lineages,
      maxGeneration,
      averageEnergy: population ? energySum / population : 0,
      births: this.totalBirths,
      deaths: this.totalDeaths,
      mutations: this.totalMutations,
      phenotypeTransitions: this.totalPhenotypeTransitions,
      phenotypeDiversity: phenotypeCounts.filter((value) => value > 0).length,
      density: population / (this.width * this.height),
      phenotypeCounts,
      resourceAverage: population ? resourceSum / population : 0,
      averageReserve: population ? reserveSum / population : 0,
      averageTemperature: population ? temperatureSum / population : 0,
      averageLight: population ? lightSum / population : 0,
      predatorCount,
      predationKills: this.totalPredationKills,
      predationEnergy: this.totalPredationEnergy,
      woundedCount,
      underAttackCount,
      averageSignal: population ? signalSum / population : 0,
      maxSignal,
      averageJunctionStrength: population ? junctionSum / population : 0,
      tissueCells,
      tissueLinks: this.tissueLinks,
      energyShared: this.lastEnergyShared,
      totalEnergyTransferred: this.totalEnergyTransferred,
      averageMotilityScale: population ? motilityScaleSum / population : 0,
      averageMatrix: population ? matrixSum / population : 0,
      averageMotilityCost: population ? motilityCostSum / population : 0,
      motilityEnergySpent: this.lastMotilityEnergySpent,
      totalMotilityEnergySpent: this.totalMotilityEnergySpent,
      nearbyPairs: this.nearbyPairs,
      movement: population ? speedSum / population : 0,
    };
  }

  _meanResource() {
    let total = 0; let n = 0;
    for (let i = 0; i < this.count; i += 1) if (this.alive[i]) { total += this.resourceAtCell[i]; n += 1; }
    return n ? total / n : 0;
  }

  _meanSpeed() {
    let total = 0; let n = 0;
    for (let i = 0; i < this.count; i += 1) if (this.alive[i]) { total += Math.hypot(this.vx[i], this.vy[i]); n += 1; }
    return n ? total / n : 0;
  }

  getCellInfo(index) {
    if (!Number.isInteger(index) || index < 0 || index >= this.count || !this.alive[index]) return null;
    const genome = this.bank.getInfo(this.genomeId[index]);
    const root = this.clusterId[index] - 1;
    const base = phenotypeOffset(index);
    return {
      index,
      x: this.x[index], y: this.y[index],
      vx: this.vx[index], vy: this.vy[index],
      speed: Math.hypot(this.vx[index], this.vy[index]),
      energy: this.energy[index], signal: this.signal[index],
      chemA: this.chemA[index], chemB: this.chemB[index],
      memoryA: this.memoryA[index], memoryB: this.memoryB[index],
      resource: this.resourceAtCell[index], reserve: this.reserve[index],
      damage: this.damage[index], underAttack: this.attackSource[index] >= 0,
      enzymeActivity: this.enzymeActivity[index],
      temperature: this.temperatureAtCell[index], light: this.lightAtCell[index],
      moisture: this.moistureAtCell[index], age: this.age[index],
      phenotype: this.phenotype[index],
      phenotypeName: PHENOTYPE_NAMES[this.phenotype[index]],
      phenotypeExpression: Array.from(this.phenotypeExpression.subarray(base, base + PHENOTYPE_COUNT)),
      adhesionState: this.adhesionState[index], polarity: this.polarity[index],
      junctionState: this.junctionState[index], tissueStrength: this.tissueStrength[index],
      motilityScale: this.motilityScale[index], energyTransfer: this.lastEnergyTransfer[index],
      motilityCost: this.lastMotilityCost[index],
      matrix: this.matrixAtCell[index],
      mechanicalShear: this.neighborShear[index], contactCount: this.contactCount[index],
      clusterId: this.clusterId[index],
      clusterSize: root >= 0 ? this.clusterSizes[root] : 1,
      genome,
    };
  }

  getNearestCell(x, y, maxDistance = 24) {
    let best = -1;
    let bestDistanceSq = maxDistance * maxDistance;
    this._forNearby(x, y, (i) => {
      if (!this.alive[i]) return;
      const dx = deltaWrapped(this.x[i] - x, this.width);
      const dy = deltaWrapped(this.y[i] - y, this.height);
      const distanceSq = dx * dx + dy * dy;
      if (distanceSq < bestDistanceSq) { bestDistanceSq = distanceSq; best = i; }
    }, Math.ceil(maxDistance / HASH_CELL_SIZE));
    return best;
  }

  getExperimentRecipe() {
    return {
      format: 'xenos-particle-experiment',
      formatVersion: 14,
      simulationVersion: '0.14.0',
      config: { seed: this.seed, profile: this.profileKey, width: this.width, height: this.height, initialPopulation: this.initialPopulation, mutationRate: this.mutationRate, initialMode: this.modeHistory[0].mode },
      modeHistory: this.modeHistory.map((entry) => ({ tick: entry.tick, mode: entry.mode })),
      steps: this.tick,
      expectedStateHash: this.stateHash(),
      note: 'Deterministic ecological particle world. Finite periodic soil resources diffuse and regenerate; temperature and light form spatial niches. Cells carry continuous metabolic and predation traits, energy-limited motors, a mechanosensitive junction circuit and a slow extracellular-matrix field. Stable low-shear contacts can damp motility and redistribute ATP; phenotypes and tissue behaviour emerge from regulation and selection, not fixed roles.',
    };
  }

  getWorldInfo() {
    return {
      seed: this.seed,
      profile: this.profile.label,
      subtitle: this.profile.subtitle,
      topology: 'continuous torus',
      neighborhood: 'genome-coded particle forces and local gene regulation',
      regeneration: this.worldGenome.regeneration,
      mutationRate: this.mutationRate,
      interactionStrength: this.worldGenome.interactionStrength,
      friction: this.worldGenome.friction,
      target: this.target,
      mode: this.mode,
      oases: this.oases,
      soilGrid: { columns: this.soilCols, rows: this.soilRows },
      meanSoilResource: this.soilResource.reduce((sum, value) => sum + value, 0) / this.soilResource.length,
      meanTemperature: this.temperatureField.reduce((sum, value) => sum + value, 0) / this.temperatureField.length,
      meanLight: this.lightField.reduce((sum, value) => sum + value, 0) / this.lightField.length,
      meanMatrix: this.matrixField.reduce((sum, value) => sum + value, 0) / this.matrixField.length,
    };
  }

  forEachBond(callback) {
    for (let i = 0; i < this.bondCount; i += 1) callback(this.bondA[i], this.bondB[i]);
  }

  stateHash() {
    // Cluster IDs/sizes are derived presentation state and the live worker
    // refreshes them less often than physics. Canonicalize them here so a
    // replay hash is independent of snapshot cadence or deferred analysis.
    this._rebuildClusters();
    let hash = 2166136261;
    const mix = (value) => { hash ^= value >>> 0; hash = Math.imul(hash, 16777619) >>> 0; };
    mix(this.seed); mix(this.tick); mix(this.width); mix(this.height); mix(this.initialPopulation);
    mix(Math.round(this.mutationRate * 1_000_000));
    mix(this.mode === 'directed' ? 1 : 0);
    for (const key of ['regeneration', 'friction', 'signalDecay', 'interactionStrength', 'reactionRate']) {
      mix(Math.round(this.worldGenome[key] * 1_000_000));
    }
    mix(Math.round(this.target.x * 100)); mix(Math.round(this.target.y * 100));
    mix(Math.round(this.target.radius * 100));
    for (const oasis of this.oases) {
      mix(Math.round(oasis.x * 100)); mix(Math.round(oasis.y * 100));
      mix(Math.round(oasis.radius * 100)); mix(Math.round(oasis.strength * 100_000));
    }
    mix(this.totalBirths); mix(this.totalDeaths); mix(this.totalMutations);
    mix(this.totalPredationKills); mix(Math.round(this.totalPredationEnergy * 100000));
    mix(Math.round(this.totalEnergyTransferred * 100000));
    mix(Math.round(this.totalMotilityEnergySpent * 100000));
    mix(this.totalPhenotypeTransitions); mix(this.count); mix(this.freeCount);
    for (let i = 0; i < this.profileKey.length; i += 1) mix(this.profileKey.charCodeAt(i));
    for (let i = 0; i < this.freeCount; i += 1) mix(this.freeSlots[i]);
    for (let i = 0; i < this.count; i += 1) {
      mix(this.alive[i]);
      if (!this.alive[i]) continue;
      mix(this.genomeId[i]); mix(this.phenotype[i]); mix(this.nextDivisionTick[i]);
      mix(Math.round(this.x[i] * 100)); mix(Math.round(this.y[i] * 100));
      mix(Math.round(this.vx[i] * 10000)); mix(Math.round(this.vy[i] * 10000));
      mix(Math.round(this.heading[i] * 10000)); mix(Math.round(this.energy[i] * 10000));
      mix(Math.round(this.signal[i] * 10000)); mix(Math.round(this.chemA[i] * 10000));
      mix(Math.round(this.chemB[i] * 10000)); mix(Math.round(this.adhesionState[i] * 10000));
      mix(Math.round(this.polarity[i] * 10000));
      mix(Math.round(this.reserve[i] * 10000)); mix(Math.round(this.damage[i] * 10000));
      mix(Math.round(this.enzymeActivity[i] * 10000));
      mix(Math.round(this.memoryA[i] * 10000)); mix(Math.round(this.memoryB[i] * 10000));
      mix(Math.round(this.junctionState[i] * 10000));
      const base = phenotypeOffset(i);
      for (let k = 0; k < PHENOTYPE_COUNT; k += 1) mix(Math.round(this.phenotypeExpression[base + k] * 100000));
    }
    this.bank.beginTick(this.genomeId.subarray(0, this.count));
    for (let id = 0; id < MAX_GENOMES; id += 1) {
      if (!this.bank.liveCounts[id]) continue;
      mix(this.bank.uid[id]); mix(this.bank.generation[id]);
      const trait = id * TRAIT_COUNT;
      for (let k = 0; k < TRAIT_COUNT; k += 1) mix(Math.round(this.bank.traits[trait + k] * 100000));
      const affinity = id * INTERACTION_COUNT;
      for (let k = 0; k < INTERACTION_COUNT; k += 1) mix(Math.round(this.bank.interactions[affinity + k] * 100000));
      const weight = id * WEIGHT_COUNT;
      for (let k = 0; k < WEIGHT_COUNT; k += 1) mix(Math.round(this.bank.weights[weight + k] * 100000));
    }
    for (let i = 0; i < SOIL_COUNT; i += 1) {
      mix(Math.round(this.soilResource[i] * 100000));
      mix(Math.round(this.soilCapacity[i] * 100000));
      mix(Math.round(this.soilMoisture[i] * 100000));
      mix(Math.round(this.temperatureField[i] * 1000));
      mix(Math.round(this.lightField[i] * 100000));
      mix(Math.round(this.matrixField[i] * 100000));
    }
    for (let root = 0; root < this.count; root += 1) if (this.clusterSizes[root]) { mix(root); mix(this.clusterSizes[root]); }
    return hash.toString(16).padStart(8, '0');
  }
}
