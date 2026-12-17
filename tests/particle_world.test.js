import test from 'node:test';
import assert from 'node:assert/strict';
import { ParticleWorld, PARTICLE_ROLES, PARTICLE_ROLE_NAMES } from '../src/core/particle_world.js';

const BASE = { seed: 20261217, profile: 'BLOOM', width: 780, height: 520 };

test('particle worlds use floating-point space, not a cell lattice', () => {
  const world = new ParticleWorld(BASE);
  assert.equal(world.genotype, undefined, 'the particle engine must not expose a grid genotype array');
  assert.ok(world.x instanceof Float32Array);
  assert.ok(world.y instanceof Float32Array);
  assert.equal(world.getStats().population, 32);
  world.run(60);
  const fractional = Array.from({ length: world.count }, (_, i) => world.alive[i] && (Math.abs(world.x[i] - Math.round(world.x[i])) > 1e-3 || Math.abs(world.y[i] - Math.round(world.y[i])) > 1e-3));
  assert.ok(fractional.some(Boolean), 'particles must retain non-integer positions');
  for (let i = 0; i < world.count; i += 1) {
    if (!world.alive[i]) continue;
    assert.ok(world.x[i] >= 0 && world.x[i] < world.width);
    assert.ok(world.y[i] >= 0 && world.y[i] < world.height);
  }
});

test('founder organisms start as separate spatial clusters', () => {
  const world = new ParticleWorld(BASE);
  assert.equal(world.getStats().organisms, 4);
  const centres = [];
  for (let organism = 1; organism <= 4; organism += 1) {
    const cells = [];
    for (let i = 0; i < world.count; i += 1) if (world.alive[i] && world.organismId[i] === organism) cells.push(i);
    assert.ok(cells.length >= 7);
    const x = cells.reduce((sum, i) => sum + world.x[i], 0) / cells.length;
    const y = cells.reduce((sum, i) => sum + world.y[i], 0) / cells.length;
    centres.push({ x, y });
  }
  for (let a = 0; a < centres.length; a += 1) {
    for (let b = a + 1; b < centres.length; b += 1) {
      const dx = Math.abs(centres[a].x - centres[b].x);
      const dy = Math.abs(centres[a].y - centres[b].y);
      assert.ok(Math.hypot(dx, dy) > 100, 'founder clusters should begin apart from one another');
    }
  }
});

test('same-organism particles repel at very short range and relax toward soft-body spacing', () => {
  const world = new ParticleWorld(BASE);
  world.count = 2;
  world.alive.fill(0);
  world.alive[0] = 1; world.alive[1] = 1;
  world.genomeId[0] = 0; world.genomeId[1] = 0;
  world.organismId[0] = 1; world.organismId[1] = 1;
  world.x[0] = 100; world.y[0] = 100;
  world.x[1] = 102; world.y[1] = 100;
  world.vx[0] = 0; world.vx[1] = 0; world.vy[0] = 0; world.vy[1] = 0;
  world.energy[0] = 8; world.energy[1] = 8;
  world.organismCounts.fill(0); world.organismCounts[1] = 2;
  world._buildSpatialIndex();
  const before = Math.hypot(world.x[1] - world.x[0], world.y[1] - world.y[0]);
  world.step();
  const after = Math.hypot(world.x[1] - world.x[0], world.y[1] - world.y[0]);
  assert.ok(after > before, `expected short-range repulsion to expand distance (${before} → ${after})`);
});

test('continuous resource fields create spatial gradients and directed pressure', () => {
  const natural = new ParticleWorld({ ...BASE, profile: 'OASIS' });
  const oasis = natural.oases[0];
  const atWell = natural._sampleNutrient(oasis.x, oasis.y);
  const farAway = natural._sampleNutrient((oasis.x + natural.width * 0.46) % natural.width, (oasis.y + natural.height * 0.46) % natural.height);
  assert.ok(atWell > farAway, 'resource wells must be stronger near their centres');

  const open = new ParticleWorld(BASE);
  const directed = new ParticleWorld({ ...BASE, mode: 'directed' });
  assert.ok(directed._sampleNutrient(directed.target.x, directed.target.y) > open._sampleNutrient(open.target.x, open.target.y));
});

test('inherited regulatory programmes produce multiple observable cell roles', () => {
  const world = new ParticleWorld(BASE);
  world.run(1200);
  const stats = world.getStats();
  const expressedRoles = stats.roleCounts.filter((count) => count > 0).length;
  assert.ok(expressedRoles >= 3, `expected at least three differentiated cell roles, got ${JSON.stringify(stats.roleCounts)}`);

  const perOrganism = new Map();
  for (let i = 0; i < world.count; i += 1) {
    if (!world.alive[i]) continue;
    const id = world.organismId[i];
    if (!perOrganism.has(id)) perOrganism.set(id, new Set());
    perOrganism.get(id).add(world.role[i]);
  }
  assert.ok([...perOrganism.values()].some((roles) => roles.size >= 3), 'at least one body should contain three distinct cell types');
  assert.ok(PARTICLE_ROLE_NAMES.includes('membrane'));
  assert.equal(PARTICLE_ROLES.REPRODUCTIVE, 4);
});

test('cells divide into free continuous space and increase the population', () => {
  const world = new ParticleWorld(BASE);
  const founders = world.count;
  world.run(900);
  assert.ok(world.getStats().births > 0);
  assert.ok(world.getStats().population > founders);
  assert.ok(world.getStats().movement > 0);
  assert.ok(world.x.some((value, index) => world.alive[index] && Math.abs(value - Math.round(value)) > 1e-3));
});

test('same seed and mode history reproduce an identical particle state hash', () => {
  const a = new ParticleWorld(BASE);
  a.run(130);
  a.setMode('directed');
  a.run(190);
  const recipe = a.getExperimentRecipe();
  assert.equal(recipe.format, 'xenos-particle-experiment');
  assert.equal(recipe.formatVersion, 3);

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

test('particle lookup returns the nearest cell without snapping coordinates', () => {
  const world = new ParticleWorld(BASE);
  const x = world.x[0]; const y = world.y[0];
  assert.equal(world.getNearestCell(x + 0.2, y + 0.1, 10), 0);
  const info = world.getCellInfo(0);
  assert.ok(info);
  assert.equal(info.organismId, world.organismId[0]);
  assert.ok(info.roleExpression.some((value) => value > 0));
});

test('long-run particle ecology remains bounded and keeps multiple differentiated organisms', () => {
  const world = new ParticleWorld({ seed: 20261217, profile: 'BLOOM' });
  world.run(5000);
  const stats = world.getStats();
  assert.ok(stats.population > 100, 'the ecosystem should remain alive');
  assert.ok(stats.population < 1200, `division cooldown should prevent runaway filling (${stats.population} cells)`);
  assert.ok(stats.organisms >= 2, 'more than one spatial organism should remain');
  assert.ok(stats.roleCounts.filter((count) => count > 0).length >= 3, 'cell specialization should remain visible at long times');
  assert.ok(stats.movement > 0, 'particles should continue to move');
  for (let i = 0; i < world.count; i += 1) {
    if (!world.alive[i]) continue;
    assert.ok(Number.isFinite(world.x[i]) && Number.isFinite(world.y[i]));
    assert.ok(Number.isFinite(world.energy[i]));
  }
});
