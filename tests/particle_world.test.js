import test from 'node:test';
import assert from 'node:assert/strict';
import { ParticleWorld, PARTICLE_PHENOTYPES } from '../src/core/particle_world.js';
import { PHENOTYPE_COUNT, TRAIT, TRAIT_COUNT, INPUTS, HIDDEN, SIGNAL_OUTPUT } from '../src/core/genetics.js';

const BASE = { seed: 20261217, profile: 'BLOOM', width: 780, height: 520, initialPopulation: 360 };

test('particle world is continuous and never snaps coordinates to a lattice', () => {
  const world = new ParticleWorld(BASE);
  assert.equal(world.genotype, undefined);
  assert.ok(world.x instanceof Float32Array);
  assert.ok(world.y instanceof Float32Array);
  assert.equal(world.getStats().population, BASE.initialPopulation);
  world.run(60);
  const fractional = Array.from({ length: world.count }, (_, i) =>
    world.alive[i] && (Math.abs(world.x[i] - Math.round(world.x[i])) > 1e-3
      || Math.abs(world.y[i] - Math.round(world.y[i])) > 1e-3));
  assert.ok(fractional.some(Boolean));
  for (let i = 0; i < world.count; i += 1) {
    if (!world.alive[i]) continue;
    assert.ok(world.x[i] >= 0 && world.x[i] < world.width);
    assert.ok(world.y[i] >= 0 && world.y[i] < world.height);
  }
});

test('custom repeat tile dimensions and exact starting population are retained', () => {
  const world = new ParticleWorld({ ...BASE, width: 2200, height: 1400, initialPopulation: 900 });
  assert.equal(world.width, 2200);
  assert.equal(world.height, 1400);
  assert.equal(world.initialPopulation, 900);
  assert.equal(world.population, 900);
  assert.ok(world.x.slice(0, world.count).some((value) => value > 1800));
  assert.ok(world.y.slice(0, world.count).some((value) => value > 1100));

  const maxWorld = new ParticleWorld({ ...BASE, width: 12000, height: 12000, initialPopulation: 120 });
  assert.equal(maxWorld.width, 10000);
  assert.equal(maxWorld.height, 10000);
});

test('founder interaction matrices are independent, asymmetric and have no universal attraction bias', () => {
  const world = new ParticleWorld({ ...BASE, seed: 17 });
  const signatures = new Set();
  let strongestAsymmetry = 0;
  for (let genome = 0; genome < PHENOTYPE_COUNT; genome += 1) {
    const matrix = world.bank.interactions.subarray(genome * 25, (genome + 1) * 25);
    let mean = 0;
    let positive = 0;
    let negative = 0;
    for (let row = 0; row < 5; row += 1) {
      for (let column = 0; column < 5; column += 1) {
        const value = matrix[row * 5 + column];
        mean += value;
        if (value > 0) positive += 1;
        if (value < 0) negative += 1;
        strongestAsymmetry = Math.max(strongestAsymmetry,
          Math.abs(value - matrix[column * 5 + row]));
      }
    }
    assert.ok(Math.abs(mean / 25) < 1e-5, 'uniform cell-state mixtures must not attract every neighbour by default');
    assert.ok(positive >= 8 && negative >= 8, 'each lineage must retain both attractive and repulsive responses');
    signatures.add(Array.from(matrix, (value) => value.toFixed(3)).join(','));
  }
  assert.equal(signatures.size, PHENOTYPE_COUNT, 'founder genomes must not be cyclic copies of one interaction matrix');
  assert.ok(strongestAsymmetry > 0.5, 'pairwise response must be genuinely asymmetric');
});

test('founder cells spawn uniformly across the world like a Particle Life population', () => {
  const world = new ParticleWorld(BASE);
  const stats = world.getStats();
  assert.equal(stats.population, BASE.initialPopulation);
  assert.ok(stats.clusters > 5, 'random seeding should not begin with five hand-placed clusters');
  assert.ok(stats.largestOrganism < 20, 'random seeding should not begin with a preassembled large body');

  const quadrantCounts = [0, 0, 0, 0];
  const founderCounts = new Uint16Array(PHENOTYPE_COUNT);
  const founderBounds = Array.from({ length: PHENOTYPE_COUNT }, () => ({
    minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity,
  }));
  for (let i = 0; i < world.count; i += 1) {
    if (!world.alive[i]) continue;
    const quadrant = (world.x[i] >= world.width / 2 ? 1 : 0)
      + (world.y[i] >= world.height / 2 ? 2 : 0);
    quadrantCounts[quadrant] += 1;
    const genome = world.genomeId[i];
    founderCounts[genome] += 1;
    const bounds = founderBounds[genome];
    bounds.minX = Math.min(bounds.minX, world.x[i]);
    bounds.maxX = Math.max(bounds.maxX, world.x[i]);
    bounds.minY = Math.min(bounds.minY, world.y[i]);
    bounds.maxY = Math.max(bounds.maxY, world.y[i]);
  }
  assert.ok(quadrantCounts.every((count) => count > 40), 'all world quadrants should receive particles');
  for (let founder = 0; founder < PHENOTYPE_COUNT; founder += 1) {
    assert.equal(founderCounts[founder], BASE.initialPopulation / PHENOTYPE_COUNT);
    assert.ok(founderBounds[founder].maxX - founderBounds[founder].minX > world.width * 0.6,
      'each founder lineage should be scattered across the full world');
    assert.ok(founderBounds[founder].maxY - founderBounds[founder].minY > world.height * 0.6,
      'each founder lineage should be scattered across the full world');
  }
});

test('cell phenotype is regulatory state, not a fixed genome species or assigned job', () => {
  const world = new ParticleWorld(BASE);
  assert.equal(world.bank.species, undefined);
  assert.equal(world.species, undefined);
  assert.ok(world.phenotype instanceof Uint8Array);
  assert.equal(world.phenotypeExpression.length, world.capacity * PHENOTYPE_COUNT);
  assert.deepEqual(PARTICLE_PHENOTYPES, ['A', 'B', 'C', 'D', 'E']);
  const expression = world.phenotypeExpression.slice(0, PHENOTYPE_COUNT);
  assert.ok(Math.abs(expression.reduce((sum, value) => sum + value, 0) - 1) < 1e-5);
});

test('one inherited genome can express multiple states in different local contexts', () => {
  const world = new ParticleWorld({ ...BASE, seed: 17 });
  world.run(1500);
  const countsByGenome = new Map();
  for (let i = 0; i < world.count; i += 1) {
    if (!world.alive[i]) continue;
    const genome = world.genomeId[i];
    if (!countsByGenome.has(genome)) countsByGenome.set(genome, new Set());
    countsByGenome.get(genome).add(world.phenotype[i]);
    const base = i * PHENOTYPE_COUNT;
    const total = world.phenotypeExpression.slice(base, base + PHENOTYPE_COUNT).reduce((sum, value) => sum + value, 0);
    assert.ok(Math.abs(total - 1) < 2e-4);
  }
  assert.ok([...countsByGenome.values()].some((states) => states.size >= 2),
    'at least one clonal lineage must contain multiple regulatory phenotypes');
  assert.ok(world.getStats().phenotypeDiversity >= 2);
  assert.ok(world.getStats().phenotypeTransitions > 0);
});

test('particle interaction forces can be asymmetric between two cells', () => {
  const world = new ParticleWorld(BASE);
  world.count = 2;
  world.alive.fill(0);
  world.alive[0] = 1; world.alive[1] = 1;
  world.genomeId[0] = 0; world.genomeId[1] = 1;
  world.x[0] = 100; world.y[0] = 100;
  world.x[1] = 125; world.y[1] = 100;
  world.vx[0] = 0; world.vx[1] = 0;
  world.vy[0] = 0; world.vy[1] = 0;
  world.energy[0] = 9; world.energy[1] = 9;
  world.chemA[0] = 0.5; world.chemA[1] = 0.5;
  world.chemB[0] = 0.5; world.chemB[1] = 0.5;
  world.phenotypeExpression.fill(0);
  world.phenotypeExpression[0] = 1;
  world.phenotypeExpression[PHENOTYPE_COUNT + 1] = 1;
  world.phenotype[0] = 0; world.phenotype[1] = 1;
  world.bank.weights.fill(0);
  world.bank.interactions.fill(0);
  world.bank.interactions[0 * PHENOTYPE_COUNT + 1] = 0.12;
  world.bank.interactions[PHENOTYPE_COUNT * PHENOTYPE_COUNT + PHENOTYPE_COUNT] = -0.92;
  world.bank.beginTick(world.genomeId.subarray(0, world.count));
  world._buildSpatialIndex();
  const before = Math.hypot(world.x[1] - world.x[0], world.y[1] - world.y[0]);
  world.step();
  const after = Math.hypot(world.x[1] - world.x[0], world.y[1] - world.y[0]);
  assert.ok(after > before, `the stronger repelling response should increase separation (${before} → ${after})`);
});

test('gene-regulated polarity changes front/back adhesion along a cell heading', () => {
  const separationAfterOneStep = (polarity) => {
    const world = new ParticleWorld({ ...BASE, seed: 777 });
    world.count = 2;
    world.alive.fill(0);
    world.alive[0] = 1; world.alive[1] = 1;
    world.genomeId[0] = 0; world.genomeId[1] = 0;
    world.x[0] = 100; world.y[0] = 100;
    world.x[1] = 125; world.y[1] = 100;
    world.vx[0] = 0; world.vx[1] = 0;
    world.vy[0] = 0; world.vy[1] = 0;
    world.heading[0] = 0; world.heading[1] = Math.PI;
    world.headingCos[0] = 1; world.headingSin[0] = 0;
    world.headingCos[1] = -1; world.headingSin[1] = 0;
    world.energy[0] = 9; world.energy[1] = 9;
    world.chemA[0] = 0.5; world.chemA[1] = 0.5;
    world.chemB[0] = 0.5; world.chemB[1] = 0.5;
    world.phenotypeExpression.fill(0);
    world.phenotypeExpression[0] = 1;
    world.phenotypeExpression[PHENOTYPE_COUNT] = 1;
    world.phenotype[0] = 0; world.phenotype[1] = 0;
    world.polarity[0] = polarity; world.polarity[1] = 0;
    world.bank.weights.fill(0);
    world.bank.interactions.fill(0);
    world.bank.interactions[0] = 0.8;
    world.bank.beginTick(world.genomeId.subarray(0, world.count));
    world._buildSpatialIndex();
    world.step();
    return Math.hypot(world.x[1] - world.x[0], world.y[1] - world.y[0]);
  };
  const frontFacing = separationAfterOneStep(1);
  const backFacing = separationAfterOneStep(-1);
  assert.ok(frontFacing < backFacing,
    `front-facing attraction should be stronger than back-facing attraction (${frontFacing} < ${backFacing})`);
});

test('soft-disc collision solver removes overlap and respects toroidal boundaries', () => {
  const world = new ParticleWorld({ ...BASE, initialPopulation: 120 });
  world.count = 3;
  world.alive.fill(0);
  world.alive[0] = 1; world.alive[1] = 1; world.alive[2] = 1;
  world.x[0] = 2; world.y[0] = 200;
  world.x[1] = 5; world.y[1] = 200;
  world.x[2] = 4; world.y[2] = 200;
  world.pairA[0] = 0; world.pairB[0] = 1;
  world.pairA[1] = 0; world.pairB[1] = 2;
  world.pairA[2] = 1; world.pairB[2] = 2;
  world.pairCount = 3;
  world._buildSpatialIndex();
  world._resolveCellCollisions(8);
  const dx = Math.min(Math.abs(world.x[2] - world.x[0]), world.width - Math.abs(world.x[2] - world.x[0]));
  const dy = world.y[2] - world.y[0];
  assert.ok(Math.hypot(dx, dy) >= 8.8, 'overlapping cells must be projected to their physical diameter');
  for (const [a, b] of [[0, 1], [0, 2], [1, 2]]) {
    const ddxRaw = Math.abs(world.x[b] - world.x[a]);
    const ddx = Math.min(ddxRaw, world.width - ddxRaw);
    const ddy = world.y[b] - world.y[a];
    const separation = Math.hypot(ddx, ddy);
    assert.ok(separation >= 8.9, `cell bodies ${a}/${b} should not overlap (${separation})`);
  }
});

test('hard contact repulsion overrides gene attraction while cell bodies overlap', () => {
  const world = new ParticleWorld({ ...BASE, initialPopulation: 120 });
  world.count = 2;
  world.alive.fill(0);
  world.alive[0] = 1; world.alive[1] = 1;
  world.genomeId[0] = 0; world.genomeId[1] = 1;
  world.x[0] = 100; world.y[0] = 100;
  world.x[1] = 108; world.y[1] = 100;
  world.vx[0] = 0; world.vx[1] = 0;
  world.vy[0] = 0; world.vy[1] = 0;
  world.energy[0] = 9; world.energy[1] = 9;
  world.chemA[0] = 0.5; world.chemA[1] = 0.5;
  world.chemB[0] = 0.5; world.chemB[1] = 0.5;
  world.phenotypeExpression.fill(0);
  world.phenotypeExpression[0] = 1;
  world.phenotypeExpression[PHENOTYPE_COUNT + 1] = 1;
  world.phenotype[0] = 0; world.phenotype[1] = 1;
  world.bank.weights.fill(0);
  world.bank.interactions.fill(0.95);
  world.bank.beginTick(world.genomeId.subarray(0, world.count));
  world._buildSpatialIndex();
  world.step({ refreshClusters: false });
  const dx = Math.min(Math.abs(world.x[1] - world.x[0]), world.width - Math.abs(world.x[1] - world.x[0]));
  const dy = world.y[1] - world.y[0];
  assert.ok(Math.hypot(dx, dy) >= 8.9, 'the contact law must separate overlapping cell bodies even with a strongly attractive genome');
});

test('collision projection retains every pair in the complete force neighbourhood', () => {
  const world = new ParticleWorld({ ...BASE, initialPopulation: 120 });
  world.count = 2;
  world.alive.fill(0);
  world.alive[0] = 1; world.alive[1] = 1;
  world.genomeId[0] = 0; world.genomeId[1] = 1;
  world.x[0] = 100; world.y[0] = 100;
  world.x[1] = 125; world.y[1] = 100;
  world.vx[0] = 0; world.vx[1] = 0;
  world.vy[0] = 0; world.vy[1] = 0;
  world.energy[0] = 9; world.energy[1] = 9;
  world.chemA[0] = 0.5; world.chemA[1] = 0.5;
  world.chemB[0] = 0.5; world.chemB[1] = 0.5;
  world.phenotypeExpression.fill(0);
  world.phenotypeExpression[0] = 1;
  world.phenotypeExpression[PHENOTYPE_COUNT + 1] = 1;
  world.phenotype[0] = 0; world.phenotype[1] = 1;
  world.bank.beginTick(world.genomeId.subarray(0, world.count));
  world._buildSpatialIndex();
  world.step({ refreshClusters: false });
  assert.equal(world.nearbyPairs, 1, 'the pair at 25 units must still participate in the 30-unit force law');
  assert.equal(world.pairCount, 1, 'every pair in the force neighbourhood remains available to prevent chain-induced overlap');
});

test('bacterial metabolic equipment, storage, photopigments, flagella and defences are inherited traits', () => {
  const world = new ParticleWorld(BASE);
  const first = world.bank.getInfo(world.genomeId[0]).traits;
  const otherIndex = Array.from({ length: world.count }, (_, i) => i)
    .find((i) => world.genomeId[i] !== world.genomeId[0]);
  const second = world.bank.getInfo(world.genomeId[otherIndex]).traits;
  const keys = ['respirationComplexes', 'storageGranules', 'photopigmentComplexes', 'luminescence',
    'predation', 'membraneStrength', 'flagella', 'thermalOptimum', 'thermalTolerance', 'signalResponse'];
  for (const key of keys) {
    assert.ok(Number.isFinite(first[key]), `${key} should be represented in the inherited genome`);
    assert.ok(Number.isFinite(second[key]));
  }
  assert.notDeepEqual(keys.map((key) => first[key]), keys.map((key) => second[key]),
    'founder genomes should carry different ecological strategies');
  const parentGenome = world.genomeId[0];
  const childGenome = world.bank.mutate(parentGenome, world.rng, 1);
  const inherited = world.bank.getInfo(childGenome).traits;
  assert.ok(inherited.respirationComplexes >= 1 && inherited.respirationComplexes <= 12);
  assert.ok(inherited.storageGranules >= 0 && inherited.storageGranules <= 8);
  assert.ok(inherited.photopigmentComplexes >= 0 && inherited.photopigmentComplexes <= 8);
  assert.ok(inherited.predation >= 0 && inherited.predation <= 1);
  assert.ok(inherited.membraneStrength >= 0 && inherited.membraneStrength <= 1);
  assert.ok(inherited.flagella >= 0 && inherited.flagella <= 1);
  assert.ok(inherited.thermalOptimum >= 4 && inherited.thermalOptimum <= 40);
  assert.ok(inherited.signalResponse >= -1 && inherited.signalResponse <= 1);
});

test('extracellular signals are secreted, sensed and can attract or repel cells', () => {
  const makePair = (response, secretionBias) => {
    const world = new ParticleWorld({ ...BASE, seed: 11, initialPopulation: 120 });
    world.count = 2;
    world.alive.fill(0); world.alive[0] = 1; world.alive[1] = 1;
    world.genomeId[0] = 0; world.genomeId[1] = 1;
    world.x[0] = 100; world.y[0] = 100;
    world.x[1] = 110; world.y[1] = 100;
    world.vx.fill(0, 0, 2); world.vy.fill(0, 0, 2);
    world.heading[0] = 0; world.heading[1] = 0;
    world.headingCos[0] = 1; world.headingCos[1] = 1;
    world.headingSin[0] = 0; world.headingSin[1] = 0;
    world.worldGenome.friction = 0.92;
    world.bank.weights.fill(0);
    world.bank.interactions.fill(0);
    world.bank.traits[TRAIT.PREDATION] = 0;
    world.bank.traits[TRAIT.PREDATION + TRAIT_COUNT] = 0;
    world.bank.traits[TRAIT.EMISSION] = 0.1;
    world.bank.traits[TRAIT.EMISSION + TRAIT_COUNT] = 0.1;
    world.bank.traits[TRAIT.SIGNAL_RESPONSE] = response;
    world.bank.traits[TRAIT.SIGNAL_RESPONSE + TRAIT_COUNT] = 0;
    world.signal[0] = 0.01;
    world.signal[1] = 1;
    world.nextDivisionTick[0] = 100000; world.nextDivisionTick[1] = 100000;
    const signalBias = INPUTS * HIDDEN + HIDDEN + SIGNAL_OUTPUT * (HIDDEN + 1) + HIDDEN;
    world.bank.weights[signalBias] = secretionBias;
    world.bank.beginTick(world.genomeId.subarray(0, 2));
    world._buildSpatialIndex();
    return world;
  };

  const attractor = makePair(1, -2.8);
  const neutral = makePair(0, -2.8);
  const repellent = makePair(-1, -2.8);
  attractor.step(); neutral.step(); repellent.step();
  assert.ok(attractor.signalGradientX[0] > 0.5, 'cell should sense the neighbour emitting more signal');
  assert.ok(attractor.vx[0] > 0.025, 'positive receptor preference should move toward the source');
  assert.ok(repellent.vx[0] < -0.025, 'negative receptor preference should move away from the source');
  assert.ok(Math.abs(neutral.vx[0]) < 0.01, 'neutral receptor should not actively chemotax');

  const highSecretion = makePair(0, 2.8);
  const lowSecretion = makePair(0, -2.8);
  highSecretion.step(); lowSecretion.step();
  assert.ok(highSecretion.signal[0] > lowSecretion.signal[0] + 0.01,
    'the dedicated signal output should regulate how much signal a cell releases');
  assert.ok(highSecretion.getStats().averageSignal > 0.01,
    'secreted signal should be a measurable live ecological variable');
});

test('physical clusters are rebuilt from proximity, not a persistent organism ID', () => {
  const world = new ParticleWorld(BASE);
  world.count = 3;
  world.alive.fill(0);
  world.alive[0] = 1; world.alive[1] = 1; world.alive[2] = 1;
  world.x[0] = 100; world.y[0] = 100;
  world.x[1] = 109; world.y[1] = 100;
  world.x[2] = 300; world.y[2] = 300;
  world._buildSpatialIndex();
  world._rebuildClusters();
  const sizes = [];
  for (let i = 0; i < world.count; i += 1) if (world.clusterSizes[i]) sizes.push(world.clusterSizes[i]);
  assert.deepEqual(sizes, [2, 1]);
  assert.equal(world.organismId, undefined);
});

test('union-find clusters match exact all-pairs proximity, including torus seams', () => {
  const world = new ParticleWorld({ ...BASE, initialPopulation: 120, seed: 2468 });
  for (let i = 0; i < world.count; i += 1) {
    world.x[i] = world.rng() * world.width;
    world.y[i] = world.rng() * world.height;
    world.alive[i] = i % 7 === 0 ? 0 : 1;
  }
  // Explicit contact across both toroidal seams.
  world.alive[0] = 1; world.alive[1] = 1; world.alive[2] = 1; world.alive[3] = 1;
  world.x[0] = 2; world.y[0] = 3;
  world.x[1] = world.width - 6; world.y[1] = 4;
  world.x[2] = world.width - 5; world.y[2] = world.height - 4;
  world.x[3] = 12; world.y[3] = world.height - 3;
  world._buildSpatialIndex();
  world._rebuildClusters();

  const parent = Int32Array.from({ length: world.count }, (_, i) => world.alive[i] ? i : -1);
  const find = (value) => {
    while (parent[value] !== value) {
      parent[value] = parent[parent[value]];
      value = parent[value];
    }
    return value;
  };
  const limitSq = 10.2 * 10.2;
  for (let i = 0; i < world.count; i += 1) {
    if (!world.alive[i]) continue;
    for (let j = i + 1; j < world.count; j += 1) {
      if (!world.alive[j]) continue;
      const dxRaw = Math.abs(world.x[j] - world.x[i]);
      const dyRaw = Math.abs(world.y[j] - world.y[i]);
      const dx = Math.min(dxRaw, world.width - dxRaw);
      const dy = Math.min(dyRaw, world.height - dyRaw);
      if (dx * dx + dy * dy > limitSq) continue;
      const a = find(i); const b = find(j);
      if (a !== b) parent[b] = a;
    }
  }
  for (let i = 0; i < world.count; i += 1) {
    if (!world.alive[i]) continue;
    for (let j = 0; j < world.count; j += 1) {
      if (!world.alive[j]) continue;
      assert.equal(world.clusterId[i] === world.clusterId[j], find(i) === find(j),
        `pair ${i},${j} must have the same component in union-find and all-pairs reference`);
    }
  }
});

test('finite soil patches are depleted locally while adjacent cells slowly diffuse and regenerate', () => {
  const world = new ParticleWorld({ ...BASE, initialPopulation: 120, seed: 777 });
  world.count = 1;
  world.alive.fill(0);
  world.alive[0] = 1;
  world.genomeId[0] = 0;
  world.x[0] = world.soilCellWidth * 20.5;
  world.y[0] = world.soilCellHeight * 18.5;
  world.energy[0] = 10;
  world.worldGenome.friction = 0;
  world.bank.weights.fill(0);
  world.bank.interactions.fill(0);
  world.bank.traits[TRAIT.PHOTOPIGMENT] = 0;
  world.bank.beginTick(world.genomeId.subarray(0, world.count));
  world._buildSpatialIndex();
  const local = 18 * world.soilCols + 20;
  const distant = 2 * world.soilCols + 2;
  const beforeLocal = world.soilResource[local];
  const beforeDistant = world.soilResource[distant];
  world.run(100);
  assert.ok(world.soilResource[local] < beforeLocal - 0.04, 'the occupied patch should be consumed');
  assert.ok(beforeDistant - world.soilResource[distant] < (beforeLocal - world.soilResource[local]) * 0.2, 'the local occupied patch should lose much more resource than a distant patch');
  assert.ok(world.soilResource.every((value) => value > 0 && Number.isFinite(value)));
  assert.ok(world.temperatureField.some((value) => value < 15));
  assert.ok(world.temperatureField.some((value) => value > 30));
  assert.ok(world.lightField.some((value) => value < 0.3));
  assert.ok(world.lightField.some((value) => value > 0.7));
});

test('photopigments, storage granules, flagella, thermal optimum and membrane defence have measurable effects', () => {
  const solo = (seed) => {
    const world = new ParticleWorld({ ...BASE, seed, width: 2000, height: 2000, initialPopulation: 120 });
    world.count = 1;
    world.alive.fill(0);
    world.alive[0] = 1;
    world.genomeId[0] = 0;
    world.x[0] = 500; world.y[0] = 500;
    world.energy[0] = 1;
    world.reserve[0] = 0;
    world.nextDivisionTick[0] = 100000;
    world.bank.weights.fill(0);
    world.bank.interactions.fill(0);
    world.bank.traits[TRAIT.PREDATION] = 0;
    world.bank.beginTick(world.genomeId.subarray(0, 1));
    world._buildSpatialIndex();
    return world;
  };

  const phototroph = solo(2); const nonPhototroph = solo(2);
  for (const world of [phototroph, nonPhototroph]) {
    world.soilResource.fill(0.015); world.soilCapacity.fill(0.015);
    world.lightField.fill(1);
  }
  phototroph.bank.traits[TRAIT.PHOTOPIGMENT] = 1;
  nonPhototroph.bank.traits[TRAIT.PHOTOPIGMENT] = 0;
  phototroph.run(20); nonPhototroph.run(20);
  assert.ok(phototroph.energy[0] > nonPhototroph.energy[0] + 0.25,
    'photopigments should harvest light energy when soil nutrients are scarce');

  const storing = solo(3); const nonStoring = solo(3);
  for (const world of [storing, nonStoring]) {
    world.soilResource.fill(1); world.soilCapacity.fill(1);
    world.energy[0] = 12;
  }
  storing.bank.traits[TRAIT.STORAGE] = 1;
  nonStoring.bank.traits[TRAIT.STORAGE] = 0;
  storing.run(20); nonStoring.run(20);
  assert.ok(storing.reserve[0] > nonStoring.reserve[0] + 2,
    'storage inclusions should retain energy that would otherwise be discarded at the ATP cap');

  const flagellated = solo(4); const nonFlagellated = solo(4);
  const motorBias = INPUTS * HIDDEN + HIDDEN + 7 * (HIDDEN + 1) + HIDDEN;
  for (const world of [flagellated, nonFlagellated]) world.bank.weights[motorBias] = 1;
  flagellated.bank.traits[TRAIT.FLAGELLA] = 1;
  nonFlagellated.bank.traits[TRAIT.FLAGELLA] = 0.02;
  flagellated.run(30); nonFlagellated.run(30);
  assert.ok(Math.hypot(flagellated.vx[0], flagellated.vy[0])
    > Math.hypot(nonFlagellated.vx[0], nonFlagellated.vy[0]) * 2,
  'flagella investment should materially increase regulated propulsion');

  const warmAdapted = solo(5); const coldAdapted = solo(5);
  warmAdapted.temperatureField.fill(10); coldAdapted.temperatureField.fill(10);
  warmAdapted.bank.traits[TRAIT.THERMAL_OPTIMUM] = 10;
  coldAdapted.bank.traits[TRAIT.THERMAL_OPTIMUM] = 38;
  warmAdapted.bank.traits[TRAIT.THERMAL_TOLERANCE] = 0;
  coldAdapted.bank.traits[TRAIT.THERMAL_TOLERANCE] = 0;
  warmAdapted.bank.traits[TRAIT.MEMBRANE] = 0.2;
  coldAdapted.bank.traits[TRAIT.MEMBRANE] = 0.2;
  warmAdapted.run(40); coldAdapted.run(40);
  assert.ok(warmAdapted.energy[0] > coldAdapted.energy[0] + 1,
    'a membrane tuned to the local thermal niche should retain more metabolic efficiency');

  const weakMembrane = new ParticleWorld({ ...BASE, seed: 7, initialPopulation: 120 });
  const strongMembrane = new ParticleWorld({ ...BASE, seed: 7, initialPopulation: 120 });
  for (const [world, membrane] of [[weakMembrane, 0.05], [strongMembrane, 0.95]]) {
    world.count = 2; world.alive.fill(0); world.alive[0] = 1; world.alive[1] = 1;
    world.genomeId[0] = 0; world.genomeId[1] = 1;
    world.x[0] = 100; world.y[0] = 100; world.x[1] = 110; world.y[1] = 100;
    world.worldGenome.friction = 0;
    world.nextDivisionTick[0] = 100000; world.nextDivisionTick[1] = 100000;
    world.bank.weights.fill(0); world.bank.interactions.fill(0);
    world.bank.traits[TRAIT.PREDATION] = 0.95;
    world.bank.traits[TRAIT.FLAGELLA] = 0.95;
    world.bank.traits[TRAIT.MEMBRANE] = 0.05;
    world.bank.traits[TRAIT.PREDATION + TRAIT_COUNT] = 0.02;
    world.bank.traits[TRAIT.FLAGELLA + TRAIT_COUNT] = 0.05;
    world.bank.traits[TRAIT.MEMBRANE + TRAIT_COUNT] = membrane;
    world.enzymeActivity[0] = 1;
    world.bank.beginTick(world.genomeId.subarray(0, 2));
    world._buildSpatialIndex();
    world.run(40);
  }
  assert.ok(strongMembrane.damage[1] < weakMembrane.damage[1] * 0.85,
    'a reinforced membrane should reduce lytic damage');
  assert.ok(strongMembrane.damage[1] > 0, 'reinforced membranes should not grant absolute immunity');
});

test('contact predators can breach a weak membrane and convert prey biomass into energy', () => {
  const world = new ParticleWorld({ ...BASE, initialPopulation: 120, seed: 7 });
  world.count = 2;
  world.alive.fill(0);
  world.alive[0] = 1; world.alive[1] = 1;
  world.genomeId[0] = 0; world.genomeId[1] = 1;
  world.x[0] = 100; world.y[0] = 100;
  world.x[1] = 110; world.y[1] = 100;
  world.vx.fill(0, 0, 2); world.vy.fill(0, 0, 2);
  world.energy[0] = 10; world.energy[1] = 10;
  world.reserve.fill(0, 0, 2);
  world.nextDivisionTick[0] = 100000; world.nextDivisionTick[1] = 100000;
  world.bank.weights.fill(0);
  world.bank.interactions.fill(0);
  world.bank.traits[TRAIT.PREDATION] = 0.95;
  world.bank.traits[TRAIT.FLAGELLA] = 0.95;
  world.bank.traits[TRAIT.MEMBRANE] = 0.05;
  world.bank.traits[TRAIT.PREDATION + TRAIT_COUNT] = 0.02;
  world.bank.traits[TRAIT.FLAGELLA + TRAIT_COUNT] = 0.05;
  world.bank.traits[TRAIT.MEMBRANE + TRAIT_COUNT] = 0.05;
  world.enzymeActivity[0] = 1;
  world.bank.beginTick(world.genomeId.subarray(0, world.count));
  world._buildSpatialIndex();
  world.soilResource.fill(0.015); world.soilCapacity.fill(0.015); world.lightField.fill(0);
  world.run(3);
  const earlyStats = world.getStats();
  assert.equal(earlyStats.underAttackCount, 1, 'the low-predation cell should be explicitly marked as the current target');
  assert.equal(earlyStats.woundedCount, 1, 'an ordinary non-hunting lineage should accumulate membrane damage');
  let energyRoseAtLysis = false;
  for (let tick = 0; tick < 100 && world.totalPredationKills === 0; tick += 1) {
    const before = world.energy[0] + world.reserve[0];
    world.step();
    if (world.totalPredationKills > 0) {
      energyRoseAtLysis = world.energy[0] + world.reserve[0] > before + 0.5;
    }
  }
  assert.equal(world.totalPredationKills, 1, 'a sustained attack should eventually lyse a vulnerable prey cell');
  assert.equal(world.alive[1], 0);
  assert.ok(energyRoseAtLysis, 'digested prey biomass should enter the hunter on the lysis tick');
  assert.ok(world.totalPredationEnergy > 0);
});

test('continuous nutrient fields and directed mode provide measurable selection pressure', () => {
  const natural = new ParticleWorld({ ...BASE, profile: 'OASIS' });
  const oasis = natural.oases[0];
  const atWell = natural._sampleNutrient(oasis.x, oasis.y);
  const farAway = natural._sampleNutrient((oasis.x + natural.width * 0.46) % natural.width, (oasis.y + natural.height * 0.46) % natural.height);
  assert.ok(atWell > farAway);
  const open = new ParticleWorld(BASE);
  const directed = new ParticleWorld({ ...BASE, mode: 'directed' });
  assert.ok(directed._sampleNutrient(directed.target.x, directed.target.y) > open._sampleNutrient(open.target.x, open.target.y));
});

test('analytic nutrient gradients match finite differences in every environment', () => {
  for (const profile of ['BLOOM', 'OASIS', 'TIDAL', 'RELAY']) {
    const world = new ParticleWorld({ ...BASE, profile, mode: 'directed' });
    world.tick = 347;
    const x = world.width * 0.37;
    const y = world.height * 0.61;
    const gradient = new Float32Array(2);
    world._sampleNutrientGradient(x, y, gradient);
    const epsilon = 0.05;
    const dx = (world._sampleNutrient(x + epsilon, y) - world._sampleNutrient(x - epsilon, y)) / (2 * epsilon);
    const dy = (world._sampleNutrient(x, y + epsilon) - world._sampleNutrient(x, y - epsilon)) / (2 * epsilon);
    assert.ok(Math.abs(gradient[0] - dx) < 0.0008, `${profile} x-gradient mismatch: ${gradient[0]} vs ${dx}`);
    assert.ok(Math.abs(gradient[1] - dy) < 0.0008, `${profile} y-gradient mismatch: ${gradient[1]} vs ${dy}`);
  }
});


test('developmental memory is slowly inherited, mutable and included in replay state', () => {
  const world = new ParticleWorld(BASE);
  const parent = 0;
  world.memoryA[parent] = 0.91;
  world.memoryB[parent] = 0.14;
  const before = world.stateHash();
  world.memoryA[parent] = 0.89;
  assert.notEqual(world.stateHash(), before, 'developmental memory must participate in deterministic state');

  const child = world._addParticle(
    world.x[parent] + 12, world.y[parent] + 2,
    world.genomeId[parent], 2.0, world.heading[parent], parent,
  );
  assert.ok(child >= 0);
  assert.ok(Math.abs(world.memoryA[child] - 0.89 * 0.94) <= 0.013);
  assert.ok(Math.abs(world.memoryB[child] - 0.14 * 0.94) <= 0.013);
  assert.notEqual(world.memoryA[child], world.memoryA[parent], 'daughter inherits memory with small variation');
  assert.equal(world.getCellInfo(child).memoryA, world.memoryA[child]);
});

test('batched physics can defer cluster analysis without changing deterministic state', () => {
  const reference = new ParticleWorld(BASE);
  const batched = new ParticleWorld(BASE);
  reference.run(140);
  for (let i = 0; i < 140; i += 1) batched.step({ refreshClusters: false });
  assert.equal(batched.stateHash(), reference.stateHash(), 'hashing must canonicalize deferred cluster data itself');
  assert.equal(batched.clusterCount, reference.clusterCount);
  assert.equal(batched.largestCluster, reference.largestCluster);
});

test('same seed and mode history reproduce an identical version-13 ecological replay', () => {
  const a = new ParticleWorld(BASE);
  a.run(130);
  a.setMode('directed');
  a.run(190);
  const recipe = a.getExperimentRecipe();
  assert.equal(recipe.format, 'xenos-particle-experiment');
  assert.equal(recipe.formatVersion, 13);
  assert.equal(recipe.simulationVersion, '0.13.0');
  assert.equal(recipe.config.initialPopulation, BASE.initialPopulation);
  const b = new ParticleWorld({ ...recipe.config, mode: recipe.config.initialMode });
  let event = 1;
  while (b.tick < recipe.steps) {
    while (event < recipe.modeHistory.length && recipe.modeHistory[event].tick === b.tick) {
      b.setMode(recipe.modeHistory[event].mode);
      event += 1;
    }
    b.step();
  }
  assert.equal(b.stateHash(), recipe.expectedStateHash);
});

test('particle lookup and inspector expose live phenotype expression and inherited genome', () => {
  const world = new ParticleWorld(BASE);
  const x = world.x[0]; const y = world.y[0];
  assert.equal(world.getNearestCell(x + 0.2, y + 0.1, 10), 0);
  const info = world.getCellInfo(0);
  assert.ok(info);
  assert.equal(info.phenotype, world.phenotype[0]);
  assert.equal(info.phenotypeExpression.length, PHENOTYPE_COUNT);
  assert.equal(info.genome.interactions.length, PHENOTYPE_COUNT);
  assert.ok(info.genome.interactions.every((row) => row.length === PHENOTYPE_COUNT));
  assert.ok(Number.isFinite(info.polarity));
  assert.ok(info.genome.uid > 0);
});

test('cached heading vectors remain synchronized with the live heading', () => {
  const world = new ParticleWorld({ ...BASE, seed: 6789 });
  world.run(90);
  for (let i = 0; i < world.count; i += 1) {
    if (!world.alive[i]) continue;
    assert.ok(Math.abs(world.headingCos[i] - Math.cos(world.heading[i])) < 1e-5);
    assert.ok(Math.abs(world.headingSin[i] - Math.sin(world.heading[i])) < 1e-5);
  }
});

test('dead particle slots are recycled rather than increasing storage forever', () => {
  const world = new ParticleWorld(BASE);
  const oldCount = world.count;
  world.freeSlots[0] = 12;
  world.freeCount = 1;
  world.alive[12] = 0;
  const inserted = world._addParticle(123, 123, 0, 5, 0, -1, 0);
  assert.equal(inserted, 12);
  assert.equal(world.count, oldCount);
  assert.equal(world.alive[12], 1);
});

test('different seeds form small contact groups and preserve distinct selectable ecological lineages', () => {
  const seeds = [1, 42, 99, 20261217];
  const meanPredation = [];
  let woundedNonHunters = 0;
  for (const seed of seeds) {
    const world = new ParticleWorld({ seed, profile: 'BLOOM', width: 1000, height: 1000, initialPopulation: 1000 });
    world.run(1000);
    const stats = world.getStats();
    assert.ok(stats.population >= 900 && stats.population <= 1800,
      `seed ${seed}: population should remain viable and bounded (${stats.population})`);
    assert.ok(stats.clusters > stats.population * 0.78, `seed ${seed}: most cells should remain in small near-contact components (${stats.clusters}/${stats.population})`);
    assert.ok(stats.largestOrganism < 100,
      `seed ${seed}: no giant proximity blob should dominate (${stats.largestOrganism})`);
    assert.ok(stats.lineages > 5, `seed ${seed}: mutation descendants should create additional lineages`);
    assert.ok(stats.mutations > 0, `seed ${seed}: some replication mutations should be inherited by descendants`);
    assert.ok(stats.phenotypeDiversity >= 3, `seed ${seed}: local expression should remain differentiated`);
    let predatorSum = 0;
    for (let i = 0; i < world.count; i += 1) {
      if (!world.alive[i]) continue;
      const trait = world.genomeId[i] * TRAIT_COUNT;
      const predation = world.bank.traits[trait + TRAIT.PREDATION];
      predatorSum += predation;
      if (predation <= 0.45 && world.damage[i] > 0.05) woundedNonHunters += 1;
    }
    meanPredation.push(predatorSum / stats.population);
  }
  assert.ok(Math.max(...meanPredation) - Math.min(...meanPredation) > 0.035,
    'independent seeds should retain different evolved hunting investment rather than converge on a scripted class');
  assert.ok(woundedNonHunters > 50,
    'ordinary low-predation cells must visibly accumulate lytic damage in the ecological trials');
});

test('long-run morphogenesis remains bounded and preserves differentiated clusters', () => {
  const world = new ParticleWorld({ ...BASE, initialPopulation: 240, seed: 17 });
  world.run(3000);
  const stats = world.getStats();
  assert.ok(stats.population > 150, 'the ecosystem should remain viable');
  assert.ok(stats.population < 1300, `growth should remain bounded (${stats.population} cells)`);
  assert.ok(stats.clusters >= 3);
  assert.ok(stats.multicellular >= 2, 'at least two connected multicellular structures should persist');
  assert.ok(stats.largestOrganism >= 2, 'at least some near-contact cell groups should persist');
  assert.ok(stats.phenotypeDiversity >= 3);
  assert.ok(stats.movement > 0);
  assert.ok(stats.phenotypeTransitions > 0);
  assert.ok(stats.averageSignal > 0.01, 'the extracellular signal field should remain measurable during long runs');
  assert.ok(stats.mutations > 0, 'replication should create heritable variants');
  assert.ok(stats.lineages > 5, 'mutant descendants should form additional lineages');
  let maxPenetration = 0;
  for (let i = 0; i < world.count; i += 1) {
    if (!world.alive[i]) continue;
    world._forNearby(world.x[i], world.y[i], (j) => {
      if (j <= i || !world.alive[j]) return;
      let dx = world.x[j] - world.x[i];
      let dy = world.y[j] - world.y[i];
      if (dx > world.width * 0.5) dx -= world.width;
      else if (dx < -world.width * 0.5) dx += world.width;
      if (dy > world.height * 0.5) dy -= world.height;
      else if (dy < -world.height * 0.5) dy += world.height;
      const distance = Math.hypot(dx, dy);
      if (distance < 9) maxPenetration = Math.max(maxPenetration, 9 - distance);
    }, 2);
  }
  assert.ok(maxPenetration <= 0.2, `volume exclusion should keep residual overlap below 0.2 units (${maxPenetration})`);
  for (let i = 0; i < world.count; i += 1) {
    if (!world.alive[i]) continue;
    assert.ok(Number.isFinite(world.x[i]) && Number.isFinite(world.y[i]));
    assert.ok(Number.isFinite(world.energy[i]));
    for (let k = 0; k < PHENOTYPE_COUNT; k += 1) assert.ok(Number.isFinite(world.phenotypeExpression[i * PHENOTYPE_COUNT + k]));
  }
});
