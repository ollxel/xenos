import { ParticleWorld } from './core/particle_world.js';
import { TRAIT_COUNT, TRAIT } from './core/genetics.js';

let world = null;
let running = false;
let speed = 1;
let loopQueued = false;
let loopTimer = null;
let loopGeneration = 0;
let pendingLoopToken = 0;
let replayToken = 0;
let lastSnapshotAt = 0;
let lastLoopAt = 0;
let tickAccumulator = 0;
let averageStepMs = 0;
let averageSnapshotMs = 0;
let averageClusterMs = 0;
let pendingLoopCallback = null;
const loopChannel = new MessageChannel();
loopChannel.port1.addEventListener('message', (event) => {
  if (event.data !== pendingLoopToken) return;
  const callback = pendingLoopCallback;
  pendingLoopCallback = null;
  if (callback) callback();
});
loopChannel.port1.start();
const SNAPSHOT_INTERVAL_MS = 33;
const BASE_TICKS_PER_SECOND = 30;
const MAX_BACKLOG_TICKS = 120;
const WORK_BUDGET_MS = 8;

const delay = () => new Promise((resolve) => setTimeout(resolve, 0));

function postSnapshot(type = 'snapshot', extra = {}) {
  if (!world) return;
  const snapshotStarted = performance.now();
  lastSnapshotAt = snapshotStarted;
  const count = world.count;
  const copy = (array) => array.slice(0, count);
  const bondA = world.bondA.slice(0, world.bondCount);
  const bondB = world.bondB.slice(0, world.bondCount);
  const glow = new Float32Array(count);
  const respiration = new Uint8Array(count);
  const storage = new Uint8Array(count);
  const photopigment = new Uint8Array(count);
  const flagella = new Uint8Array(count);
  const predation = new Float32Array(count);
  const membrane = new Float32Array(count);
  const thermalOptimum = new Float32Array(count);
  const signalResponse = new Float32Array(count);
  const underAttack = new Uint8Array(count);
  const traits = world.bank.traits;
  for (let i = 0; i < count; i += 1) {
    if (!world.alive[i]) continue;
    const trait = world.genomeId[i] * TRAIT_COUNT;
    glow[i] = traits[trait + TRAIT.LUMINESCENCE];
    respiration[i] = 1 + Math.round(traits[trait + TRAIT.RESPIRATION] * 11);
    storage[i] = Math.round(traits[trait + TRAIT.STORAGE] * 8);
    photopigment[i] = Math.round(traits[trait + TRAIT.PHOTOPIGMENT] * 8);
    flagella[i] = traits[trait + TRAIT.FLAGELLA] > 0.16
      ? 1 + Math.round(traits[trait + TRAIT.FLAGELLA] * 4) : 0;
    predation[i] = traits[trait + TRAIT.PREDATION];
    membrane[i] = traits[trait + TRAIT.MEMBRANE];
    thermalOptimum[i] = traits[trait + TRAIT.THERMAL_OPTIMUM];
    signalResponse[i] = traits[trait + TRAIT.SIGNAL_RESPONSE];
    underAttack[i] = world.attackSource[i] >= 0 ? 1 : 0;
  }
  const arrays = {
    x: copy(world.x), y: copy(world.y), alive: copy(world.alive),
    phenotype: copy(world.phenotype), headingCos: copy(world.headingCos),
    headingSin: copy(world.headingSin), clusterId: copy(world.clusterId),
    energy: copy(world.energy), reserve: copy(world.reserve), damage: copy(world.damage),
    resourceAtCell: copy(world.resourceAtCell), temperatureAtCell: copy(world.temperatureAtCell),
    lightAtCell: copy(world.lightAtCell), moistureAtCell: copy(world.moistureAtCell),
    signal: copy(world.signal), chemA: copy(world.chemA), chemB: copy(world.chemB),
    memoryA: copy(world.memoryA), memoryB: copy(world.memoryB), glow,
    respiration, storage, photopigment, flagella, predation, membrane, thermalOptimum,
    signalResponse, underAttack,
    tissueStrength: copy(world.tissueStrength),
    matrixAtCell: copy(world.matrixAtCell),
    motilityScale: copy(world.motilityScale),
    energyTransfer: copy(world.lastEnergyTransfer),
    motilityCost: copy(world.lastMotilityCost),
    soilResource: world.soilResource.slice(), soilCapacity: world.soilCapacity.slice(),
    soilMoisture: world.soilMoisture.slice(), temperatureField: world.temperatureField.slice(),
    lightField: world.lightField.slice(), bondA, bondB,
  };
  const transfer = Object.values(arrays).map((array) => array.buffer);
  self.postMessage({
    type, seed: world.seed, profileKey: world.profileKey,
    width: world.width, height: world.height,
    soilCols: world.soilCols, soilRows: world.soilRows,
    initialPopulation: world.initialPopulation, count, tick: world.tick,
    speed, targetTicksPerSecond: speed * BASE_TICKS_PER_SECOND,
    tickBacklog: tickAccumulator,
    averageStepMs, averageSnapshotMs, averageClusterMs,
    info: world.getWorldInfo(), stats: world.getStats(), arrays, ...extra,
  }, transfer);
  const snapshotCost = performance.now() - snapshotStarted;
  averageSnapshotMs = averageSnapshotMs === 0 ? snapshotCost : averageSnapshotMs * 0.9 + snapshotCost * 0.1;
}

function cancelScheduledLoop() {
  loopGeneration += 1;
  if (loopTimer !== null) {
    clearTimeout(loopTimer);
    loopTimer = null;
  }
  pendingLoopCallback = null;
  loopQueued = false;
}

function scheduleLoop() {
  if (!running || loopQueued || !world) return;
  const scheduledAt = performance.now();
  tickAccumulator = Math.min(MAX_BACKLOG_TICKS, tickAccumulator
    + Math.max(0, scheduledAt - lastLoopAt) * speed * BASE_TICKS_PER_SECOND / 1000);
  lastLoopAt = scheduledAt;
  const waitMs = tickAccumulator >= 1
    ? 0
    : (1 - tickAccumulator) * 1000 / (speed * BASE_TICKS_PER_SECOND);
  loopQueued = true;
  const token = ++loopGeneration;
  const runLoop = () => {
    if (token !== loopGeneration) return;
    loopTimer = null;
    loopQueued = false;
    if (!running || !world) {
      tickAccumulator = 0;
      lastLoopAt = performance.now();
      return;
    }
    try {
      const callbackAt = performance.now();
      tickAccumulator = Math.min(MAX_BACKLOG_TICKS, tickAccumulator
        + Math.max(0, callbackAt - lastLoopAt) * speed * BASE_TICKS_PER_SECOND / 1000);
      lastLoopAt = callbackAt;
      const batchStart = performance.now();
      let executed = 0;
      while (running && tickAccumulator >= 1
        && (executed === 0 || performance.now() - batchStart < WORK_BUDGET_MS)) {
        const stepStarted = performance.now();
        world.step({ refreshClusters: false });
        const stepCost = performance.now() - stepStarted;
        averageStepMs = averageStepMs === 0 ? stepCost : averageStepMs * 0.9 + stepCost * 0.1;
        tickAccumulator -= 1;
        executed += 1;
      }
      // Proximity components are presentation data. Refresh them only for a
      // published frame, never between internal simulation ticks.
      if (performance.now() - lastSnapshotAt >= SNAPSHOT_INTERVAL_MS) {
        const clusterStarted = performance.now();
        world._rebuildClusters();
        const clusterCost = performance.now() - clusterStarted;
        averageClusterMs = averageClusterMs === 0 ? clusterCost : averageClusterMs * 0.9 + clusterCost * 0.1;
        postSnapshot();
      }
      if (running) scheduleLoop();
    } catch (error) {
      running = false;
      self.postMessage({ type: 'error', message: error?.message || String(error) });
    }
  };
  // Timers are throttled in some browser worker contexts, even for a zero
  // delay. Use a task-queue handoff when work is already due; MessageChannel
  // still yields to incoming worker messages between bounded work slices.
  if (waitMs > 4) loopTimer = setTimeout(runLoop, waitMs);
  else {
    pendingLoopCallback = runLoop;
    pendingLoopToken = token;
    loopChannel.port2.postMessage(token);
  }
}

async function replay(recipe) {
  cancelScheduledLoop();
  running = false;
  tickAccumulator = 0;
  lastLoopAt = performance.now();
  const token = ++replayToken;
  world = new ParticleWorld({ ...recipe.config, mode: recipe.config.initialMode });
  postSnapshot('replayProgress', { progress: { tick: 0, steps: recipe.steps } });
  const changes = recipe.modeHistory;
  let eventIndex = 1;
  const steps = recipe.steps;
  const batchSize = 100;
  while (world.tick < steps && token === replayToken) {
    const limit = Math.min(steps, world.tick + batchSize);
    while (world.tick < limit) {
      while (eventIndex < changes.length && changes[eventIndex].tick === world.tick) {
        world.setMode(changes[eventIndex].mode);
        eventIndex += 1;
      }
      world.step();
    }
    await delay();
    if (world.tick % 500 < batchSize || world.tick === steps) {
      postSnapshot('replayProgress', { progress: { tick: world.tick, steps } });
    }
  }
  if (token !== replayToken) return;
  const actualHash = world.stateHash();
  self.postMessage({
    type: 'replayComplete', actualHash,
    expectedHash: recipe.expectedStateHash,
    verified: actualHash === recipe.expectedStateHash,
  });
}

function inspect(index) {
  if (!world) return;
  const info = world.getCellInfo(index);
  if (!info) {
    self.postMessage({ type: 'inspector', index, info: null });
    return;
  }
  const composition = [0, 0, 0, 0, 0];
  for (let i = 0; i < world.count; i += 1) {
    if (world.alive[i] && world.clusterId[i] === info.clusterId) {
      composition[world.phenotype[i]] += 1;
    }
  }
  self.postMessage({ type: 'inspector', index, info: { ...info, composition } });
}

self.addEventListener('message', (event) => {
  const message = event.data || {};
  try {
    switch (message.type) {
      case 'init':
        replayToken += 1;
        cancelScheduledLoop();
        running = false;
        speed = Math.max(1, Math.min(10, Math.floor(message.speed) || 1));
        tickAccumulator = 0;
        lastLoopAt = performance.now();
        world = new ParticleWorld(message.config);
        averageStepMs = 0;
        averageSnapshotMs = 0;
        averageClusterMs = 0;
        postSnapshot();
        break;
      case 'start':
        cancelScheduledLoop();
        lastLoopAt = performance.now();
        running = true;
        scheduleLoop();
        break;
      case 'pause':
        cancelScheduledLoop();
        running = false;
        tickAccumulator = 0;
        lastLoopAt = performance.now();
        if (world) world._rebuildClusters();
        postSnapshot();
        break;
      case 'speed': {
        const now = performance.now();
        if (lastLoopAt) {
          tickAccumulator += Math.max(0, now - lastLoopAt)
            * speed * BASE_TICKS_PER_SECOND / 1000;
          lastLoopAt = now;
        }
        // A rate change is immediate: discard stale whole-tick backlog,
        // invalidate the previously scheduled wake-up and re-arm with the
        // new period. Fractional phase is retained for smooth timing.
        tickAccumulator %= 1;
        speed = Math.max(1, Math.min(10, Math.floor(message.value) || 1));
        cancelScheduledLoop();
        lastLoopAt = now;
        if (running) scheduleLoop();
        break;
      }
      case 'step':
        cancelScheduledLoop();
        running = false;
        tickAccumulator = 0;
        lastLoopAt = performance.now();
        if (world) { world.step(); postSnapshot(); }
        break;
      case 'mode':
        if (world) { world.setMode(message.value); postSnapshot(); }
        break;
      case 'inspect':
        inspect(message.index);
        break;
      case 'export':
        if (world) self.postMessage({ type: 'recipe', recipe: world.getExperimentRecipe() });
        break;
      case 'replay':
        replay(message.recipe).catch((error) => {
          self.postMessage({ type: 'error', message: error?.message || String(error) });
        });
        break;
      default:
        break;
    }
  } catch (error) {
    self.postMessage({ type: 'error', message: error?.message || String(error) });
  }
});

