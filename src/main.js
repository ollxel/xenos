import { XenosWorld, WORLD_PROFILES, DEFAULT_WIDTH, DEFAULT_HEIGHT } from './core/world.js';
import { normalizeSeed } from './core/rng.js';
import { MAX_GENOMES } from './core/genetics.js';

const $ = (id) => document.getElementById(id);
const canvas = $('worldCanvas');
const ctx = canvas.getContext('2d', { alpha: false });
const chart = $('populationChart');
const chartCtx = chart.getContext('2d');
const numberFormat = new Intl.NumberFormat('ru-RU');
const paletteR = new Uint8Array(MAX_GENOMES);
const paletteG = new Uint8Array(MAX_GENOMES);
const paletteB = new Uint8Array(MAX_GENOMES);
const paletteUid = new Uint32Array(MAX_GENOMES);
let world;
let imageData;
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
  for (let id = 0; id < MAX_GENOMES; id += 1) {
    const uid = world.bank.uid[id];
    if (!uid || paletteUid[id] === uid) continue;
    const hue = (uid * 137.507764) % 360;
    const rgb = hslToRgb(hue, 0.59, 0.57);
    paletteR[id] = rgb[0]; paletteG[id] = rgb[1]; paletteB[id] = rgb[2];
    paletteUid[id] = uid;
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
    ? 'Ресурсный бассейн смещён к отмеченной области. Отбор косвенно благоприятствует её колонизации.'
    : 'Нет внешней цели. Ресурсы распределены по законам выбранного мира.';
  document.querySelectorAll('.mode-option').forEach((button) => {
    button.classList.toggle('active', button.dataset.mode === world.mode);
  });
  updatePalette();
}

function renderWorld() {
  $('gridLabel').textContent = `${world.width} × ${world.height} · ${({ life: 'CELLS', nutrient: 'NUTRIENT', signal: 'SIGNAL', chemistry: 'CHEMISTRY', energy: 'ENERGY' })[viewMode]}`;
  if (!imageData || imageData.width !== world.width || imageData.height !== world.height) {
    canvas.width = world.width;
    canvas.height = world.height;
    imageData = ctx.createImageData(world.width, world.height);
  }
  updatePalette();
  const pixels = imageData.data;
  const types = world.genotype;
  for (let i = 0; i < world.size; i += 1) {
    const p = i * 4;
    const id = types[i];
    const nutrient = clamp(world.nutrient[i] / 1.15, 0, 1);
    const signal = clamp(world.signal[i] / 0.8, 0, 1);
    const energy = id >= 0 ? clamp(world.energy[i] / 9, 0, 1) : 0;
    const a = id >= 0 ? world.chemA[i] : 0;
    const b = id >= 0 ? world.chemB[i] : 0;
    if (viewMode === 'nutrient') {
      pixels[p] = 4 + nutrient * 26;
      pixels[p + 1] = 12 + nutrient * 132;
      pixels[p + 2] = 24 + nutrient * 198;
      if (id >= 0) { pixels[p] += 18; pixels[p + 1] += 35; pixels[p + 2] += 22; }
    } else if (viewMode === 'signal') {
      pixels[p] = 5 + signal * 45;
      pixels[p + 1] = 12 + signal * 105;
      pixels[p + 2] = 22 + signal * 205;
      if (id >= 0) { pixels[p] += 24; pixels[p + 1] += 42; pixels[p + 2] += 30; }
    } else if (viewMode === 'chemistry') {
      pixels[p] = 7 + a * 205;
      pixels[p + 1] = 12 + Math.min(a, b) * 88;
      pixels[p + 2] = 18 + b * 220;
      if (id < 0) { pixels[p] *= 0.24; pixels[p + 1] *= 0.3; pixels[p + 2] *= 0.34; }
    } else if (viewMode === 'energy') {
      if (id < 0) {
        pixels[p] = 5 + nutrient * 10; pixels[p + 1] = 12 + nutrient * 27; pixels[p + 2] = 20 + nutrient * 36;
      } else {
        pixels[p] = 20 + energy * 70; pixels[p + 1] = 35 + energy * 190; pixels[p + 2] = 42 + energy * 95;
      }
    } else if (id < 0) {
      pixels[p] = 5 + nutrient * 9 + signal * 2;
      pixels[p + 1] = 13 + nutrient * 28 + signal * 6;
      pixels[p + 2] = 19 + nutrient * 39 + signal * 25;
    } else {
      pixels[p] = clamp(paletteR[id] * (0.72 + a * 0.32) * (0.76 + energy * 0.3), 0, 255);
      pixels[p + 1] = clamp(paletteG[id] * (0.76 + (1 - b) * 0.3) * (0.76 + energy * 0.3), 0, 255);
      pixels[p + 2] = clamp(paletteB[id] * (0.78 + b * 0.45) * (0.76 + energy * 0.3), 0, 255);
    }
    pixels[p + 3] = 255;
  }
  ctx.putImageData(imageData, 0, 0);
  if (world.mode === 'directed') {
    const t = world.target;
    ctx.save();
    ctx.strokeStyle = 'rgba(128, 226, 198, .78)';
    ctx.lineWidth = 0.65;
    ctx.setLineDash([1.4, 1.1]);
    ctx.beginPath();
    ctx.ellipse(t.x, t.y, t.rx, t.ry, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  if (selectedCell) {
    ctx.save();
    ctx.strokeStyle = '#f2e7c7';
    ctx.lineWidth = 0.8;
    ctx.strokeRect(selectedCell.x - 0.45, selectedCell.y - 0.45, 0.9, 0.9);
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
  $('lineageValue').textContent = String(stats.lineages);
  $('generationFoot').textContent = `до ${stats.maxGeneration}-го поколения`;
  $('energyValue').textContent = stats.averageEnergy.toFixed(2);
  $('birthValue').textContent = numberFormat.format(stats.births);
  $('deathFoot').textContent = `${numberFormat.format(stats.deaths)} смертей`;
  $('maxGeneration').textContent = String(stats.maxGeneration);
  $('totalBirths').textContent = numberFormat.format(stats.births);
  $('totalDeaths').textContent = numberFormat.format(stats.deaths);
  $('densityValue').textContent = `${(stats.density * 100).toFixed(1)}%`;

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
    ? `В целевом бассейне сейчас ${fmt(stats.targetPopulation)} клеток.`
    : 'Поля обновляются синхронно на каждом такте.';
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
    root.innerHTML = `<div class="empty-inspector"><div class="inspect-cross">○</div><strong>Свободная клетка</strong><p>Питание: ${info.nutrient.toFixed(3)}<br>Сигнал: ${info.signal.toFixed(3)}</p></div>`;
    return;
  }
  const genome = info.genome;
  const hue = (genome.uid * 137.507764) % 360;
  const t = genome.traits;
  root.innerHTML = `
    <div class="cell-details">
      <div class="cell-identity"><i class="cell-swatch" style="background:hsl(${hue} 59% 57%)"></i><div><strong>Линия #${genome.uid}</strong><small>Поколение ${genome.generation} · ${fmt(genome.population)} клеток</small></div></div>
      <div class="cell-data-grid">
        <div class="cell-data"><span>Энергия</span><strong>${info.energy.toFixed(2)}</strong></div>
        <div class="cell-data"><span>Сигнал</span><strong>${info.signal.toFixed(3)}</strong></div>
        <div class="cell-data"><span>Химия A</span><strong>${info.chemicalA.toFixed(3)}</strong></div>
        <div class="cell-data"><span>Химия B</span><strong>${info.chemicalB.toFixed(3)}</strong></div>
      </div>
      <div class="gene-title">ПАРАМЕТРЫ ГЕНОМА</div>
      <div class="gene-row"><span>Родительская линия</span><strong>${genome.parentUid ? `#${genome.parentUid}` : 'Основатель'}</strong></div>
      <div class="gene-row"><span>Усвоение питания</span><strong>${t.uptake.toFixed(3)}</strong></div>
      <div class="gene-row"><span>Порог деления</span><strong>${t.divisionThreshold.toFixed(2)}</strong></div>
      <div class="gene-row"><span>Поддержание</span><strong>${t.maintenance.toFixed(4)}</strong></div>
      <div class="gene-row"><span>Стоимость реакции</span><strong>${t.reactionCost.toFixed(4)}</strong></div>
      <div class="gene-row"><span>Выделение сигнала</span><strong>${t.signalEmission.toFixed(3)}</strong></div>
      <div class="gene-title">НЕЙРОННАЯ ПРОГРАММА</div>
      <div class="gene-row"><span>Входы / скрытые / выходы</span><strong>6 / 4 / 3</strong></div>
      <div class="gene-row"><span>Пример весов</span><strong>${genome.sampleWeights.slice(0, 3).map((v) => v.toFixed(2)).join(' · ')}</strong></div>
    </div>`;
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
  imageData = null;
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
    if (recipe.format !== 'xenos-experiment' || recipe.formatVersion !== 1 || !recipe.config || !Array.isArray(recipe.modeHistory)) {
      throw new Error('Файл не является поддерживаемым XENOS replay recipe.');
    }
    const steps = Number(recipe.steps);
    if (!Number.isSafeInteger(steps) || steps < 0 || steps > 2_000_000) throw new Error('Некорректное или слишком большое число тактов.');
    if (!WORLD_PROFILES[recipe.config.profile]) throw new Error('Неизвестный профиль мира.');
    if (!recipe.modeHistory.length || recipe.modeHistory[0].tick !== 0) throw new Error('В рецепте отсутствует начальный режим.');
    setRunning(false);
    $('runState').textContent = 'REPLAY';
    $('fieldNote').textContent = `Воспроизведение ${numberFormat.format(steps)} тактов…`;
    world = new XenosWorld({ ...recipe.config, mode: recipe.config.initialMode });
    selectedCell = null;
    history = [];
    paletteUid.fill(0);
    imageData = null;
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
