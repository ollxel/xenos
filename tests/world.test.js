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

test('directed resource basin increases colonization in its target region', () => {
  const options = { seed: 777, profile: 'OASIS', width: 80, height: 56 };
  const natural = new XenosWorld({ ...options, mode: 'natural' });
  const directed = new XenosWorld({ ...options, mode: 'directed' });
  natural.run(1600);
  directed.run(1600);
  assert.ok(directed.getStats().targetPopulation > natural.getStats().targetPopulation);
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
