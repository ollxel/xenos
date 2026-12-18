import test from 'node:test';
import assert from 'node:assert/strict';
import { XenosWorld, WORLD_PROFILES } from '../src/core/world.js';

test('same seed and configuration replay to the same state hash', () => {
  const options = { seed: 912367, profile: 'TIDAL', width: 64, height: 48, mode: 'natural' };
  const a = new XenosWorld(options);
  const b = new XenosWorld(options);
  a.run(420);
  b.run(420);
  assert.equal(a.stateHash(), b.stateHash());
  assert.deepEqual(a.getStats(), b.getStats());
});

test('different seeds produce different initial worlds', () => {
  const a = new XenosWorld({ seed: 11, profile: 'BLOOM', width: 64, height: 48 });
  const b = new XenosWorld({ seed: 12, profile: 'BLOOM', width: 64, height: 48 });
  assert.notEqual(a.stateHash(), b.stateHash());
});

test('world profiles encode genuinely different substrates', () => {
  const worlds = Object.keys(WORLD_PROFILES).map((profile) => new XenosWorld({ seed: 77, profile, width: 64, height: 48 }));
  const signatures = new Set(worlds.map((world) => `${world.worldGenome.topology}/${world.worldGenome.neighborhood}/${world.worldGenome.resourceLaw}`));
  assert.equal(signatures.size, 4);
});

test('cells reproduce and inherited programs mutate into new lineages', () => {
  const world = new XenosWorld({ seed: 20261216, profile: 'OASIS', width: 64, height: 48 });
  const initial = world.initialPopulation;
  world.run(1400);
  const stats = world.getStats();
  assert.ok(stats.births > 0, 'at least one reproduction event should occur');
  assert.ok(stats.population > initial, 'the population should grow beyond the founders');
  assert.ok(stats.lineages > 4, 'mutations should create inherited variants');
});

test('directed selection pressure increases resource availability in the target basin', () => {
  const options = { seed: 777, profile: 'OASIS', width: 80, height: 56 };
  const natural = new XenosWorld({ ...options, mode: 'natural' });
  const directed = new XenosWorld({ ...options, mode: 'directed' });
  natural.run(1600);
  directed.run(1600);
  const averageTargetNutrient = (world) => {
    let total = 0;
    let count = 0;
    for (let i = 0; i < world.size; i += 1) {
      if (!world.targetMask[i]) continue;
      total += world.nutrient[i];
      count += 1;
    }
    return total / count;
  };
  assert.ok(averageTargetNutrient(directed) > averageTargetNutrient(natural));
});

test('neighborhood sizes match world laws away from edges', () => {
  const moore = new XenosWorld({ seed: 1, profile: 'BLOOM', width: 64, height: 48 });
  const von = new XenosWorld({ seed: 1, profile: 'OASIS', width: 64, height: 48 });
  const hex = new XenosWorld({ seed: 1, profile: 'TIDAL', width: 64, height: 48 });
  const center = 24 * 64 + 32;
  assert.equal(moore.neighborCount[center], 8);
  assert.equal(von.neighborCount[center], 4);
  assert.equal(hex.neighborCount[center], 6);
});


test('exported replay recipe reproduces mode changes and the exact state hash', () => {
  const config = { seed: 445566, profile: 'RELAY', width: 64, height: 48, mode: 'natural' };
  const original = new XenosWorld(config);
  original.run(280);
  original.setMode('directed');
  original.run(360);
  original.setMode('natural');
  original.run(240);
  const recipe = original.getExperimentRecipe();

  const replay = new XenosWorld({ ...recipe.config, mode: recipe.config.initialMode });
  let changeIndex = 1;
  while (replay.tick < recipe.steps) {
    while (changeIndex < recipe.modeHistory.length && recipe.modeHistory[changeIndex].tick === replay.tick) {
      replay.setMode(recipe.modeHistory[changeIndex].mode);
      changeIndex += 1;
    }
    replay.step();
  }
  assert.equal(replay.stateHash(), recipe.expectedStateHash);
});

test('Oasis replay preserves its randomized resource-island placement', () => {
  const config = { seed: 445566, profile: 'OASIS', width: 64, height: 48, mode: 'natural' };
  const original = new XenosWorld(config);
  original.run(220);
  original.setMode('directed');
  original.run(280);
  const recipe = original.getExperimentRecipe();
  const replay = new XenosWorld({ ...recipe.config, mode: recipe.config.initialMode });
  let changeIndex = 1;
  while (replay.tick < recipe.steps) {
    while (changeIndex < recipe.modeHistory.length && recipe.modeHistory[changeIndex].tick === replay.tick) {
      replay.setMode(recipe.modeHistory[changeIndex].mode);
      changeIndex += 1;
    }
    replay.step();
  }
  assert.deepEqual(replay.oases, original.oases);
  assert.equal(replay.stateHash(), recipe.expectedStateHash);
});

test('state hash includes dimensions and mutation settings', () => {
  const a = new XenosWorld({ seed: 42, profile: 'BLOOM', width: 64, height: 48, mutationRate: 0.01 });
  const b = new XenosWorld({ seed: 42, profile: 'BLOOM', width: 64, height: 48, mutationRate: 0.05 });
  const c = new XenosWorld({ seed: 42, profile: 'BLOOM', width: 80, height: 48, mutationRate: 0.01 });
  assert.notEqual(a.stateHash(), b.stateHash());
  assert.notEqual(a.stateHash(), c.stateHash());
  const d = new XenosWorld({ seed: 42, profile: 'BLOOM', width: 64, height: 48, mutationRate: 0.01, crowdingCost: 0.08 });
  assert.notEqual(a.stateHash(), d.stateHash());
});


test('crowding pressure prevents the Bloom world from locking into full occupancy', () => {
  const world = new XenosWorld({ seed: 20261216, profile: 'BLOOM', width: 80, height: 56 });
  world.run(4000);
  const stats = world.getStats();
  assert.ok(stats.population < world.size * 0.95, `unexpected saturation: ${stats.population}/${world.size}`);
  assert.ok(stats.births > 0);
  assert.ok(stats.deaths > 0, 'crowded colonies should experience turnover');
});

test('stronger crowding pressure reduces carrying capacity in a matched Bloom world', () => {
  const low = new XenosWorld({ seed: 20261216, profile: 'BLOOM', width: 64, height: 48, crowdingCost: 0.02 });
  const high = new XenosWorld({ seed: 20261216, profile: 'BLOOM', width: 64, height: 48, crowdingCost: 0.06 });
  low.run(3000);
  high.run(3000);
  assert.ok(high.getStats().population < low.getStats().population);
});

test('signal field becomes locally observable to cells and is not only decorative', () => {
  const world = new XenosWorld({ seed: 20261216, profile: 'RELAY', width: 80, height: 56 });
  world.run(2500);
  let maxLocalSignal = 0;
  let responsiveCells = 0;
  for (let i = 0; i < world.size; i += 1) {
    if (world.genotype[i] < 0) continue;
    let localSignal = 0;
    const count = world.neighborCount[i];
    for (let k = 0; k < count; k += 1) localSignal += world.signal[world.neighbors[i * 8 + k]];
    localSignal /= Math.max(1, count);
    maxLocalSignal = Math.max(maxLocalSignal, localSignal);
    if (localSignal * world.worldGenome.signalSensitivity > 0.2) responsiveCells += 1;
  }
  assert.ok(maxLocalSignal > 0.02, `signal field remained too weak: ${maxLocalSignal}`);
  assert.ok(responsiveCells > 0, 'some living cells should receive a non-trivial signal input');
});


test('founder protocells grow into coherent multicellular organisms', () => {
  const world = new XenosWorld({ seed: 20261216, profile: 'BLOOM', width: 64, height: 48 });
  assert.equal(world.getStats().organisms, 4);
  assert.equal(world.getStats().population, 4);
  world.run(100);
  for (let id = 1; id <= 4; id += 1) {
    assert.ok(world.organismCounts[id] > 10, `founder organism ${id} should grow as a connected body`);
  }
  const stats = world.getStats();
  assert.equal(stats.organisms, 4, 'ordinary divisions must preserve the parent organism identity before budding');
  assert.equal(stats.multicellular, 4);
  assert.ok(stats.largestOrganism > 20);
});

test('organism budding creates independent descendants with explicit parent identity', () => {
  const world = new XenosWorld({ seed: 20261216, profile: 'BLOOM', width: 64, height: 48 });
  world.run(260);
  const stats = world.getStats();
  assert.ok(stats.sporeBirths > 0, 'at least one detached propagule should found a new organism');
  assert.ok(stats.organisms > world.initialOrganisms);
  const ids = new Set(world.organismId.filter((id) => id > 0));
  assert.ok(ids.size > 4);
  const child = [...ids].find((id) => world.organismParent[id] > 0);
  assert.ok(child, 'new organism should carry its parent organism ID');
  assert.ok(world.organismCounts[child] > 0);
});

test('organism identity is included in deterministic replay hashes', () => {
  const a = new XenosWorld({ seed: 909, profile: 'BLOOM', width: 64, height: 48 });
  const b = new XenosWorld({ seed: 909, profile: 'BLOOM', width: 64, height: 48 });
  a.run(700); b.run(700);
  assert.equal(a.stateHash(), b.stateHash());
  const recipe = a.getExperimentRecipe();
  assert.equal(recipe.formatVersion, 2);
  assert.equal(recipe.simulationVersion, '0.2.0');
});


test('each live organism ID describes one connected body after reconciliation', () => {
  const world = new XenosWorld({ seed: 20261217, profile: 'OASIS', width: 64, height: 48 });
  world.run(900);
  const visited = new Uint8Array(world.size);
  const componentCounts = new Map();
  const stack = new Int32Array(world.size);
  for (let start = 0; start < world.size; start += 1) {
    const organism = world.organismId[start];
    if (organism <= 0 || visited[start]) continue;
    let top = 0;
    stack[top++] = start;
    visited[start] = 1;
    componentCounts.set(organism, (componentCounts.get(organism) ?? 0) + 1);
    while (top > 0) {
      const index = stack[--top];
      for (let k = 0; k < world.neighborCount[index]; k += 1) {
        const neighbor = world.neighbors[index * 8 + k];
        if (visited[neighbor] || world.genotype[neighbor] < 0 || world.organismId[neighbor] !== organism) continue;
        visited[neighbor] = 1;
        stack[top++] = neighbor;
      }
    }
  }
  for (const [organism, components] of componentCounts) {
    assert.equal(components, 1, `organism ${organism} is represented by multiple disconnected bodies`);
  }
});
