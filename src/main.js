import { PARTICLE_PHENOTYPES, DEFAULT_SPACE } from './core/particle_world.js';
import { normalizeSeed } from './core/rng.js';

const $ = (id) => document.getElementById(id);
const canvas = $('worldCanvas');
const ctx = canvas.getContext('2d', { alpha: false });
const chart = $('populationChart');
const chartCtx = chart.getContext('2d');
const PHENOTYPE_COLORS = Object.freeze(['#e6ad62', '#78c69a', '#60c6c2', '#d78bd0', '#8998c8']);
const simulationWorker = new Worker(new URL('./sim.worker.js', import.meta.url), { type: 'module' });
const TAU = Math.PI * 2;

const I18N = {
  en: {
    brandSub: 'PARTICLE LIFE LAB', seedLabel: 'Seed', engineLabel: 'CONTINUOUS SPACE ENGINE', languageLabel: 'Language',
    running: 'RUNNING', paused: 'PAUSED', replaying: 'REPLAY', replayOk: 'REPLAY VERIFIED', hashMismatch: 'HASH MISMATCH', replayError: 'REPLAY ERROR',
    worldSection: 'World', environment: 'Environment', profileBloom: 'Bloom — open field', profileOasis: 'Oasis — resource pockets', profileTidal: 'Tidal — moving bands', profileRelay: 'Relay — signal landscape',
    spaceSize: 'REPEAT TILE SIZE', widthLabel: 'Width (units)', heightLabel: 'Height (units)',
    spaceHint: 'Each tile repeats seamlessly. Boundaries are visual cuts, not physical walls.', initialPopulationLabel: 'Starting cells', initialPopulationHint: 'Uniform random seeding across the entire world.', invalidWorldConfig: 'Enter width 520–10,000, height 360–10,000 and 120–12,000 cells.', topologyViewTitle: 'PHYSICAL TOPOLOGY', topology3dName: 'TORUS / 3D', topologyButtonTitle: 'Open 3D physical topology', topologyButtonAria: 'Open 3D torus view', topologyCloseAria: 'Close 3D topology view', topologyCanvasLabel: 'Three-dimensional torus with live cells on its surface', topologyLiveNote: 'LIVE SIMULATION · SURFACE VIEW', topologyHelp: 'DRAG TO ROTATE · WHEEL TO ZOOM · SIMULATION CONTINUES', populationDensityHint: 'High density: increase tile width and height to reduce crowding and keep interactions local.', worldSeed: 'World seed', generateWorld: 'Generate world',
    selectionPressure: 'Selection pressure', naturalMode: 'Natural', directedMode: 'Directed',
    worldPhysics: 'World physics', topology: 'Topology', interactions: 'Interactions', cohesion: 'Interaction strength', friction: 'Friction', mutation: 'Mutation rate',
    deterministicReplay: 'DETERMINISTIC REPLAY', eyebrow: 'ARTIFICIAL LIFE / PARTICLE EXPERIMENT', worldSuffix: 'World', simulationTime: 'SIMULATION TIME', ticks: 'ticks',
    livingCells: 'Living cells', particlesInSpace: 'particles in continuous space', organisms: 'Clusters', independentClusters: 'total physical clusters', multicellularLabel: 'Multicellular clusters', meanEnergy: 'Mean energy', perCell: 'per cell', cellBirths: 'Cell births', cellDeaths: 'cell deaths',
    livingSpace: 'Living space', livingSpaceHint: 'Cells build bodies through genome-coded attraction, repulsion and local gene regulation. Their expressed states can change with position and neighbours.',
    cellsView: 'Cells', nutrientsView: 'Soil', temperatureView: 'Temperature', predationView: 'Predation', signalsView: 'Signals', morphogensView: 'Chemistry A/B', memoryView: 'Epigenetic marks', energyView: 'Energy', tissueView: 'Tissue', organellesView: 'Cell apparatus', noLivingCells: 'NO LIVING CELLS', particleField: 'XENOS / PARTICLE FIELD',
    speciesA: 'A · Amber', speciesB: 'B · Mint', speciesC: 'C · Cyan', speciesD: 'D · Magenta', speciesE: 'E · Periwinkle',
    pause: 'Pause', resume: 'Resume', stepOnce: 'Step once', speed: 'SPEED', replayButton: 'Replay ↑', exportButton: 'Export ↓',
    populationHistory: 'Population history', livingCellsOverTime: 'Living cells through time', live: 'LIVE', versionLabel: 'XENOS 0.14 · ECOLOGY LAB', randomSeed: 'Random seed', restartWorld: 'Restart world', visualizationLabel: 'Particle visualization', canvasLabel: 'Continuous particle-life simulation', populationMetrics: 'Population metrics', evolutionMode: 'Evolution mode', cellPopulation: 'cell population', lastSamples: 'last 120 samples',
    cellSpecialization: 'Gene expression', roleExpressionHint: 'One inherited genome can express different states in different parts of the same body',
    largestOrganism: 'Largest cluster', newOrganisms: 'State transitions', averageSpeed: 'Average speed', resourceAtCells: 'Mean resources', soilViewTip: 'Remaining soil nutrients. Cells consume local substrate; it diffuses and regenerates slowly.', temperatureViewTip: 'Local temperature in °C. Membrane composition sets each lineage’s thermal optimum and tolerance.', predationViewTip: 'Blue-grey: other cells. Violet: hunters. Yellow: currently targeted. Orange: accumulated membrane damage.', signalViewTip: 'Secreted extracellular signal. It is emitted by cells, sensed by neighbours and decays over time.', morphogenViewTip: 'Two internal chemical concentrations A/B are exchanged with neighbours and feed the gene regulator. This is not yet a full reaction-diffusion field.', memoryViewTip: 'Two slow epigenetic state marks. They change through gene outputs and are passed to daughter cells with small variation.', torusTileHint: 'TORUS TILE COPY · SEAM CONNECTS TO THE OPPOSITE EDGE', singleTileHint: 'ONE PHYSICAL TILE · CROSSING AN EDGE RE-ENTERS AT THE OPPOSITE EDGE', worldDisplay: 'World display', repeatCopies: 'Draw repeated world copies', repeatCopiesHint: 'Visual copies only. Physics always wraps around the torus.', fontScale: 'Interface text size', fontScaleHint: 'Changes labels and controls without scaling the simulation field.', stateLegendNote: 'These five colours show dominant gene-expression channels, not species or jobs.', tissueLegendTitle: 'Tissue integration + ECM', tissueViewTip: 'Tissue integration plus extracellular matrix. Cells deposit a slow scaffold when connected; it stabilizes contacts and shares ATP through junctions.', junctionStrengthLabel: 'Tissue coupling', matrixLabel: 'Local ECM matrix', motilityCostLabel: 'Movement ATP / tick', gapJunctionLabel: 'Junction capacity', energyTransferLabel: 'ATP flow · last tick', motilityScaleLabel: 'Motility gate', contactCountLabel: 'Near contacts', motilityCostLabel: 'Motor cost / tick',
    fieldsNote: 'Environmental fields are continuous functions sampled at particle positions.', directedNote: 'A nutrient basin creates indirect selection pressure toward the marked region.', naturalNote: 'No external objective. Cells move and grow according to local physics and resource gradients.',
    deterministicLine: 'ONE SEED · ONE REPRODUCIBLE HISTORY', continuousLine: 'FLOATING-POINT POSITIONS · NO CELL LATTICE', inspector: 'INSPECTOR', selectedCell: 'Selected cell',
    selectCell: 'Select a cell', selectCellHint: 'Click a particle to inspect its expressed state, local chemistry, physical cluster and inherited developmental genome.', experimentSummary: 'Experiment summary', generation: 'Max. generation', cellDivisions: 'Cell divisions', cellDeathsLabel: 'Cell deaths', sporeBirths: 'State transitions',
    howOrganismsForm: 'How structures emerge', softBody: 'Asymmetric interactions', softBodyHint: 'Each genome carries an asymmetric response to local expressed states, so cells can assemble into chains, shells and mixed tissues.', cellRoles: 'Developmental regulation', cellRolesHint: 'A shared inherited circuit reads morphogens, chemistry and neighbours; cell state emerges from that local context.', growthAndDispersal: 'Evolution and growth', growthAndDispersalHint: 'Cells spend energy, divide into open space and mutate their interaction rules.', deterministicParticleCore: 'DETERMINISTIC PARTICLE CORE',
    respirationComplexes: 'Respiration complexes', storageGranules: 'Storage granules', photopigment: 'Photopigment', flagella: 'Flagella', predation: 'Predation investment', membrane: 'Membrane strength', thermalOptimum: 'Thermal optimum', thermalTolerance: 'Thermal tolerance', luminescence: 'Luminescence', reserve: 'Stored energy', damage: 'Membrane damage', temperature: 'Temperature', light: 'Light', moisture: 'Soil moisture',
    openSpace: 'Open space', organism: 'Physical cluster', organismSize: 'Cells in cluster', roleLabel: 'Expressed state', parent: 'Parent lineage', founder: 'Founder', age: 'Age', energy: 'Energy', speedLabel: 'Speed', nutrient: 'Nutrient', signal: 'Signal', signalResponse: 'Signal preference', signalAttract: 'ATTRACT', signalAvoid: 'AVOID', underAttack: 'UNDER ATTACK', junctionCapacityLabel: 'Gap-junction capacity', soilLegendTitle: 'Soil nutrient reserve', temperatureLegendTitle: 'Local temperature', signalLegendTitle: 'Extracellular signal', chemLegendTitle: 'Internal chemistry · A − B', memoryLegendTitle: 'Epigenetic marks · A − B', energyLegendTitle: 'Available energy', polarity: 'Polarity', developmentalMemory: 'Epigenetic marks A / B',
    lineageProgram: 'INHERITED DEVELOPMENTAL GENOME', expressionProfile: 'CURRENT GENE EXPRESSION', lineage: 'Genetic lineage', generationLabel: 'Generation', uptake: 'Nutrient uptake', divisionThreshold: 'Division threshold', adhesion: 'Adhesion', dispersal: 'Dispersal',
    organismComposition: 'Organism composition', selectedOrganism: 'Selected organism', unknown: '—', loadingReplay: 'Replaying {0} ticks…', replayProgress: 'Replayed {0} / {1} ticks…', replayVerified: 'Replay verified · hash {0}', replayMismatchText: 'Hash mismatch: expected {0}, got {1}', replayLoadError: 'Could not load experiment: {0}',
    expectedRecipe: 'Expected a XENOS 0.14 ecological replay recipe.', invalidSteps: 'Invalid or excessive tick count.', unknownProfile: 'Unknown world profile.', missingMode: 'Replay recipe has no initial mode.',
    profileBloomDescription: 'A gentle continuous resource field with broad, diffuse gradients.', profileOasisDescription: 'Separated nutrient wells create distinct ecological niches.', profileTidalDescription: 'Moving resource bands reward migration and changing local programmes.', profileRelayDescription: 'Interference-like resource bands and chemical signalling.',
    topologyValue: 'Continuous torus', interactionValue: 'Genome-coded matrix', speciesTypes: 'Cell states', clustersTotal: 'total clusters', cells: 'cells', cluster: 'Physical cluster', clusterComposition: 'Cluster composition', chemistry: 'Internal chemistry A / B', interactionGenome: 'INHERITED RESPONSE TO CELL STATES', interactionAxes: 'SELF STATE ↓ / NEIGHBOUR STATE →', attracts: 'attracts', repels: 'repels', neutral: 'neutral', maintenance: 'Maintenance', emission: 'Signal emission', speciesChanges: 'State transitions',
  },
  ru: {
    brandSub: 'ЛАБОРАТОРИЯ ЧАСТИЦ', seedLabel: 'Сид', engineLabel: 'ДВИЖОК НЕПРЕРЫВНОГО ПРОСТРАНСТВА', languageLabel: 'Язык',
    running: 'СИМУЛЯЦИЯ', paused: 'ПАУЗА', replaying: 'РЕПЛЕЙ', replayOk: 'РЕПЛЕЙ ПОДТВЕРЖДЁН', hashMismatch: 'ОШИБКА ХЕША', replayError: 'ОШИБКА РЕПЛЕЯ',
    worldSection: 'Мир', environment: 'Окружение', profileBloom: 'Bloom — открытая среда', profileOasis: 'Oasis — ресурсные оазисы', profileTidal: 'Tidal — движущиеся потоки', profileRelay: 'Relay — сигнальный ландшафт',
    spaceSize: 'РАЗМЕР ТАЙЛА-ПОВТОРА', widthLabel: 'Ширина (ед.)', heightLabel: 'Высота (ед.)',
    spaceHint: 'Каждый тайл повторяется бесшовно. Границы — визуальные швы, а не физические стены.', initialPopulationLabel: 'Клеток при запуске', initialPopulationHint: 'Равномерный случайный спавн по всему миру.', invalidWorldConfig: 'Укажи ширину 520–10 000, высоту 360–10 000 и 120–12 000 клеток.', topologyViewTitle: 'ФИЗИЧЕСКАЯ ТОПОЛОГИЯ', topology3dName: 'ТОР / 3D', topologyButtonTitle: 'Открыть физическую топологию в 3D', topologyButtonAria: 'Открыть 3D-вид тора', topologyCloseAria: 'Закрыть 3D-вид топологии', topologyCanvasLabel: 'Трёхмерный тор с живыми клетками на поверхности', topologyLiveNote: 'ЖИВАЯ СИМУЛЯЦИЯ · ПОВЕРХНОСТЬ', topologyHelp: 'ПЕРЕТАСКИВАНИЕ — ВРАЩЕНИЕ · КОЛЕСО — МАСШТАБ · СИМУЛЯЦИЯ НЕ ОСТАНАВЛИВАЕТСЯ', populationDensityHint: 'Высокая плотность: увеличь ширину и высоту тайла, чтобы уменьшить скученность и нагрузку.', worldSeed: 'Сид мира', generateWorld: 'Создать мир',
    selectionPressure: 'Давление отбора', naturalMode: 'Естественный', directedMode: 'Направленный',
    worldPhysics: 'Физика мира', topology: 'Топология', interactions: 'Взаимодействия', cohesion: 'Сила взаимодействий', friction: 'Трение', mutation: 'Частота мутаций',
    deterministicReplay: 'ДЕТЕРМИНИРОВАННЫЙ РЕПЛЕЙ', eyebrow: 'ИСКУССТВЕННАЯ ЖИЗНЬ / ЭКСПЕРИМЕНТ С ЧАСТИЦАМИ', worldSuffix: 'Мир', simulationTime: 'ВРЕМЯ СИМУЛЯЦИИ', ticks: 'тактов',
    livingCells: 'Живые клетки', particlesInSpace: 'частицы в непрерывном пространстве', organisms: 'Скопления', independentClusters: 'всего физических скоплений', multicellularLabel: 'Многоклеточные скопления', meanEnergy: 'Средняя энергия', perCell: 'на клетку', cellBirths: 'Рождения клеток', cellDeaths: 'смерти клеток',
    livingSpace: 'Живое пространство', livingSpaceHint: 'Клетки собирают тела через наследуемое притяжение, отталкивание и локальную регуляцию генов. Их состояния меняются в зависимости от положения и соседей.',
    cellsView: 'Клетки', nutrientsView: 'Грунт', temperatureView: 'Температура', predationView: 'Охота', signalsView: 'Сигналы', morphogensView: 'Химия A/B', memoryView: 'Эпигенетика', energyView: 'Энергия', tissueView: 'Ткань', organellesView: 'Аппарат клетки', noLivingCells: 'НЕТ ЖИВЫХ КЛЕТОК', particleField: 'XENOS / ПОЛЕ ЧАСТИЦ',
    speciesA: 'A · Янтарный', speciesB: 'B · Мятный', speciesC: 'C · Бирюзовый', speciesD: 'D · Пурпурный', speciesE: 'E · Барвинок',
    pause: 'Пауза', resume: 'Продолжить', stepOnce: 'Один такт', speed: 'СКОРОСТЬ', replayButton: 'Реплей ↑', exportButton: 'Экспорт ↓',
    populationHistory: 'История популяции', livingCellsOverTime: 'Живые клетки во времени', live: 'В РЕАЛЬНОМ ВРЕМЕНИ', versionLabel: 'XENOS 0.14 · ЭКОЛОГИЧЕСКАЯ ЛАБОРАТОРИЯ', randomSeed: 'Случайный сид', restartWorld: 'Перезапустить мир', visualizationLabel: 'Визуализация частиц', canvasLabel: 'Симуляция частиц в непрерывном пространстве', populationMetrics: 'Показатели популяции', evolutionMode: 'Режим эволюции', cellPopulation: 'популяция клеток', lastSamples: 'последние 120 отсчётов',
    cellSpecialization: 'Экспрессия генов', roleExpressionHint: 'Один наследуемый геном может выражаться по-разному в разных участках одного тела',
    largestOrganism: 'Крупнейшее скопление', newOrganisms: 'Смены состояния', averageSpeed: 'Средняя скорость', resourceAtCells: 'Средний ресурс', soilViewTip: 'Остаток питательных веществ в грунте. Клетки локально расходуют субстрат, который медленно диффундирует и восстанавливается.', temperatureViewTip: 'Локальная температура в °C. Мембранные признаки задают температурный оптимум и переносимость.', predationViewTip: 'Сине-серый — остальные клетки; пурпурный — охотники; жёлтый — текущая цель; оранжевый — накопленное повреждение мембраны.', signalViewTip: 'Внеклеточный сигнал. Клетки выделяют молекулы, соседи их считывают, со временем сигнал распадается.', morphogenViewTip: 'Две внутренние концентрации A/B обмениваются с соседями и влияют на регуляцию генов. Это пока не полноценное уравнение реакции-диффузии.', memoryViewTip: 'Две медленно меняющиеся эпигенетические метки. Они меняются под действием генов и передаются дочерним клеткам с небольшим разбросом.', torusTileHint: 'КОПИЯ ТАЙЛА ТОРА · ШОВ СОЕДИНЯЕТСЯ С ПРОТИВОПОЛОЖНЫМ КРАЕМ', singleTileHint: 'ОДИН ФИЗИЧЕСКИЙ ТАЙЛ · ЗА КРАЕМ КЛЕТКА ВОЗВРАЩАЕТСЯ С ПРОТИВОПОЛОЖНОЙ СТОРОНЫ', worldDisplay: 'Отображение мира', repeatCopies: 'Показывать повторяющиеся копии', repeatCopiesHint: 'Это только визуальные копии. Физика всегда замыкается на тор.', fontScale: 'Размер текста интерфейса', fontScaleHint: 'Меняет подписи и элементы управления, не масштабируя поле симуляции.', stateLegendNote: 'Пять цветов показывают доминирующие каналы экспрессии генов, а не виды или профессии клеток.', tissueLegendTitle: 'Тканевая интеграция + матрикс', tissueViewTip: 'Тканевая интеграция и внеклеточный матрикс. Соединённые клетки выделяют медленно диффундирующий каркас, который удерживает контакты и помогает обмениваться АТФ.', junctionStrengthLabel: 'Интеграция ткани', matrixLabel: 'Локальный матрикс', motilityCostLabel: 'АТФ на движение / такт', gapJunctionLabel: 'Ёмкость соединений', energyTransferLabel: 'Поток АТФ · последний такт', motilityScaleLabel: 'Допуск подвижности', contactCountLabel: 'Ближние контакты', motilityCostLabel: 'Затраты мотора / такт',
    fieldsNote: 'Поля среды задаются непрерывными функциями в координатах частиц.', directedNote: 'Ресурсный бассейн создаёт косвенное давление отбора в сторону отмеченной области.', naturalNote: 'Внешней цели нет. Клетки движутся и растут по локальным законам физики и градиентам ресурсов.',
    deterministicLine: 'ОДИН СИД · ОДНА ВОСПРОИЗВОДИМАЯ ИСТОРИЯ', continuousLine: 'ДРОБНЫЕ КООРДИНАТЫ · БЕЗ КЛЕТОЧНОЙ РЕШЁТКИ', inspector: 'ИНСПЕКТОР', selectedCell: 'Выбранная клетка',
    selectCell: 'Выбери клетку', selectCellHint: 'Нажми на частицу, чтобы изучить её состояние, локальную химию, физическое скопление и наследуемую программу развития.', experimentSummary: 'Сводка эксперимента', generation: 'Макс. поколение', cellDivisions: 'Деления клеток', cellDeathsLabel: 'Смерти клеток', sporeBirths: 'Смены состояния',
    howOrganismsForm: 'Как возникают структуры', softBody: 'Асимметричные взаимодействия', softBodyHint: 'Каждый геном задаёт асимметричную реакцию на выраженные состояния соседей: так могут собираться цепочки, оболочки и смешанные ткани.', cellRoles: 'Регуляция развития', cellRolesHint: 'Общая наследуемая сеть считывает морфогены, химию и соседей; состояние клетки возникает из локального контекста.', growthAndDispersal: 'Эволюция и рост', growthAndDispersalHint: 'Клетки тратят энергию, делятся в свободном пространстве и мутируют правила взаимодействия.', deterministicParticleCore: 'ДЕТЕРМИНИРОВАННОЕ ЯДРО ЧАСТИЦ',
    respirationComplexes: 'Дыхательные комплексы', storageGranules: 'Запасные гранулы', photopigment: 'Фотопигмент', flagella: 'Жгутики', predation: 'Вложения в охоту', membrane: 'Прочность мембраны', thermalOptimum: 'Температурный оптимум', thermalTolerance: 'Допуск температуры', luminescence: 'Свечение', reserve: 'Запас энергии', damage: 'Повреждение мембраны', temperature: 'Температура', light: 'Освещённость', moisture: 'Влажность грунта',
    openSpace: 'Свободное пространство', organism: 'Физическое скопление', organismSize: 'Клеток в скоплении', roleLabel: 'Выраженное состояние', parent: 'Родительская линия', founder: 'Основатель', age: 'Возраст', energy: 'Энергия', speedLabel: 'Скорость', nutrient: 'Ресурс', signal: 'Сигнал', signalResponse: 'Реакция на сигнал', signalAttract: 'ПРИТЯГИВАЕТ', signalAvoid: 'ИЗБЕГАЕТ', underAttack: 'АТАКУЮТ', junctionCapacityLabel: 'Ёмкость межклеточных соединений', soilLegendTitle: 'Запас питательных веществ', temperatureLegendTitle: 'Локальная температура', signalLegendTitle: 'Внеклеточный сигнал', chemLegendTitle: 'Внутренняя химия · A − B', memoryLegendTitle: 'Эпигенетические метки · A − B', energyLegendTitle: 'Доступная энергия', polarity: 'Полярность', developmentalMemory: 'Эпигенетические метки A / B',
    lineageProgram: 'НАСЛЕДУЕМАЯ ПРОГРАММА РАЗВИТИЯ', expressionProfile: 'ТЕКУЩАЯ ЭКСПРЕССИЯ ГЕНОВ', lineage: 'Генетическая линия', generationLabel: 'Поколение', uptake: 'Поглощение питания', divisionThreshold: 'Порог деления', adhesion: 'Адгезия', dispersal: 'Расселение',
    organismComposition: 'Состав организма', selectedOrganism: 'Выбранный организм', unknown: '—', loadingReplay: 'Воспроизведение {0} тактов…', replayProgress: 'Воспроизведено {0} / {1} тактов…', replayVerified: 'Реплей подтверждён · хеш {0}', replayMismatchText: 'Хеш не совпал: ожидался {0}, получен {1}', replayLoadError: 'Не удалось загрузить эксперимент: {0}',
    expectedRecipe: 'Ожидается экологический реплей XENOS 0.14.', invalidSteps: 'Некорректное или слишком большое число тактов.', unknownProfile: 'Неизвестный профиль мира.', missingMode: 'В рецепте отсутствует начальный режим.',
    profileBloomDescription: 'Мягкое непрерывное поле ресурсов с широкими диффузными градиентами.', profileOasisDescription: 'Разделённые ресурсные оазисы формируют разные экологические ниши.', profileTidalDescription: 'Движущиеся полосы ресурсов поощряют миграцию и изменчивость локальных программ.', profileRelayDescription: 'Интерференционный ресурсный ландшафт и химическая сигнализация.',
    topologyValue: 'Непрерывный тор', interactionValue: 'Генетическая матрица', speciesTypes: 'Состояния клеток', clustersTotal: 'всего скоплений', cells: 'клеток', cluster: 'Физическое скопление', clusterComposition: 'Состав скопления', chemistry: 'Внутренняя химия A / B', interactionGenome: 'НАСЛЕДУЕМАЯ РЕАКЦИЯ НА СОСТОЯНИЯ КЛЕТОК', interactionAxes: 'СВОЁ СОСТОЯНИЕ ↓ / СОСТОЯНИЕ СОСЕДА →', attracts: 'притяжение', repels: 'отталкивание', neutral: 'нейтрально', maintenance: 'Расход энергии', emission: 'Выделение сигналов', speciesChanges: 'Смены состояния',
  },
};

let language = 'en';
try { language = localStorage.getItem('xenos-language') === 'ru' ? 'ru' : 'en'; } catch { language = 'en'; }
let world = null;
let worldInfo = null;
let latestStats = null;
let inspectorInfo = null;
let inspectorPending = false;
let running = true;
let selectedCell = -1;
let selectedOrganism = -1;
let history = [];
let renderPending = false;
let rateWindowStart = performance.now();
let rateWindowTick = 0;
let viewMode = 'cells';
let repeatDisplay = false;
try { repeatDisplay = localStorage.getItem('xenos-repeat-display') === 'true'; } catch { repeatDisplay = false; }
let uiFontScale = 1;
try { uiFontScale = clamp(Number(localStorage.getItem('xenos-font-scale')) || 1, 0.85, 1.5); } catch { uiFontScale = 1; }
let cachedRenderTile = null;
let cachedRenderTileWorld = null;
let cachedRenderTileMode = null;
let topologyOpen = false;
let topologyPointer = null;
let topologyRotation = { x: 0.22637219, y: 0.07251324, z: -0.29631504, w: 0.92503776 };
let topologyZoom = 1;
let topologyResizeObserver = null;
const torusCanvas = $('torusCanvas');
const torusCtx = torusCanvas.getContext('2d');
const camera = { x: DEFAULT_SPACE.width * 0.5, y: DEFAULT_SPACE.height * 0.5, zoom: 1 };
let pointerStart = null;
let pointerDragged = false;
let lastInspectorRefreshAt = 0;
let lastInspectorRenderAt = 0;
const INSPECTOR_REFRESH_MS = 250;

function tr(key) { return I18N[language][key] ?? I18N.en[key] ?? key; }
function fmt(value, digits = 0) {
  return Number(value).toLocaleString(language === 'ru' ? 'ru-RU' : 'en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}
function applyFontScale() {
  document.documentElement.style.setProperty('--ui-font-scale', String(uiFontScale));
  const selector = $('fontScale');
  if (selector) selector.value = String(uiFontScale);
}

function setRepeatDisplay(enabled) {
  repeatDisplay = Boolean(enabled);
  try { localStorage.setItem('xenos-repeat-display', String(repeatDisplay)); } catch { /* Setting still applies for this session. */ }
  $('repeatMapToggle').checked = repeatDisplay;
  $('tileHelp').textContent = repeatDisplay ? tr('torusTileHint') : tr('singleTileHint');
  if (world) {
    if (!repeatDisplay) constrainCameraToWorld();
    updateGridLabel();
    renderWorld();
  }
}
function clamp(value, min, max) { return Math.max(min, Math.min(max, value)); }
function hsl(h, s, l) { return `hsl(${h} ${s}% ${l}%)`; }
function interpolate(a, b, t) { return a + (b - a) * clamp(t, 0, 1); }
function phenotypeColor(phenotype) { return PHENOTYPE_COLORS[phenotype] ?? '#b8c5b8'; }
function phenotypeLabel(phenotype) { return tr(`species${String.fromCharCode(65 + phenotype)}`); }

function replaceTokens(template, values) { return template.replace(/\{(\d+)\}/g, (_, index) => String(values[Number(index)] ?? '')); }

function queueRender() {
  if (renderPending) return;
  renderPending = true;
  requestAnimationFrame(() => {
    renderPending = false;
    if (world) renderWorld();
  });
}

function downloadRecipe(recipe) {
  const blob = new Blob([JSON.stringify(recipe, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `xenos-${recipe.config.profile.toLowerCase()}-${recipe.config.seed}-tick${recipe.steps}.json`;
  document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1200);
}

simulationWorker.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type === 'snapshot' || data.type === 'replayProgress') {
    worldInfo = data.info;
    latestStats = data.stats;
    const rateNow = performance.now();
    const rateElapsed = rateNow - rateWindowStart;
    if (rateElapsed >= 500) {
      const ticksPerSecond = Math.max(0, (data.tick - rateWindowTick) * 1000 / rateElapsed);
      $('tickRate').textContent = `${Math.round(ticksPerSecond)}/${Math.round(data.targetTicksPerSecond ?? 30)} t/s`;
      $('tickRate').dataset.targetTps = String(data.targetTicksPerSecond ?? 0);
      $('tickRate').dataset.workerTickMs = Number(data.averageStepMs ?? 0).toFixed(2);
      $('tickRate').dataset.snapshotMs = Number(data.averageSnapshotMs ?? 0).toFixed(2);
      $('tickRate').dataset.clusterMs = Number(data.averageClusterMs ?? 0).toFixed(2);
      $('tickRate').dataset.backlog = Number(data.tickBacklog ?? 0).toFixed(2);
      $('tickRate').title = `${data.speed ?? 1}× target: ${data.targetTicksPerSecond ?? 30} ticks/s · backlog: ${Number(data.tickBacklog ?? 0).toFixed(1)} · step: ${Number(data.averageStepMs ?? 0).toFixed(2)} ms · snapshot: ${Number(data.averageSnapshotMs ?? 0).toFixed(2)} ms · cluster: ${Number(data.averageClusterMs ?? 0).toFixed(2)} ms`;
      rateWindowStart = rateNow;
      rateWindowTick = data.tick;
    }
    world = {
      seed: data.seed, profileKey: data.profileKey, width: data.width, height: data.height,
      initialPopulation: data.initialPopulation, count: data.count, tick: data.tick,
      soilCols: data.soilCols ?? 64, soilRows: data.soilRows ?? 48,
      population: data.stats.population, mode: data.info.mode,
      target: data.info.target, oases: data.info.oases,
      ...data.arrays,
      bondCount: data.arrays.bondA.length,
    };
    if (selectedCell >= 0) {
      selectedOrganism = world.alive[selectedCell] ? (world.clusterId[selectedCell] || -1) : -1;
    }
    if (data.type === 'snapshot') updateWorldHeader();
    updateStats();
    if (selectedCell >= 0 && !inspectorPending
      && performance.now() - lastInspectorRefreshAt >= INSPECTOR_REFRESH_MS) {
      inspectorPending = true;
      lastInspectorRefreshAt = performance.now();
      simulationWorker.postMessage({ type: 'inspect', index: selectedCell });
    }
    queueRender();
    if (data.type === 'replayProgress' && data.progress) {
      $('fieldNote').textContent = replaceTokens(tr('replayProgress'), [fmt(data.progress.tick), fmt(data.progress.steps)]);
    }
  } else if (data.type === 'inspector') {
    inspectorPending = false;
    if (data.index === selectedCell) {
      inspectorInfo = data.info;
      updateInspector();
    }
  } else if (data.type === 'recipe') {
    downloadRecipe(data.recipe);
  } else if (data.type === 'replayComplete') {
    const verified = Boolean(data.verified);
    $('fieldNote').textContent = verified
      ? replaceTokens(tr('replayVerified'), [data.actualHash])
      : replaceTokens(tr('replayMismatchText'), [data.expectedHash, data.actualHash]);
    setRunning(false);
    $('runState').textContent = verified ? tr('replayOk') : tr('hashMismatch');
  } else if (data.type === 'error') {
    setRunning(false);
    $('fieldNote').textContent = replaceTokens(tr('replayLoadError'), [data.message || 'Unknown worker error']);
    $('runState').textContent = tr('replayError');
  }
});
simulationWorker.addEventListener('error', (event) => {
  setRunning(false);
  $('fieldNote').textContent = `Simulation worker error: ${event.message}`;
});

function updateViewLegend() {
  const modes = {
    nutrient: ['soilLegendTitle', 'DEPLETED', 'RICH', 'linear-gradient(90deg,#272b35,#75614b,#c3d58c)'],
    temperature: ['temperatureLegendTitle', 'COLD', 'HOT', 'linear-gradient(90deg,#557fbd,#83a6b0,#d59a68,#e5684f)'],
    signal: ['signalLegendTitle', 'LOW', 'HIGH', 'linear-gradient(90deg,#182637,#2e7790,#6dc3b0)'],
    morphogen: ['chemLegendTitle', 'B-RICH', 'A-RICH', 'linear-gradient(90deg,#4b6ca2,#8a9ab2,#d48b67)'],
    memory: ['memoryLegendTitle', 'MARK B', 'MARK A', 'linear-gradient(90deg,#6e5f91,#9b8a9c,#d7aa69)'],
    energy: ['energyLegendTitle', 'LOW', 'HIGH', 'linear-gradient(90deg,#24517b,#668b91,#e6ad62)'],
    tissue: ['tissueLegendTitle', 'LOW', 'HIGH', 'linear-gradient(90deg,#26394b,#3e8b88,#b7d9bb)'],
  };
  const meta = modes[viewMode];
  document.body.classList.toggle('cell-mode', viewMode === 'cells');
  document.body.classList.toggle('organelle-mode', viewMode === 'organelles');
  document.body.classList.toggle('field-mode', viewMode === 'nutrient' || viewMode === 'temperature');
  document.body.classList.toggle('predation-mode', viewMode === 'predation');
  document.body.classList.toggle('scalar-mode', Boolean(meta));
  $('fieldScale').hidden = !meta;
  if (meta) {
    $('fieldScaleTitle').textContent = tr(meta[0]);
    $('fieldScaleLow').textContent = language === 'ru'
      ? ({DEPLETED:'ИСТОЩЁН',RICH:'БОГАТЫЙ',COLD:'ХОЛОДНО',HOT:'ЖАРКО',LOW:'НИЗКО',HIGH:'ВЫСОКО','B-RICH':'БОЛЬШЕ B','A-RICH':'БОЛЬШЕ A','MARK B':'МЕТКА B','MARK A':'МЕТКА A'})[meta[1]] : meta[1];
    $('fieldScaleHigh').textContent = language === 'ru'
      ? ({DEPLETED:'ИСТОЩЁН',RICH:'БОГАТЫЙ',COLD:'ХОЛОДНО',HOT:'ЖАРКО',LOW:'НИЗКО',HIGH:'ВЫСОКО','B-RICH':'БОЛЬШЕ B','A-RICH':'БОЛЬШЕ A','MARK B':'МЕТКА B','MARK A':'МЕТКА A'})[meta[2]] : meta[2];
    $('fieldScaleRamp').style.background = meta[3];
  }
  $('predationLegend').hidden = viewMode !== 'predation';
  $('predationPreyLabel').textContent = language === 'ru' ? 'КЛЕТКИ' : 'OTHER CELLS';
  $('predationHunterLabel').textContent = language === 'ru' ? 'ХИЩНИКИ' : 'HUNTERS';
  $('predationTargetedLabel').textContent = language === 'ru' ? 'ЦЕЛЬ' : 'TARGETED';
  $('predationWoundedLabel').textContent = language === 'ru' ? 'ПОВРЕЖДЕНЫ' : 'WOUNDED';
}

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
  applyFontScale();
  $('repeatMapToggle').checked = repeatDisplay;
  $('tileHelp').textContent = repeatDisplay ? tr('torusTileHint') : tr('singleTileHint');
  updateViewLegend();
  if (world) {
    updateWorldHeader();
    updateStats();
    if (selectedCell >= 0) updateInspector();
    renderWorld();
  }
}

function readWorldConfig() {
  return { width: Number($('worldWidth').value), height: Number($('worldHeight').value), initialPopulation: Number($('initialPopulation').value) };
}

function updatePopulationHint() {
  const { width, height, initialPopulation: count } = readWorldConfig();
  const valid = Number.isFinite(width) && Number.isFinite(height) && Number.isFinite(count);
  const highDensity = valid && count >= 4000 && width * height < 1_320 * 900;
  $('initialPopulationHint').textContent = highDensity ? tr('populationDensityHint') : tr('initialPopulationHint');
}

function updateWorldHeader() {
  if (!world || !worldInfo) return;
  const info = worldInfo;
  const profileKey = ({ BLOOM: 'Bloom', OASIS: 'Oasis', TIDAL: 'Tidal', RELAY: 'Relay' })[world.profileKey];
  // The configuration selectors describe the NEXT experiment. Never rewrite
  // them from recurring snapshots of the CURRENT experiment: doing so made
  // population/space/profile changes jump back before Generate was pressed.
  $('worldTitle').innerHTML = `${profileKey} <span>${tr('worldSuffix')}</span>`;
  $('worldSubtitle').textContent = tr(`profile${profileKey}Description`);
  $('profileDescription').textContent = tr(`profile${profileKey}Description`);
  $('seedBadge').textContent = String(world.seed);
  $('seed').value = String(world.seed);
  $('worldDimensions').textContent = `${Math.round(world.width)} × ${Math.round(world.height)}`;
  updateGridLabel();
  $('topologyDimensions').textContent = Math.round(world.width) + ' × ' + Math.round(world.height) + ' · ' + world.count.toLocaleString() + (language === 'ru' ? ' КЛЕТОК' : ' CELLS');
  $('topologyValue').textContent = tr('topologyValue');
  $('neighborhoodValue').textContent = tr('interactionValue');
  $('diffusionValue').textContent = info.interactionStrength.toFixed(3);
  $('regenValue').textContent = info.friction.toFixed(3);
  $('mutationValue').textContent = `${(info.mutationRate * 100).toFixed(1)}%`;
  $('modeDescription').textContent = world.mode === 'directed' ? tr('directedNote') : tr('naturalNote');
  document.querySelectorAll('.mode-option').forEach((button) => button.classList.toggle('active', button.dataset.mode === world.mode));
}

function forEachVisibleWorldCopy(worldX, worldY, padding, draw) {
  if (!repeatDisplay) {
    if (worldX + padding >= camera.x - canvas.width / (2 * cameraScale())
      && worldX - padding <= camera.x + canvas.width / (2 * cameraScale())
      && worldY + padding >= camera.y - canvas.height / (2 * cameraScale())
      && worldY - padding <= camera.y + canvas.height / (2 * cameraScale())) draw(worldX, worldY);
    return;
  }
  const scale = cameraScale();
  const halfWidth = canvas.width / (2 * scale) + padding;
  const halfHeight = canvas.height / (2 * scale) + padding;
  const baseX = camera.x + wrappedCameraDelta(worldX, camera.x, world.width);
  const baseY = camera.y + wrappedCameraDelta(worldY, camera.y, world.height);
  const minTileX = Math.ceil((camera.x - halfWidth - baseX) / world.width);
  const maxTileX = Math.floor((camera.x + halfWidth - baseX) / world.width);
  const minTileY = Math.ceil((camera.y - halfHeight - baseY) / world.height);
  const maxTileY = Math.floor((camera.y + halfHeight - baseY) / world.height);
  for (let tileY = minTileY; tileY <= maxTileY; tileY += 1) {
    const y = baseY + tileY * world.height;
    for (let tileX = minTileX; tileX <= maxTileX; tileX += 1) {
      draw(baseX + tileX * world.width, y);
    }
  }
}

function drawBackground() {
  // The torus has no visible rectangular edge. Paint the atmospheric backdrop
  // in screen space; the periodic world itself is tiled across the viewport.
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#0c1118';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const haze = ctx.createRadialGradient(
    canvas.width * 0.5, canvas.height * 0.48, 20,
    canvas.width * 0.5, canvas.height * 0.48, canvas.width * 0.72,
  );
  haze.addColorStop(0, 'rgba(78,98,126,.18)');
  haze.addColorStop(1, 'rgba(12,17,24,0)');
  ctx.fillStyle = haze;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.restore();

  if (viewMode === 'nutrient' && world.oases.length) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (const oasis of world.oases) {
      forEachVisibleWorldCopy(oasis.x, oasis.y, oasis.radius * 1.8, (x, y) => {
        const gradient = ctx.createRadialGradient(x, y, 1, x, y, oasis.radius * 1.8);
        gradient.addColorStop(0, 'rgba(134,191,119,.18)');
        gradient.addColorStop(1, 'rgba(110,165,102,0)');
        ctx.fillStyle = gradient;
        ctx.beginPath(); ctx.arc(x, y, oasis.radius * 1.8, 0, TAU); ctx.fill();
      });
    }
    ctx.restore();
  }
  if (world.mode === 'directed') {
    const target = world.target;
    ctx.save();
    ctx.strokeStyle = 'rgba(187,218,162,.42)';
    ctx.lineWidth = 1.25;
    ctx.setLineDash([7, 7]);
    forEachVisibleWorldCopy(target.x, target.y, target.radius, (x, y) => {
      ctx.beginPath(); ctx.arc(x, y, target.radius, 0, TAU); ctx.stroke();
    });
    ctx.restore();
  }
}

function cameraScale() {
  const fit = repeatDisplay
    ? Math.max(canvas.width / world.width, canvas.height / world.height)
    : Math.min(canvas.width / world.width, canvas.height / world.height);
  return fit * camera.zoom;
}

function constrainCameraToWorld() {
  if (!world || repeatDisplay) return;
  const scale = cameraScale();
  const halfWidth = Math.min(world.width * 0.5, canvas.width / (2 * scale));
  const halfHeight = Math.min(world.height * 0.5, canvas.height / (2 * scale));
  camera.x = clamp(camera.x, halfWidth, world.width - halfWidth);
  camera.y = clamp(camera.y, halfHeight, world.height - halfHeight);
}

function updateGridLabel() {
  if (!world) return;
  $('gridLabel').textContent = repeatDisplay
    ? `${language === 'ru' ? 'ТАЙЛ' : 'TILE'} ${Math.floor(camera.x / world.width)},${Math.floor(camera.y / world.height)} · ${Math.round(world.width)} × ${Math.round(world.height)}`
    : `${language === 'ru' ? 'ОДИН МИР' : 'SINGLE WORLD'} · ${Math.round(world.width)} × ${Math.round(world.height)}`;
}

function addWrappedRect(path, x, y, halfSize, width, height) {
  const xOffsets = x < halfSize ? [-width, 0] : x > width - halfSize ? [0, width] : [0];
  const yOffsets = y < halfSize ? [-height, 0] : y > height - halfSize ? [0, height] : [0];
  for (const oy of yOffsets) {
    for (const ox of xOffsets) path.rect(x + ox - halfSize, y + oy - halfSize, halfSize * 2, halfSize * 2);
  }
}

function getRenderTile() {
  if (cachedRenderTile && cachedRenderTileWorld === world && cachedRenderTileMode === viewMode) {
    return cachedRenderTile;
  }
  const pixelScale = Math.min(1, Math.sqrt(2_000_000 / (world.width * world.height)));
  const width = Math.max(1, Math.ceil(world.width * pixelScale));
  const height = Math.max(1, Math.ceil(world.height * pixelScale));
  const tile = document.createElement('canvas');
  tile.width = width;
  tile.height = height;
  const tileCtx = tile.getContext('2d');
  tileCtx.setTransform(pixelScale, 0, 0, pixelScale, 0, 0);
  const radius = 4.45;
  const alive = world.alive;

  if (viewMode === 'cells') {
    const bodies = Array.from({ length: PARTICLE_PHENOTYPES.length }, () => new Path2D());
    const glows = [new Path2D(), new Path2D(), new Path2D(), new Path2D()];
    for (let i = 0; i < world.count; i += 1) {
      if (!alive[i]) continue;
      const x = world.x[i]; const y = world.y[i];
      addWrappedRect(bodies[world.phenotype[i]], x, y, radius * 0.84, world.width, world.height);
      const level = world.glow?.[i] ?? 0;
      if (level >= 0.18) {
        const bin = Math.min(3, Math.floor(level * 4));
        const glowRadius = radius + 0.65 + bin * 0.28;
        addWrappedRect(glows[bin], x, y, glowRadius, world.width, world.height);
      }
    }
    for (let bin = 0; bin < glows.length; bin += 1) {
      tileCtx.strokeStyle = 'rgba(238,197,139,' + (0.10 + bin * 0.035) + ')';
      tileCtx.lineWidth = 0.75;
      tileCtx.stroke(glows[bin]);
    }
    for (let phenotype = 0; phenotype < bodies.length; phenotype += 1) {
      tileCtx.fillStyle = phenotypeColor(phenotype);
      tileCtx.fill(bodies[phenotype]);
    }
  } else if (viewMode === 'organelles') {
    const paths = [new Path2D(), new Path2D(), new Path2D(), new Path2D()];
    for (let i = 0; i < world.count; i += 1) {
      if (!alive[i]) continue;
      const respiration = (world.respiration?.[i] ?? 0) / 12;
      const storage = (world.storage?.[i] ?? 0) / 8;
      const pigment = (world.photopigment?.[i] ?? 0) / 8;
      const flagella = (world.flagella?.[i] ?? 0) / 5;
      const values = [respiration, storage, pigment, flagella];
      let dominant = 0;
      for (let k = 1; k < values.length; k += 1) if (values[k] > values[dominant]) dominant = k;
      const abundance = values[dominant];
      const cellRadius = radius * (0.72 + abundance * 0.32);
      addWrappedRect(paths[dominant], world.x[i], world.y[i], cellRadius * 0.84, world.width, world.height);
    }
    tileCtx.fillStyle = '#e6ad62'; tileCtx.fill(paths[0]);
    tileCtx.fillStyle = '#78c69a'; tileCtx.fill(paths[1]);
    tileCtx.fillStyle = '#60c6c2'; tileCtx.fill(paths[2]);
    tileCtx.fillStyle = '#d78bd0'; tileCtx.fill(paths[3]);
  } else if (viewMode === 'nutrient' || viewMode === 'temperature') {
    const cols = world.soilCols ?? 64;
    const rows = world.soilRows ?? 48;
    const field = viewMode === 'nutrient' ? world.soilResource : world.temperatureField;
    const capacity = world.soilCapacity;
    const cellWidth = world.width / cols;
    const cellHeight = world.height / rows;
    for (let row = 0; row < rows; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        const index = row * cols + col;
        const value = viewMode === 'nutrient'
          ? clamp((field[index] ?? 0) / Math.max(0.01, capacity?.[index] ?? 1), 0, 1)
          : clamp(((field[index] ?? 23) - 6) / 34, 0, 1);
        tileCtx.fillStyle = viewMode === 'nutrient'
          ? hsl(interpolate(12, 118, value), 64, interpolate(13, 61, value))
          : hsl(interpolate(222, 8, value), 72, interpolate(22, 63, value));
        tileCtx.fillRect(col * cellWidth, row * cellHeight, cellWidth + 0.35, cellHeight + 0.35);
      }
    }
    // Tiny cell markers preserve scale/occupancy while the field remains the background.
    const markers = new Path2D();
    for (let i = 0; i < world.count; i += 1) {
      if (!alive[i]) continue;
      markers.moveTo(world.x[i] + 1.7, world.y[i]);
      markers.arc(world.x[i], world.y[i], 1.7, 0, TAU);
    }
    tileCtx.fillStyle = 'rgba(235,241,245,.75)';
    tileCtx.fill(markers);
  } else if (viewMode === 'predation') {
    const paths = [new Path2D(), new Path2D(), new Path2D(), new Path2D()];
    for (let i = 0; i < world.count; i += 1) {
      if (!alive[i]) continue;
      const damage = world.damage?.[i] ?? 0;
      const hunting = world.predation?.[i] ?? 0;
      const targeted = world.underAttack?.[i] ?? 0;
      const group = damage > 0.05 ? 3 : targeted ? 2 : hunting > 0.45 ? 1 : 0;
      addWrappedRect(paths[group], world.x[i], world.y[i], radius * 0.9, world.width, world.height);
    }
    tileCtx.fillStyle = '#8193a6'; tileCtx.fill(paths[0]);
    tileCtx.fillStyle = '#d78bd0'; tileCtx.fill(paths[1]);
    tileCtx.fillStyle = '#e6c46f'; tileCtx.fill(paths[2]);
    tileCtx.fillStyle = '#ef8b67'; tileCtx.fill(paths[3]);
  } else {
    const bins = Array.from({ length: 16 }, () => new Path2D());
    for (let i = 0; i < world.count; i += 1) {
      if (!alive[i]) continue;
      let value = 0;
      if (viewMode === 'energy') value = clamp(world.energy[i] / 9, 0, 1);
      else if (viewMode === 'nutrient') value = clamp(world.resourceAtCell[i] / 1.2, 0, 1);
      else if (viewMode === 'signal') value = clamp(world.signal[i] / 0.58, 0, 1);
      else if (viewMode === 'tissue') value = clamp((world.tissueStrength?.[i] ?? 0) * 0.65 + (world.matrixAtCell?.[i] ?? 0) / 1.2 * 0.35, 0, 1);
      else if (viewMode === 'temperature') value = clamp(((world.temperatureAtCell?.[i] ?? 23) - 6) / 34, 0, 1);
      else if (viewMode === 'memory') value = clamp((world.memoryA[i] - world.memoryB[i] + 1) * 0.5, 0, 1);
      else value = clamp((world.chemA[i] - world.chemB[i] + 1) * 0.5, 0, 1);
      const bin = Math.min(15, Math.floor(value * 16));
      addWrappedRect(bins[bin], world.x[i], world.y[i], radius * 0.84, world.width, world.height);
    }
    for (let bin = 0; bin < bins.length; bin += 1) {
      const value = bin / 15;
      if (viewMode === 'energy') tileCtx.fillStyle = hsl(interpolate(210, 38, value), 72, interpolate(32, 68, value));
      else if (viewMode === 'nutrient') tileCtx.fillStyle = hsl(interpolate(128, 84, value), 54, interpolate(30, 70, value));
      else if (viewMode === 'signal') tileCtx.fillStyle = hsl(interpolate(215, 165, value), 62, interpolate(20, 66, value));
      else if (viewMode === 'tissue') tileCtx.fillStyle = hsl(interpolate(210, 145, value), 42, interpolate(22, 72, value));
      else if (viewMode === 'memory') tileCtx.fillStyle = hsl(interpolate(270, 24, value), 62, interpolate(28, 68, value));
      else tileCtx.fillStyle = hsl(interpolate(215, 8, value), 66, interpolate(28, 68, value));
      tileCtx.fill(bins[bin]);
    }
  }

  cachedRenderTile = tile;
  cachedRenderTileWorld = world;
  cachedRenderTileMode = viewMode;
  return tile;
}

function drawTiledRenderTile(tile, halfWidth, halfHeight) {
  const minTileX = Math.floor((camera.x - halfWidth) / world.width);
  const maxTileX = Math.floor((camera.x + halfWidth) / world.width);
  const minTileY = Math.floor((camera.y - halfHeight) / world.height);
  const maxTileY = Math.floor((camera.y + halfHeight) / world.height);
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  for (let tileY = minTileY; tileY <= maxTileY; tileY += 1) {
    const y = tileY * world.height;
    for (let tileX = minTileX; tileX <= maxTileX; tileX += 1) {
      ctx.drawImage(tile, tileX * world.width, y, world.width, world.height);
    }
  }
  ctx.restore();
}

function screenToWorld(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const px = (clientX - rect.left) * canvas.width / rect.width;
  const py = (clientY - rect.top) * canvas.height / rect.height;
  const scale = cameraScale();
  return { x: (px - canvas.width * 0.5) / scale + camera.x, y: (py - canvas.height * 0.5) / scale + camera.y };
}

function updateZoomReadout() { $('zoomReadout').textContent = String(Math.round(camera.zoom * 100)) + '%'; }

function resetCamera() {
  camera.x = world ? world.width * 0.5 : DEFAULT_SPACE.width * 0.5;
  camera.y = world ? world.height * 0.5 : DEFAULT_SPACE.height * 0.5;
  camera.zoom = 1; constrainCameraToWorld(); updateZoomReadout();
  if (world) queueRender();
}

function setZoom(nextZoom, anchorX = canvas.getBoundingClientRect().left + canvas.clientWidth * 0.5,
  anchorY = canvas.getBoundingClientRect().top + canvas.clientHeight * 0.5) {
  if (!world) return;
  const before = screenToWorld(anchorX, anchorY);
  camera.zoom = clamp(nextZoom, 0.3, 8);
  const after = screenToWorld(anchorX, anchorY);
  camera.x += before.x - after.x; camera.y += before.y - after.y;
  constrainCameraToWorld();
  updateZoomReadout(); queueRender();
}

function wrappedCameraDelta(value, center, extent) {
  let delta = (value - center) % extent;
  if (delta > extent * 0.5) delta -= extent;
  else if (delta < -extent * 0.5) delta += extent;
  return delta;
}

function singleTileCopyRange(position, extent, padding) {
  // In single-tile mode draw only the neighbouring fragment of an edge cell,
  // not another copy of the world. The physical solver still wraps normally.
  if (position < padding) return [0, 1];
  if (position > extent - padding) return [-1, 0];
  return [0, 0];
}

function drawRepeatBoundaries(halfWidth, halfHeight, scale) {
  const width = world.width;
  const height = world.height;
  const minTileX = Math.floor((camera.x - halfWidth) / width);
  const maxTileX = Math.ceil((camera.x + halfWidth) / width);
  const minTileY = Math.floor((camera.y - halfHeight) / height);
  const maxTileY = Math.ceil((camera.y + halfHeight) / height);
  const centerTileX = Math.floor(camera.x / width);
  const centerTileY = Math.floor(camera.y / height);
  if (!repeatDisplay) {
    ctx.save();
    ctx.setLineDash([6 / scale, 4 / scale]);
    ctx.strokeStyle = 'rgba(204,218,236,.72)';
    ctx.lineWidth = 1.1 / scale;
    ctx.strokeRect(0, 0, width, height);
    ctx.restore();
    updateGridLabel();
    return;
  }
  $('gridLabel').textContent = (language === 'ru' ? 'ТАЙЛ ' : 'TILE ')
    + centerTileX + ',' + centerTileY + ' · ' + Math.round(width) + ' × ' + Math.round(height);
  ctx.save();
  ctx.lineWidth = 3 / scale;
  ctx.strokeStyle = 'rgba(9,13,19,.78)';
  ctx.setLineDash([5 / scale, 4 / scale]);
  ctx.beginPath();
  for (let tileX = minTileX; tileX <= maxTileX; tileX += 1) {
    const x = tileX * width; ctx.moveTo(x, camera.y - halfHeight); ctx.lineTo(x, camera.y + halfHeight);
  }
  for (let tileY = minTileY; tileY <= maxTileY; tileY += 1) {
    const y = tileY * height; ctx.moveTo(camera.x - halfWidth, y); ctx.lineTo(camera.x + halfWidth, y);
  }
  ctx.stroke();
  ctx.lineWidth = 1.1 / scale;
  ctx.strokeStyle = 'rgba(211,220,232,.88)';
  ctx.setLineDash([]);
  ctx.beginPath();
  for (let tileX = minTileX; tileX <= maxTileX; tileX += 1) {
    const x = tileX * width; ctx.moveTo(x, camera.y - halfHeight); ctx.lineTo(x, camera.y + halfHeight);
  }
  for (let tileY = minTileY; tileY <= maxTileY; tileY += 1) {
    const y = tileY * height; ctx.moveTo(camera.x - halfWidth, y); ctx.lineTo(camera.x + halfWidth, y);
  }
  ctx.stroke(); ctx.setLineDash([]);
  if (width * scale >= 120 && height * scale >= 72) {
    ctx.font = (10 / scale) + 'px system-ui, sans-serif'; ctx.textBaseline = 'middle';
    for (let tileY = minTileY; tileY <= maxTileY; tileY += 1) {
      for (let tileX = minTileX; tileX <= maxTileX; tileX += 1) {
        const x = Math.max(tileX * width + 10 / scale, camera.x - halfWidth + 10 / scale);
        const y = Math.max(tileY * height + 16 / scale, camera.y - halfHeight + 16 / scale);
        const label = (language === 'ru' ? 'ПОВТОР ' : 'REPEAT ') + tileX + ', ' + tileY;
        const textWidth = ctx.measureText(label).width;
        ctx.fillStyle = 'rgba(9,13,19,.72)'; ctx.fillRect(x - 5 / scale, y - 10 / scale, textWidth + 10 / scale, 20 / scale);
        ctx.fillStyle = 'rgba(224,231,240,.92)'; ctx.fillText(label, x, y);
      }
    }
  }
  ctx.restore();
  $('gridLabel').textContent = (language === 'ru' ? 'ТАЙЛ ' : 'TILE ') + Math.floor(camera.x / width) + ',' + Math.floor(camera.y / height) + ' · ' + Math.round(width) + ' × ' + Math.round(height);
}

function renderWorld() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#090e15'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  const scale = cameraScale();
  const offsetX = canvas.width * 0.5 - camera.x * scale;
  const offsetY = canvas.height * 0.5 - camera.y * scale;
  ctx.setTransform(scale, 0, 0, scale, offsetX, offsetY);
  drawBackground();
  if (!repeatDisplay) {
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, world.width, world.height); ctx.clip();
  }

  const xs = world.x;
  const ys = world.y;
  const alive = world.alive;
  const selected = selectedCell;
  const selectedCluster = selectedOrganism;
  const radius = 4.45;
  const maxVisualRadius = radius + 5.5;
  const halfWidth = canvas.width / (2 * scale);
  const halfHeight = canvas.height / (2 * scale);
  const worldWidth = world.width;
  const worldHeight = world.height;

  if (camera.zoom < 1.7) {
    // Rasterise the physical tile once. Repeating it is an optional presentation
    // mode; single-world mode draws the very same cache exactly once.
    const tile = getRenderTile();
    if (repeatDisplay) drawTiledRenderTile(tile, halfWidth, halfHeight);
    else ctx.drawImage(tile, 0, 0, world.width, world.height);
  } else if (viewMode === 'cells') {
    // At default zoom the field is just cells. When zoomed in close enough,
    // a small population can additionally reveal sampled physical contacts.
    if (world.count <= 2400 && camera.zoom >= 1.7) {
      ctx.beginPath();
      for (let b = 0; b < world.bondCount; b += 1) {
        const a = world.bondA[b];
        const j = world.bondB[b];
        if (!alive[a] || !alive[j]) continue;
        const baseX = repeatDisplay ? camera.x + wrappedCameraDelta(xs[a], camera.x, worldWidth) : xs[a];
        const baseY = repeatDisplay ? camera.y + wrappedCameraDelta(ys[a], camera.y, worldHeight) : ys[a];
        const dx = wrappedCameraDelta(xs[j], xs[a], worldWidth);
        const dy = wrappedCameraDelta(ys[j], ys[a], worldHeight);
        const minTileX = Math.ceil((camera.x - halfWidth - baseX) / worldWidth);
        const maxTileX = Math.floor((camera.x + halfWidth - baseX) / worldWidth);
        const minTileY = Math.ceil((camera.y - halfHeight - baseY) / worldHeight);
        const maxTileY = Math.floor((camera.y + halfHeight - baseY) / worldHeight);
        for (let tileY = minTileY; tileY <= maxTileY; tileY += 1) {
          const y = baseY + tileY * worldHeight;
          for (let tileX = minTileX; tileX <= maxTileX; tileX += 1) {
            const x = baseX + tileX * worldWidth;
            ctx.moveTo(x, y); ctx.lineTo(x + dx, y + dy);
          }
        }
      }
      ctx.strokeStyle = 'rgba(190,211,190,.12)';
      ctx.lineWidth = 0.7;
      ctx.stroke();
    }

    const phenotypePaths = Array.from({ length: PARTICLE_PHENOTYPES.length }, () => new Path2D());
    const glowPaths = [new Path2D(), new Path2D(), new Path2D(), new Path2D()];
    for (let i = 0; i < world.count; i += 1) {
      if (!alive[i]) continue;
      const baseX = repeatDisplay ? camera.x + wrappedCameraDelta(xs[i], camera.x, worldWidth) : xs[i];
      const baseY = repeatDisplay ? camera.y + wrappedCameraDelta(ys[i], camera.y, worldHeight) : ys[i];
      const singleX = repeatDisplay ? null : singleTileCopyRange(xs[i], worldWidth, maxVisualRadius);
      const minTileX = repeatDisplay ? Math.ceil((camera.x - halfWidth - maxVisualRadius - baseX) / worldWidth) : singleX[0];
      const maxTileX = repeatDisplay ? Math.floor((camera.x + halfWidth + maxVisualRadius - baseX) / worldWidth) : singleX[1];
      const singleY = repeatDisplay ? null : singleTileCopyRange(ys[i], worldHeight, maxVisualRadius);
      const minTileY = repeatDisplay ? Math.ceil((camera.y - halfHeight - maxVisualRadius - baseY) / worldHeight) : singleY[0];
      const maxTileY = repeatDisplay ? Math.floor((camera.y + halfHeight + maxVisualRadius - baseY) / worldHeight) : singleY[1];
      const path = phenotypePaths[world.phenotype[i]];
      const level = world.glow?.[i] ?? 0;
      const glowBin = level >= 0.18 ? Math.min(3, Math.floor(level * 4)) : -1;
      const glowRadius = radius + 0.65 + Math.max(0, glowBin) * 0.28;
      for (let tileY = minTileY; tileY <= maxTileY; tileY += 1) {
        const y = baseY + tileY * worldHeight;
        for (let tileX = minTileX; tileX <= maxTileX; tileX += 1) {
          const x = baseX + tileX * worldWidth;
          if (camera.zoom < 1.7) path.rect(x - radius * 0.84, y - radius * 0.84, radius * 1.68, radius * 1.68);
          else { path.moveTo(x + radius, y); path.arc(x, y, radius, 0, TAU); }
          if (glowBin >= 0) {
            if (camera.zoom < 1.7) glowPaths[glowBin].rect(x - glowRadius, y - glowRadius, glowRadius * 2, glowRadius * 2);
            else { glowPaths[glowBin].moveTo(x + glowRadius, y); glowPaths[glowBin].arc(x, y, glowRadius, 0, TAU); }
          }
        }
      }
    }
    for (let bin = 0; bin < glowPaths.length; bin += 1) {
      ctx.strokeStyle = 'rgba(238,197,139,' + (0.10 + bin * 0.035) + ')';
      ctx.lineWidth = 0.75 / scale;
      ctx.stroke(glowPaths[bin]);
    }
    for (let phenotype = 0; phenotype < phenotypePaths.length; phenotype += 1) {
      ctx.fillStyle = phenotypeColor(phenotype);
      ctx.fill(phenotypePaths[phenotype]);
    }

  } else if (viewMode === 'organelles') {
    const organellePaths = [new Path2D(), new Path2D(), new Path2D(), new Path2D()];
    for (let i = 0; i < world.count; i += 1) {
      if (!alive[i]) continue;
      const baseX = repeatDisplay ? camera.x + wrappedCameraDelta(xs[i], camera.x, worldWidth) : xs[i];
      const baseY = repeatDisplay ? camera.y + wrappedCameraDelta(ys[i], camera.y, worldHeight) : ys[i];
      const singleX = repeatDisplay ? null : singleTileCopyRange(xs[i], worldWidth, maxVisualRadius);
      const minTileX = repeatDisplay ? Math.ceil((camera.x - halfWidth - maxVisualRadius - baseX) / worldWidth) : singleX[0];
      const maxTileX = repeatDisplay ? Math.floor((camera.x + halfWidth + maxVisualRadius - baseX) / worldWidth) : singleX[1];
      const singleY = repeatDisplay ? null : singleTileCopyRange(ys[i], worldHeight, maxVisualRadius);
      const minTileY = repeatDisplay ? Math.ceil((camera.y - halfHeight - maxVisualRadius - baseY) / worldHeight) : singleY[0];
      const maxTileY = repeatDisplay ? Math.floor((camera.y + halfHeight + maxVisualRadius - baseY) / worldHeight) : singleY[1];
      const values = [
        (world.respiration?.[i] ?? 0) / 12,
        (world.storage?.[i] ?? 0) / 8,
        (world.photopigment?.[i] ?? 0) / 8,
        (world.flagella?.[i] ?? 0) / 5,
      ];
      let dominant = 0;
      for (let k = 1; k < values.length; k += 1) if (values[k] > values[dominant]) dominant = k;
      const cellRadius = radius * (0.72 + values[dominant] * 0.32);
      for (let tileY = minTileY; tileY <= maxTileY; tileY += 1) {
        const y = baseY + tileY * worldHeight;
        for (let tileX = minTileX; tileX <= maxTileX; tileX += 1) {
          const x = baseX + tileX * worldWidth;
          if (camera.zoom < 1.7) organellePaths[dominant].rect(x - cellRadius * 0.84, y - cellRadius * 0.84, cellRadius * 1.68, cellRadius * 1.68);
          else { organellePaths[dominant].moveTo(x + cellRadius, y); organellePaths[dominant].arc(x, y, cellRadius, 0, TAU); }
        }
      }
    }
    ctx.fillStyle = '#e6ad62'; ctx.fill(organellePaths[0]);
    ctx.fillStyle = '#78c69a'; ctx.fill(organellePaths[1]);
    ctx.fillStyle = '#60c6c2'; ctx.fill(organellePaths[2]);
    ctx.fillStyle = '#d78bd0'; ctx.fill(organellePaths[3]);
  } else if (viewMode === 'predation') {
    const paths = [new Path2D(), new Path2D(), new Path2D(), new Path2D()];
    for (let i = 0; i < world.count; i += 1) {
      if (!alive[i]) continue;
      const baseX = repeatDisplay ? camera.x + wrappedCameraDelta(xs[i], camera.x, worldWidth) : xs[i];
      const baseY = repeatDisplay ? camera.y + wrappedCameraDelta(ys[i], camera.y, worldHeight) : ys[i];
      const singleX = repeatDisplay ? null : singleTileCopyRange(xs[i], worldWidth, maxVisualRadius);
      const minTileX = repeatDisplay ? Math.ceil((camera.x - halfWidth - maxVisualRadius - baseX) / worldWidth) : singleX[0];
      const maxTileX = repeatDisplay ? Math.floor((camera.x + halfWidth + maxVisualRadius - baseX) / worldWidth) : singleX[1];
      const singleY = repeatDisplay ? null : singleTileCopyRange(ys[i], worldHeight, maxVisualRadius);
      const minTileY = repeatDisplay ? Math.ceil((camera.y - halfHeight - maxVisualRadius - baseY) / worldHeight) : singleY[0];
      const maxTileY = repeatDisplay ? Math.floor((camera.y + halfHeight + maxVisualRadius - baseY) / worldHeight) : singleY[1];
      const group = (world.damage?.[i] ?? 0) > 0.05 ? 3
        : (world.underAttack?.[i] ?? 0) ? 2
          : (world.predation?.[i] ?? 0) > 0.45 ? 1 : 0;
      for (let tileY = minTileY; tileY <= maxTileY; tileY += 1) {
        const y = baseY + tileY * worldHeight;
        for (let tileX = minTileX; tileX <= maxTileX; tileX += 1) {
          const x = baseX + tileX * worldWidth;
          paths[group].moveTo(x + radius, y);
          paths[group].arc(x, y, radius, 0, TAU);
        }
      }
    }
    ctx.fillStyle = '#8193a6'; ctx.fill(paths[0]);
    ctx.fillStyle = '#d78bd0'; ctx.fill(paths[1]);
    ctx.fillStyle = '#e6c46f'; ctx.fill(paths[2]);
    ctx.fillStyle = '#ef8b67'; ctx.fill(paths[3]);
  } else {
    const bins = Array.from({ length: 16 }, () => new Path2D());
    for (let i = 0; i < world.count; i += 1) {
      if (!alive[i]) continue;
      const baseX = repeatDisplay ? camera.x + wrappedCameraDelta(xs[i], camera.x, worldWidth) : xs[i];
      const baseY = repeatDisplay ? camera.y + wrappedCameraDelta(ys[i], camera.y, worldHeight) : ys[i];
      const scalarSingleX = repeatDisplay ? null : singleTileCopyRange(xs[i], worldWidth, radius);
      const scalarSingleY = repeatDisplay ? null : singleTileCopyRange(ys[i], worldHeight, radius);
      const minTileX = repeatDisplay ? Math.ceil((camera.x - halfWidth - radius - baseX) / worldWidth) : scalarSingleX[0];
      const maxTileX = repeatDisplay ? Math.floor((camera.x + halfWidth + radius - baseX) / worldWidth) : scalarSingleX[1];
      const minTileY = repeatDisplay ? Math.ceil((camera.y - halfHeight - radius - baseY) / worldHeight) : scalarSingleY[0];
      const maxTileY = repeatDisplay ? Math.floor((camera.y + halfHeight + radius - baseY) / worldHeight) : scalarSingleY[1];
      let value = 0;
      if (viewMode === 'energy') value = clamp(world.energy[i] / 9, 0, 1);
      else if (viewMode === 'nutrient') value = clamp(world.resourceAtCell[i] / 1.2, 0, 1);
      else if (viewMode === 'signal') value = clamp(world.signal[i] / 0.58, 0, 1);
      else if (viewMode === 'tissue') value = clamp((world.tissueStrength?.[i] ?? 0) * 0.65 + (world.matrixAtCell?.[i] ?? 0) / 1.2 * 0.35, 0, 1);
      else if (viewMode === 'temperature') value = clamp(((world.temperatureAtCell?.[i] ?? 23) - 6) / 34, 0, 1);
      else if (viewMode === 'memory') value = clamp((world.memoryA[i] - world.memoryB[i] + 1) * 0.5, 0, 1);
      else value = clamp((world.chemA[i] - world.chemB[i] + 1) * 0.5, 0, 1);
      const bin = Math.min(15, Math.floor(value * 16));
      for (let tileY = minTileY; tileY <= maxTileY; tileY += 1) {
        const y = baseY + tileY * worldHeight;
        for (let tileX = minTileX; tileX <= maxTileX; tileX += 1) {
          const x = baseX + tileX * worldWidth;
          if (camera.zoom < 1.7) bins[bin].rect(x - radius * 0.84, y - radius * 0.84, radius * 1.68, radius * 1.68);
          else { bins[bin].moveTo(x + radius, y); bins[bin].arc(x, y, radius, 0, TAU); }
        }
      }
    }
    for (let bin = 0; bin < bins.length; bin += 1) {
      const value = bin / 15;
      if (viewMode === 'energy') ctx.fillStyle = hsl(interpolate(210, 38, value), 72, interpolate(32, 68, value));
      else if (viewMode === 'nutrient') ctx.fillStyle = hsl(interpolate(128, 84, value), 54, interpolate(30, 70, value));
      else if (viewMode === 'signal') ctx.fillStyle = hsl(interpolate(215, 165, value), 62, interpolate(20, 66, value));
      else if (viewMode === 'tissue') ctx.fillStyle = hsl(interpolate(210, 145, value), 42, interpolate(22, 72, value));
      else if (viewMode === 'temperature') ctx.fillStyle = hsl(interpolate(222, 8, value), 72, interpolate(22, 63, value));
      else if (viewMode === 'memory') ctx.fillStyle = hsl(interpolate(270, 24, value), 62, interpolate(28, 68, value));
      else ctx.fillStyle = hsl(interpolate(215, 8, value), 66, interpolate(28, 68, value));
      ctx.fill(bins[bin]);
    }
  }

  drawRepeatBoundaries(halfWidth, halfHeight, scale);

  // Selection is a second render layer, not part of the high-zoom vector pass.
  // It therefore remains visible over cached raster tiles at every zoom level.
  if (selectedCluster > 0 && selected >= 0 && selected < world.count && alive[selected]) {
    const clusterPath = new Path2D();
    const haloRadius = radius + 1.65 / scale;
    for (let i = 0; i < world.count; i += 1) {
      if (!alive[i] || world.clusterId[i] !== selectedCluster) continue;
      const baseX = repeatDisplay ? camera.x + wrappedCameraDelta(xs[i], camera.x, worldWidth) : xs[i];
      const baseY = repeatDisplay ? camera.y + wrappedCameraDelta(ys[i], camera.y, worldHeight) : ys[i];
      const haloSingleX = repeatDisplay ? null : singleTileCopyRange(xs[i], worldWidth, haloRadius + 2 / scale);
      const haloSingleY = repeatDisplay ? null : singleTileCopyRange(ys[i], worldHeight, haloRadius + 2 / scale);
      const minTileX = repeatDisplay ? Math.ceil((camera.x - halfWidth - haloRadius - 2 / scale - baseX) / worldWidth) : haloSingleX[0];
      const maxTileX = repeatDisplay ? Math.floor((camera.x + halfWidth + haloRadius + 2 / scale - baseX) / worldWidth) : haloSingleX[1];
      const minTileY = repeatDisplay ? Math.ceil((camera.y - halfHeight - haloRadius - 2 / scale - baseY) / worldHeight) : haloSingleY[0];
      const maxTileY = repeatDisplay ? Math.floor((camera.y + halfHeight + haloRadius + 2 / scale - baseY) / worldHeight) : haloSingleY[1];
      for (let tileY = minTileY; tileY <= maxTileY; tileY += 1) {
        const y = baseY + tileY * worldHeight;
        for (let tileX = minTileX; tileX <= maxTileX; tileX += 1) {
          const x = baseX + tileX * worldWidth;
          clusterPath.moveTo(x + haloRadius, y);
          clusterPath.arc(x, y, haloRadius, 0, TAU);
        }
      }
    }
    ctx.fillStyle = 'rgba(255,244,205,.10)';
    ctx.fill(clusterPath);
    ctx.strokeStyle = 'rgba(255,235,174,.92)';
    ctx.lineWidth = 1.15 / scale;
    ctx.stroke(clusterPath);
  }

  if (selected >= 0 && selected < world.count && alive[selected]) {
    const baseX = repeatDisplay ? camera.x + wrappedCameraDelta(xs[selected], camera.x, worldWidth) : xs[selected];
    const baseY = repeatDisplay ? camera.y + wrappedCameraDelta(ys[selected], camera.y, worldHeight) : ys[selected];
    const selectionSingleX = repeatDisplay ? null : singleTileCopyRange(xs[selected], worldWidth, radius + 5.2);
    const selectionSingleY = repeatDisplay ? null : singleTileCopyRange(ys[selected], worldHeight, radius + 5.2);
    const minTileX = repeatDisplay ? Math.ceil((camera.x - halfWidth - radius - 5.2 - baseX) / worldWidth) : selectionSingleX[0];
    const maxTileX = repeatDisplay ? Math.floor((camera.x + halfWidth + radius + 5.2 - baseX) / worldWidth) : selectionSingleX[1];
    const minTileY = repeatDisplay ? Math.ceil((camera.y - halfHeight - radius - 5.2 - baseY) / worldHeight) : selectionSingleY[0];
    const maxTileY = repeatDisplay ? Math.floor((camera.y + halfHeight + radius + 5.2 - baseY) / worldHeight) : selectionSingleY[1];
    ctx.beginPath();
    for (let tileY = minTileY; tileY <= maxTileY; tileY += 1) {
      const y = baseY + tileY * worldHeight;
      for (let tileX = minTileX; tileX <= maxTileX; tileX += 1) {
        const x = baseX + tileX * worldWidth;
        ctx.moveTo(x + radius + 5.2, y);
        ctx.arc(x, y, radius + 5.2, 0, TAU);
      }
    }
    ctx.strokeStyle = '#f0f3f8';
    ctx.lineWidth = 1.7;
    ctx.stroke();
  }
  if (!repeatDisplay) ctx.restore();
  $('canvasOverlay').classList.toggle('visible', world.population === 0);
  if (topologyOpen) drawTorusView();
}

function resizeTorusCanvas() {
  if (!topologyOpen) return;
  const rect = torusCanvas.getBoundingClientRect();
  const pixelRatio = Math.min(1.5, window.devicePixelRatio || 1);
  const width = Math.max(1, Math.round(rect.width * pixelRatio));
  const height = Math.max(1, Math.round(rect.height * pixelRatio));
  if (torusCanvas.width !== width || torusCanvas.height !== height) {
    torusCanvas.width = width;
    torusCanvas.height = height;
  }
  drawTorusView();
}

function normalizeQuaternion(q) {
  const length = Math.hypot(q.x, q.y, q.z, q.w) || 1;
  return { x: q.x / length, y: q.y / length, z: q.z / length, w: q.w / length };
}

function multiplyQuaternion(a, b) {
  return normalizeQuaternion({
    x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
    y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
    z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
    w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
  });
}

function rotateTorusVector(x, y, z, q) {
  const tx = 2 * (q.y * z - q.z * y);
  const ty = 2 * (q.z * x - q.x * z);
  const tz = 2 * (q.x * y - q.y * x);
  return {
    x: x + q.w * tx + q.y * tz - q.z * ty,
    y: y + q.w * ty + q.z * tx - q.x * tz,
    z: z + q.w * tz + q.x * ty - q.y * tx,
  };
}

function trackballPoint(clientX, clientY) {
  const rect = torusCanvas.getBoundingClientRect();
  const radius = Math.max(1, Math.min(rect.width, rect.height) * 0.5);
  let x = (clientX - rect.left - rect.width * 0.5) / radius;
  let y = (rect.height * 0.5 - (clientY - rect.top)) / radius;
  const distanceSq = x * x + y * y;
  if (distanceSq <= 1) return { x, y, z: Math.sqrt(1 - distanceSq) };
  const inverse = 1 / Math.sqrt(distanceSq);
  x *= inverse; y *= inverse;
  return { x, y, z: 0 };
}

function quaternionBetween(from, to) {
  const dot = clamp(from.x * to.x + from.y * to.y + from.z * to.z, -1, 1);
  if (dot < -0.999999) {
    const axis = Math.abs(from.x) < 0.8
      ? { x: 0, y: from.z, z: -from.y }
      : { x: from.z, y: 0, z: -from.x };
    return normalizeQuaternion({ ...axis, w: 0 });
  }
  return normalizeQuaternion({
    x: from.y * to.z - from.z * to.y,
    y: from.z * to.x - from.x * to.z,
    z: from.x * to.y - from.y * to.x,
    w: 1 + dot,
  });
}

function drawTorusView() {
  if (!topologyOpen || !world || !torusCanvas.width || !torusCanvas.height) return;
  const width = torusCanvas.width;
  const height = torusCanvas.height;
  const scale = Math.min(width, height) * 0.245 * topologyZoom;
  const centerX = width * 0.5;
  const centerY = height * 0.51;
  const focal = 8.5;
  const majorRadius = 2.18;
  const minorRadius = 0.78;
  const project = (x, y, z) => {
    const r = rotateTorusVector(x, y, z, topologyRotation);
    const perspective = focal / (focal - r.z);
    return { x: centerX + r.x * scale * perspective, y: centerY - r.y * scale * perspective, z: r.z, perspective };
  };

  torusCtx.setTransform(1, 0, 0, 1, 0, 0);
  torusCtx.fillStyle = '#0b1017';
  torusCtx.fillRect(0, 0, width, height);
  const haze = torusCtx.createRadialGradient(centerX, centerY, 8, centerX, centerY, Math.max(width, height) * 0.48);
  haze.addColorStop(0, 'rgba(77,94,119,.11)');
  haze.addColorStop(1, 'rgba(11,16,23,0)');
  torusCtx.fillStyle = haze;
  torusCtx.fillRect(0, 0, width, height);

  // Back-facing cells are drawn as faint silhouettes, then the wireframe,
  // then front-facing cells. Their positions are calculated from the same
  // live 2D coordinates used by physics, mapped to the torus surface.
  const backCells = [];
  const frontCells = [];
  const count = world.count;
  const alive = world.alive;
  for (let i = 0; i < count; i += 1) {
    if (!alive[i]) continue;
    const u = world.x[i] / world.width * Math.PI * 2;
    const v = world.y[i] / world.height * Math.PI * 2;
    const cv = Math.cos(v);
    const sv = Math.sin(v);
    const cu = Math.cos(u);
    const su = Math.sin(u);
    const tube = majorRadius + minorRadius * cv;
    const point = project(tube * cu, tube * su, minorRadius * sv);
    const normal = rotateTorusVector(cv * cu, cv * su, sv, topologyRotation);
    const item = {
      x: point.x, y: point.y, z: point.z,
      radius: Math.max(1, Math.min(7, scale * point.perspective * 0.034)),
      color: phenotypeColor(world.phenotype[i]),
    };
    (normal.z >= 0 ? frontCells : backCells).push(item);
  }
  backCells.sort((a, b) => a.z - b.z);
  frontCells.sort((a, b) => a.z - b.z);
  for (const cell of backCells) {
    torusCtx.globalAlpha = 0.13;
    torusCtx.fillStyle = cell.color;
    torusCtx.beginPath(); torusCtx.arc(cell.x, cell.y, cell.radius * 0.78, 0, TAU); torusCtx.fill();
  }

  // Major and minor torus grid lines are split into hidden/back and front
  // sets to preserve a readable 3D silhouette without WebGL dependencies.
  const backMesh = new Path2D();
  const frontMesh = new Path2D();
  const uSegments = 96;
  const vSegments = 36;
  for (let ring = 0; ring < 18; ring += 1) {
    const v = ring * Math.PI * 2 / 18;
    const path = new Path2D();
    let front = 0;
    for (let n = 0; n <= uSegments; n += 1) {
      const u = n * Math.PI * 2 / uSegments;
      const tube = majorRadius + minorRadius * Math.cos(v);
      const p = project(tube * Math.cos(u), tube * Math.sin(u), minorRadius * Math.sin(v));
      if (p.z > 0) front += 1;
      if (n === 0) path.moveTo(p.x, p.y); else path.lineTo(p.x, p.y);
    }
    (front > uSegments * 0.5 ? frontMesh : backMesh).addPath(path, new DOMMatrix());
  }
  for (let ring = 0; ring < 24; ring += 1) {
    const u = ring * Math.PI * 2 / 24;
    const path = new Path2D();
    let front = 0;
    for (let n = 0; n <= vSegments; n += 1) {
      const v = n * Math.PI * 2 / vSegments;
      const tube = majorRadius + minorRadius * Math.cos(v);
      const p = project(tube * Math.cos(u), tube * Math.sin(u), minorRadius * Math.sin(v));
      if (p.z > 0) front += 1;
      if (n === 0) path.moveTo(p.x, p.y); else path.lineTo(p.x, p.y);
    }
    (front > vSegments * 0.5 ? frontMesh : backMesh).addPath(path, new DOMMatrix());
  }
  torusCtx.globalAlpha = 1;
  torusCtx.strokeStyle = 'rgba(122,139,160,.22)';
  torusCtx.lineWidth = Math.max(0.7, width / 1800);
  torusCtx.stroke(backMesh);
  torusCtx.strokeStyle = 'rgba(170,187,209,.58)';
  torusCtx.lineWidth = Math.max(0.9, width / 1400);
  torusCtx.stroke(frontMesh);

  for (const cell of frontCells) {
    torusCtx.globalAlpha = 0.94;
    torusCtx.fillStyle = cell.color;
    torusCtx.beginPath(); torusCtx.arc(cell.x, cell.y, cell.radius, 0, TAU); torusCtx.fill();
    torusCtx.globalAlpha = 0.22;
    torusCtx.strokeStyle = '#f3f6fa';
    torusCtx.lineWidth = 0.65;
    torusCtx.stroke();
  }
  torusCtx.globalAlpha = 1;
  $('topologyTick').textContent = String(world.tick).padStart(6, '0');
  $('topologyDimensions').textContent = Math.round(world.width) + ' × ' + Math.round(world.height) + ' · ' + world.population.toLocaleString() + (language === 'ru' ? ' КЛЕТОК' : ' CELLS');
}

function openTopologyViewer() {
  topologyOpen = true;
  $('topologyViewer').classList.add('open');
  $('topologyViewer').setAttribute('aria-hidden', 'false');
  resizeTorusCanvas();
}

function closeTopologyViewer() {
  topologyOpen = false;
  topologyPointer = null;
  $('topologyViewer').classList.remove('open');
  $('topologyViewer').setAttribute('aria-hidden', 'true');
}

function resizeCanvas() {
  const rect = canvas.getBoundingClientRect();
  const pixelScale = 1;
  const width = Math.max(1, Math.round(rect.width * pixelScale));
  const height = Math.max(1, Math.round(rect.height * pixelScale));
  if (canvas.width === width && canvas.height === height) return;
  canvas.width = width;
  canvas.height = height;
  if (world) renderWorld();
  updateZoomReadout();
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
  if (!world || !latestStats) return;
  const stats = latestStats;
  $('tickValue').textContent = String(stats.tick).padStart(6, '0');
  $('populationValue').textContent = fmt(stats.population);
  $('lineageValue').textContent = fmt(stats.multicellular);
  $('generationFoot').textContent = `${fmt(stats.clusters)} ${tr('clustersTotal')}`;
  $('energyValue').textContent = stats.averageEnergy.toFixed(2);
  $('birthValue').textContent = fmt(stats.births);
  $('deathFoot').textContent = `${fmt(stats.deaths)} ${tr('cellDeaths')}`;
  $('maxGeneration').textContent = fmt(stats.maxGeneration);
  $('totalBirths').textContent = fmt(stats.births);
  $('totalDeaths').textContent = fmt(stats.deaths);
  $('populationFoot').textContent = `${fmt(stats.population)} ${language === 'ru' ? 'частиц' : 'particles'}`;
  $('organismCountValue').textContent = fmt(stats.clusters);
  $('multicellularValue').textContent = fmt(stats.multicellular);
  $('largestOrganismValue').textContent = fmt(stats.largestOrganism);
  $('speciesChangesValue').textContent = fmt(stats.phenotypeTransitions);
  $('sporeBirthsValue').textContent = fmt(stats.phenotypeTransitions);
  $('movementValue').textContent = stats.movement.toFixed(3);
  $('nutrientValue').textContent = stats.resourceAverage.toFixed(3);
  if ($('ecologyReadout')) $('ecologyReadout').textContent = `${language === 'ru' ? 'ОХОТНИКИ' : 'HUNTERS'} ${fmt(stats.predatorCount)} · ${language === 'ru' ? 'ЦЕЛИ' : 'TARGETED'} ${fmt(stats.underAttackCount)} · ${language === 'ru' ? 'РАНЫ' : 'WOUNDS'} ${fmt(stats.woundedCount)} · ${language === 'ru' ? 'ЛИЗИСЫ' : 'LYSIS'} ${fmt(stats.predationKills)} · ${language === 'ru' ? 'ТКАНЬ' : 'TISSUE'} ${fmt(stats.tissueCells)} · ${language === 'ru' ? 'АТФ' : 'ATP'} ${stats.energyShared.toFixed(2)} · ${language === 'ru' ? 'ДВИГ' : 'MOTOR'} ${stats.averageMotilityCost.toFixed(4)} · ${language === 'ru' ? 'СИГНАЛ' : 'SIGNAL'} ${stats.averageSignal.toFixed(2)} · ${language === 'ru' ? 'ЛИНИИ' : 'STRAINS'} ${fmt(stats.lineages)} · ${language === 'ru' ? 'МУТАЦИИ' : 'MUT'} ${fmt(stats.mutations)} · ${stats.averageTemperature.toFixed(1)}°C`;
  for (let i = 0; i < PARTICLE_PHENOTYPES.length; i += 1) {
    $('type' + String.fromCharCode(65 + i) + 'Count').textContent = fmt(stats.phenotypeCounts[i]);
  }
  $('fieldNote').textContent = world.mode === 'directed' ? tr('directedNote') : tr('fieldsNote');
  history.push(stats.population);
  if (history.length > 120) history.shift();
  drawChart();
  if (selectedCell >= 0 && inspectorInfo
    && performance.now() - lastInspectorRenderAt >= INSPECTOR_REFRESH_MS) {
    lastInspectorRenderAt = performance.now();
    updateInspector();
  }
}

function updateInspector() {
  const root = $('cellInspector');
  if (selectedCell < 0 || !world || !world.alive[selectedCell]) {
    selectedCell = -1;
    selectedOrganism = -1;
    inspectorInfo = null;
    $('cellPosition').textContent = '—';
    root.innerHTML = `<div class="empty-inspector"><strong>${tr('selectCell')}</strong><p>${tr('selectCellHint')}</p></div>`;
    return;
  }
  const info = inspectorInfo;
  if (!info || info.index !== selectedCell) {
    if (!inspectorPending) {
      inspectorPending = true;
      simulationWorker.postMessage({ type: 'inspect', index: selectedCell });
    }
    root.innerHTML = `<div class="empty-inspector"><strong>${tr('selectCell')}</strong><p>Loading cell state…</p></div>`;
    return;
  }
  $('cellPosition').textContent = `${info.x.toFixed(1)}, ${info.y.toFixed(1)}`;
  const genome = info.genome;
  const traits = genome.traits;
  const composition = info.composition || [0, 0, 0, 0, 0];
  const interactionRows = `
    <div class="matrix-caption">${tr('interactionAxes')}</div>
    <div class="matrix-row matrix-header"><span></span>${genome.interactions.map((_, state) => `<span>${String.fromCharCode(65 + state)}</span>`).join('')}</div>
    ${genome.interactions.map((row, ownState) => `
      <div class="matrix-row">
        <span class="matrix-row-label">${phenotypeLabel(ownState)}</span>
        ${row.map((value, otherState) => {
          const sign = value > 0.08 ? '+' : value < -0.08 ? '−' : '·';
          const intensity = Math.round(Math.abs(value) * 100);
          return `<span class="matrix-value ${value > 0.08 ? 'positive' : value < -0.08 ? 'negative' : 'neutral'}" title="${phenotypeLabel(ownState)} → ${phenotypeLabel(otherState)}: ${value.toFixed(2)}">${sign}${intensity}</span>`;
        }).join('')}
      </div>`).join('')}
  `;
  const expressionRows = info.phenotypeExpression.map((value, phenotype) =>
    `<div class="gene-row"><span>${phenotypeLabel(phenotype)}</span><strong>${(value * 100).toFixed(1)}%</strong></div>`,
  ).join('');
  root.innerHTML = `
    <div class="cell-summary">
      <div class="cell-heading"><span class="cell-species-swatch" style="background:${phenotypeColor(info.phenotype)}"></span><div><strong>${phenotypeLabel(info.phenotype)}</strong><small>${tr('cluster')} #${info.clusterId} · ${fmt(info.clusterSize)} ${tr('cells')}</small></div></div>
      <div class="cell-facts">
        <div><span>${tr('energy')}</span><strong>${info.energy.toFixed(2)}</strong></div>
        <div><span>${tr('reserve')}</span><strong>${info.reserve.toFixed(2)}</strong></div>
        <div><span>${tr('speedLabel')}</span><strong>${info.speed.toFixed(3)}</strong></div>
        <div><span>${tr('nutrient')}</span><strong>${info.resource.toFixed(3)}</strong></div>
        <div><span>${tr('temperature')}</span><strong>${info.temperature.toFixed(1)} °C</strong></div>
        <div><span>${tr('light')}</span><strong>${(info.light * 100).toFixed(0)}%</strong></div>
        <div><span>${tr('moisture')}</span><strong>${(info.moisture * 100).toFixed(0)}%</strong></div>
        <div><span>${tr('damage')}</span><strong>${(info.damage * 100).toFixed(0)}%${info.underAttack ? ' · ' + tr('underAttack') : ''}</strong></div>
        <div><span>${tr('signal')}</span><strong>${info.signal.toFixed(3)}</strong></div>
        <div><span>${tr('age')}</span><strong>${fmt(info.age)} ${tr('ticks')}</strong></div>
        <div><span>${tr('chemistry')}</span><strong>${info.chemA.toFixed(2)} / ${info.chemB.toFixed(2)}</strong></div>
        <div><span>${tr('developmentalMemory')}</span><strong>${info.memoryA.toFixed(2)} / ${info.memoryB.toFixed(2)}</strong></div>
        <div><span>${tr('junctionStrengthLabel')}</span><strong>${(info.tissueStrength * 100).toFixed(0)}%</strong></div>
        <div><span>${tr('matrixLabel')}</span><strong>${(info.matrix * 100).toFixed(1)}%</strong></div>
        <div><span>${tr('energyTransferLabel')}</span><strong>${info.energyTransfer >= 0 ? '+' : ''}${info.energyTransfer.toFixed(3)}</strong></div>
        <div><span>${tr('motilityScaleLabel')}</span><strong>${(info.motilityScale * 100).toFixed(0)}%</strong></div>
        <div><span>${tr('motilityCostLabel')}</span><strong>${info.motilityCost.toFixed(4)} ATP</strong></div>
        <div><span>${tr('contactCountLabel')}</span><strong>${info.contactCount}</strong></div>
        <div><span>${tr('polarity')}</span><strong>${info.polarity.toFixed(2)}</strong></div>
        <div><span>${tr('respirationComplexes')}</span><strong>${traits.respirationComplexes}</strong></div>
        <div><span>${tr('storageGranules')}</span><strong>${traits.storageGranules}</strong></div>
        <div><span>${tr('photopigment')}</span><strong>${traits.photopigmentComplexes}</strong></div>
        <div><span>${tr('flagella')}</span><strong>${traits.flagellaCount}</strong></div>
        <div><span>${tr('luminescence')}</span><strong>${(traits.luminescence * 100).toFixed(0)}%</strong></div>
      </div>
    </div>
    <div class="gene-title">${tr('clusterComposition')} · #${info.clusterId}</div>
    ${composition.map((value, species) => `<div class="gene-row"><span>${phenotypeLabel(species)}</span><strong>${fmt(value)} · ${info.clusterSize ? Math.round(value / info.clusterSize * 100) : 0}%</strong></div>`).join('')}
    <div class="gene-title">${tr('expressionProfile')}</div>
    ${expressionRows}
    <div class="gene-title">${tr('lineageProgram')} · #${genome.uid}</div>
    <div class="gene-row"><span>${tr('lineage')}</span><strong>#${genome.uid}</strong></div>
    <div class="gene-row"><span>${tr('parent')}</span><strong>${genome.parentUid ? '#' + genome.parentUid : tr('founder')}</strong></div>
    <div class="gene-row"><span>${tr('generationLabel')}</span><strong>${genome.generation}</strong></div>
    <div class="gene-row"><span>${tr('uptake')}</span><strong>${traits.uptake.toFixed(3)}</strong></div>
    <div class="gene-row"><span>${tr('divisionThreshold')}</span><strong>${traits.divisionThreshold.toFixed(2)}</strong></div>
    <div class="gene-row"><span>${tr('maintenance')}</span><strong>${traits.maintenance.toFixed(4)}</strong></div>
    <div class="gene-row"><span>${tr('emission')}</span><strong>${traits.signalEmission.toFixed(3)}</strong></div>
    <div class="gene-row"><span>${tr('signalResponse')}</span><strong>${traits.signalResponse > 0 ? tr('signalAttract') : traits.signalResponse < 0 ? tr('signalAvoid') : tr('neutral')} · ${Math.round(Math.abs(traits.signalResponse) * 100)}%</strong></div>
    <div class="gene-row"><span>${tr('junctionCapacityLabel')}</span><strong>${Math.round(traits.gapJunction * 100)}%</strong></div>
    <div class="gene-row"><span>${tr('predation')}</span><strong>${traits.predation.toFixed(2)}</strong></div>
    <div class="gene-row"><span>${tr('membrane')}</span><strong>${traits.membraneStrength.toFixed(2)}</strong></div>
    <div class="gene-row"><span>${tr('flagella')}</span><strong>${traits.flagella.toFixed(2)}</strong></div>
    <div class="gene-row"><span>${tr('thermalOptimum')}</span><strong>${traits.thermalOptimum.toFixed(1)} °C</strong></div>
    <div class="gene-row"><span>${tr('thermalTolerance')}</span><strong>${traits.thermalTolerance.toFixed(2)}</strong></div>
    <div class="gene-title">${tr('interactionGenome')}</div>
    ${interactionRows}`;
}

function setRunning(value) {
  running = Boolean(value);
  $('playIcon').textContent = running ? 'Ⅱ' : '▶';
  $('playLabel').textContent = running ? tr('pause') : tr('resume');
  $('runState').textContent = running ? tr('running') : tr('paused');
  $('runState').previousElementSibling.style.opacity = running ? '1' : '.35';
  simulationWorker.postMessage({ type: running ? 'start' : 'pause' });
}

function createWorld() {
  const seed = normalizeSeed($('seed').value);
  const { width, height, initialPopulation } = readWorldConfig();
  const error = $('worldConfigError');
  const valid = Number.isInteger(width) && width >= 520 && width <= 10000
    && Number.isInteger(height) && height >= 360 && height <= 10000
    && Number.isInteger(initialPopulation) && initialPopulation >= 120 && initialPopulation <= 12000;
  if (!valid) {
    error.hidden = false;
    error.textContent = tr('invalidWorldConfig');
    for (const id of ['worldWidth', 'worldHeight', 'initialPopulation']) {
      const field = $(id); const value = Number(field.value);
      field.setAttribute('aria-invalid', String(!Number.isInteger(value) || value < Number(field.min) || value > Number(field.max)));
    }
    return;
  }
  error.hidden = true;
  for (const id of ['worldWidth', 'worldHeight', 'initialPopulation']) $(id).removeAttribute('aria-invalid');
  const activeMode = document.querySelector('.mode-option.active')?.dataset.mode ?? 'natural';
  const config = { seed, profile: $('profile').value, mode: activeMode, width, height, initialPopulation };
  camera.x = config.width * 0.5; camera.y = config.height * 0.5; camera.zoom = 1; updateZoomReadout();
  setRunning(false);
  world = null;
  worldInfo = null;
  latestStats = null;
  selectedCell = -1;
  selectedOrganism = -1;
  inspectorInfo = null;
  inspectorPending = false;
  history = [];
  rateWindowStart = performance.now();
  rateWindowTick = 0;
  $('tickRate').textContent = '— t/s';
  $('cellInspector').innerHTML = `<div class="empty-inspector"><strong>${tr('selectCell')}</strong><p>${tr('selectCellHint')}</p></div>`;
  $('tickValue').textContent = '000000';
  simulationWorker.postMessage({ type: 'init', config, speed: Number($('speed').value) });
  simulationWorker.postMessage({ type: 'speed', value: Number($('speed').value) || 1 });
  setRunning(true);
}

$('repeatMapToggle').addEventListener('change', () => setRepeatDisplay($('repeatMapToggle').checked));
$('fontScale').addEventListener('change', () => {
  uiFontScale = clamp(Number($('fontScale').value) || 1, 0.85, 1.5);
  try { localStorage.setItem('xenos-font-scale', String(uiFontScale)); } catch { /* Remains active for this session. */ }
  applyFontScale();
});
$('languageSelector').addEventListener('change', () => {
  language = $('languageSelector').value === 'ru' ? 'ru' : 'en';
  try { localStorage.setItem('xenos-language', language); } catch { /* Language still applies for this session. */ }
  applyLanguage();
  setRunning(running);
});
$('generate').addEventListener('click', createWorld);
for (const id of ['worldWidth', 'worldHeight', 'initialPopulation']) {
  $(id).addEventListener('input', () => {
    $('worldConfigError').hidden = true;
    $(id).removeAttribute('aria-invalid');
    updatePopulationHint();
  });
}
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
    simulationWorker.postMessage({ type: 'mode', value: button.dataset.mode });
    document.querySelectorAll('.mode-option').forEach((item) => item.classList.toggle('active', item === button));
  });
});
$('playPause').addEventListener('click', () => setRunning(!running));
$('stepOnce').addEventListener('click', () => { setRunning(false); simulationWorker.postMessage({ type: 'step' }); });
$('speed').addEventListener('input', () => {
  const value = Number($('speed').value);
  $('speedValue').textContent = `${value}×`;
  simulationWorker.postMessage({ type: 'speed', value });
});
document.querySelectorAll('.view-option').forEach((button) => {
  button.addEventListener('click', () => {
    viewMode = button.dataset.view;
    updateViewLegend();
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
    if (recipe.format !== 'xenos-particle-experiment' || recipe.formatVersion !== 14
      || recipe.simulationVersion !== '0.14.0' || !recipe.config || !Array.isArray(recipe.modeHistory)) {
      throw new Error(tr('expectedRecipe'));
    }
    const steps = Number(recipe.steps);
    if (!Number.isSafeInteger(steps) || steps < 0 || steps > 2_000_000) throw new Error(tr('invalidSteps'));
    if (!['BLOOM', 'OASIS', 'TIDAL', 'RELAY'].includes(recipe.config.profile)) throw new Error(tr('unknownProfile'));
    if (!recipe.modeHistory.length || recipe.modeHistory[0].tick !== 0) throw new Error(tr('missingMode'));
    $('profile').value = recipe.config.profile;
    $('worldWidth').value = String(recipe.config.width);
    $('worldHeight').value = String(recipe.config.height);
    if (recipe.config.initialPopulation) $('initialPopulation').value = String(recipe.config.initialPopulation);
    updatePopulationHint();
    setRunning(false);
    world = null; worldInfo = null; latestStats = null;
    selectedCell = -1; selectedOrganism = -1; inspectorInfo = null; inspectorPending = false;
    history = [];
    rateWindowStart = performance.now();
    rateWindowTick = 0;
    $('tickRate').textContent = '— t/s';
    $('runState').textContent = tr('replaying');
    $('fieldNote').textContent = replaceTokens(tr('loadingReplay'), [fmt(steps)]);
    simulationWorker.postMessage({ type: 'replay', recipe });
  } catch (error) {
    $('fieldNote').textContent = replaceTokens(tr('replayLoadError'), [error.message]);
    setRunning(false); $('runState').textContent = tr('replayError');
  }
});
$('exportRecipe').addEventListener('click', () => simulationWorker.postMessage({ type: 'export' }));
function selectCellAt(clientX, clientY) {
  if (!world) return;
  const point = screenToWorld(clientX, clientY);
  if (!repeatDisplay && (point.x < 0 || point.x >= world.width || point.y < 0 || point.y >= world.height)) return;
  const x = repeatDisplay ? ((point.x % world.width) + world.width) % world.width : point.x;
  const y = repeatDisplay ? ((point.y % world.height) + world.height) % world.height : point.y;
  let best = -1; let bestDistanceSq = (12 / camera.zoom) ** 2;
  for (let i = 0; i < world.count; i += 1) {
    if (!world.alive[i]) continue;
    let dx = world.x[i] - x; let dy = world.y[i] - y;
    if (dx > world.width * 0.5) dx -= world.width; else if (dx < -world.width * 0.5) dx += world.width;
    if (dy > world.height * 0.5) dy -= world.height; else if (dy < -world.height * 0.5) dy += world.height;
    const distanceSq = dx * dx + dy * dy;
    if (distanceSq < bestDistanceSq) { bestDistanceSq = distanceSq; best = i; }
  }
  selectedCell = best; selectedOrganism = selectedCell >= 0 ? world.clusterId[selectedCell] : -1;
  inspectorInfo = null; inspectorPending = false;
  lastInspectorRefreshAt = 0; lastInspectorRenderAt = performance.now();
  updateInspector(); queueRender();
}

canvas.addEventListener('pointerdown', (event) => {
  if (event.button !== 0 && event.button !== 1 && event.button !== 2) return;
  if (event.button === 2) event.preventDefault();
  pointerStart = {
    x: event.clientX, y: event.clientY,
    cameraX: camera.x, cameraY: camera.y, button: event.button,
  };
  pointerDragged = false;
  canvas.classList.add('is-panning');
  canvas.setPointerCapture(event.pointerId);
});
canvas.addEventListener('contextmenu', (event) => event.preventDefault());
canvas.addEventListener('pointermove', (event) => {
  if (!pointerStart || !world) return;
  const dx = event.clientX - pointerStart.x; const dy = event.clientY - pointerStart.y;
  if (!pointerDragged && dx * dx + dy * dy < 16) return;
  pointerDragged = true;
  const rect = canvas.getBoundingClientRect(); const scale = cameraScale();
  camera.x = pointerStart.cameraX - dx * canvas.width / rect.width / scale;
  camera.y = pointerStart.cameraY - dy * canvas.height / rect.height / scale;
  constrainCameraToWorld();
  queueRender();
});
function finishPointer(event) {
  if (!pointerStart) return;
  if (!pointerDragged && pointerStart.button === 0) selectCellAt(event.clientX, event.clientY);
  pointerStart = null; pointerDragged = false;
  canvas.classList.remove('is-panning');
}
canvas.addEventListener('pointerup', finishPointer);
canvas.addEventListener('pointercancel', () => {
  pointerStart = null; pointerDragged = false;
  canvas.classList.remove('is-panning');
});
canvas.addEventListener('wheel', (event) => {
  event.preventDefault(); setZoom(camera.zoom * Math.exp(-event.deltaY * 0.0012), event.clientX, event.clientY);
}, { passive: false });
$('zoomIn').addEventListener('click', () => setZoom(camera.zoom * 1.25));
$('zoomOut').addEventListener('click', () => setZoom(camera.zoom / 1.25));
$('zoomReset').addEventListener('click', resetCamera);
$('topologyToggle').addEventListener('click', openTopologyViewer);
$('topologyClose').addEventListener('click', closeTopologyViewer);
torusCanvas.addEventListener('pointerdown', (event) => {
  topologyPointer = trackballPoint(event.clientX, event.clientY);
  torusCanvas.setPointerCapture(event.pointerId);
});
torusCanvas.addEventListener('pointermove', (event) => {
  if (!topologyPointer) return;
  const nextPoint = trackballPoint(event.clientX, event.clientY);
  const delta = quaternionBetween(topologyPointer, nextPoint);
  topologyRotation = multiplyQuaternion(delta, topologyRotation);
  topologyPointer = nextPoint;
  drawTorusView();
});
function endTopologyPointer() { topologyPointer = null; }
torusCanvas.addEventListener('pointerup', endTopologyPointer);
torusCanvas.addEventListener('pointercancel', endTopologyPointer);
torusCanvas.addEventListener('wheel', (event) => {
  event.preventDefault();
  topologyZoom = clamp(topologyZoom * Math.exp(-event.deltaY * 0.001), 0.55, 2.2);
  drawTorusView();
}, { passive: false });
if (typeof ResizeObserver !== 'undefined') {
  topologyResizeObserver = new ResizeObserver(() => resizeTorusCanvas());
  topologyResizeObserver.observe(torusCanvas);
} else window.addEventListener('resize', resizeTorusCanvas);

function setPanel(panelId, visible) {
  const panel = $(panelId);
  const toggle = document.querySelector('[aria-controls="' + panelId + '"]');
  panel.classList.toggle('panel-hidden', !visible);
  const bodyClass = ({
    worldPanel: 'world-panel-hidden',
    inspectorPanel: 'inspector-panel-hidden',
    viewPanel: 'view-panel-hidden',
  })[panelId];
  if (bodyClass) document.body.classList.toggle(bodyClass, !visible);
  if (toggle) {
    toggle.classList.toggle('active', visible);
    toggle.setAttribute('aria-expanded', String(visible));
  }
}
for (const [buttonId, panelId] of [['toggleWorldPanel', 'worldPanel'], ['toggleInspectorPanel', 'inspectorPanel'], ['toggleViewPanel', 'viewPanel']]) {
  $(buttonId).addEventListener('click', () => setPanel(panelId, $(panelId).classList.contains('panel-hidden')));
}
document.querySelectorAll('[data-close-panel]').forEach((button) => {
  button.addEventListener('click', () => setPanel(button.dataset.closePanel, false));
});

window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && topologyOpen) { closeTopologyViewer(); return; }
  if (['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return;
  if (event.code === 'Space') { event.preventDefault(); setRunning(!running); return; }
  if (event.key === '+' || event.key === '=') { event.preventDefault(); setZoom(camera.zoom * 1.2); }
  else if (event.key === '-') { event.preventDefault(); setZoom(camera.zoom / 1.2); }
  else if (event.key.toLowerCase() === 'r') { resetCamera(); }
  else if (event.key.startsWith('Arrow')) {
    event.preventDefault(); const distance = 36 / camera.zoom;
    if (event.key === 'ArrowLeft') camera.x -= distance;
    if (event.key === 'ArrowRight') camera.x += distance;
    if (event.key === 'ArrowUp') camera.y -= distance;
    if (event.key === 'ArrowDown') camera.y += distance;
    constrainCameraToWorld();
    queueRender();
  }
});

applyLanguage();
createWorld();
resizeCanvas();
if (typeof ResizeObserver !== 'undefined') new ResizeObserver(resizeCanvas).observe(canvas);
else window.addEventListener('resize', resizeCanvas);
