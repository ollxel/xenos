import { ParticleWorld, PARTICLE_ROLE_NAMES, PARTICLE_ROLES, DEFAULT_SPACE } from './core/particle_world.js';
import { normalizeSeed } from './core/rng.js';

const $ = (id) => document.getElementById(id);
const canvas = $('worldCanvas');
const ctx = canvas.getContext('2d', { alpha: false });
const chart = $('populationChart');
const chartCtx = chart.getContext('2d');
const ROLE_COLORS = Object.freeze({ core: '#8998c8', harvester: '#78c69a', membrane: '#60c6c2', motor: '#e6ad62', reproductive: '#d78bd0' });
const TAU = Math.PI * 2;

const I18N = {
  en: {
    brandSub: 'PARTICLE LIFE LAB', seedLabel: 'Seed', engineLabel: 'CONTINUOUS SPACE ENGINE', languageLabel: 'Language',
    running: 'RUNNING', paused: 'PAUSED', replaying: 'REPLAY', replayOk: 'REPLAY VERIFIED', hashMismatch: 'HASH MISMATCH', replayError: 'REPLAY ERROR',
    worldSection: 'World', environment: 'Environment', profileBloom: 'Bloom — open field', profileOasis: 'Oasis — resource pockets', profileTidal: 'Tidal — moving bands', profileRelay: 'Relay — signal landscape',
    spaceSize: 'Space size', spaceCompact: 'Compact · 780 × 520', spaceStandard: 'Standard · 1040 × 700', spaceWide: 'Wide · 1320 × 900',
    spaceHint: 'Particles move freely; the spatial hash is only a neighbour-search accelerator.', worldSeed: 'World seed', generateWorld: 'Generate world',
    selectionPressure: 'Selection pressure', naturalMode: 'Natural', directedMode: 'Directed',
    worldPhysics: 'World physics', topology: 'Topology', interactions: 'Interactions', cohesion: 'Cohesion', friction: 'Friction', mutation: 'Mutation rate',
    deterministicReplay: 'DETERMINISTIC REPLAY', eyebrow: 'ARTIFICIAL LIFE / PARTICLE EXPERIMENT', worldSuffix: 'World', simulationTime: 'SIMULATION TIME', ticks: 'ticks',
    livingCells: 'Living cells', particlesInSpace: 'particles in continuous space', organisms: 'Organisms', independentClusters: 'independent clusters', multicellularLabel: 'Multicellular', meanEnergy: 'Mean energy', perCell: 'per cell', cellBirths: 'Cell births', cellDeaths: 'cell deaths',
    livingSpace: 'Living space', livingSpaceHint: 'Free-moving cells interact continuously. Colour shows cell role; the outline marks organism identity.',
    cellsView: 'Cells', nutrientsView: 'Nutrients', signalsView: 'Signals', energyView: 'Energy', noLivingCells: 'NO LIVING CELLS', particleField: 'XENOS / PARTICLE FIELD',
    roleCore: 'Core', roleHarvester: 'Harvester', roleMembrane: 'Membrane', roleMotor: 'Motor', roleReproductive: 'Reproductive',
    pause: 'Pause', resume: 'Resume', stepOnce: 'Step once', speed: 'SPEED', replayButton: 'Replay ↑', exportButton: 'Export ↓',
    populationHistory: 'Population history', livingCellsOverTime: 'Living cells through time', live: 'LIVE', versionLabel: 'XENOS 0.3 · CONTINUOUS PARTICLE PHYSICS', randomSeed: 'Random seed', restartWorld: 'Restart world', visualizationLabel: 'Particle visualization', canvasLabel: 'Continuous particle-life simulation', populationMetrics: 'Population metrics', evolutionMode: 'Evolution mode', cellPopulation: 'cell population', lastSamples: 'last 120 samples',
    cellSpecialization: 'Cell specialization', roleExpressionHint: 'Visible roles emerge from inherited regulatory biases and local conditions',
    largestOrganism: 'Largest organism', newOrganisms: 'New organisms', averageSpeed: 'Average speed', resourceAtCells: 'Mean resources',
    fieldsNote: 'Environmental fields are continuous functions sampled at particle positions.', directedNote: 'A nutrient basin creates indirect selection pressure toward the marked region.', naturalNote: 'No external objective. Cells move and grow according to local physics and resource gradients.',
    deterministicLine: 'ONE SEED · ONE REPRODUCIBLE HISTORY', continuousLine: 'FLOATING-POINT POSITIONS · NO CELL LATTICE', inspector: 'INSPECTOR', selectedCell: 'Selected cell',
    selectCell: 'Select a cell', selectCellHint: 'Click any particle to inspect its role, organism and inherited genome.', experimentSummary: 'Experiment summary', generation: 'Max. generation', cellDivisions: 'Cell divisions', cellDeathsLabel: 'Cell deaths', sporeBirths: 'Spore births',
    howOrganismsForm: 'How organisms form', softBody: 'Soft-body physics', softBodyHint: 'Cells repel at short range and adhere at a preferred distance.', cellRoles: 'Cell roles', cellRolesHint: 'Heritable regulatory biases combine with nutrient gradients and local signals.', growthAndDispersal: 'Growth and dispersal', growthAndDispersalHint: 'Cells divide into free space; reproductive cells can found daughter organisms.', deterministicParticleCore: 'DETERMINISTIC PARTICLE CORE',
    openSpace: 'Open space', organism: 'Organism', organismSize: 'Cells in organism', roleLabel: 'Cell role', parent: 'Parent organism', founder: 'Founder', age: 'Age', energy: 'Energy', speedLabel: 'Speed', nutrient: 'Nutrient', signal: 'Signal',
    lineageProgram: 'INHERITED PROGRAM', lineage: 'Genetic lineage', generationLabel: 'Generation', uptake: 'Nutrient uptake', divisionThreshold: 'Division threshold', adhesion: 'Adhesion', dispersal: 'Dispersal', membraneBias: 'Membrane bias', harvesterBias: 'Harvester bias', motorBias: 'Motor bias', reproductiveBias: 'Reproductive bias',
    organismComposition: 'Organism composition', selectedOrganism: 'Selected organism', unknown: '—', loadingReplay: 'Replaying {0} ticks…', replayProgress: 'Replayed {0} / {1} ticks…', replayVerified: 'Replay verified · hash {0}', replayMismatchText: 'Hash mismatch: expected {0}, got {1}', replayLoadError: 'Could not load experiment: {0}',
    expectedRecipe: 'Expected a XENOS 0.3 particle replay recipe.', invalidSteps: 'Invalid or excessive tick count.', unknownProfile: 'Unknown world profile.', missingMode: 'Replay recipe has no initial mode.',
    profileBloomDescription: 'A gentle continuous resource field with broad, diffuse gradients.', profileOasisDescription: 'Separated nutrient wells create distinct ecological niches.', profileTidalDescription: 'Moving resource bands reward migration and flexible cell roles.', profileRelayDescription: 'Interference-like resource bands and chemical signalling.',
    topologyValue: 'Continuous torus', interactionValue: 'Radius-based',
  },
  ru: {
    brandSub: 'ЛАБОРАТОРИЯ ЧАСТИЦ', seedLabel: 'Сид', engineLabel: 'ДВИЖОК НЕПРЕРЫВНОГО ПРОСТРАНСТВА', languageLabel: 'Язык',
    running: 'СИМУЛЯЦИЯ', paused: 'ПАУЗА', replaying: 'РЕПЛЕЙ', replayOk: 'РЕПЛЕЙ ПОДТВЕРЖДЁН', hashMismatch: 'ОШИБКА ХЕША', replayError: 'ОШИБКА РЕПЛЕЯ',
    worldSection: 'Мир', environment: 'Окружение', profileBloom: 'Bloom — открытая среда', profileOasis: 'Oasis — ресурсные оазисы', profileTidal: 'Tidal — движущиеся потоки', profileRelay: 'Relay — сигнальный ландшафт',
    spaceSize: 'Размер пространства', spaceCompact: 'Компактный · 780 × 520', spaceStandard: 'Стандартный · 1040 × 700', spaceWide: 'Широкий · 1320 × 900',
    spaceHint: 'Частицы свободно движутся; пространственный хеш нужен только для быстрого поиска соседей.', worldSeed: 'Сид мира', generateWorld: 'Создать мир',
    selectionPressure: 'Давление отбора', naturalMode: 'Естественный', directedMode: 'Направленный',
    worldPhysics: 'Физика мира', topology: 'Топология', interactions: 'Взаимодействия', cohesion: 'Сцепление', friction: 'Трение', mutation: 'Частота мутаций',
    deterministicReplay: 'ДЕТЕРМИНИРОВАННЫЙ РЕПЛЕЙ', eyebrow: 'ИСКУССТВЕННАЯ ЖИЗНЬ / ЭКСПЕРИМЕНТ С ЧАСТИЦАМИ', worldSuffix: 'Мир', simulationTime: 'ВРЕМЯ СИМУЛЯЦИИ', ticks: 'тактов',
    livingCells: 'Живые клетки', particlesInSpace: 'частицы в непрерывном пространстве', organisms: 'Организмы', independentClusters: 'независимые скопления', multicellularLabel: 'Многоклеточные', meanEnergy: 'Средняя энергия', perCell: 'на клетку', cellBirths: 'Рождения клеток', cellDeaths: 'смерти клеток',
    livingSpace: 'Живое пространство', livingSpaceHint: 'Клетки свободно движутся и непрерывно взаимодействуют. Цвет обозначает роль, контур — организм.',
    cellsView: 'Клетки', nutrientsView: 'Питание', signalsView: 'Сигналы', energyView: 'Энергия', noLivingCells: 'НЕТ ЖИВЫХ КЛЕТОК', particleField: 'XENOS / ПОЛЕ ЧАСТИЦ',
    roleCore: 'Ядро', roleHarvester: 'Сборщик', roleMembrane: 'Мембрана', roleMotor: 'Двигательная', roleReproductive: 'Репродуктивная',
    pause: 'Пауза', resume: 'Продолжить', stepOnce: 'Один такт', speed: 'СКОРОСТЬ', replayButton: 'Реплей ↑', exportButton: 'Экспорт ↓',
    populationHistory: 'История популяции', livingCellsOverTime: 'Живые клетки во времени', live: 'В РЕАЛЬНОМ ВРЕМЕНИ', versionLabel: 'XENOS 0.3 · НЕПРЕРЫВНАЯ ФИЗИКА ЧАСТИЦ', randomSeed: 'Случайный сид', restartWorld: 'Перезапустить мир', visualizationLabel: 'Визуализация частиц', canvasLabel: 'Симуляция частиц в непрерывном пространстве', populationMetrics: 'Показатели популяции', evolutionMode: 'Режим эволюции', cellPopulation: 'популяция клеток', lastSamples: 'последние 120 отсчётов',
    cellSpecialization: 'Специализация клеток', roleExpressionHint: 'Роли возникают из наследуемой регуляции и локальных условий',
    largestOrganism: 'Крупнейший организм', newOrganisms: 'Новые организмы', averageSpeed: 'Средняя скорость', resourceAtCells: 'Средний ресурс',
    fieldsNote: 'Поля среды задаются непрерывными функциями в координатах частиц.', directedNote: 'Ресурсный бассейн создаёт косвенное давление отбора в сторону отмеченной области.', naturalNote: 'Внешней цели нет. Клетки движутся и растут по локальным законам физики и градиентам ресурсов.',
    deterministicLine: 'ОДИН СИД · ОДНА ВОСПРОИЗВОДИМАЯ ИСТОРИЯ', continuousLine: 'ДРОБНЫЕ КООРДИНАТЫ · БЕЗ КЛЕТОЧНОЙ РЕШЁТКИ', inspector: 'ИНСПЕКТОР', selectedCell: 'Выбранная клетка',
    selectCell: 'Выбери клетку', selectCellHint: 'Нажми на частицу, чтобы изучить её роль, организм и наследуемый геном.', experimentSummary: 'Сводка эксперимента', generation: 'Макс. поколение', cellDivisions: 'Деления клеток', cellDeathsLabel: 'Смерти клеток', sporeBirths: 'Рождения спор',
    howOrganismsForm: 'Как возникают организмы', softBody: 'Мягкотельная физика', softBodyHint: 'Клетки отталкиваются на малой дистанции и сцепляются на предпочтительном расстоянии.', cellRoles: 'Роли клеток', cellRolesHint: 'Наследуемые регуляторные смещения сочетаются с градиентами питания и локальными сигналами.', growthAndDispersal: 'Рост и расселение', growthAndDispersalHint: 'Клетки делятся в свободное пространство; репродуктивные клетки основывают дочерние организмы.', deterministicParticleCore: 'ДЕТЕРМИНИРОВАННОЕ ЯДРО ЧАСТИЦ',
    openSpace: 'Свободное пространство', organism: 'Организм', organismSize: 'Клеток в организме', roleLabel: 'Роль клетки', parent: 'Родительский организм', founder: 'Основатель', age: 'Возраст', energy: 'Энергия', speedLabel: 'Скорость', nutrient: 'Ресурс', signal: 'Сигнал',
    lineageProgram: 'НАСЛЕДУЕМАЯ ПРОГРАММА', lineage: 'Генетическая линия', generationLabel: 'Поколение', uptake: 'Поглощение питания', divisionThreshold: 'Порог деления', adhesion: 'Адгезия', dispersal: 'Расселение', membraneBias: 'Смещение мембраны', harvesterBias: 'Смещение сборщика', motorBias: 'Двигательное смещение', reproductiveBias: 'Репродуктивное смещение',
    organismComposition: 'Состав организма', selectedOrganism: 'Выбранный организм', unknown: '—', loadingReplay: 'Воспроизведение {0} тактов…', replayProgress: 'Воспроизведено {0} / {1} тактов…', replayVerified: 'Реплей подтверждён · хеш {0}', replayMismatchText: 'Хеш не совпал: ожидался {0}, получен {1}', replayLoadError: 'Не удалось загрузить эксперимент: {0}',
    expectedRecipe: 'Ожидается рецепт эксперимента XENOS 0.3.', invalidSteps: 'Некорректное или слишком большое число тактов.', unknownProfile: 'Неизвестный профиль мира.', missingMode: 'В рецепте отсутствует начальный режим.',
    profileBloomDescription: 'Мягкое непрерывное поле ресурсов с широкими диффузными градиентами.', profileOasisDescription: 'Разделённые ресурсные оазисы формируют разные экологические ниши.', profileTidalDescription: 'Движущиеся полосы ресурсов поощряют миграцию и гибкие роли клеток.', profileRelayDescription: 'Интерференционный ресурсный ландшафт и химическая сигнализация.',
    topologyValue: 'Непрерывный тор', interactionValue: 'По радиусу',
  },
};

let language = 'en';
try { language = localStorage.getItem('xenos-language') === 'ru' ? 'ru' : 'en'; } catch { language = 'en'; }
let world;
let running = true;
let selectedCell = -1;
let selectedOrganism = -1;
let history = [];
let frameCount = 0;
let viewMode = 'cells';

function tr(key) { return I18N[language][key] ?? I18N.en[key] ?? key; }
function fmt(value, digits = 0) {
  return Number(value).toLocaleString(language === 'ru' ? 'ru-RU' : 'en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}
function clamp(value, min, max) { return Math.max(min, Math.min(max, value)); }
function hsl(h, s, l) { return `hsl(${h} ${s}% ${l}%)`; }
function interpolate(a, b, t) { return a + (b - a) * clamp(t, 0, 1); }
function roleColor(role) { return ROLE_COLORS[role] ?? ROLE_COLORS.core; }
function roleLabel(role) {
  const key = ({ core: 'roleCore', harvester: 'roleHarvester', membrane: 'roleMembrane', motor: 'roleMotor', reproductive: 'roleReproductive' })[role];
  return tr(key ?? 'roleCore');
}
function replaceTokens(template, values) { return template.replace(/\{(\d+)\}/g, (_, index) => String(values[Number(index)] ?? '')); }

function applyLanguage() {
  document.documentElement.lang = language;
  document.title = language === 'ru' ? 'XENOS — лаборатория частиц' : 'XENOS — Particle Life Laboratory';
  document.querySelectorAll('[data-i18n]').forEach((element) => {
    const key = element.dataset.i18n;
    if (I18N[language][key]) element.textContent = I18N[language][key];
  });
  document.querySelectorAll('[data-i18n-aria]').forEach((element) => {
    const key = element.dataset.i18nAria;
    if (I18N[language][key]) element.setAttribute('aria-label', I18N[language][key]);
  });
  document.querySelectorAll('[data-i18n-title]').forEach((element) => {
    const key = element.dataset.i18nTitle;
    if (I18N[language][key]) element.setAttribute('title', I18N[language][key]);
  });
  $('languageSelector').value = language;
  if (world) {
    updateWorldHeader();
    updateStats();
    if (selectedCell >= 0) updateInspector();
    renderWorld();
  }
}

function updateWorldHeader() {
  const info = world.getWorldInfo();
  const profileKey = ({ BLOOM: 'Bloom', OASIS: 'Oasis', TIDAL: 'Tidal', RELAY: 'Relay' })[world.profileKey];
  $('profile').value = world.profileKey;
  $('worldScale').value = `${world.width}x${world.height}`;
  $('worldTitle').innerHTML = `${profileKey} <span>${tr('worldSuffix')}</span>`;
  $('worldSubtitle').textContent = tr(`profile${profileKey}Description`);
  $('profileDescription').textContent = tr(`profile${profileKey}Description`);
  $('seedBadge').textContent = String(world.seed);
  $('seed').value = String(world.seed);
  $('worldDimensions').textContent = `${Math.round(world.width)} × ${Math.round(world.height)}`;
  $('gridLabel').textContent = `${Math.round(world.width)} × ${Math.round(world.height)} · ${language === 'ru' ? 'НЕПРЕРЫВНО' : 'CONTINUOUS'}`;
  $('topologyValue').textContent = tr('topologyValue');
  $('neighborhoodValue').textContent = tr('interactionValue');
  $('diffusionValue').textContent = info.cohesion.toFixed(2);
  $('regenValue').textContent = info.friction.toFixed(3);
  $('mutationValue').textContent = `${(info.mutationRate * 100).toFixed(1)}%`;
  $('modeDescription').textContent = world.mode === 'directed' ? tr('directedNote') : tr('naturalNote');
  document.querySelectorAll('.mode-option').forEach((button) => button.classList.toggle('active', button.dataset.mode === world.mode));
}

function drawBackground() {
  ctx.fillStyle = '#0c1410';
  ctx.fillRect(0, 0, world.width, world.height);
  const haze = ctx.createRadialGradient(world.width * 0.5, world.height * 0.48, 20, world.width * 0.5, world.height * 0.48, world.width * 0.72);
  haze.addColorStop(0, 'rgba(42,67,48,.22)');
  haze.addColorStop(1, 'rgba(12,20,15,0)');
  ctx.fillStyle = haze;
  ctx.fillRect(0, 0, world.width, world.height);

  if (viewMode === 'nutrient' && world.oases.length) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (const oasis of world.oases) {
      const gradient = ctx.createRadialGradient(oasis.x, oasis.y, 1, oasis.x, oasis.y, oasis.radius * 1.8);
      gradient.addColorStop(0, 'rgba(134,191,119,.18)');
      gradient.addColorStop(1, 'rgba(110,165,102,0)');
      ctx.fillStyle = gradient;
      ctx.beginPath(); ctx.arc(oasis.x, oasis.y, oasis.radius * 1.8, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }
  if (world.mode === 'directed') {
    const target = world.target;
    ctx.save();
    ctx.strokeStyle = 'rgba(187,218,162,.42)';
    ctx.lineWidth = 1.25;
    ctx.setLineDash([7, 7]);
    ctx.beginPath(); ctx.arc(target.x, target.y, target.radius, 0, TAU); ctx.stroke();
    ctx.restore();
  }
}

function renderWorld() {
  const scaleX = canvas.width / world.width;
  const scaleY = canvas.height / world.height;
  ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);
  drawBackground();

  const xs = world.x; const ys = world.y;
  const alive = world.alive; const organism = world.organismId;
  const selected = selectedCell;

  if (viewMode === 'cells') {
    ctx.save();
    ctx.lineWidth = 1.05;
    ctx.lineCap = 'round';
    world.forEachBond((a, b) => {
      if (!alive[a] || !alive[b]) return;
      let dx = xs[b] - xs[a]; let dy = ys[b] - ys[a];
      if (Math.abs(dx) > world.width * 0.5 || Math.abs(dy) > world.height * 0.5) return;
      const hue = (organism[a] * 137.507764) % 360;
      ctx.strokeStyle = `hsla(${hue}, 38%, 66%, .25)`;
      ctx.beginPath(); ctx.moveTo(xs[a], ys[a]); ctx.lineTo(xs[b], ys[b]); ctx.stroke();
    });
    ctx.restore();
  }

  for (let i = 0; i < world.count; i += 1) {
    if (!alive[i]) continue;
    const x = xs[i]; const y = ys[i];
    const role = PARTICLE_ROLE_NAMES[world.role[i]];
    const energy = world.energy[i];
    const resource = world.resourceAtCell[i];
    const signal = world.signal[i];
    const hue = (organism[i] * 137.507764) % 360;
    let fill = roleColor(role);
    if (viewMode === 'energy') fill = hsl(interpolate(210, 38, energy / 9), 72, interpolate(32, 68, energy / 9));
    if (viewMode === 'nutrient') fill = hsl(interpolate(128, 84, resource / 1.2), 54, interpolate(30, 70, resource / 1.2));
    if (viewMode === 'signal') fill = hsl(205, 56, interpolate(22, 72, signal / 0.65));
    const radius = role === 'reproductive' ? 5.25 : role === 'membrane' ? 4.35 : 4.7;

    ctx.fillStyle = `hsla(${hue}, 44%, 68%, .10)`;
    ctx.beginPath(); ctx.arc(x, y, radius + 2.4, 0, TAU); ctx.fill();
    ctx.fillStyle = fill;
    ctx.beginPath(); ctx.arc(x, y, radius, 0, TAU); ctx.fill();
    ctx.strokeStyle = `hsla(${hue}, 48%, 77%, .88)`;
    ctx.lineWidth = role === 'membrane' ? 1.15 : 0.8;
    ctx.beginPath(); ctx.arc(x, y, radius, 0, TAU); ctx.stroke();

    if (viewMode === 'cells') {
      if (role === 'core') {
        ctx.fillStyle = 'rgba(16,25,30,.76)';
        ctx.beginPath(); ctx.arc(x, y, 1.45, 0, TAU); ctx.fill();
      } else if (role === 'harvester') {
        ctx.fillStyle = 'rgba(225,255,225,.85)';
        ctx.beginPath(); ctx.arc(x, y, 1.15, 0, TAU); ctx.fill();
        ctx.strokeStyle = 'rgba(224,255,230,.65)'; ctx.lineWidth = 0.65;
        ctx.beginPath(); ctx.arc(x, y, 2.5, 0.25, 1.0); ctx.stroke();
      } else if (role === 'membrane') {
        ctx.strokeStyle = 'rgba(220,255,248,.65)'; ctx.lineWidth = 0.7;
        ctx.beginPath(); ctx.arc(x, y, radius - 1.1, 0, TAU); ctx.stroke();
      } else if (role === 'motor') {
        const angle = Math.atan2(world.vy[i], world.vx[i]);
        ctx.strokeStyle = 'rgba(48,31,15,.9)'; ctx.lineWidth = 1.15;
        ctx.beginPath(); ctx.moveTo(x - Math.cos(angle) * 1.3, y - Math.sin(angle) * 1.3);
        ctx.lineTo(x + Math.cos(angle) * 2.7, y + Math.sin(angle) * 2.7); ctx.stroke();
      } else if (role === 'reproductive') {
        ctx.strokeStyle = 'rgba(255,230,255,.82)'; ctx.lineWidth = 0.9;
        ctx.beginPath(); ctx.arc(x, y, radius + 1.15, 0.25, TAU - 0.25); ctx.stroke();
      }
    }
    if (organism[i] === selectedOrganism && viewMode === 'cells') {
      ctx.strokeStyle = 'rgba(242, 222, 169, .58)'; ctx.lineWidth = 0.9;
      ctx.beginPath(); ctx.arc(x, y, radius + 3.2, 0, TAU); ctx.stroke();
    }
    if (i === selected) {
      ctx.strokeStyle = '#fff4d8'; ctx.lineWidth = 1.65;
      ctx.beginPath(); ctx.arc(x, y, radius + 5.2, 0, TAU); ctx.stroke();
      ctx.fillStyle = '#fff4d8'; ctx.beginPath(); ctx.arc(x, y, 1.0, 0, TAU); ctx.fill();
    }
  }
  $('canvasOverlay').classList.toggle('visible', world.population === 0);
}

function drawChart() {
  const w = chart.width; const h = chart.height;
  chartCtx.clearRect(0, 0, w, h);
  chartCtx.strokeStyle = 'rgba(120,145,157,.12)'; chartCtx.lineWidth = 1;
  for (let row = 1; row <= 3; row += 1) {
    const y = Math.round((h - 12) * row / 4) + 2;
    chartCtx.beginPath(); chartCtx.moveTo(0, y); chartCtx.lineTo(w, y); chartCtx.stroke();
  }
  if (history.length < 2) return;
  let max = 1;
  for (const value of history) max = Math.max(max, value);
  chartCtx.beginPath();
  for (let i = 0; i < history.length; i += 1) {
    const x = i * (w - 2) / Math.max(1, history.length - 1) + 1;
    const y = h - 6 - (history[i] / max) * (h - 17);
    if (i === 0) chartCtx.moveTo(x, y); else chartCtx.lineTo(x, y);
  }
  chartCtx.strokeStyle = '#b3d2b7'; chartCtx.lineWidth = 1.8; chartCtx.stroke();
  chartCtx.lineTo(w - 1, h - 3); chartCtx.lineTo(1, h - 3); chartCtx.closePath();
  chartCtx.fillStyle = 'rgba(89,190,159,.09)'; chartCtx.fill();
}

function updateStats() {
  const stats = world.getStats();
  $('tickValue').textContent = String(stats.tick).padStart(6, '0');
  $('populationValue').textContent = fmt(stats.population);
  $('lineageValue').textContent = fmt(stats.organisms);
  $('generationFoot').textContent = `${fmt(stats.multicellular)} ${language === 'ru' ? 'скоплений из нескольких клеток' : 'multi-cell clusters'}`;
  $('energyValue').textContent = stats.averageEnergy.toFixed(2);
  $('birthValue').textContent = fmt(stats.births);
  $('deathFoot').textContent = `${fmt(stats.deaths)} ${tr('cellDeaths')}`;
  $('maxGeneration').textContent = fmt(stats.maxGeneration);
  $('totalBirths').textContent = fmt(stats.births);
  $('totalDeaths').textContent = fmt(stats.deaths);
  $('populationFoot').textContent = `${fmt(stats.population)} ${language === 'ru' ? 'частиц' : 'particles'}`;
  $('organismCountValue').textContent = fmt(stats.organisms);
  $('multicellularValue').textContent = fmt(stats.multicellular);
  $('largestOrganismValue').textContent = fmt(stats.largestOrganism);
  $('organismBirthsValue').textContent = fmt(stats.sporeBirths);
  $('sporeBirthsValue').textContent = fmt(stats.sporeBirths);
  $('movementValue').textContent = stats.movement.toFixed(3);
  $('nutrientValue').textContent = stats.resourceAverage.toFixed(3);
  $('coreCount').textContent = fmt(stats.roleCounts[PARTICLE_ROLES.CORE]);
  $('harvesterCount').textContent = fmt(stats.roleCounts[PARTICLE_ROLES.HARVESTER]);
  $('membraneCount').textContent = fmt(stats.roleCounts[PARTICLE_ROLES.MEMBRANE]);
  $('motorCount').textContent = fmt(stats.roleCounts[PARTICLE_ROLES.MOTOR]);
  $('reproductiveCount').textContent = fmt(stats.roleCounts[PARTICLE_ROLES.REPRODUCTIVE]);
  $('fieldNote').textContent = world.mode === 'directed' ? tr('directedNote') : tr('fieldsNote');
  history.push(stats.population);
  if (history.length > 120) history.shift();
  drawChart();
  if (selectedCell >= 0) updateInspector();
}

function updateInspector() {
  const root = $('cellInspector');
  if (selectedCell < 0 || !world.alive[selectedCell]) {
    selectedCell = -1;
    selectedOrganism = -1;
    $('cellPosition').textContent = '—';
    root.innerHTML = `<div class="empty-inspector"><strong>${tr('selectCell')}</strong><p>${tr('selectCellHint')}</p></div>`;
    return;
  }
  const info = world.getCellInfo(selectedCell);
  if (!info) return;
  $('cellPosition').textContent = `${info.x.toFixed(1)}, ${info.y.toFixed(1)}`;
  const genome = info.genome;
  const traits = genome.traits;
  const roleColorValue = roleColor(info.role);
  const composition = [0, 0, 0, 0, 0];
  for (let i = 0; i < world.count; i += 1) {
    if (world.alive[i] && world.organismId[i] === info.organismId) composition[world.role[i]] += 1;
  }
  root.innerHTML = `
    <div class="cell-summary">
      <div class="cell-heading"><span class="cell-role-swatch" style="background:${roleColorValue}"></span><div><strong>${roleLabel(info.role)}</strong><small>${tr('organism')} #${info.organismId} · ${fmt(info.organismSize)} ${language === 'ru' ? 'клеток' : 'cells'}</small></div></div>
      <div class="cell-facts">
        <div><span>${tr('energy')}</span><strong>${info.energy.toFixed(2)}</strong></div>
        <div><span>${tr('speedLabel')}</span><strong>${info.speed.toFixed(3)}</strong></div>
        <div><span>${tr('nutrient')}</span><strong>${info.resource.toFixed(3)}</strong></div>
        <div><span>${tr('signal')}</span><strong>${info.signal.toFixed(3)}</strong></div>
        <div><span>${tr('age')}</span><strong>${fmt(info.age)} ${tr('ticks')}</strong></div>
        <div><span>${tr('parent')}</span><strong>${info.organismParent ? `#${info.organismParent}` : tr('founder')}</strong></div>
      </div>
    </div>
    <div class="gene-title">${tr('organismComposition')} · #${info.organismId}</div>
    ${composition.map((value, role) => `<div class="gene-row"><span>${roleLabel(PARTICLE_ROLE_NAMES[role])}</span><strong>${fmt(value)} · ${info.organismSize ? Math.round(value / info.organismSize * 100) : 0}%</strong></div>`).join('')}
    <div class="gene-title">${tr('lineageProgram')} · #${genome.uid}</div>
    <div class="gene-row"><span>${tr('lineage')}</span><strong>#${genome.uid}</strong></div>
    <div class="gene-row"><span>${tr('generationLabel')}</span><strong>${genome.generation}</strong></div>
    <div class="gene-row"><span>${tr('uptake')}</span><strong>${traits.uptake.toFixed(3)}</strong></div>
    <div class="gene-row"><span>${tr('divisionThreshold')}</span><strong>${traits.divisionThreshold.toFixed(2)}</strong></div>
    <div class="gene-row"><span>${tr('adhesion')}</span><strong>${traits.adhesion.toFixed(3)}</strong></div>
    <div class="gene-row"><span>${tr('dispersal')}</span><strong>${(traits.dispersal * 100).toFixed(1)}%</strong></div>
    <div class="gene-title">${language === 'ru' ? 'РЕГУЛЯЦИЯ КЛЕТОЧНЫХ РОЛЕЙ' : 'CELL-ROLE REGULATION'}</div>
    ${info.roleExpression.map((value, role) => `<div class="gene-row"><span>${roleLabel(PARTICLE_ROLE_NAMES[role])}</span><strong>${(value * 100).toFixed(0)}%</strong></div>`).join('')}`;
}

function setRunning(value) {
  running = Boolean(value);
  $('playIcon').textContent = running ? 'Ⅱ' : '▶';
  $('playLabel').textContent = running ? tr('pause') : tr('resume');
  $('runState').textContent = running ? tr('running') : tr('paused');
  $('runState').previousElementSibling.style.opacity = running ? '1' : '.35';
}

function createWorld() {
  const seed = normalizeSeed($('seed').value);
  const [width, height] = $('worldScale').value.split('x').map(Number);
  const activeMode = document.querySelector('.mode-option.active')?.dataset.mode ?? 'natural';
  world = new ParticleWorld({ seed, profile: $('profile').value, mode: activeMode, width: width || DEFAULT_SPACE.width, height: height || DEFAULT_SPACE.height });
  selectedCell = -1;
  selectedOrganism = -1;
  history = [];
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

$('languageSelector').addEventListener('change', () => {
  language = $('languageSelector').value === 'ru' ? 'ru' : 'en';
  try { localStorage.setItem('xenos-language', language); } catch { /* Language still applies for this session. */ }
  applyLanguage();
  setRunning(running);
});
$('generate').addEventListener('click', createWorld);
$('resetWorld').addEventListener('click', createWorld);
$('randomSeed').addEventListener('click', () => {
  const value = new Uint32Array(1);
  if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(value);
  else value[0] = (Date.now() ^ (Math.floor(performance.now() * 1000))) >>> 0;
  $('seed').value = String(value[0]);
  createWorld();
});
$('seed').addEventListener('keydown', (event) => { if (event.key === 'Enter') createWorld(); });
$('profile').addEventListener('change', () => {
  const key = ({ BLOOM: 'Bloom', OASIS: 'Oasis', TIDAL: 'Tidal', RELAY: 'Relay' })[$('profile').value];
  $('profileDescription').textContent = tr(`profile${key}Description`);
});
document.querySelectorAll('.mode-option').forEach((button) => {
  button.addEventListener('click', () => {
    world.setMode(button.dataset.mode);
    document.querySelectorAll('.mode-option').forEach((item) => item.classList.toggle('active', item === button));
    updateWorldHeader(); updateStats(); renderWorld();
  });
});
$('playPause').addEventListener('click', () => setRunning(!running));
$('stepOnce').addEventListener('click', () => { setRunning(false); world.step(); updateStats(); renderWorld(); });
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
  const file = event.target.files?.[0]; event.target.value = '';
  if (!file) return;
  try {
    const recipe = JSON.parse(await file.text());
    if (recipe.format !== 'xenos-particle-experiment' || recipe.formatVersion !== 3 || !recipe.config || !Array.isArray(recipe.modeHistory)) throw new Error(tr('expectedRecipe'));
    const steps = Number(recipe.steps);
    if (!Number.isSafeInteger(steps) || steps < 0 || steps > 2_000_000) throw new Error(tr('invalidSteps'));
    if (!['BLOOM', 'OASIS', 'TIDAL', 'RELAY'].includes(recipe.config.profile)) throw new Error(tr('unknownProfile'));
    if (!recipe.modeHistory.length || recipe.modeHistory[0].tick !== 0) throw new Error(tr('missingMode'));
    setRunning(false); $('runState').textContent = tr('replaying');
    $('fieldNote').textContent = replaceTokens(tr('loadingReplay'), [fmt(steps)]);
    world = new ParticleWorld({ ...recipe.config, mode: recipe.config.initialMode });
    selectedCell = -1; selectedOrganism = -1; history = []; updateWorldHeader();
    const changes = recipe.modeHistory; let eventIndex = 1; const batchSize = 100;
    while (world.tick < steps) {
      const limit = Math.min(steps, world.tick + batchSize);
      while (world.tick < limit) {
        while (eventIndex < changes.length && changes[eventIndex].tick === world.tick) { world.setMode(changes[eventIndex].mode); eventIndex += 1; }
        world.step();
      }
      if (world.tick % 500 < batchSize || world.tick === steps) {
        updateStats(); renderWorld();
        $('fieldNote').textContent = replaceTokens(tr('replayProgress'), [fmt(world.tick), fmt(steps)]);
      }
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    updateWorldHeader(); updateStats(); renderWorld();
    const actualHash = world.stateHash(); const verified = actualHash === recipe.expectedStateHash;
    $('fieldNote').textContent = verified ? replaceTokens(tr('replayVerified'), [actualHash]) : replaceTokens(tr('replayMismatchText'), [recipe.expectedStateHash, actualHash]);
    setRunning(false); $('runState').textContent = verified ? tr('replayOk') : tr('hashMismatch');
  } catch (error) {
    $('fieldNote').textContent = replaceTokens(tr('replayLoadError'), [error.message]);
    setRunning(false); $('runState').textContent = tr('replayError');
  }
});
$('exportRecipe').addEventListener('click', () => {
  const recipe = world.getExperimentRecipe();
  const blob = new Blob([JSON.stringify(recipe, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob); const link = document.createElement('a');
  link.href = url; link.download = `xenos-${world.profileKey.toLowerCase()}-${world.seed}-tick${world.tick}.json`;
  document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 1200);
});
canvas.addEventListener('click', (event) => {
  const rect = canvas.getBoundingClientRect();
  const x = (event.clientX - rect.left) / rect.width * world.width;
  const y = (event.clientY - rect.top) / rect.height * world.height;
  selectedCell = world.getNearestCell(x, y, 24);
  selectedOrganism = selectedCell >= 0 ? world.organismId[selectedCell] : -1;
  updateInspector(); renderWorld();
});
window.addEventListener('keydown', (event) => {
  if (event.code !== 'Space' || ['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return;
  event.preventDefault(); setRunning(!running);
});

applyLanguage();
createWorld();
requestAnimationFrame(animationFrame);
