import { createRng, hashCell, mix32, normalizeSeed } from './rng.js';
import { GenomeBank, MAX_GENOMES, TRAIT_COUNT } from './genetics.js';

export const PARTICLE_ROLES = Object.freeze({ CORE: 0, HARVESTER: 1, MEMBRANE: 2, MOTOR: 3, REPRODUCTIVE: 4 });
export const PARTICLE_ROLE_NAMES = Object.freeze(['core', 'harvester', 'membrane', 'motor', 'reproductive']);
export const DEFAULT_SPACE = Object.freeze({ width: 1040, height: 700 });
export const MAX_PARTICLES = 2600;

const CELL_RADIUS = 4.6;
const REST_DISTANCE = CELL_RADIUS * 2.25;
const INTERACTION_RADIUS = 25;
const HASH_CELL_SIZE = 10;
const HASH_RANGE = Math.ceil(INTERACTION_RADIUS / HASH_CELL_SIZE);
const TAU = Math.PI * 2;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const wrap = (value, extent) => ((value % extent) + extent) % extent;
const deltaWrapped = (delta, extent) => delta > extent * 0.5 ? delta - extent : delta < -extent * 0.5 ? delta + extent : delta;

export const PARTICLE_PROFILES = Object.freeze({
  BLOOM: { label: 'Bloom', subtitle: 'A gentle continuous resource field with broad, diffuse gradients.', law: 'uniform', mutationRate: 0.018, regeneration: 1.0 },
  OASIS: { label: 'Oasis', subtitle: 'Separated nutrient wells create distinct ecological niches.', law: 'oasis', mutationRate: 0.022, regeneration: 0.92 },
  TIDAL: { label: 'Tidal', subtitle: 'Moving resource bands reward migration and flexible cell roles.', law: 'tidal', mutationRate: 0.02, regeneration: 1.08 },
  RELAY: { label: 'Relay', subtitle: 'Interference-like resource bands and chemical signalling.', law: 'relay', mutationRate: 0.025, regeneration: 0.96 },
});

export class ParticleWorld {
  constructor(options = {}) {
    this.seed = normalizeSeed(options.seed ?? 424242);
    this.width = clamp(Number(options.width ?? DEFAULT_SPACE.width), 520, 1800);
    this.height = clamp(Number(options.height ?? DEFAULT_SPACE.height), 360, 1200);
    this.profileKey = PARTICLE_PROFILES[options.profile] ? options.profile : 'BLOOM';
    this.profile = PARTICLE_PROFILES[this.profileKey];
    this.mode = options.mode === 'directed' ? 'directed' : 'natural';
    this.modeHistory = [{ tick: 0, mode: this.mode }];
    this.mutationRate = clamp(options.mutationRate ?? this.profile.mutationRate, 0, 0.2);
    this.tick = 0;
    this.capacity = MAX_PARTICLES;
    this.count = 0;
    this.population = 0;
    this.totalBirths = 0;
    this.totalDeaths = 0;
    this.totalSporeBirths = 0;
    this.nextOrganismId = 1;
    this.totalEnergyHarvested = 0;
    this.rng = createRng(this.seed ^ 0xC8013EA4);
    this.bank = new GenomeBank(this.seed);

    this.x = new Float32Array(this.capacity); this.nextX = new Float32Array(this.capacity);
    this.y = new Float32Array(this.capacity); this.nextY = new Float32Array(this.capacity);
    this.vx = new Float32Array(this.capacity); this.nextVx = new Float32Array(this.capacity);
    this.vy = new Float32Array(this.capacity); this.nextVy = new Float32Array(this.capacity);
    this.fx = new Float32Array(this.capacity); this.fy = new Float32Array(this.capacity);
    this.energy = new Float32Array(this.capacity); this.nextEnergy = new Float32Array(this.capacity);
    this.signal = new Float32Array(this.capacity); this.nextSignal = new Float32Array(this.capacity);
    this.genomeId = new Int16Array(this.capacity); this.genomeId.fill(-1);
    this.organismId = new Int32Array(this.capacity); this.organismId.fill(-1);
    this.alive = new Uint8Array(this.capacity);
    this.role = new Uint8Array(this.capacity);
    this.roleExpression = new Float32Array(this.capacity * 5);
    this.age = new Uint32Array(this.capacity);
    this.nextDivisionTick = new Uint32Array(this.capacity);
    this.neighborCount = new Uint8Array(this.capacity);
    this.sameNeighborCount = new Uint8Array(this.capacity);
    this.neighborSectorMask = new Uint8Array(this.capacity);
    this.localSignal = new Float32Array(this.capacity);
    this.resourceAtCell = new Float32Array(this.capacity);
    this.gradientX = new Float32Array(this.capacity);
    this.gradientY = new Float32Array(this.capacity);
    this.divisionCandidates = new Int32Array(this.capacity);
    this.divisionCount = 0;
    this.organismParent = new Uint32Array(this.capacity + 1);
    this.organismBornAt = new Uint32Array(this.capacity + 1);
    this.organismCounts = new Uint16Array(this.capacity + 1);
    this.organismRoleBias = new Float32Array(MAX_GENOMES * 4);
    this.organismVisited = new Uint8Array(this.capacity);

    this.hashCols = Math.ceil(this.width / HASH_CELL_SIZE);
    this.hashRows = Math.ceil(this.height / HASH_CELL_SIZE);
    this.hashHeads = new Int32Array(this.hashCols * this.hashRows);
    this.hashNext = new Int32Array(this.capacity);
    this.bondA = new Int32Array(this.capacity * 8);
    this.bondB = new Int32Array(this.capacity * 8);
    this.bondCount = 0;
    this.nearbyPairs = 0;

    this.rngWorld = createRng(this.seed ^ 0xAD90777D);
    this.oases = [];
    this.target = { x: this.width * 0.77, y: this.height * 0.5, radius: Math.min(this.width, this.height) * 0.16 };
    this._buildWorldGenome();
    this._seedFounders();
    this._buildSpatialIndex();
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
      cohesion: 0.78 + this.rngWorld() * 0.42,
      friction: 0.88 + this.rngWorld() * 0.045,
      signalDecay: 0.91 + this.rngWorld() * 0.055,
      mutationRate: this.mutationRate,
      target: this.target,
    };
  }

  _seedFounders() {
    const genomes = this.bank.createFounders(4);
    const centres = this.profile.law === 'oasis' && this.oases.length >= 4
      ? this.oases.slice(0, 4).map(({ x, y }) => ({ x, y }))
      : [
        { x: this.width * 0.22, y: this.height * 0.24 },
        { x: this.width * 0.73, y: this.height * 0.22 },
        { x: this.width * 0.27, y: this.height * 0.75 },
        { x: this.width * 0.74, y: this.height * 0.74 },
      ];

    for (let g = 0; g < genomes.length; g += 1) {
      const genomeId = genomes[g];
      const biasBase = genomeId * 4;
      for (let k = 0; k < 4; k += 1) this.organismRoleBias[biasBase + k] = 0.12 + this.rng() * 0.53;
      // Each founder starts with a different regulatory temperament, not merely a different paint colour.
      this.organismRoleBias[biasBase + (g % 4)] = 0.62 + this.rng() * 0.2;
      const centre = centres[g];
      const initialCount = 7 + (g % 2) * 2;
      for (let c = 0; c < initialCount; c += 1) {
        const angle = c * 2.399963229728653 + g * 0.73;
        const radius = c === 0 ? 0 : 7.2 + (c % 3) * 2.7;
        const x = centre.x + Math.cos(angle) * radius;
        const y = centre.y + Math.sin(angle) * radius;
        this._addParticle(x, y, genomeId, g + 1, 7.0 + this.rng() * 0.55, angle + Math.PI * 0.5);
      }
      this.organismParent[g + 1] = 0;
      this.organismBornAt[g + 1] = 0;
    }
    this.nextOrganismId = 5;
    this.bank.beginTick(this.genomeId.subarray(0, this.count));
    this._countOrganisms();
    this.population = this.count;
  }

  _addParticle(x, y, genomeId, organismId, energy, direction = 0, parentIndex = -1) {
    if (this.count >= this.capacity) return -1;
    const i = this.count++;
    this.x[i] = wrap(x, this.width);
    this.y[i] = wrap(y, this.height);
    this.vx[i] = parentIndex >= 0 ? this.vx[parentIndex] * 0.6 + Math.cos(direction) * 0.12 : Math.cos(direction) * 0.2;
    this.vy[i] = parentIndex >= 0 ? this.vy[parentIndex] * 0.6 + Math.sin(direction) * 0.12 : Math.sin(direction) * 0.2;
    this.energy[i] = energy;
    this.signal[i] = parentIndex >= 0 ? this.signal[parentIndex] * 0.5 : 0.06;
    this.genomeId[i] = genomeId;
    this.organismId[i] = organismId;
    this.alive[i] = 1;
    this.role[i] = PARTICLE_ROLES.CORE;
    this.age[i] = 0;
    this.nextDivisionTick[i] = this.tick + (parentIndex >= 0 ? 180 : 90);
    if (parentIndex >= 0) {
      const source = parentIndex * 5;
      const target = i * 5;
      for (let k = 0; k < 5; k += 1) this.roleExpression[target + k] = this.roleExpression[source + k] * 0.88;
    } else {
      const target = i * 5;
      const bias = genomeId * 4;
      this.roleExpression[target] = 0.28;
      this.roleExpression[target + PARTICLE_ROLES.HARVESTER] = 0.10 + this.organismRoleBias[bias + 1] * 0.16;
      this.roleExpression[target + PARTICLE_ROLES.MEMBRANE] = 0.10 + this.organismRoleBias[bias] * 0.16;
      this.roleExpression[target + PARTICLE_ROLES.MOTOR] = 0.10 + this.organismRoleBias[bias + 2] * 0.16;
      this.roleExpression[target + PARTICLE_ROLES.REPRODUCTIVE] = 0.08 + this.organismRoleBias[bias + 3] * 0.16;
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
    const nx = x / this.width;
    const ny = y / this.height;
    let value;
    if (this.profile.law === 'uniform') {
      value = 0.56 + 0.14 * Math.sin(nx * 6.4 + 0.3) * Math.cos(ny * 5.1 - 0.7)
        + 0.07 * Math.sin(nx * 15.1 + ny * 8.3 + 0.8);
    } else if (this.profile.law === 'oasis') {
      value = 0.10;
      for (const oasis of this.oases) {
        const dx = deltaWrapped(x - oasis.x, this.width);
        const dy = deltaWrapped(y - oasis.y, this.height);
        value += oasis.strength * 0.42 * Math.exp(-(dx * dx + dy * dy) / (oasis.radius * oasis.radius * 1.9));
      }
    } else if (this.profile.law === 'tidal') {
      const wave = 0.5 + 0.5 * Math.sin(nx * TAU * 2.1 - this.tick * 0.009 + Math.sin(ny * 7) * 0.6);
      value = 0.18 + wave * 0.82;
    } else {
      const wave = 0.5 + 0.5 * Math.sin(nx * 18 + Math.sin(ny * 9 + this.tick * 0.002) * 2.2)
        * Math.cos(ny * 14 - this.tick * 0.003);
      value = 0.16 + wave * 0.84;
    }
    if (this.mode === 'directed') {
      const dx = deltaWrapped(x - this.target.x, this.width);
      const dy = deltaWrapped(y - this.target.y, this.height);
      value += 0.65 * Math.exp(-(dx * dx + dy * dy) / (this.target.radius * this.target.radius));
    }
    return clamp(value * this.worldGenome.regeneration, 0.025, 1.12);
  }

  _nutrientGradient(x, y) {
    const h = 8;
    const gx = this._sampleNutrient(wrap(x + h, this.width), y) - this._sampleNutrient(wrap(x - h, this.width), y);
    const gy = this._sampleNutrient(x, wrap(y + h, this.height)) - this._sampleNutrient(x, wrap(y - h, this.height));
    return [gx / (2 * h), gy / (2 * h)];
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

  _forNearby(x, y, callback) {
    const bx = Math.floor(wrap(x, this.width) / HASH_CELL_SIZE);
    const by = Math.floor(wrap(y, this.height) / HASH_CELL_SIZE);
    for (let oy = -HASH_RANGE; oy <= HASH_RANGE; oy += 1) {
      const row = (by + oy + this.hashRows) % this.hashRows;
      for (let ox = -HASH_RANGE; ox <= HASH_RANGE; ox += 1) {
        const col = (bx + ox + this.hashCols) % this.hashCols;
        let j = this.hashHeads[row * this.hashCols + col];
        while (j >= 0) {
          callback(j);
          j = this.hashNext[j];
        }
      }
    }
  }

  _mutateGenome(parentGenome, parentIndex) {
    const rng = createRng(mix32(hashCell(this.seed, this.tick, parentIndex, 0x9e3779b9)));
    const childGenome = this.bank.mutate(parentGenome, rng, this.mutationRate);
    if (childGenome === parentGenome) return childGenome;
    const source = parentGenome * 4;
    const target = childGenome * 4;
    for (let k = 0; k < 4; k += 1) {
      this.organismRoleBias[target + k] = clamp(this.organismRoleBias[source + k] + (rng() - 0.5) * 0.12, 0.04, 0.92);
    }
    return childGenome;
  }

  _nextOrganismId(parentId) {
    for (let attempts = 0; attempts < this.capacity; attempts += 1) {
      const id = this.nextOrganismId;
      this.nextOrganismId = id >= this.capacity ? 1 : id + 1;
      if (this.organismCounts[id] === 0) {
        this.organismParent[id] = parentId;
        this.organismBornAt[id] = this.tick;
        return id;
      }
    }
    return 0;
  }

  step() {
    const count = this.count;
    this.bank.beginTick(this.genomeId.subarray(0, count));
    this._buildSpatialIndex();
    this.fx.fill(0, 0, count); this.fy.fill(0, 0, count);
    this.neighborCount.fill(0, 0, count); this.sameNeighborCount.fill(0, 0, count);
    this.neighborSectorMask.fill(0, 0, count);
    this.localSignal.fill(0, 0, count);
    this.bondCount = 0;
    this.nearbyPairs = 0;

    for (let i = 0; i < count; i += 1) {
      if (!this.alive[i]) continue;
      const organism = this.organismId[i];
      const xi = this.x[i]; const yi = this.y[i];
      this._forNearby(xi, yi, (j) => {
        if (j <= i || !this.alive[j]) return;
        let dx = deltaWrapped(this.x[j] - xi, this.width);
        let dy = deltaWrapped(this.y[j] - yi, this.height);
        const distanceSq = dx * dx + dy * dy;
        if (distanceSq > INTERACTION_RADIUS * INTERACTION_RADIUS || distanceSq < 0.0001) return;
        const distance = Math.sqrt(distanceSq);
        const same = this.organismId[j] === organism;
        let magnitude = 0;
        if (same) {
          const geneA = this.genomeId[i] * TRAIT_COUNT;
          const geneB = this.genomeId[j] * TRAIT_COUNT;
          const adhesion = (this.bank.traits[geneA + 5] + this.bank.traits[geneB + 5]) * 0.5;
          const membraneA = this.roleExpression[i * 5 + PARTICLE_ROLES.MEMBRANE];
          const membraneB = this.roleExpression[j * 5 + PARTICLE_ROLES.MEMBRANE];
          const cohesion = adhesion * (0.72 + (membraneA + membraneB) * 0.28) * this.worldGenome.cohesion;
          const error = distance - REST_DISTANCE;
          magnitude = error < 0 ? error * 0.11 : Math.min(error * 0.0085 * cohesion, 0.13);
          if (distance < 17 && this.bondCount < this.bondA.length) {
            this.bondA[this.bondCount] = i;
            this.bondB[this.bondCount] = j;
            this.bondCount += 1;
          }
          if (distance < 19) {
            this.sameNeighborCount[i] += 1;
            this.sameNeighborCount[j] += 1;
            let sector = Math.round(Math.atan2(dy, dx) / (Math.PI / 4));
            sector = (sector + 8) & 7;
            this.neighborSectorMask[i] |= (1 << sector);
            this.neighborSectorMask[j] |= (1 << ((sector + 4) & 7));
          }
          this.localSignal[i] += this.signal[j];
          this.localSignal[j] += this.signal[i];
        } else if (distance < REST_DISTANCE * 1.04) {
          magnitude = (distance - REST_DISTANCE * 1.04) * 0.16;
        }
        if (magnitude !== 0) {
          const nx = dx / distance; const ny = dy / distance;
          const force = magnitude;
          this.fx[i] += nx * force; this.fy[i] += ny * force;
          this.fx[j] -= nx * force; this.fy[j] -= ny * force;
        }
        this.neighborCount[i] += 1;
        this.neighborCount[j] += 1;
        this.nearbyPairs += 1;
      });
    }

    this.divisionCount = 0;
    let energyHarvested = 0;
    let survivors = 0;
    let deaths = 0;

    for (let i = 0; i < count; i += 1) {
      if (!this.alive[i]) {
        this.nextX[i] = this.x[i]; this.nextY[i] = this.y[i];
        this.nextVx[i] = 0; this.nextVy[i] = 0;
        this.nextEnergy[i] = this.energy[i]; this.nextSignal[i] = this.signal[i];
        continue;
      }
      const genomeId = this.genomeId[i];
      const trait = genomeId * TRAIT_COUNT;
      const bias = genomeId * 4;
      const expression = i * 5;
      const resource = this._sampleNutrient(this.x[i], this.y[i]);
      const [gradientX, gradientY] = this._nutrientGradient(this.x[i], this.y[i]);
      this.resourceAtCell[i] = resource;
      this.gradientX[i] = gradientX; this.gradientY[i] = gradientY;
      const gradientMagnitude = Math.min(1, Math.hypot(gradientX, gradientY) * 28);
      const mask = this.neighborSectorMask[i];
      let exposedSectors = 0;
      for (let bit = 0; bit < 8; bit += 1) exposedSectors += (mask >> bit) & 1;
      const surface = 1 - exposedSectors / 8;
      const energyRatio = this.energy[i] / this.bank.traits[trait + 1];
      const localSignal = this.sameNeighborCount[i] > 0 ? this.localSignal[i] / this.sameNeighborCount[i] : 0;
      const organismSize = this.organismCounts[this.organismId[i]] || 1;
      const membraneBias = this.organismRoleBias[bias];
      const harvesterBias = this.organismRoleBias[bias + 1];
      const motorBias = this.organismRoleBias[bias + 2];
      const reproductiveBias = this.organismRoleBias[bias + 3];
      const targets = [
        clamp(0.16 + (1 - surface) * 0.62 - resource * 0.02, 0.04, 0.84),
        clamp(0.08 + harvesterBias * 0.55 + resource * 0.22 + surface * 0.12 + clamp(0.95 - energyRatio, 0, 0.5) * 0.16, 0.04, 0.96),
        clamp(0.05 + membraneBias * 0.52 + surface * 0.42, 0.03, 0.96),
        clamp(0.06 + motorBias * 0.72 + gradientMagnitude * 0.72 + localSignal * 0.12, 0.02, 0.98),
        clamp(0.05 + reproductiveBias * 0.42 + clamp((energyRatio - 1.0) * 0.55, 0, 0.34) + Math.min(0.12, organismSize * 0.002), 0.02, 0.94),
      ];
      let bestRole = 0;
      let bestExpression = -1;
      for (let role = 0; role < 5; role += 1) {
        const current = this.roleExpression[expression + role];
        const next = current + (targets[role] - current) * 0.2;
        this.roleExpression[expression + role] = next;
        if (next > bestExpression) { bestExpression = next; bestRole = role; }
      }
      this.role[i] = bestRole;

      const harvestExpression = this.roleExpression[expression + PARTICLE_ROLES.HARVESTER];
      const motorExpression = this.roleExpression[expression + PARTICLE_ROLES.MOTOR];
      const reproductiveExpression = this.roleExpression[expression + PARTICLE_ROLES.REPRODUCTIVE];
      const membraneExpression = this.roleExpression[expression + PARTICLE_ROLES.MEMBRANE];
      const uptake = resource * this.bank.traits[trait] * (0.045 + harvestExpression * 0.07);
      const maintenance = this.bank.traits[trait + 2] * (0.55 + membraneExpression * 0.2 + motorExpression * 0.22 + reproductiveExpression * 1.1);
      const speedCost = (Math.abs(this.vx[i]) + Math.abs(this.vy[i])) * 0.00028;
      const energy = this.energy[i] + uptake - maintenance - speedCost;
      energyHarvested += uptake;
      const signal = this.signal[i] * this.worldGenome.signalDecay
        + this.bank.traits[trait + 4] * (harvestExpression * 0.035 + motorExpression * 0.045);

      const noise = hashCell(this.seed, this.tick, i, 0x5be0cd19) / 4294967296 * TAU;
      const gradientDrive = (harvestExpression * 0.014 + motorExpression * motorBias * 0.19);
      const activeMotility = 0.006 + motorExpression * motorBias * 0.11;
      let vx = (this.vx[i] + this.fx[i] + gradientX * gradientDrive + Math.cos(noise) * activeMotility) * this.worldGenome.friction;
      let vy = (this.vy[i] + this.fy[i] + gradientY * gradientDrive + Math.sin(noise) * activeMotility) * this.worldGenome.friction;
      const speed = Math.hypot(vx, vy);
      if (speed > 2.1) { vx *= 2.1 / speed; vy *= 2.1 / speed; }

      this.nextX[i] = wrap(this.x[i] + vx, this.width);
      this.nextY[i] = wrap(this.y[i] + vy, this.height);
      this.nextVx[i] = vx; this.nextVy[i] = vy;
      this.nextEnergy[i] = Math.min(10, energy);
      this.nextSignal[i] = clamp(signal, 0, 1.5);
      this.age[i] += 1;
      if (energy <= 0.01) {
        this.alive[i] = 0;
        this.genomeId[i] = -1;
        this.organismId[i] = -1;
        deaths += 1;
        continue;
      }
      survivors += 1;

      const threshold = this.bank.traits[trait + 1];
      const reproductiveDrive = this.roleExpression[expression + PARTICLE_ROLES.REPRODUCTIVE];
      const divisionChance = 0.001 + reproductiveDrive * 0.006 + Math.max(0, energyRatio - 1.12) * 0.004;
      if (this.tick >= this.nextDivisionTick[i] && energy > threshold * 1.1 && divisionChance > 0.002 && this.divisionCount < this.capacity) {
        const roll = hashCell(this.seed, this.tick, i, 0x1f83d9ab) / 4294967296;
        if (roll < divisionChance) this.divisionCandidates[this.divisionCount++] = i;
      }
    }

    let tmp = this.x; this.x = this.nextX; this.nextX = tmp;
    tmp = this.y; this.y = this.nextY; this.nextY = tmp;
    tmp = this.vx; this.vx = this.nextVx; this.nextVx = tmp;
    tmp = this.vy; this.vy = this.nextVy; this.nextVy = tmp;
    tmp = this.energy; this.energy = this.nextEnergy; this.nextEnergy = tmp;
    tmp = this.signal; this.signal = this.nextSignal; this.nextSignal = tmp;
    this.tick += 1;
    this._buildSpatialIndex();

    let births = 0;
    for (let c = 0; c < this.divisionCount && this.count < this.capacity; c += 1) {
      const parent = this.divisionCandidates[c];
      if (!this.alive[parent]) continue;
      const organism = this.organismId[parent];
      const genome = this.genomeId[parent];
      const base = parent * 5;
      const reproductive = this.roleExpression[base + PARTICLE_ROLES.REPRODUCTIVE];
      const angleHash = hashCell(this.seed, this.tick, parent, 0x428a2f98) / 4294967296 * TAU;
      let found = false;
      let childX = 0; let childY = 0;
      for (let attempt = 0; attempt < 9; attempt += 1) {
        const angle = angleHash + attempt * 2.399963229728653;
        const distance = REST_DISTANCE * (1.08 + attempt * 0.055);
        const candidateX = wrap(this.x[parent] + Math.cos(angle) * distance, this.width);
        const candidateY = wrap(this.y[parent] + Math.sin(angle) * distance, this.height);
        let clear = true;
        this._forNearby(candidateX, candidateY, (j) => {
          if (!clear || !this.alive[j]) return;
          const dx = deltaWrapped(this.x[j] - candidateX, this.width);
          const dy = deltaWrapped(this.y[j] - candidateY, this.height);
          if (dx * dx + dy * dy < (CELL_RADIUS * 1.95) ** 2) clear = false;
        });
        if (clear) { found = true; childX = candidateX; childY = candidateY; break; }
      }
      if (!found) continue;
      const mutationRoll = hashCell(this.seed, this.tick, parent, 0x71374491) / 4294967296;
      const childGenome = mutationRoll < this.mutationRate ? this._mutateGenome(genome, parent) : genome;
      let childOrganism = organism;
      if (reproductive > 0.72 && (this.organismCounts[organism] || 0) > 18 && mutationRoll < this.mutationRate * 0.15) {
        childOrganism = this._nextOrganismId(organism) || organism;
      }
      const childEnergy = Math.min(2.0, this.energy[parent] * 0.3);
      this.energy[parent] = Math.max(0.12, this.energy[parent] - childEnergy - 0.35);
      const child = this._addParticle(childX, childY, childGenome, childOrganism, childEnergy, angleHash, parent);
      if (child >= 0) {
        this.nextDivisionTick[parent] = this.tick + 180;
        births += 1;
        this.organismCounts[childOrganism] += 1;
        if (childOrganism !== organism) this.totalSporeBirths += 1;
        const bucket = this._bucketIndex(childX, childY);
        this.hashNext[child] = this.hashHeads[bucket];
        this.hashHeads[bucket] = child;
      }
    }

    this.totalBirths += births;
    this.totalDeaths += deaths;
    this.totalEnergyHarvested += energyHarvested;
    this.population = survivors + births;
    this.bank.beginTick(this.genomeId.subarray(0, this.count));
    this._countOrganisms();
    return this.population;
  }

  _countOrganisms() {
    this.organismCounts.fill(0);
    for (let i = 0; i < this.count; i += 1) {
      if (this.alive[i] && this.organismId[i] > 0) this.organismCounts[this.organismId[i]] += 1;
    }
  }

  run(steps) {
    const count = Math.max(0, Math.floor(steps));
    for (let i = 0; i < count; i += 1) this.step();
    return this.getStats();
  }

  getStats() {
    this.bank.beginTick(this.genomeId.subarray(0, this.count));
    this._countOrganisms();
    let population = 0; let energySum = 0; let roleTotal = 0;
    const roleCounts = [0, 0, 0, 0, 0];
    for (let i = 0; i < this.count; i += 1) {
      if (!this.alive[i]) continue;
      population += 1;
      energySum += this.energy[i];
      roleCounts[this.role[i]] += 1;
      roleTotal += 1;
    }
    let organisms = 0; let multicellular = 0; let largestOrganism = 0; let lineages = 0; let maxGeneration = 0;
    for (let id = 1; id < this.organismCounts.length; id += 1) {
      const size = this.organismCounts[id];
      if (!size) continue;
      organisms += 1;
      if (size > 1) multicellular += 1;
      if (size > largestOrganism) largestOrganism = size;
    }
    for (let id = 0; id < MAX_GENOMES; id += 1) {
      if (!this.bank.liveCounts[id]) continue;
      lineages += 1;
      maxGeneration = Math.max(maxGeneration, this.bank.generation[id]);
    }
    return {
      tick: this.tick, population, organisms, multicellular, largestOrganism, lineages, maxGeneration,
      averageEnergy: population ? energySum / population : 0,
      births: this.totalBirths, deaths: this.totalDeaths, sporeBirths: this.totalSporeBirths,
      density: population / (this.width * this.height),
      roleCounts,
      cellTypes: roleCounts,
      resourceAverage: population ? this._meanResource() : 0,
      nearbyPairs: this.nearbyPairs,
      movement: this._meanSpeed(),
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
    const expression = index * 5;
    return {
      index,
      x: this.x[index], y: this.y[index],
      vx: this.vx[index], vy: this.vy[index],
      speed: Math.hypot(this.vx[index], this.vy[index]),
      energy: this.energy[index], signal: this.signal[index],
      resource: this.resourceAtCell[index], age: this.age[index],
      role: PARTICLE_ROLE_NAMES[this.role[index]],
      roleExpression: Array.from(this.roleExpression.subarray(expression, expression + 5)),
      organismId: this.organismId[index],
      organismSize: this.organismCounts[this.organismId[index]],
      organismParent: this.organismParent[this.organismId[index]] || null,
      organismAge: this.tick - this.organismBornAt[this.organismId[index]],
      genome,
    };
  }

  getNearestCell(x, y, maxDistance = 22) {
    let best = -1; let bestDistanceSq = maxDistance * maxDistance;
    this._forNearby(x, y, (i) => {
      if (!this.alive[i]) return;
      const dx = deltaWrapped(this.x[i] - x, this.width);
      const dy = deltaWrapped(this.y[i] - y, this.height);
      const distanceSq = dx * dx + dy * dy;
      if (distanceSq < bestDistanceSq) { bestDistanceSq = distanceSq; best = i; }
    });
    return best;
  }

  getExperimentRecipe() {
    return {
      format: 'xenos-particle-experiment',
      formatVersion: 3,
      simulationVersion: '0.3.0',
      config: { seed: this.seed, profile: this.profileKey, width: this.width, height: this.height, mutationRate: this.mutationRate, initialMode: this.modeHistory[0].mode },
      modeHistory: this.modeHistory.map((entry) => ({ tick: entry.tick, mode: entry.mode })),
      steps: this.tick,
      expectedStateHash: this.stateHash(),
      note: 'Deterministic continuous-space particle replay. Spatial hashing is broad-phase neighbor lookup only; positions remain floating-point.',
    };
  }

  getWorldInfo() {
    return {
      seed: this.seed, profile: this.profile.label, subtitle: this.profile.subtitle,
      topology: 'continuous torus', neighborhood: 'radius-based particle interactions',
      regeneration: this.worldGenome.regeneration, mutationRate: this.mutationRate,
      cohesion: this.worldGenome.cohesion, friction: this.worldGenome.friction,
      target: this.target, mode: this.mode, oases: this.oases,
    };
  }

  forEachBond(callback) {
    for (let i = 0; i < this.bondCount; i += 1) callback(this.bondA[i], this.bondB[i]);
  }

  stateHash() {
    let hash = 2166136261;
    const mix = (value) => { hash ^= value >>> 0; hash = Math.imul(hash, 16777619) >>> 0; };
    mix(this.seed); mix(this.tick); mix(this.width); mix(this.height);
    mix(this.mode === 'directed' ? 1 : 0); mix(this.totalBirths); mix(this.totalDeaths); mix(this.totalSporeBirths);
    for (let i = 0; i < this.profileKey.length; i += 1) mix(this.profileKey.charCodeAt(i));
    for (let i = 0; i < this.count; i += 1) {
      mix(this.alive[i]);
      if (!this.alive[i]) continue;
      mix(this.organismId[i]); mix(this.genomeId[i]); mix(this.role[i]);
      mix(this.nextDivisionTick[i]);
      mix(Math.round(this.x[i] * 100)); mix(Math.round(this.y[i] * 100));
      mix(Math.round(this.vx[i] * 10000)); mix(Math.round(this.vy[i] * 10000));
      mix(Math.round(this.energy[i] * 10000)); mix(Math.round(this.signal[i] * 10000));
      const base = i * 5;
      for (let role = 0; role < 5; role += 1) mix(Math.round(this.roleExpression[base + role] * 10000));
    }
    this.bank.beginTick(this.genomeId.subarray(0, this.count));
    for (let id = 0; id < MAX_GENOMES; id += 1) {
      if (!this.bank.liveCounts[id]) continue;
      mix(this.bank.uid[id]); mix(this.bank.generation[id]);
      const trait = id * TRAIT_COUNT;
      for (let k = 0; k < TRAIT_COUNT; k += 1) mix(Math.round(this.bank.traits[trait + k] * 100000));
      const bias = id * 4;
      for (let k = 0; k < 4; k += 1) mix(Math.round(this.organismRoleBias[bias + k] * 100000));
      const weight = id * 43;
      for (let k = 0; k < 43; k += 1) mix(Math.round(this.bank.weights[weight + k] * 100000));
    }
    for (let id = 1; id < this.nextOrganismId && id < this.organismParent.length; id += 1) {
      if (!this.organismCounts[id]) continue;
      mix(id); mix(this.organismParent[id]); mix(this.organismBornAt[id]); mix(this.organismCounts[id]);
    }
    return hash.toString(16).padStart(8, '0');
  }
}
