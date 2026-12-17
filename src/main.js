import { XenosWorld, WORLD_PROFILES, DEFAULT_WIDTH, DEFAULT_HEIGHT, MAX_WIDTH, MAX_HEIGHT } from './core/world.js';
import { normalizeSeed } from './core/rng.js';

const $ = (id) => document.getElementById(id);
const canvas = $('worldCanvas');
const ctx = canvas.getContext('2d', { alpha: false });
const chart = $('populationChart');
const chartCtx = chart.getContext('2d');
const numberFormat = new Intl.NumberFormat('ru-RU');
const paletteSize = MAX_WIDTH * MAX_HEIGHT + 1;
const paletteR = new Uint8Array(paletteSize);
const paletteG = new Uint8Array(paletteSize);
const paletteB = new Uint8Array(paletteSize);
const paletteUid = new Uint32Array(paletteSize);
const CELL_SCALE = 6;
let world;
let running = true;
let selectedCell = null;
let history = [];
let frameCount = 0;
let viewMode = 'life';

function clamp(value, min, max) { return Math.max(min, Math.min(max, value)); }
function fmt(value, digits = 0) {
  return Number(value).toLocaleString('ru-RU', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}
function hslToRgb(h, s, l) {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs((h / 60) % 2 - 1));
  const m = l - c / 2;
  let r = 0; let g = 0; let b = 0;
  if (h < 60) [r,g,b] = [c,x,0];
  else if (h < 120) [r,g,b] = [x,c,0];
  else if (h < 180) [r,g,b] = [0,c,x];
  else if (h < 240) [r,g,b] = [0,x,c];
  else if (h < 300) [r,g,b] = [x,0,c];
  else [r,g,b] = [c,0,x];
  return [(r+m)*255, (g+m)*255, (b+m)*255];
}
function updatePalette() {
  const organisms = world.organismId;
  for (let i = 0; i < world.size; i += 1) {
    const id = organisms[i];
    if (id <= 0 || paletteUid[id] === id) continue;
    const hue = (id * 137.507764) % 360;
    const rgb = hslToRgb(hue, 0.52, 0.55);
    paletteR[id] = rgb[0]; paletteG[id] = rgb[1]; paletteB[id] = rgb[2];
    paletteUid[id] = id;
  }
}

function updateWorldHeader() {
  const info = world.getWorldInfo();
  $('profile').value = world.profileKey;
  const gridValue = `${world.width}x${world.height}`;
  let gridOption = Array.from($('gridSize').options).find((option) => option.value === gridValue);
  if (!gridOption) {
    gridOption = document.createElement('option');
    gridOption.value = gridValue;
    gridOption.textContent = `Пользовательский · ${world.width} × ${world.height}`;
    $('gridSize').append(gridOption);
  }
  $('gridSize').value = gridValue;
  $('worldTitle').innerHTML = `${info.profile} <span>World</span>`;
  $('worldSubtitle').textContent = WORLD_PROFILES[world.profileKey].subtitle;
  $('seedBadge').textContent = String(world.seed);
  $('seed').value = String(world.seed);
  $('gridLabel').textContent = `${world.width} × ${world.height}`;
  $('gridDimensions').textContent = `${world.width} × ${world.height} CELLS`;
  $('topologyValue').textContent = info.topology === 'torus' ? 'Тор' : 'Границы';
  $('neighborhoodValue').textContent = ({ moore: 'Мур · 8', vonNeumann: 'Фон Нейман · 4', hex: 'Гекс · 6' })[info.neighborhood];
  $('diffusionValue').textContent = info.nutrientDiffusion.toFixed(3);
  $('regenValue').textContent = info.regeneration.toFixed(4);
  $('crowdingValue').textContent = info.crowdingCost.toFixed(3);
  $('signalSensitivityValue').textContent = info.signalSensitivity.toFixed(1);
  $('mutationValue').textContent = `${(info.mutationRate * 100).toFixed(1)}%`;
  $('profileDescription').textContent = WORLD_PROFILES[world.profileKey].subtitle;
  $('modeDescription').textContent = world.mode === 'directed'
    ? 'A nutrient basin creates indirect selection pressure toward the marked region.'
    : 'No external objective. Resources follow the selected world law.';
  document.querySelectorAll('.mode-option').forEach((button) => {
    button.classList.toggle('active', button.dataset.mode === world.mode);
  });
  updatePalette();
}

function renderWorld() {
  const viewLabel = ({ life: 'CELLS', nutrient: 'NUTRIENT', signal: 'SIGNAL', chemistry: 'CHEMISTRY', energy: 'ENERGY' })[viewMode];
  $('gridLabel').textContent = `${world.width} × ${world.height} · ${viewLabel}`;
  if (canvas.width !== world.width * CELL_SCALE || canvas.height !== world.height * CELL_SCALE) {
    canvas.width = world.width * CELL_SCALE;
    canvas.height = world.height * CELL_SCALE;
  }
  ctx.setTransform(CELL_SCALE, 0, 0, CELL_SCALE, 0, 0);
  ctx.clearRect(0, 0, world.width, world.height);
  ctx.fillStyle = '#0c1415';
  ctx.fillRect(0, 0, world.width, world.height);
  updatePalette();

  const types = world.genotype;
  const organisms = world.organismId;
  const neighbors = world.neighbors;
  const neighborCount = world.neighborCount;
  const lifeView = viewMode === 'life';

  if (viewMode === 'nutrient' || viewMode === 'signal' || viewMode === 'chemistry' || viewMode === 'energy') {
    for (let i = 0; i < world.size; i += 1) {
      const x = i % world.width;
      const y = Math.floor(i / world.width);
      const id = types[i];
      const nutrient = clamp(world.nutrient[i] / 1.15, 0, 1);
      const signal = clamp(world.signal[i] / 0.55, 0, 1);
      const energy = id >= 0 ? clamp(world.energy[i] / 10, 0, 1) : 0;
      const a = id >= 0 ? world.chemA[i] : 0;
      const b = id >= 0 ? world.chemB[i] : 0;
      if (viewMode === 'nutrient') {
        ctx.fillStyle = `rgb(${Math.round(9 + nutrient * 25)} ${Math.round(18 + nutrient * 112)} ${Math.round(22 + nutrient * 150)})`;
        ctx.fillRect(x, y, 1, 1);
      } else if (viewMode === 'signal') {
        ctx.fillStyle = `rgb(${Math.round(8 + signal * 40)} ${Math.round(18 + signal * 75)} ${Math.round(28 + signal * 175)})`;
        ctx.fillRect(x, y, 1, 1);
      } else if (viewMode === 'chemistry') {
        ctx.fillStyle = `rgb(${Math.round(8 + a * 160)} ${Math.round(18 + Math.min(a, b) * 70)} ${Math.round(28 + b * 170)})`;
        ctx.fillRect(x, y, 1, 1);
      } else if (id < 0) {
        ctx.fillStyle = `rgb(${Math.round(8 + nutrient * 12)} ${Math.round(17 + nutrient * 24)} ${Math.round(24 + nutrient * 32)})`;
        ctx.fillRect(x, y, 1, 1);
      } else {
        ctx.fillStyle = `rgb(${Math.round(24 + energy * 62)} ${Math.round(38 + energy * 155)} ${Math.round(42 + energy * 86)})`;
        ctx.beginPath(); ctx.arc(x + 0.5, y + 0.5, 0.39, 0, Math.PI * 2); ctx.fill();
      }
    }
  } else {
    // Draw soft tissue links first so adjacent cells read as a single body without losing their circular membranes.
    ctx.save();
    ctx.lineWidth = 0.42;
    ctx.lineCap = 'round';
    for (let i = 0; i < world.size; i += 1) {
      const id = types[i];
      if (id < 0) continue;
      const organism = organisms[i];
      const x = i % world.width;
      const y = Math.floor(i / world.width);
      const start = i * 8;
      ctx.strokeStyle = `rgba(${paletteR[organism]}, ${paletteG[organism]}, ${paletteB[organism]}, .42)`;
      for (let k = 0; k < neighborCount[i]; k += 1) {
        const neighbor = neighbors[start + k];
        if (neighbor <= i || organisms[neighbor] !== organism || types[neighbor] < 0) continue;
        const nx = neighbor % world.width;
        const ny = Math.floor(neighbor / world.width);
        if (Math.abs(nx - x) > 1 || Math.abs(ny - y) > 1) continue;
        ctx.beginPath();
        ctx.moveTo(x + 0.5, y + 0.5);
        ctx.lineTo(nx + 0.5, ny + 0.5);
        ctx.stroke();
      }
    }
    ctx.restore();

    for (let i = 0; i < world.size; i += 1) {
      const genomeId = types[i];
      if (genomeId < 0) continue;
      const organism = organisms[i];
      const x = i % world.width;
      const y = Math.floor(i / world.width);
      const start = i * 8;
      let sameNeighbors = 0;
      for (let k = 0; k < neighborCount[i]; k += 1) {
        const neighbor = neighbors[start + k];
        if (types[neighbor] >= 0 && organisms[neighbor] === organism) sameNeighbors += 1;
      }
      const surface = sameNeighbors < Math.max(2, Math.ceil(neighborCount[i] * 0.68));
      const divisionThreshold = world.bank.traits[genomeId * 7 + 1];
      const budding = surface && world.energy[i] >= divisionThreshold * 0.82;
      const lightness = budding ? 0.69 : surface ? 0.60 : 0.43;
      const shade = lightness / 0.55;
      const rgb = [paletteR[organism] * shade, paletteG[organism] * shade, paletteB[organism] * shade];
      const radius = budding ? 0.405 : 0.425;
      const cx = x + 0.5;
      const cy = y + 0.5;

      ctx.fillStyle = `rgb(${Math.round(rgb[0])} ${Math.round(rgb[1])} ${Math.round(rgb[2])})`;
      ctx.strokeStyle = 'rgba(7, 17, 17, .92)';
      ctx.lineWidth = 0.075;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // A restrained inner body mark makes each circle read as a cell, not a colored pixel.
      const nucleus = 0.09 + world.chemA[i] * 0.055;
      ctx.fillStyle = world.chemB[i] > 0.58 ? 'rgba(244, 209, 147, .92)' : 'rgba(16, 34, 31, .76)';
      ctx.beginPath();
      ctx.arc(cx + 0.015, cy + 0.005, nucleus, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.28)';
      ctx.beginPath();
      ctx.arc(cx - 0.13, cy - 0.14, 0.045, 0, Math.PI * 2);
      ctx.fill();

      if (selectedCell && selectedCell.x === x && selectedCell.y === y) {
        ctx.strokeStyle = '#f5efdc';
        ctx.lineWidth = 0.075;
        ctx.beginPath(); ctx.arc(cx, cy, 0.49, 0, Math.PI * 2); ctx.stroke();
      }
    }
  }

  if (world.mode === 'directed') {
    const target = world.target;
    ctx.save();
    ctx.strokeStyle = 'rgba(188, 219, 174, .82)';
    ctx.lineWidth = 0.075;
    ctx.setLineDash([0.45, 0.35]);
    ctx.beginPath();
    ctx.ellipse(target.x + 0.5, target.y + 0.5, target.rx, target.ry, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  if (selectedCell && !lifeView) {
    ctx.save();
    ctx.strokeStyle = '#f5efdc';
    ctx.lineWidth = 0.075;
    ctx.strokeRect(selectedCell.x + 0.06, selectedCell.y + 0.06, 0.88, 0.88);
    ctx.restore();
  }
  $('canvasOverlay').classList.toggle('visible', world.population === 0);
}

function drawChart() {
  const w = chart.width;
  const h = chart.height;
  chartCtx.clearRect(0, 0, w, h);
  chartCtx.strokeStyle = 'rgba(120,145,157,.12)';
  chartCtx.lineWidth = 1;
  for (let row = 1; row <= 3; row += 1) {
    const y = Math.round((h - 12) * row / 4) + 2;
    chartCtx.beginPath(); chartCtx.moveTo(0, y); chartCtx.lineTo(w, y); chartCtx.stroke();
  }
  if (history.length < 2) return;
  let max = 1;
  for (let i = 0; i < history.length; i += 1) max = Math.max(max, history[i]);
  chartCtx.beginPath();
  for (let i = 0; i < history.length; i += 1) {
    const x = i * (w - 2) / Math.max(1, history.length - 1) + 1;
    const y = h - 6 - (history[i] / max) * (h - 17);
    if (i === 0) chartCtx.moveTo(x, y); else chartCtx.lineTo(x, y);
  }
  chartCtx.strokeStyle = '#71d5b9';
  chartCtx.lineWidth = 1.8;
  chartCtx.stroke();
  chartCtx.lineTo(w - 1, h - 3); chartCtx.lineTo(1, h - 3); chartCtx.closePath();
  chartCtx.fillStyle = 'rgba(89,190,159,.09)';
  chartCtx.fill();
}

function updateStats() {
  const stats = world.getStats();
  $('tickValue').textContent = String(stats.tick).padStart(6, '0');
  $('populationValue').textContent = numberFormat.format(stats.population);
  $('populationFoot').textContent = `${(stats.density * 100).toFixed(1)}% заполнения сетки`;
  $('lineageValue').textContent = String(stats.organisms);
  $('generationFoot').textContent = `${stats.multicellular} многоклеточных · ${stats.lineages} геномов`;
  $('energyValue').textContent = stats.averageEnergy.toFixed(2);
  $('birthValue').textContent = numberFormat.format(stats.organismBirths);
  $('deathFoot').textContent = `${numberFormat.format(stats.births)} делений клеток`;
  $('maxGeneration').textContent = String(stats.maxGeneration);
  $('totalBirths').textContent = numberFormat.format(stats.births);
  $('totalDeaths').textContent = numberFormat.format(stats.deaths);
  $('densityValue').textContent = `${(stats.density * 100).toFixed(1)}%`;
  $('organismCountValue').textContent = numberFormat.format(stats.organisms);
  $('multicellularValue').textContent = numberFormat.format(stats.multicellular);
  $('largestOrganismValue').textContent = numberFormat.format(stats.largestOrganism);
  $('organismBirthsValue').textContent = numberFormat.format(stats.organismBirths);
  $('organismFissionsValue').textContent = numberFormat.format(stats.fissions);

  let nutrientSum = 0;
  let signalSum = 0;
  for (let i = 0; i < world.size; i += 1) {
    nutrientSum += world.nutrient[i];
    signalSum += world.signal[i];
  }
  const nutrient = nutrientSum / world.size;
  const signal = signalSum / world.size;
  $('nutrientValue').textContent = nutrient.toFixed(3);
  $('signalValue').textContent = signal.toFixed(3);
  $('nutrientBar').style.width = `${clamp(nutrient / 1.1, 0, 1) * 100}%`;
  $('signalBar').style.width = `${clamp(signal / 0.65, 0, 1) * 100}%`;
  $('fieldNote').textContent = world.mode === 'directed'
    ? `В целевой области: ${fmt(stats.targetPopulation)} клеток.`
    : `Появилось новых организмов: ${fmt(stats.organismBirths)}.`;
  $('canvasOverlay').classList.toggle('visible', stats.population === 0);
  history.push(stats.population);
  if (history.length > 120) history.shift();
  drawChart();
  if (selectedCell) updateInspector();
}

function updateInspector() {
  if (!selectedCell) return;
  const info = world.getCellInfo(selectedCell.x, selectedCell.y);
  $('cellPosition').textContent = `${info.x}, ${info.y}`;
  const root = $('cellInspector');
  if (!info.alive) {
    root.innerHTML = `<div class="empty-inspector"><strong>Свободное пространство</strong><p>Питание ${info.nutrient.toFixed(3)} · сигнал ${info.signal.toFixed(3)}</p></div>`;
    return;
  }
  const genome = info.genome;
  const hue = (info.organismId * 137.507764) % 360;
  const t = genome.traits;
  const roleName = ({ membrane: 'Membrane', core: 'Core', bud: 'Budding cell' })[info.cellRole];
  root.innerHTML = `
    <div class="organism-summary">
      <div class="organism-heading"><span class="organism-swatch" style="background:hsl(${hue} 52% 55%)"></span><div><strong>Организм ${info.organismId}</strong><small>${fmt(info.organismSize)} клеток · возраст ${fmt(info.organismAge)} тактов</small></div></div>
      <div class="organism-facts"><div><span>Клеток в теле</span><strong>${fmt(info.organismSize)}</strong></div><div><span>Тип клетки</span><strong>${roleName}</strong></div><div><span>Родитель</span><strong>${info.organismParent ? `#${info.organismParent}` : 'Основатель'}</strong></div></div>
    </div>
    <div class="gene-title">СОСТОЯНИЕ КЛЕТКИ · ${info.x}, ${info.y}</div>
    <div class="cell-data-grid">
      <div class="cell-data"><span>Энергия</span><strong>${info.energy.toFixed(2)}</strong></div>
      <div class="cell-data"><span>Соседи тела</span><strong>${info.sameOrganismNeighbors}</strong></div>
      <div class="cell-data"><span>Химия A</span><strong>${info.chemicalA.toFixed(3)}</strong></div>
      <div class="cell-data"><span>Химия B</span><strong>${info.chemicalB.toFixed(3)}</strong></div>
    </div>
    <div class="gene-title">НАСЛЕДУЕМАЯ ПРОГРАММА · ЛИНИЯ #${genome.uid}</div>
    <div class="gene-row"><span>Поколение / популяция</span><strong>${genome.generation} · ${fmt(genome.population)}</strong></div>
    <div class="gene-row"><span>Адгезия</span><strong>${t.adhesion.toFixed(3)}</strong></div>
    <div class="gene-row"><span>Расселение</span><strong>${(t.dispersal * 100).toFixed(1)}%</strong></div>
    <div class="gene-row"><span>Порог деления</span><strong>${t.divisionThreshold.toFixed(2)}</strong></div>
    <div class="gene-row"><span>Усвоение питания</span><strong>${t.uptake.toFixed(3)}</strong></div>
    <div class="gene-row"><span>Выделение сигнала</span><strong>${t.signalEmission.toFixed(3)}</strong></div>
    <div class="gene-row"><span>Нейросеть</span><strong>6 → 4 → 3</strong></div>`;
}

function setRunning(value) {
  running = Boolean(value);
  $('playIcon').textContent = running ? 'Ⅱ' : '▶';
  $('playLabel').textContent = running ? 'Пауза' : 'Продолжить';
  $('runState').textContent = running ? 'RUNNING' : 'PAUSED';
  $('runState').previousElementSibling.style.opacity = running ? '1' : '.35';
}

function createWorld() {
  const seed = normalizeSeed($('seed').value);
  world = new XenosWorld({
    seed,
    profile: $('profile').value,
    mode: document.querySelector('.mode-option.active')?.dataset.mode ?? 'natural',
    width: Number($('gridSize').value.split('x')[0]) || DEFAULT_WIDTH,
    height: Number($('gridSize').value.split('x')[1]) || DEFAULT_HEIGHT,
  });
  selectedCell = null;
  history = [];
  paletteUid.fill(0);
  updateWorldHeader();
  updateStats();
  renderWorld();
  setRunning(true);
}

function animationFrame() {
  if (running) {
    const steps = Number($('speed').value);
    for (let i = 0; i < steps; i += 1) world.step();
    frameCount += 1;
    if (frameCount % 8 === 0) updateStats();
    renderWorld();
  }
  requestAnimationFrame(animationFrame);
}

$('generate').addEventListener('click', createWorld);
$('resetWorld').addEventListener('click', createWorld);
$('randomSeed').addEventListener('click', () => {
  const value = new Uint32Array(1);
  if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(value);
  else value[0] = (Date.now() ^ (Math.floor(performance.now() * 1000))) >>> 0;
  $('seed').value = String(value[0]);
  createWorld();
});
$('seed').addEventListener('keydown', (event) => {
  if (event.key === 'Enter') createWorld();
});
$('profile').addEventListener('change', () => {
  $('profileDescription').textContent = WORLD_PROFILES[$('profile').value].subtitle;
});
document.querySelectorAll('.mode-option').forEach((button) => {
  button.addEventListener('click', () => {
    world.setMode(button.dataset.mode);
    document.querySelectorAll('.mode-option').forEach((item) => item.classList.toggle('active', item === button));
    updateWorldHeader();
    updateStats();
    renderWorld();
  });
});
$('playPause').addEventListener('click', () => setRunning(!running));
$('stepOnce').addEventListener('click', () => {
  setRunning(false);
  world.step();
  updateStats();
  renderWorld();
});
$('speed').addEventListener('input', () => { $('speedValue').textContent = `${$('speed').value}×`; });
document.querySelectorAll('.view-option').forEach((button) => {
  button.addEventListener('click', () => {
    viewMode = button.dataset.view;
    document.querySelectorAll('.view-option').forEach((item) => item.classList.toggle('active', item === button));
    renderWorld();
  });
});
$('importRecipe').addEventListener('click', () => $('recipeFile').click());
$('recipeFile').addEventListener('change', async (event) => {
  const file = event.target.files?.[0];
  event.target.value = '';
  if (!file) return;
  try {
    const recipe = JSON.parse(await file.text());
    if (recipe.format !== 'xenos-experiment' || recipe.formatVersion !== 2 || !recipe.config || !Array.isArray(recipe.modeHistory)) {
      throw new Error('Expected a XENOS 0.2 replay recipe.');
    }
    const steps = Number(recipe.steps);
    if (!Number.isSafeInteger(steps) || steps < 0 || steps > 2_000_000) throw new Error('Некорректное или слишком большое число тактов.');
    if (!WORLD_PROFILES[recipe.config.profile]) throw new Error('Unknown world profile.');
    if (!recipe.modeHistory.length || recipe.modeHistory[0].tick !== 0) throw new Error('Replay recipe has no initial mode.');
    setRunning(false);
    $('runState').textContent = 'REPLAY';
    $('fieldNote').textContent = `Воспроизведение ${numberFormat.format(steps)} тактов…`;
    world = new XenosWorld({ ...recipe.config, mode: recipe.config.initialMode });
    selectedCell = null;
    history = [];
    paletteUid.fill(0);
    updateWorldHeader();
    const changes = recipe.modeHistory;
    let eventIndex = 1;
    const batchSize = 160;
    while (world.tick < steps) {
      const limit = Math.min(steps, world.tick + batchSize);
      while (world.tick < limit) {
        while (eventIndex < changes.length && changes[eventIndex].tick === world.tick) {
          world.setMode(changes[eventIndex].mode);
          eventIndex += 1;
        }
        world.step();
      }
      if (world.tick % 800 < batchSize || world.tick === steps) {
        updateStats();
        renderWorld();
        $('fieldNote').textContent = `Воспроизведено ${numberFormat.format(world.tick)} / ${numberFormat.format(steps)} тактов…`;
      }
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    updateWorldHeader();
    updateStats();
    renderWorld();
    const actualHash = world.stateHash();
    const verified = actualHash === recipe.expectedStateHash;
    $('fieldNote').textContent = verified
      ? `Реплей подтверждён · hash ${actualHash}`
      : `Hash не совпал: ожидался ${recipe.expectedStateHash}, получен ${actualHash}`;
    setRunning(false);
    $('runState').textContent = verified ? 'REPLAY OK' : 'HASH MISMATCH';
  } catch (error) {
    $('fieldNote').textContent = `Не удалось загрузить эксперимент: ${error.message}`;
    setRunning(false);
    $('runState').textContent = 'REPLAY ERROR';
  }
});
$('exportRecipe').addEventListener('click', () => {
  const recipe = world.getExperimentRecipe();
  const blob = new Blob([JSON.stringify(recipe, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `xenos-${world.profileKey.toLowerCase()}-${world.seed}-tick${world.tick}.json`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1200);
});
canvas.addEventListener('click', (event) => {
  const rect = canvas.getBoundingClientRect();
  const x = Math.floor((event.clientX - rect.left) / rect.width * world.width);
  const y = Math.floor((event.clientY - rect.top) / rect.height * world.height);
  selectedCell = { x: clamp(x, 0, world.width - 1), y: clamp(y, 0, world.height - 1) };
  updateInspector();
  renderWorld();
});
window.addEventListener('keydown', (event) => {
  if (event.code !== 'Space' || ['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return;
  event.preventDefault();
  setRunning(!running);
});

createWorld();
requestAnimationFrame(animationFrame);
