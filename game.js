import {
  POSITIONS,
  POSITION_NAMES,
  ERAS,
  GRADES,
  GRADE_MAP,
  HOT_HAND_TIERS,
  PLAYERS,
  PLAYER_MAP,
  GEAR_UNLOCK_POWER,
  BASE_GEAR_DROP_RATE,
  GEAR_SLOTS,
  PLAIN_GEAR_ITEMS,
  GEAR_AFFIX_IDS,
  GEAR_FORGE_COSTS,
  GEAR_DIRECT_FORGE_RATE,
  GEAR_SYNTH_AFFIX_RATES,
  GEAR_QUALITIES,
  GEAR_SERIES,
  COMBOS,
  PITY_THRESHOLD,
  SCOUT_LEVELS,
  PACKS,
  CODEX_MILESTONES,
  ELITE_BOSSES,
  MISSIONS,
  REDEEM_CODES,
  DAILY_SIGNIN_REWARDS,
  DAILY_TASKS,
  DAILY_CHESTS,
  MAX_ACTIVE_TACTICS,
  TACTIC_CARDS,
  OPPONENT_TEAMS,
  LINEUP_SYSTEMS,
  SEASON_ROUNDS,
  ORIGINAL_AWAKEN_STAGES,
  ORIGINAL_AWAKEN_TITLES,
} from './data.js';
import { renderAvatarSVG, renderFullBodyGearSVG } from './avatars.js';
import { renderGearSVG } from './gearArt.js';
import { sound } from './audio.js';
import { COURTS, paintArena, drawBall, setupRooftop } from './rooftop.js';
import { setupCardGame } from './cardgame.js';

const SAVE_KEY = 'legend_pack_league_v6_199_rare';
const APP_VERSION = '3.4.0';
const APP_BUILD = 2026122101;
const FALLBACK_CHANGELOG = [
  '🃏 全新玩法模式《全明星牌局》重磅上线！你的首发五虎自动化身 5 张专属球星王牌卡，开启 4 节制篮球肉鸽卡牌对战！',
  '⚡ 攻防博弈 + 连击构筑：看穿对手进攻意图、叠防守护盾触发「🚫 零封抢断快攻 +6分」，单节连出 3 牌触发「🔥 流畅传导 +40%」与手感倍率暴涨！',
  '🏆 3 轮肉鸽杯赛（1/4 决赛 → 半决赛 → 总决赛）：每胜一轮三选一强力战术卡 + 随机增益徽章，夺冠赢巨额钞票、6 张抽卡券与稀世护具！',
];

let pendingUpdateInfo = null;
let dismissedUpdateBuild = 0;
let activeDetailPlayerId = null;

let uidSeq = Date.now() % 1000000;
function nextUid() {
  uidSeq += 1;
  return 'c_' + uidSeq;
}

// ================= STATE =================
function makeEmptyGearMap() {
  const g = {};
  for (const sl of GEAR_SLOTS) g[sl.id] = null;
  return g;
}

function makeRosterEntry() {
  return { level: 1, tier: 0, gear: makeEmptyGearMap() };
}

function createInitialState() {
  return {
    cash: 180,
    diamonds: 120,
    stage: 1,
    maxStage: 1,
    pendingEliteStage: 0,
    lastEliteReport: null,
    speed: 1,
    upgradeMult: '1',
    packMult: 1,
    pityCounter: 0,
    totalPulls: 0,
    gearGradeV2: true,
    missionIdx: 0,
    roster: {
      pg_rookie: makeRosterEntry(),
      sg_rookie: makeRosterEntry(),
      sf_rookie: makeRosterEntry(),
      pf_rookie: makeRosterEntry(),
      c_rookie: makeRosterEntry(),
    },
    unlockedCodex: {
      pg_rookie: true,
      sg_rookie: true,
      sf_rookie: true,
      pf_rookie: true,
      c_rookie: true,
    },
    dupCards: {},
    lineup: { PG: 'pg_rookie', SG: 'sg_rookie', SF: 'sf_rookie', PF: 'pf_rookie', C: 'c_rookie' },
    lineupPresets: [null, null, null],
    activePresetIdx: 0,
    lockedPositions: { PG: false, SG: false, SF: false, PF: false, C: false },
    gearBag: [],
    redeemedCodes: [],
    rebirthCount: 0,
    rebirthPowerBonus: 0,
    rebirthCashBonus: 0,
    screenShake: true,
    soundEnabled: true,
    freeTickets: 0,
    autoRotate: true,
    stamina: {},
    activeTactics: [],
    pendingTacticDrafts: 0,
    tacticDraftPool: [],
    tacticRerollUsed: false,
    signin: { streak: 0, lastDate: '' },
    threePtBest: 0,
    court: 0,
    roofWins: 0,
    roofBest: [0, 0, 0],
    season: { num: 1, roundIdx: 0, completed: false },
    hallOfFame: { rings: 0, championships: [], grassrootsChampion: false },
    awakenLevels: {},
    daily: {
      date: '',
      stats: { shotsMade: 0, stagesCleared: 0, pulls: 0, clutchUsed: 0, crafts: 0 },
      claimedTasks: [],
      claimedChests: [],
      offlineDoubleDate: '',
      minigamePlays: 0,
    },
    stats: { packsOpened: 0, maxStreak: 0, playerSynthesized: 0, ssSynthesized: 0, gearDropped: 0, gearSynthesized: 0 },
    lastSavedAt: Date.now(),
  };
}

let state = createInitialState();
let currentPosFilter = 'ALL';
let benchOnly = false;
const app = document.getElementById('app');
const workspace = document.querySelector('.bottom-workspace');
const rosterQuery = document.getElementById('roster-query');
const rosterSort = document.getElementById('roster-sort');
let currentEraFilter = 'ALL';
let currentCodexEra = 'ALL';
let currentGearSlotFilter = 'ALL';
let pendingOfflineCash = 0;
let pendingOfflineGear = 0;
let pendingOfflineTickets = 0;
let activeGoalAction = null;
let activePackSession = null;
let activeGearModal = { playerId: null, slotId: 'shoes' };
let activeBossSession = null;
let ssFxAnimId = null;
let selectedPlayerSlots = []; // Up to 5 playerIds chosen in Player Synthesis workbench
let selectedGearUids = [];    // Up to 5 gear uids chosen in Gear Synthesis workbench
let lastRenderedBossStage = -1;
let latestPosterDataUrl = null;
let pendingInheritSwap = null;

// ================= PERSISTENCE =================
function saveState() {
  state.lastSavedAt = Date.now();
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch (_) {}
}

function loadState() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    const base = createInitialState();
    const needsGearMigration = !parsed.gearGradeV2;
    const migrateGearItem = g => {
      if (!g) return null;
      const oldMap = [1, 4, 7, 9]; // common->C, rare->B, epic->A, legendary->S
      const tier = needsGearMigration
        ? (oldMap[g.tier] ?? Math.max(0, Math.min(9, Number(g.tier) || 0)))
        : Math.max(0, Math.min(9, Number(g.tier) || 0));
      return { ...g, tier };
    };
    const normRoster = {};
    for (const [id, e] of Object.entries(parsed.roster || base.roster)) {
      if (!PLAYER_MAP[id]) continue;
      const p = PLAYER_MAP[id];
      const isS = p.grade === 'S';
      const tier = isS ? Math.max(0, Math.min(2, Number(e.tier ?? (e.isSS ? 1 : 0)) || 0)) : 0;
      const normGear = makeEmptyGearMap();
      for (const sl of GEAR_SLOTS) {
        normGear[sl.id] = migrateGearItem(e.gear?.[sl.id]);
      }
      normRoster[id] = {
        level: e.level || 1,
        tier,
        gear: normGear,
      };
    }
    const normLineup = { ...base.lineup, ...(parsed.lineup || {}) };
    for (const pos of POSITIONS) {
      if (!PLAYER_MAP[normLineup[pos]] || !normRoster[normLineup[pos]]) {
        normLineup[pos] = base.lineup[pos];
        if (!normRoster[normLineup[pos]]) normRoster[normLineup[pos]] = makeRosterEntry();
      }
    }
    const normCodex = { ...(base.unlockedCodex || {}), ...(parsed.unlockedCodex || {}) };
    for (const id of Object.keys(normRoster)) normCodex[id] = true;
    const normStage = Math.max(1, Number(parsed.stage) || 1);
    const roofWins = Math.min(COURTS.length - 1, Math.max(0, Math.floor(Number(parsed.roofWins) || 0)));
    state = {
      ...base,
      ...parsed,
      stage: normStage,
      maxStage: Math.max(normStage, Number(parsed.maxStage) || normStage),
      pendingEliteStage: Math.max(0, Number(parsed.pendingEliteStage) || 0),
      pityCounter: Math.max(0, Math.min(PITY_THRESHOLD - 1, Number(parsed.pityCounter) || 0)),
      totalPulls: Math.max(0, Number(parsed.totalPulls ?? parsed.stats?.packsOpened) || 0),
      gearGradeV2: true,
      roster: normRoster,
      unlockedCodex: normCodex,
      dupCards: { ...(parsed.dupCards || {}) },
      lineup: normLineup,
      lineupPresets: Array.isArray(parsed.lineupPresets) && parsed.lineupPresets.length === 3
        ? parsed.lineupPresets.map(p => (p && typeof p === 'object' ? { ...p } : null))
        : [null, null, null],
      activePresetIdx: Math.max(0, Math.min(2, Number(parsed.activePresetIdx) || 0)),
      lockedPositions: { ...base.lockedPositions, ...(parsed.lockedPositions || {}) },
      gearBag: Array.isArray(parsed.gearBag) ? parsed.gearBag.map(migrateGearItem).filter(Boolean) : [],
      redeemedCodes: Array.isArray(parsed.redeemedCodes) ? parsed.redeemedCodes : [],
      rebirthCount: Number(parsed.rebirthCount) || 0,
      rebirthPowerBonus: Number(parsed.rebirthPowerBonus) || 0,
      rebirthCashBonus: Number(parsed.rebirthCashBonus) || 0,
      screenShake: parsed.screenShake !== false,
      soundEnabled: parsed.soundEnabled !== false,
      freeTickets: Math.max(0, Number(parsed.freeTickets) || 0),
      autoRotate: parsed.autoRotate !== false,
      stamina: { ...(parsed.stamina || {}) },
      activeTactics: Array.isArray(parsed.activeTactics) ? parsed.activeTactics.filter(t => t && TACTIC_CARDS.some(c => c.id === t.id)) : [],
      pendingTacticDrafts: Math.max(0, Number(parsed.pendingTacticDrafts) || 0),
      tacticDraftPool: Array.isArray(parsed.tacticDraftPool) ? parsed.tacticDraftPool.filter(id => TACTIC_CARDS.some(c => c.id === id)) : [],
      tacticRerollUsed: Boolean(parsed.tacticRerollUsed),
      signin: { streak: Number(parsed.signin?.streak) || 0, lastDate: String(parsed.signin?.lastDate || '') },
      threePtBest: Math.max(0, Number(parsed.threePtBest) || 0),
      roofWins,
      court: Number.isInteger(parsed.court) && parsed.court >= 0 && parsed.court <= roofWins ? parsed.court : 0,
      roofBest: base.roofBest.map((_, i) => Math.min(9, Math.max(0, Number(parsed.roofBest?.[i]) || 0))),
      season: {
        num: Math.max(1, Number(parsed.season?.num) || 1),
        roundIdx: Math.max(0, Math.min(4, Number(parsed.season?.roundIdx) || 0)),
        completed: Boolean(parsed.season?.completed),
      },
      hallOfFame: {
        rings: Math.max(0, Number(parsed.hallOfFame?.rings) || 0),
        championships: Array.isArray(parsed.hallOfFame?.championships) ? parsed.hallOfFame.championships : [],
        grassrootsChampion: Boolean(parsed.hallOfFame?.grassrootsChampion),
      },
      awakenLevels: { ...(parsed.awakenLevels || {}) },
      daily: {
        date: String(parsed.daily?.date || ''),
        stats: { ...base.daily.stats, ...(parsed.daily?.stats || {}) },
        claimedTasks: Array.isArray(parsed.daily?.claimedTasks) ? parsed.daily.claimedTasks : [],
        claimedChests: Array.isArray(parsed.daily?.claimedChests) ? parsed.daily.claimedChests : [],
        offlineDoubleDate: String(parsed.daily?.offlineDoubleDate || ''),
        minigamePlays: Math.max(0, Number(parsed.daily?.minigamePlays) || 0),
      },
      packMult: parsed.packMult === 10 ? 10 : 1,
      stats: { ...base.stats, ...(parsed.stats || {}) },
    };
    ensureDailyFresh();
    sound.setEnabled(state.soundEnabled);

    const awaySec = Math.floor((Date.now() - (state.lastSavedAt || Date.now())) / 1000);
    if (awaySec >= 25) triggerOfflineModal(Math.min(awaySec, 12 * 3600));
  } catch (_) {}
}

// ================= FORMATTING & CARD VISUALS =================
const NUM_UNITS = ['', 'K', 'M', 'B', 'T', 'aa', 'ab', 'ac', 'ad', 'ae', 'af'];
function formatCompactNum(n) {
  if (!Number.isFinite(n)) return '∞';
  const sign = n < 0 ? '-' : '';
  const abs = Math.floor(Math.abs(n));
  if (abs < 10_000) return sign + abs.toLocaleString();
  const tier = Math.floor(Math.log10(abs) / 3);
  if (tier < NUM_UNITS.length) {
    const scaled = abs / Math.pow(10, tier * 3);
    const str = scaled >= 100 ? scaled.toFixed(0) : scaled >= 10 ? scaled.toFixed(1) : scaled.toFixed(2);
    return sign + str.replace(/\.00$/, '').replace(/(\.\d)0$/, '$1') + NUM_UNITS[tier];
  }
  return sign + abs.toExponential(2).replace('+', '');
}

function formatMoney(n) {
  return '$' + formatCompactNum(n);
}

function formatPower(n) {
  return formatCompactNum(n);
}

function getEffectiveGradeId(playerId) {
  const p = PLAYER_MAP[playerId];
  const owned = state.roster[playerId];
  if (!p) return 'C-';
  if (p.grade === 'S' && owned) {
    if (owned.tier >= 2) return 'SSR';
    if (owned.tier >= 1) return 'SS';
  }
  return p.grade;
}

function getEffectiveGrade(playerId) {
  return GRADE_MAP[getEffectiveGradeId(playerId)] || GRADES[0];
}

function renderFramedPlayer(player, opts = {}) {
  const { silhouette = false, gradeId = null, zone = false } = opts;
  const gId = gradeId || player.grade;
  const gObj = GRADE_MAP[gId] || GRADES[0];
  const frameClass = silhouette ? 'frame-c' : `frame-${gObj.tier}`;
  const showOriginalTag = !silhouette && player.era === 'original';
  return `
    <div class="avatar-frame ${frameClass} ${zone ? 'zone-awakened' : ''}">
      <div class="avatar-frame-inner">
        ${renderAvatarSVG(player, silhouette, gObj.tier)}
        ${silhouette ? '' : `<span class="grade-badge tier-${gObj.tier}">${gObj.id}</span>`}
        ${showOriginalTag ? `<span class="era-badge original">原创</span>` : ''}
      </div>
    </div>
  `;
}

function renderBoosterPackSVG(size = 'lg') {
  const cls = size === 'sm' ? 'booster-svg sm' : 'booster-svg';
  return `
    <svg class="${cls}" viewBox="0 0 180 220" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="bpFoil" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#1e3a8a"/>
          <stop offset="42%" stop-color="#6d28d9"/>
          <stop offset="78%" stop-color="#be185d"/>
          <stop offset="100%" stop-color="#d97706"/>
        </linearGradient>
        <linearGradient id="bpGold" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#fef9c3"/>
          <stop offset="50%" stop-color="#fbbf24"/>
          <stop offset="100%" stop-color="#b45309"/>
        </linearGradient>
        <linearGradient id="bpBall" x1="20%" y1="15%" x2="85%" y2="90%">
          <stop offset="0%" stop-color="#fdba74"/>
          <stop offset="45%" stop-color="#f97316"/>
          <stop offset="100%" stop-color="#9a3412"/>
        </linearGradient>
        <linearGradient id="bpSheen" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#ffffff" stop-opacity="0"/>
          <stop offset="48%" stop-color="#ffffff" stop-opacity="0.34"/>
          <stop offset="56%" stop-color="#fef08a" stop-opacity="0.16"/>
          <stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
        </linearGradient>
      </defs>
      <!-- Outer Foil Wrapper -->
      <rect x="16" y="10" width="148" height="200" rx="14" fill="url(#bpFoil)" stroke="#070a14" stroke-width="4.5"/>
      <!-- Top & Bottom Metallic Crimp Bars -->
      <rect x="18" y="12" width="144" height="18" rx="6" fill="url(#bpGold)" stroke="#070a14" stroke-width="2.5"/>
      <path d="M26 16v10M36 16v10M46 16v10M56 16v10M66 16v10M76 16v10M86 16v10M96 16v10M106 16v10M116 16v10M126 16v10M136 16v10M146 16v10M154 16v10" stroke="#78350f" stroke-width="1.6" opacity=".65"/>
      <rect x="18" y="190" width="144" height="18" rx="6" fill="url(#bpGold)" stroke="#070a14" stroke-width="2.5"/>
      <path d="M26 194v10M36 194v10M46 194v10M56 194v10M66 194v10M76 194v10M86 194v10M96 194v10M106 194v10M116 194v10M126 194v10M136 194v10M146 194v10M154 194v10" stroke="#78350f" stroke-width="1.6" opacity=".65"/>
      <!-- Inner Gold Frame -->
      <rect x="25" y="36" width="130" height="148" rx="9" fill="none" stroke="url(#bpGold)" stroke-width="2.6" opacity=".88"/>
      <!-- Radiant Sunburst Rays -->
      <g opacity=".22" fill="#fef08a">
        <polygon points="90,106 30,42 54,42"/>
        <polygon points="90,106 150,42 126,42"/>
        <polygon points="90,106 152,88 152,118"/>
        <polygon points="90,106 28,88 28,118"/>
        <polygon points="90,106 42,178 66,178"/>
        <polygon points="90,106 138,178 114,178"/>
      </g>
      <!-- Crown Above Emblem -->
      <path d="M68 62 L72 44 L82 54 L90 40 L98 54 L108 44 L112 62 Z" fill="url(#bpGold)" stroke="#070a14" stroke-width="2.8" stroke-linejoin="round"/>
      <circle cx="90" cy="52" r="2.8" fill="#ef4444"/>
      <!-- Center Crest Ring + 3D Comic Basketball -->
      <circle cx="90" cy="104" r="40" fill="#0b1020" stroke="url(#bpGold)" stroke-width="4.5"/>
      <circle cx="90" cy="104" r="32" fill="url(#bpBall)" stroke="#070a14" stroke-width="3"/>
      <path d="M58 104h64M90 72v64M68 82c12 12 12 32 0 44M112 82c-12 12-12 32 0 44" fill="none" stroke="#070a14" stroke-width="2.6"/>
      <ellipse cx="78" cy="88" rx="11" ry="5.5" fill="#ffffff" opacity=".38" transform="rotate(-24 78 88)"/>
      <!-- Gold Ribbon Banner -->
      <path d="M32 146 L148 146 L142 168 L38 168 Z" fill="url(#bpGold)" stroke="#070a14" stroke-width="2.8" stroke-linejoin="round"/>
      <text x="90" y="161.5" text-anchor="middle" font-size="13" font-weight="900" fill="#070a14" font-family="Impact, sans-serif" letter-spacing="1.2">ALL-STAR 100</text>
      <!-- Sparkles & Diagonal Holographic Sheen -->
      <path d="M40 56l2.5 6 6 2.5-6 2.5-2.5 6-2.5-6-6-2.5 6-2.5z" fill="#fef08a"/>
      <path d="M140 66l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#ffffff"/>
      <circle cx="136" cy="134" r="3" fill="#38bdf8"/>
      <circle cx="44" cy="130" r="2.5" fill="#f472b6"/>
      <rect x="18" y="30" width="144" height="160" fill="url(#bpSheen)" pointer-events="none"/>
    </svg>
  `;
}

function getGearDisplayMeta(gear) {
  const tier = Math.max(0, Math.min(GEAR_QUALITIES.length - 1, gear?.tier || 0));
  const q = GEAR_QUALITIES[tier] || GEAR_QUALITIES[0];
  const s = gear?.seriesId && GEAR_SERIES[gear.seriesId] ? GEAR_SERIES[gear.seriesId] : null;
  if (s && s.items[gear.slotId]) {
    const item = s.items[gear.slotId];
    return {
      hasAffix: true,
      series: s,
      item,
      name: item.name,
      affixTag: `${s.icon}${s.name.replace('套', '')}`,
      ruleTag: item.ruleTag,
      color: s.color,
      q,
      tier,
    };
  }
  const plain = PLAIN_GEAR_ITEMS[gear?.slotId] || PLAIN_GEAR_ITEMS.shoes;
  return {
    hasAffix: false,
    series: null,
    item: plain,
    name: plain.name,
    affixTag: '无词条',
    ruleTag: '打造可出词条',
    color: q.color,
    q,
    tier,
  };
}

function renderFramedGear(gear) {
  const m = getGearDisplayMeta(gear);
  const frameTier = m.q.frame || 'c';
  return `
    <div class="avatar-frame frame-${frameTier}">
      <div class="avatar-frame-inner">
        ${renderGearSVG(m.hasAffix ? gear.seriesId : 'plain', gear.slotId, m.tier)}
        <span class="grade-badge tier-${frameTier}">${m.q.id}</span>
        ${m.hasAffix ? `<span class="gear-affix-badge" style="color:${m.series.color}">${m.affixTag}</span>` : ''}
      </div>
    </div>
  `;
}

// ================= STAGE SCALING (NORMAL = UNTIMED IDLE | EVERY 10TH = 20s TIMED ELITE BOSS) =================
function getEliteBoss(stageNum) {
  if (stageNum % 10 !== 0) return null;
  const idx = (Math.floor(stageNum / 10) - 1) % ELITE_BOSSES.length;
  return ELITE_BOSSES[idx] || ELITE_BOSSES[0];
}

function getStageConfig(stageNum) {
  const isBoss = stageNum % 10 === 0;
  const boss = isBoss ? getEliteBoss(stageNum) : null;
  let targetScore;
  if (isBoss) {
    // Timed 20s Elite challenge scaling with uncapped Power!
    const tier = stageNum / 10;
    targetScore = Math.round(60 * tier + 48 * Math.pow(tier, 1.95));
  } else {
    // Smooth untimed idle accumulation (never resets!)
    targetScore = Math.round(18 + (stageNum - 1) * 18 + Math.pow(stageNum - 1, 1.65) * 2.2);
  }
  const duration = isBoss ? 20 : 0;
  const baseShotCash = Math.round(4 * Math.pow(1.11, stageNum - 1));
  const clearBonus = Math.round(32 * Math.pow(1.12, stageNum - 1) * (isBoss ? 2.2 * (boss?.cashMult || 1) : 1));
  return { stageNum, isBoss, boss, isTimed: isBoss, targetScore, duration, baseShotCash, clearBonus };
}

// ================= UNCAPPED SINGLE POWER & STRATEGIC GEAR / BONDS =================
function getGearPiecePower(gear) {
  if (!gear) return 0;
  const m = getGearDisplayMeta(gear);
  return Math.round(m.item.basePower * m.q.mult);
}

function getGearRuleValue(gear) {
  const m = getGearDisplayMeta(gear);
  if (!m.hasAffix || !m.item.ruleVals) return 0;
  return m.item.ruleVals[m.tier];
}

function applySetEff(pct, eff) {
  if (!eff) return;
  if (eff.powerPct) pct.powerPct += eff.powerPct;
  if (eff.threeCash) pct.threeCash += eff.threeCash;
  if (eff.ruleBoost) pct.ruleBoost += eff.ruleBoost;
  if (eff.eliteBonus) pct.eliteBonus += eff.eliteBonus;
  if (eff.teamPowerPct) pct.teamPowerPct += eff.teamPowerPct;
  if (eff.teamHit) pct.teamHit += eff.teamHit;
  if (eff.teamSkill) pct.teamSkill += eff.teamSkill;
  if (eff.gearDropBonus) pct.gearDropBonus += eff.gearDropBonus;
  if (eff.zoneMamba) pct.zoneMamba = true;
  if (eff.zoneSplash) pct.zoneSplash = true;
  if (eff.zoneDynasty) pct.zoneDynasty = true;
}

function getPlayerGearBonuses(playerId) {
  const owned = state.roster[playerId];
  let flatPower = 0;
  const pct = {
    powerPct: 0, threeCash: 0, ruleBoost: 0, eliteBonus: 0,
    teamPowerPct: 0, teamHit: 0, teamSkill: 0, gearDropBonus: 0,
  };
  const rules = {};
  const activeSets = [];
  let zoneSeries = null;
  if (!owned || !owned.gear) return { flatPower, pct, rules, activeSets, zoneSeries };

  const counts = {};
  for (const sl of GEAR_SLOTS) {
    const g = owned.gear[sl.id];
    if (!g) continue;
    flatPower += getGearPiecePower(g);
    const gm = getGearDisplayMeta(g);
    if (gm.hasAffix && gm.item.ruleType) {
      counts[g.seriesId] = (counts[g.seriesId] || 0) + 1;
      const rv = getGearRuleValue(g);
      rules[gm.item.ruleType] = Math.max(rules[gm.item.ruleType] || 0, rv);
    }
  }
  let bestSetSeries = null;
  let bestSetCount = 0;
  for (const [sid, c] of Object.entries(counts)) {
    const s = GEAR_SERIES[sid];
    if (!s || !Array.isArray(s.tiers)) continue;
    let highestTier = null;
    for (const tr of s.tiers) {
      if (c >= tr.need) {
        applySetEff(pct, tr.eff);
        highestTier = tr;
      }
    }
    if (highestTier) {
      const isZone = c >= 4;
      if (isZone) zoneSeries = s;
      if (c > bestSetCount) { bestSetCount = c; bestSetSeries = s; }
      activeSets.push({ series: s, count: c, need: highestTier.need, desc: highestTier.desc, isZone });
    }
  }
  return { flatPower, pct, rules, activeSets, zoneSeries, bestSetSeries, bestSetCount };
}

function isPlayerOnCourt(playerId) {
  return Object.values(state.lineup).includes(playerId);
}

function markCodexUnlocked(playerId) {
  if (!playerId || !PLAYER_MAP[playerId]) return;
  if (!state.unlockedCodex) state.unlockedCodex = {};
  state.unlockedCodex[playerId] = true;
}

function isPlayerUnlocked(playerId) {
  return Boolean(state.unlockedCodex?.[playerId] || state.roster[playerId]);
}

function getCodexStats() {
  const count = PLAYERS.filter(p => isPlayerUnlocked(p.id)).length;
  let activeMilestone = null;
  let nextMilestone = null;
  for (const m of CODEX_MILESTONES) {
    if (count >= m.count) activeMilestone = m;
    else if (!nextMilestone) nextMilestone = m;
  }
  return {
    count,
    total: PLAYERS.length,
    activeMilestone,
    nextMilestone,
    powerPct: activeMilestone ? activeMilestone.powerPct : 0,
    cashPct: activeMilestone ? activeMilestone.cashPct : 0,
  };
}

// Permanent Codex-Activation Bonds (stay active forever even if bench copies are fused!)
function isComboActive(c) {
  return c.members.every(id => isPlayerUnlocked(id));
}

function getComboBonuses() {
  const b = {
    powerPct: 0, cash: 0, skillChance: 0, scoreMult: 1, scoreBonus: 0,
    threeScoreBonus: 0, threeCash: 0, eliteBonus: 0, speedBonus: 0,
    keepStreakChance: 0, gearDropBonus: 0, hitBonus: 0, trioActive: false,
    activeBonds: [],
  };
  for (const c of COMBOS) {
    if (!isComboActive(c)) continue;
    if (c.id === 'trio_bros') b.trioActive = true;
    b.activeBonds.push(c);
    const e = c.effect || {};
    if (e.powerPct) b.powerPct += e.powerPct;
    if (e.cash) b.cash += e.cash;
    if (e.skillChance) b.skillChance += e.skillChance;
    if (e.scoreBonus) b.scoreBonus += e.scoreBonus;
    if (e.threeScoreBonus) b.threeScoreBonus += e.threeScoreBonus;
    if (e.threeCash) b.threeCash += e.threeCash;
    if (e.eliteBonus) b.eliteBonus += e.eliteBonus;
    if (e.speedBonus) b.speedBonus += e.speedBonus;
    if (e.keepStreakChance) b.keepStreakChance = Math.min(0.85, b.keepStreakChance + e.keepStreakChance);
    if (e.gearDropBonus) b.gearDropBonus += e.gearDropBonus;
    if (e.hitBonus) b.hitBonus += e.hitBonus;
  }
  return b;
}

function getSingleLevelCost(playerId, level) {
  const g = getEffectiveGrade(playerId);
  const f = 1 + g.rank * 0.22;
  return Math.round(95 * Math.pow(1.26, level - 1) * f);
}

// UNCAPPED: Every player can upgrade forever!
function getBulkLevelPlan(playerId) {
  const owned = state.roster[playerId];
  if (state.upgradeMult === '1') {
    const cost = getSingleLevelCost(playerId, owned.level);
    return { levels: 1, cost, affordable: state.cash >= cost };
  }
  if (state.upgradeMult === '5') {
    let cost = 0;
    for (let i = 0; i < 5; i++) cost += getSingleLevelCost(playerId, owned.level + i);
    return { levels: 5, cost, affordable: state.cash >= cost };
  }
  let budget = state.cash, levels = 0, cost = 0;
  while (levels < 50) {
    const nc = getSingleLevelCost(playerId, owned.level + levels);
    if (budget < nc) break;
    budget -= nc; cost += nc; levels += 1;
  }
  if (levels === 0) return { levels: 1, cost: getSingleLevelCost(playerId, owned.level), affordable: false };
  return { levels, cost, affordable: true };
}

function getPlayerStats(playerId, includeGlobal = true, previewLevel = null) {
  const p = PLAYER_MAP[playerId];
  const owned = state.roster[playerId] || makeRosterEntry();
  const gObj = getEffectiveGrade(playerId);
  const perLv = Math.max(1, Math.round(gObj.lvGrowth * (p.base / 50)));
  const cb = includeGlobal ? getComboBonuses() : { powerPct: 0 };
  const codex = includeGlobal ? getCodexStats() : { powerPct: 0 };

  // Uncapped base Power (scales infinitely with level + Rebirth, Codex, Rings & Grassroots Awakening!)
  const rebirthMult = includeGlobal ? 1 + (state.rebirthPowerBonus || 0) : 1;
  const ringBonus = includeGlobal ? (state.hallOfFame?.rings || 0) * 0.08 : 0;
  const awakenLv = p.era === 'original' ? Math.max(0, Math.min(4, Number(state.awakenLevels?.[playerId]) || 0)) : 0;
  const awakenBonus = awakenLv > 0 ? (ORIGINAL_AWAKEN_STAGES[awakenLv - 1]?.powerBonus || 0) : 0;
  const grassrootsChampBonus = (includeGlobal && p.era === 'original' && state.hallOfFame?.grassrootsChampion) ? 0.50 : 0;
  const effLv = previewLevel != null ? Math.max(1, previewLevel) : owned.level;
  const rawBase = p.base * gObj.baseMult + (effLv - 1) * perLv;
  const basePower = Math.round(rawBase * (1 + cb.powerPct + codex.powerPct + ringBonus) * (1 + awakenBonus + grassrootsChampBonus) * rebirthMult);

  const gearUnlocked = basePower >= GEAR_UNLOCK_POWER;
  const gb = gearUnlocked
    ? getPlayerGearBonuses(playerId)
    : { flatPower: 0, pct: { powerPct: 0, threeCash: 0, ruleBoost: 0, eliteBonus: 0, teamPowerPct: 0, teamHit: 0, teamSkill: 0, gearDropBonus: 0 }, rules: {}, activeSets: [], zoneSeries: null, bestSetSeries: null, bestSetCount: 0 };

  const power = Math.round((basePower + gb.flatPower) * (1 + (gb.pct.powerPct || 0)));

  return {
    power,
    basePower,
    perLv,
    gearUnlocked,
    gradeObj: gObj,
    rules: gb.rules,
    pct: gb.pct,
    activeSets: gb.activeSets,
    zoneSeries: gb.zoneSeries,
    bestSetSeries: gb.bestSetSeries,
    bestSetCount: gb.bestSetCount || 0,
  };
}

// ================= v2.8.0 DAILY SIGN-IN, TASKS, TACTICS & STAMINA =================
function getTodayKey() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getYesterdayKey() {
  const d = new Date(Date.now() - 86400000);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function ensureDailyFresh() {
  const today = getTodayKey();
  if (!state.daily || state.daily.date !== today) {
    state.daily = {
      date: today,
      stats: { shotsMade: 0, stagesCleared: 0, pulls: 0, clutchUsed: 0, crafts: 0 },
      claimedTasks: [],
      claimedChests: [],
      offlineDoubleDate: state.daily?.offlineDoubleDate === today ? today : '',
      minigamePlays: 0,
    };
  }
  if (!state.signin) state.signin = { streak: 0, lastDate: '' };
}

function recordDailyStat(key, delta = 1) {
  ensureDailyFresh();
  state.daily.stats[key] = (state.daily.stats[key] || 0) + delta;
}

function getDailyActivity() {
  ensureDailyFresh();
  let act = 0;
  for (const t of DAILY_TASKS) {
    if (state.daily.claimedTasks.includes(t.id)) act += t.act;
  }
  return act;
}

function canClaimSignInToday() {
  ensureDailyFresh();
  return state.signin.lastDate !== getTodayKey();
}

function getNextSignInDayIndex() {
  ensureDailyFresh();
  const today = getTodayKey();
  const yesterday = getYesterdayKey();
  if (state.signin.lastDate === today) return Math.max(0, (state.signin.streak - 1) % 7);
  if (state.signin.lastDate === yesterday) return state.signin.streak % 7;
  return 0;
}

function hasAnyDailyRewardReady() {
  ensureDailyFresh();
  if (canClaimSignInToday()) return true;
  for (const t of DAILY_TASKS) {
    if (!state.daily.claimedTasks.includes(t.id) && (state.daily.stats[t.statKey] || 0) >= t.target) return true;
  }
  const act = getDailyActivity();
  for (const ch of DAILY_CHESTS) {
    if (!state.daily.claimedChests.includes(ch.id) && act >= ch.needAct) return true;
  }
  return false;
}

function grantGuaranteedSStar() {
  const sPool = PLAYERS.filter(p => p.grade === 'S');
  const unowned = sPool.filter(p => !state.roster[p.id]);
  const pickFrom = unowned.length > 0 ? unowned : sPool;
  const player = pickFrom[Math.floor(Math.random() * pickFrom.length)];
  markCodexUnlocked(player.id);
  if (!state.roster[player.id]) {
    state.roster[player.id] = makeRosterEntry();
  } else {
    state.dupCards[player.id] = (state.dupCards[player.id] || 0) + 1;
  }
  return player;
}

function claimDailySignIn() {
  ensureDailyFresh();
  const today = getTodayKey();
  if (state.signin.lastDate === today) { showToast('今日已签到，明天继续来领！'); return; }
  const idx = getNextSignInDayIndex();
  const rw = DAILY_SIGNIN_REWARDS[idx];
  state.signin.streak = idx + 1;
  state.signin.lastDate = today;

  if (rw.cash) state.cash += rw.cash;
  if (rw.tickets) state.freeTickets = (state.freeTickets || 0) + rw.tickets;
  for (let i = 0; i < (rw.gear || 0); i++) dropRareGearCard(state.stage, true, true);
  let sStar = null;
  if (rw.guaranteedS) sStar = grantGuaranteedSStar();

  sound.playWin();
  saveState();
  renderDailyModal();
  renderAllPanels();
  showToast(sStar ? `🌟 第7天签到必得 S 超巨：【${sStar.name}】！` : `🎁 第 ${rw.day} 天签到成功：${rw.label}！`);
}

function claimDailyTask(taskId) {
  ensureDailyFresh();
  const t = DAILY_TASKS.find(x => x.id === taskId);
  if (!t || state.daily.claimedTasks.includes(t.id)) return;
  if ((state.daily.stats[t.statKey] || 0) < t.target) return;
  state.daily.claimedTasks.push(t.id);
  if (t.cash) state.cash += t.cash;
  if (t.tickets) state.freeTickets = (state.freeTickets || 0) + t.tickets;
  sound.playWin();
  saveState();
  renderDailyModal();
  renderAllPanels();
  showToast(`🎁 领取每日任务：${t.rewardText}（+${t.act}活跃）`);
}

function claimDailyChest(chestId) {
  ensureDailyFresh();
  const ch = DAILY_CHESTS.find(x => x.id === chestId);
  if (!ch || state.daily.claimedChests.includes(ch.id)) return;
  if (getDailyActivity() < ch.needAct) return;
  state.daily.claimedChests.push(ch.id);
  if (ch.cash) state.cash += ch.cash;
  if (ch.tickets) state.freeTickets = (state.freeTickets || 0) + ch.tickets;
  for (let i = 0; i < (ch.gear || 0); i++) dropRareGearCard(state.stage + (ch.highGear ? 15 : 0), Boolean(ch.highGear), true);
  sound.playSSExplosion();
  saveState();
  renderDailyModal();
  renderAllPanels();
  showToast(`👑 开启 ${ch.label}宝箱：${ch.rewardText}！`);
}

function renderDailyModal() {
  ensureDailyFresh();
  const canSign = canClaimSignInToday();
  const nextIdx = getNextSignInDayIndex();
  const note = document.getElementById('signin-streak-note');
  if (note) {
    note.textContent = canSign
      ? `今日可领第 ${nextIdx + 1} 天奖励 · 满 7 天必得 S 级超巨！`
      : `已完成第 ${state.signin.streak} 天签到 · 明天再来领下一档！`;
  }
  const grid = document.getElementById('signin-grid');
  if (grid) {
    grid.innerHTML = DAILY_SIGNIN_REWARDS.map((rw, idx) => {
      const claimed = canSign ? idx < nextIdx : idx <= nextIdx;
      const isToday = canSign && idx === nextIdx;
      return `
        <div class="signin-day-card ${rw.day === 7 ? 'day-7' : ''} ${claimed ? 'claimed' : ''} ${isToday ? 'today' : ''}">
          <div class="sd-day">第 ${rw.day} 天</div>
          <div class="sd-icon">${rw.icon}</div>
          <div class="sd-label">${rw.label}</div>
          <div class="sd-status">${claimed ? '✅ 已领' : isToday ? '✨ 今日可领' : '待解锁'}</div>
        </div>
      `;
    }).join('');
  }
  const signBtn = document.getElementById('btn-do-signin');
  if (signBtn) {
    signBtn.disabled = !canSign;
    signBtn.textContent = canSign ? `🎁 立即领取第 ${nextIdx + 1} 天奖励` : '✅ 今日已签到';
  }

  const act = getDailyActivity();
  const actBox = document.getElementById('daily-act-box');
  if (actBox) {
    actBox.innerHTML = `
      <div class="daily-act-head"><span>🔥 今日活跃度</span><span>${act} / 100</span></div>
      <div class="pity-bar-track"><div class="pity-bar-fill" style="width:${Math.min(100, act)}%"></div></div>
      <div class="daily-chests-row">
        ${DAILY_CHESTS.map(ch => {
          const claimed = state.daily.claimedChests.includes(ch.id);
          const ready = !claimed && act >= ch.needAct;
          return `<button type="button" class="daily-chest-btn ${ready ? 'ready' : ''} ${claimed ? 'claimed' : ''}" data-chest="${ch.id}" ${ready ? '' : 'disabled'}>
            <span>${ch.icon} ${ch.label}</span>
            <span style="font-size:9.5px;color:${claimed ? '#4ade80' : '#fde047'}">${claimed ? '已领取' : ch.rewardText}</span>
          </button>`;
        }).join('')}
      </div>
    `;
    actBox.querySelectorAll('[data-chest]').forEach(btn => {
      btn.addEventListener('click', () => claimDailyChest(btn.dataset.chest));
    });
  }

  const taskList = document.getElementById('daily-task-list');
  if (taskList) {
    taskList.innerHTML = DAILY_TASKS.map(t => {
      const cur = Math.min(t.target, state.daily.stats[t.statKey] || 0);
      const claimed = state.daily.claimedTasks.includes(t.id);
      const ready = !claimed && cur >= t.target;
      return `
        <div class="daily-task-row">
          <div class="dt-left">
            <div class="dt-title">${t.icon} ${t.text}</div>
            <div class="dt-sub">进度 ${cur} / ${t.target} · 奖励 ${t.rewardText} + ${t.act}活跃</div>
          </div>
          <button type="button" class="card-btn ${ready ? 'lvlup' : 'shard-info'}" data-task="${t.id}" ${ready ? '' : 'disabled'}>
            ${claimed ? '✅ 已领' : ready ? '🎁 领取' : `${cur}/${t.target}`}
          </button>
        </div>
      `;
    }).join('');
    taskList.querySelectorAll('[data-task]').forEach(btn => {
      btn.addEventListener('click', () => claimDailyTask(btn.dataset.task));
    });
  }
}

function openDailyModal(tab = 'signin') {
  sound.playClick();
  ensureDailyFresh();
  const autoTab = tab === 'auto' ? (canClaimSignInToday() ? 'signin' : 'tasks') : tab;
  document.querySelectorAll('#daily-subtabs .subtab-btn').forEach(b => b.classList.toggle('active', b.dataset.dsub === autoTab));
  document.querySelectorAll('#daily-modal .daily-pane').forEach(p => p.classList.toggle('active', p.id === `dpane-${autoTab}`));
  renderDailyModal();
  document.getElementById('daily-modal').classList.remove('hidden');
}

// ================= ROGUELIKE TACTIC CARDS =================
const TACTIC_MAP = Object.fromEntries(TACTIC_CARDS.map(c => [c.id, c]));

function getTacticBonuses(cards = state.activeTactics) {
  const b = {
    threeProb: 0, threeScore: 0, dunkScore: 0, dunkExtraStreak: 0,
    hitDelta: 0, speedBonus: 0, hotScoreBonus: 0, aceSkill: 0, aceScore: 0,
    clutchDur: 0, clutchChargeMult: 0, cashMult: 0, threeCash: 0,
    keepStreak: 0, eliteScore: 0, teamPowerPct: 0,
    staminaDrainMult: 0, staminaRecovMult: 0, buzzerBeater: false,
    skillChance: 0, ruleBoost: 0,
  };
  for (const item of cards) {
    const card = TACTIC_MAP[item.id];
    if (!card || !card.effect) continue;
    const lv = item.level >= 2 ? 2 : 1;
    const mult = lv >= 2 ? 1.8 : 1;
    const e = card.effect;
    if (e.threeProb) b.threeProb += e.threeProb * mult;
    if (e.threeScore) b.threeScore += e.threeScore * mult;
    if (e.dunkScore) b.dunkScore += e.dunkScore * mult;
    if (e.dunkExtraStreak) b.dunkExtraStreak += e.dunkExtraStreak * lv;
    if (e.hitDelta) b.hitDelta += e.hitDelta * (e.hitDelta > 0 ? mult : 1);
    if (e.speedBonus) b.speedBonus += e.speedBonus * mult;
    if (e.hotScoreBonus) b.hotScoreBonus += e.hotScoreBonus * mult;
    if (e.aceSkill) b.aceSkill += e.aceSkill * mult;
    if (e.aceScore) b.aceScore += e.aceScore * mult;
    if (e.clutchDur) b.clutchDur += e.clutchDur * mult;
    if (e.clutchChargeMult) b.clutchChargeMult += e.clutchChargeMult * mult;
    if (e.cashMult) b.cashMult += e.cashMult * mult;
    if (e.threeCash) b.threeCash += e.threeCash * mult;
    if (e.keepStreak) b.keepStreak = Math.min(0.75, b.keepStreak + e.keepStreak * mult);
    if (e.eliteScore) b.eliteScore += e.eliteScore * mult;
    if (e.teamPowerPct) b.teamPowerPct += e.teamPowerPct * mult;
    if (e.staminaDrainMult) b.staminaDrainMult = Math.max(-0.7, b.staminaDrainMult + e.staminaDrainMult * mult);
    if (e.staminaRecovMult) b.staminaRecovMult += e.staminaRecovMult * mult;
    if (e.buzzerBeater) b.buzzerBeater = true;
    if (e.skillChance) b.skillChance += e.skillChance * mult;
    if (e.ruleBoost) b.ruleBoost += e.ruleBoost * mult;
  }
  return b;
}

let draftCards = [];
let draftPlan = '';
let cardOrder = [];

function recommendTactics(plan) {
  const boss = getEliteBoss(Math.ceil(state.stage / 10) * 10);
  const shooters = POSITIONS.filter(pos => PLAYER_MAP[state.lineup[pos]].style === 'three').length;
  const outside = shooters >= 2;
  const attack = outside ? 'tc_run_gun' : 'tc_paint_king';
  const core = ['tc_fast_break', 'tc_team_ball', 'tc_laser_aim'];
  if (plan === 'farm') return {
    cards: [...core, 'tc_stamina_pro', 'tc_cash_printer', outside ? 'tc_run_gun' : 'tc_hot_killer'],
    tip: '提高进球和过关收益，减少首发体力消耗，适合长时间挂机。',
  };
  if (plan === 'push') return {
    cards: [...core, 'tc_hero_ball', attack, outside ? 'tc_gambler_3' : 'tc_hot_killer'],
    tip: outside ? `首发有 ${shooters} 名外线手，增加三分出手和得分，注意命中率下降。`
      : '外线手较少，用扣篮积累连击，再靠滚烫杀手提高得分。',
  };
  const counter = boss.threeMult > 1 ? 'tc_run_gun' : boss.dunkMult > 1 ? 'tc_paint_king'
    : boss.clutchSplit ? 'tc_clutch_gene' : 'tc_legend_aura';
  return {
    cards: [...core, 'tc_boss_slayer', 'tc_buzzer_beater', counter],
    tip: `用「${TACTIC_MAP[counter].name}」应对本关限制，${boss.clutchSplit ? '留到后半场开启关键时刻。' : '最后 8 秒由「读秒绝杀」保证命中。'}`,
  };
}

function draftCard(id) {
  return state.activeTactics.find(card => card.id === id) || { id, level: 1 };
}

function renderTacticModal(sortSelected = false) {
  const ids = new Set(draftCards.map(c => c.id));
  const elite = Math.ceil(state.stage / 10) * 10;
  const boss = getEliteBoss(elite);
  document.getElementById('tactic-modal-title').textContent = `战术板 · ${ids.size}/${MAX_ACTIVE_TACTICS}　比赛暂停`;
  document.getElementById('coach-match').textContent = `第 ${elite} 关 · ${boss.name}　${boss.modTag.split('：').pop()}`;
  document.querySelectorAll('[data-plan]').forEach(btn => btn.setAttribute('aria-pressed', btn.dataset.plan === draftPlan));
  document.getElementById('coach-tip').textContent = draftPlan ? recommendTactics(draftPlan).tip : '点击上方方案预览，或点卡片自由搭配。关闭不保存。';
  const effects = getTacticBonuses(draftCards);
  const fields = { hitDelta: '基础命中', speedBonus: '出手速度', cashMult: '基础收益', eliteScore: '精英得分' };
  document.getElementById('coach-effects').innerHTML = Object.entries(fields).map(([key, title]) => {
    const pct = Math.round(100 * effects[key]);
    return `<span>${title}<b class="${pct < 0 ? 'penalty' : ''}">${pct > 0 ? '+' : ''}${pct}%</b></span>`;
  }).join('');
  const grid = document.getElementById('tactic-choices-grid');
  if (sortSelected) {
    cardOrder = [...TACTIC_CARDS].sort((a, b) => Number(ids.has(b.id)) - Number(ids.has(a.id)));
    grid.scrollTop = 0;
  }
  grid.innerHTML = cardOrder.map(c => {
    const equipped = ids.has(c.id);
    return `<button type="button" class="tactic-choice-card ${equipped ? 'equipped' : ''}" data-tactic="${c.id}" aria-pressed="${equipped}">
      <span class="tc-icon">${c.icon}</span>
      <span class="tc-body">
        <span class="tc-head"><span class="tc-name">${c.name}</span>
          <span class="tc-tag ${equipped ? 'eq-lit' : ''}">${equipped ? '✓ 已选' : c.tag}${draftCard(c.id).level >= 2 ? ' Lv.2' : ''}</span>
        </span>
        <span class="tc-desc">${c.desc}</span>
      </span>
    </button>`;
  }).join('');
  document.getElementById('btn-use-tactic').textContent = `应用 ${ids.size} 张并继续`;
}

function openTacticModal() {
  sound.playClick();
  draftCards = [...state.activeTactics];
  draftPlan = '';
  renderTacticModal(true);
  document.getElementById('tactic-modal').classList.remove('hidden');
}

function bindTactics() {
  document.getElementById('coach-plans').onclick = e => {
    const plan = e.target.closest('[data-plan]')?.dataset.plan;
    if (!plan) return;
    draftPlan = plan;
    draftCards = recommendTactics(plan).cards.map(draftCard);
    renderTacticModal(true);
  };
  document.getElementById('tactic-choices-grid').onclick = e => {
    const id = e.target.closest('[data-tactic]')?.dataset.tactic;
    if (!id) return;
    const index = draftCards.findIndex(card => card.id === id);
    if (index >= 0) draftCards.splice(index, 1);
    else if (draftCards.length >= MAX_ACTIVE_TACTICS) return showToast('已选满 6 张，请先取消一张');
    else draftCards.push(draftCard(id));
    draftPlan = '';
    sound.playClick();
    renderTacticModal();
  };
  document.getElementById('btn-undo-tactic').onclick = openTacticModal;
  document.getElementById('btn-use-tactic').onclick = () => {
    state.activeTactics = draftCards;
    document.getElementById('tactic-modal').classList.add('hidden');
    sound.playUpgrade();
    saveState();
    renderAllPanels();
    showToast(`已应用 ${state.activeTactics.length} 张战术卡`);
  };
}

// ================= STAMINA & AUTO-ROTATION =================
function getPlayerStamina(playerId) {
  if (!state.stamina) state.stamina = {};
  const v = state.stamina[playerId];
  return typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(100, v)) : 100;
}

function setPlayerStamina(playerId, val) {
  if (!state.stamina) state.stamina = {};
  state.stamina[playerId] = Math.max(0, Math.min(100, val));
}

function getStaminaModifiers(stamina) {
  if (stamina >= 50) return { status: 'ok', hitDelta: 0, scoreMult: 1.0, label: '充沛' };
  if (stamina >= 20) return { status: 'warn', hitDelta: -0.06, scoreMult: 0.90, label: '疲惫' };
  return { status: 'low', hitDelta: -0.14, scoreMult: 0.78, label: '透支' };
}

function tryAutoRotatePosition(pos, forceFreshReturn = false) {
  if (!state.autoRotate || state.lockedPositions?.[pos]) return false;
  const curId = state.lineup[pos];
  const curStam = getPlayerStamina(curId);
  const curPower = getPlayerStats(curId, true).power;
  const bench = Object.keys(state.roster)
    .filter(id => id !== curId && PLAYER_MAP[id]?.pos === pos)
    .map(id => ({ id, stamina: getPlayerStamina(id), power: getPlayerStats(id, true).power }));
  if (bench.length === 0) return false;

  if (!forceFreshReturn && curStam < 25) {
    const fresh = bench.filter(b => b.stamina >= 68).sort((a, b) => b.power - a.power);
    if (fresh.length > 0) {
      state.lineup[pos] = fresh[0].id;
      const np = PLAYER_MAP[fresh[0].id];
      spawnPopup(HOOP_X, HOOP_Y + 42, `🔄 轮换 ${np.name}↑`, '#38bdf8');
      renderStartingFiveStrip();
      renderRosterList();
      return true;
    }
  } else if (forceFreshReturn) {
    const strongerRested = bench
      .filter(b => b.stamina >= 85 && b.power > curPower * 1.02)
      .sort((a, b) => b.power - a.power);
    if (strongerRested.length > 0 && curStam < 85) {
      state.lineup[pos] = strongerRested[0].id;
      const np = PLAYER_MAP[strongerRested[0].id];
      spawnPopup(HOOP_X, HOOP_Y + 42, `🔄 主力回归 ${np.name}`, '#4ade80');
      renderStartingFiveStrip();
      renderRosterList();
      return true;
    }
  }
  return false;
}

function tickBenchStaminaRecovery(dt) {
  const tb = getTacticBonuses();
  const rate = 4.5 * (1 + (tb.staminaRecovMult || 0));
  const onCourt = new Set(Object.values(state.lineup));
  for (const id of Object.keys(state.roster)) {
    if (!onCourt.has(id)) {
      const cur = getPlayerStamina(id);
      if (cur < 100) setPlayerStamina(id, cur + rate * dt);
    }
  }
  if (state.autoRotate) {
    for (const pos of POSITIONS) {
      tryAutoRotatePosition(pos, true);
    }
  }
  // Lightweight live stamina bar update on starter strip (no DOM rebuild)
  document.querySelectorAll('#starting-five-strip .mini-stamina-fill[data-pid]').forEach(el => {
    const st = getPlayerStamina(el.dataset.pid);
    const mod = getStaminaModifiers(st);
    el.style.width = `${Math.round(st)}%`;
    el.className = `mini-stamina-fill st-${mod.status}`;
    el.parentElement.title = `体力 ${Math.round(st)}% (${mod.label})`;
  });
  document.querySelectorAll('#roster-list .roster-stamina-pill[data-pid]').forEach(el => {
    const stamina = Math.round(getPlayerStamina(el.dataset.pid));
    if (el.textContent === `🔋${stamina}%`) return;
    el.textContent = `🔋${stamina}%`;
    el.className = `roster-stamina-pill st-${getStaminaModifiers(stamina).status}`;
  });
}

// ================= v2.9.0 NBA 30-TEAM MATCHUP, LINEUP SYSTEMS & 3-POINT CONTEST =================
function getStageOpponent(stageNum) {
  if (stageNum % 10 === 0) return null;
  const idx = (stageNum - 1) % OPPONENT_TEAMS.length;
  return OPPONENT_TEAMS[idx] || OPPONENT_TEAMS[0];
}

function getLineupSystemBonuses(members) {
  const b = {
    activeSystems: [],
    teamPowerPct: 0, threeScore: 0, dunkScore: 0, speedBonus: 0,
    hitDelta: 0, keepStreak: 0, cashMult: 0, skillChance: 0, eliteScore: 0,
  };
  for (const sys of LINEUP_SYSTEMS) {
    if (!sys.check(members)) continue;
    b.activeSystems.push(sys);
    const e = sys.effect || {};
    if (e.teamPowerPct) b.teamPowerPct += e.teamPowerPct;
    if (e.threeScore) b.threeScore += e.threeScore;
    if (e.dunkScore) b.dunkScore += e.dunkScore;
    if (e.speedBonus) b.speedBonus += e.speedBonus;
    if (e.hitDelta) b.hitDelta += e.hitDelta;
    if (e.keepStreak) b.keepStreak = Math.min(0.65, b.keepStreak + e.keepStreak);
    if (e.cashMult) b.cashMult += e.cashMult;
    if (e.skillChance) b.skillChance += e.skillChance;
    if (e.eliteScore) b.eliteScore += e.eliteScore;
  }
  return b;
}

const MG_MAX_DAILY = 3;
const MG_TOTAL_BALLS = 15;
const mgState = {
  running: false,
  finished: false,
  ballIdx: 0,
  score: 0,
  perfectStreak: 0,
  results: [],
  needlePos: 50,
  needleDir: 1,
  needleSpeed: 88,
  rafId: null,
  lastTs: 0,
};

function getMinigameTriesLeft() {
  ensureDailyFresh();
  return Math.max(0, MG_MAX_DAILY - (state.daily.minigamePlays || 0));
}

function renderMinigameUI() {
  const triesLeft = getMinigameTriesLeft();
  const sEl = document.getElementById('mg-score');
  const bEl = document.getElementById('mg-ball-idx');
  const tEl = document.getElementById('mg-tries-left');
  const bestEl = document.getElementById('mg-best-score');
  if (sEl) sEl.textContent = mgState.score;
  if (bEl) bEl.textContent = `${mgState.ballIdx} / ${MG_TOTAL_BALLS}`;
  if (tEl) tEl.textContent = `${triesLeft} / ${MG_MAX_DAILY}`;
  if (bestEl) bestEl.textContent = state.threePtBest || 0;

  const rack = document.getElementById('mg-rack-row');
  if (rack) {
    rack.innerHTML = Array.from({ length: MG_TOTAL_BALLS }, (_, i) => {
      const isMoney = (i + 1) % 3 === 0;
      const res = mgState.results[i];
      const cls = [
        'mg-ball-dot',
        isMoney ? 'money' : '',
        mgState.running && i === mgState.ballIdx ? 'active' : '',
        res === 'hit' ? 'hit' : res === 'miss' ? 'miss' : '',
      ].filter(Boolean).join(' ');
      return `<div class="${cls}" title="${isMoney ? '🌟 2分花球' : '普通球 1分'}"></div>`;
    }).join('');
  }

  const btn = document.getElementById('btn-mg-action');
  if (btn) {
    if (mgState.running) {
      const isMoney = (mgState.ballIdx + 1) % 3 === 0;
      btn.disabled = false;
      btn.textContent = isMoney ? '🌟 花球出手！（2分 · 空格）' : '🏀 立即出手！（空格）';
    } else if (triesLeft > 0) {
      btn.disabled = false;
      btn.textContent = mgState.finished ? `🏀 再来一局（剩余 ${triesLeft} 次）` : `🏀 开始三分大赛（剩余 ${triesLeft} 次）`;
    } else {
      btn.disabled = true;
      btn.textContent = '✅ 今日 3 次已用完，明天再来！';
    }
  }
}

function stepMinigameAnim(ts) {
  if (!mgState.running) return;
  const dt = mgState.lastTs ? Math.min(0.05, (ts - mgState.lastTs) / 1000) : 0.016;
  mgState.lastTs = ts;
  mgState.needlePos += mgState.needleDir * mgState.needleSpeed * dt;
  if (mgState.needlePos >= 98) { mgState.needlePos = 98; mgState.needleDir = -1; }
  else if (mgState.needlePos <= 2) { mgState.needlePos = 2; mgState.needleDir = 1; }
  const needle = document.getElementById('mg-needle');
  if (needle) needle.style.left = `${mgState.needlePos}%`;
  mgState.rafId = requestAnimationFrame(stepMinigameAnim);
}

function startMinigameRound() {
  if (mgState.running) return;
  if (getMinigameTriesLeft() <= 0) { showToast('今日三分大赛次数已用完，明天零点刷新！'); return; }
  ensureDailyFresh();
  state.daily.minigamePlays = (state.daily.minigamePlays || 0) + 1;
  saveState();

  mgState.running = true;
  mgState.finished = false;
  mgState.ballIdx = 0;
  mgState.score = 0;
  mgState.perfectStreak = 0;
  mgState.results = [];
  mgState.needlePos = 10;
  mgState.needleDir = 1;
  mgState.needleSpeed = 92;
  mgState.lastTs = 0;

  const resBox = document.getElementById('mg-result-box');
  if (resBox) resBox.classList.add('hidden');
  const fb = document.getElementById('mg-feedback');
  if (fb) fb.textContent = '🔥 开始！瞄准中间绿色 PERFECT 区域出手！';
  sound.playClick();
  renderMinigameUI();
  updateHUD();
  mgState.rafId = requestAnimationFrame(stepMinigameAnim);
}

function shootMinigameBall() {
  if (!mgState.running) return;
  const pos = mgState.needlePos;
  const isMoney = (mgState.ballIdx + 1) % 3 === 0;
  const ptsVal = isMoney ? 2 : 1;
  const fb = document.getElementById('mg-feedback');

  let made = false;
  let gradeTxt = '';
  if (pos >= 42 && pos <= 58) {
    made = true;
    mgState.perfectStreak += 1;
    gradeTxt = isMoney
      ? `🌟 PERFECT 花球空心！+${ptsVal}分（${mgState.perfectStreak}连完美）`
      : `🔥 PERFECT 完美出手！+${ptsVal}分`;
    sound.playDunk();
  } else if (pos >= 26 && pos <= 74) {
    made = Math.random() < 0.78;
    mgState.perfectStreak = 0;
    gradeTxt = made
      ? `🏀 GOOD 命中！+${ptsVal}分`
      : `💨 差一点点！擦筐而出`;
    if (made) sound.playSwish(true);
    else sound.playBlock();
  } else {
    made = false;
    mgState.perfectStreak = 0;
    gradeTxt = `🧱 出手偏了！打铁！`;
    sound.playBlock();
  }

  if (made) {
    mgState.score += ptsVal;
    mgState.results.push('hit');
    recordDailyStat('shotsMade', 1);
  } else {
    mgState.results.push('miss');
  }

  if (fb) fb.textContent = gradeTxt;
  mgState.ballIdx += 1;
  // Slightly ramp needle speed as contest heats up
  mgState.needleSpeed = Math.min(162, 92 + mgState.ballIdx * 4.5);

  if (mgState.ballIdx >= MG_TOTAL_BALLS) {
    finishMinigameRound();
  } else {
    renderMinigameUI();
  }
}

function finishMinigameRound() {
  mgState.running = false;
  mgState.finished = true;
  if (mgState.rafId) { cancelAnimationFrame(mgState.rafId); mgState.rafId = null; }

  const sc = mgState.score;
  const cfg = getStageConfig(state.stage);
  const stageScale = Math.max(1, cfg.clearBonus / 60);
  let tierName, cashReward, tickets, gearDrop = 0, highGear = false;
  if (sc >= 18) {
    tierName = '🏆 三分大赛总冠军';
    cashReward = Math.round(12000 * stageScale);
    tickets = 8;
    gearDrop = 1;
    highGear = true;
  } else if (sc >= 14) {
    tierName = '🌟 全明星三分王';
    cashReward = Math.round(6500 * stageScale);
    tickets = 5;
    gearDrop = 1;
  } else if (sc >= 8) {
    tierName = '🔥 精准外线射手';
    cashReward = Math.round(3000 * stageScale);
    tickets = 3;
  } else {
    tierName = '🏀 重在参与奖';
    cashReward = Math.round(1200 * stageScale);
    tickets = 1;
  }

  const isNewBest = sc > (state.threePtBest || 0);
  if (isNewBest) state.threePtBest = sc;
  state.cash += cashReward;
  state.freeTickets = (state.freeTickets || 0) + tickets;
  for (let i = 0; i < gearDrop; i++) dropRareGearCard(state.stage + (highGear ? 15 : 0), highGear, true);

  sound.playWin();
  saveState();
  renderMinigameUI();
  renderAllPanels();

  const resBox = document.getElementById('mg-result-box');
  if (resBox) {
    resBox.innerHTML = `
      <div>${tierName} · 本局得分 <b>${sc} / 20</b>${isNewBest ? ' 🆕新纪录!' : ''}</div>
      <div>奖励：💵 +${formatMoney(cashReward)} · 🎟️ 抽卡券 ×${tickets}${gearDrop ? ' · 🛡️ 随机护具×1' : ''}</div>
    `;
    resBox.classList.remove('hidden');
  }
}

function openMinigameModal() {
  sound.playClick();
  ensureDailyFresh();
  renderMinigameUI();
  document.getElementById('minigame-modal').classList.remove('hidden');
}

function closeMinigameModal() {
  if (mgState.running) {
    mgState.running = false;
    if (mgState.rafId) { cancelAnimationFrame(mgState.rafId); mgState.rafId = null; }
  }
  sound.playClick();
  document.getElementById('minigame-modal').classList.add('hidden');
}

function getTeamComputed(substituteId = null, previewLevel = null) {
  const swapPos = substituteId && PLAYER_MAP[substituteId].pos;
  let members = POSITIONS.map(pos => {
    const id = swapPos === pos ? substituteId : state.lineup[pos];
    const stats = getPlayerStats(id, true, swapPos === pos ? previewLevel : null);
    return { id, player: PLAYER_MAP[id], owned: state.roster[id] || makeRosterEntry(), stats };
  });

  // Aggregate team-wide Gear ZONE auras + Roguelike Tactic + Dynamic Lineup System bonuses
  const tb = getTacticBonuses();
  const sysB = getLineupSystemBonuses(members);
  let teamPowerPct = (tb.teamPowerPct || 0) + (sysB.teamPowerPct || 0), teamHit = 0, teamSkill = 0, gearDropBonus = 0, hasDynastyZone = false;
  for (const m of members) {
    const pc = m.stats.pct || {};
    if (pc.teamPowerPct) teamPowerPct += pc.teamPowerPct;
    if (pc.teamHit) teamHit += pc.teamHit;
    if (pc.teamSkill) teamSkill += pc.teamSkill;
    if (pc.gearDropBonus) gearDropBonus += pc.gearDropBonus;
    if (pc.zoneDynasty) hasDynastyZone = true;
  }

  members = members.map(m => {
    const effPower = Math.round(m.stats.power * (1 + teamPowerPct));
    return { ...m, eff: { power: effPower } };
  });

  const power = Math.round(members.reduce((sum, m) => sum + m.eff.power, 0));
  return { members, power, teamPowerPct, teamHit, teamSkill, gearDropBonus, hasDynastyZone, sysB };
}

function getPackTotalCost(pack, mult) {
  return mult === 10 && pack.tenCost ? pack.tenCost : pack.cost * mult;
}

// ================= HALF-COURT 5-PLAYER SINGLE-HOOP SHOOTOUT =================
const canvas = document.getElementById('hoop-canvas');
const hctx = canvas.getContext('2d');

const SHOOTER_SPOTS = [
  { x: 210, y: 134 },
  { x: 64,  y: 112 },
  { x: 356, y: 112 },
  { x: 136, y: 88 },
  { x: 284, y: 88 },
];
const HOOP_X = 210;
const HOOP_Y = 38;

const shootout = {
  score: 0,
  timeLeft: 20,
  pausedTimer: 0,
  nextShooterIdx: 0,
  shotCooldown: 0,
  shotInterval: 0.72,
  streak: 0,
  mambaZoneBonus: 0,
  brickShields: 0,
  makesSinceShield: 0,
  playerJump: [0, 0, 0, 0, 0],
  playerPos: SHOOTER_SPOTS.map((s, i) => ({ x: s.x, y: s.y, driveT: 0, driveFromX: s.x, driveFromY: s.y, phase: i * 1.3 })),
  ballHolder: 0,
  passes: [],
  rimFlex: 0,
  ssrFlash: 0,
  lebronAuraTimer: 0,
  curryThreeStreak: 0,
  wembyShotCount: 0,
  defenders: [
    { x: 178, y: 66, jump: 0 },
    { x: 242, y: 66, jump: 0 },
    { x: 210, y: 90, jump: 0 },
  ],
  balls: [],
  netSwish: 0,
  clutchCharge: 0,
  clutchTimer: 0,
  particles: [],
  popups: [],
  recentCash: [],
  stats: null,
  assist: null,
};

function getHotTier(streak) {
  let tier = HOT_HAND_TIERS[0];
  for (const t of HOT_HAND_TIERS) if (streak >= t.minStreak) tier = t;
  return tier;
}

function getTotalHotMult() { return getHotTier(shootout.streak).mult + shootout.mambaZoneBonus; }

function spawnParticles(x, y, color, count = 10) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2, s = 35 + Math.random() * 95;
    shootout.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 25, life: 0.6, maxLife: 0.6, color, size: 2 + Math.random() * 2.5 });
  }
}

function spawnPopup(x, y, text, color = '#4ade80') {
  if (y === 45) shootout.popups = shootout.popups.filter(p => p.x !== x);
  shootout.popups.push({ x, y, text, color, life: 0.9, maxLife: 0.9 });
}

function shakeCourt() {
  if (state.screenShake === false) return;
  const el = document.getElementById('hoop-stage');
  el.classList.remove('shake');
  void el.offsetWidth;
  el.classList.add('shake');
}

function recordCash(amount) {
  state.cash += amount;
  shootout.recentCash.push({ t: performance.now(), amount });
}

function getIncomePerSec() {
  const now = performance.now();
  shootout.recentCash = shootout.recentCash.filter(e => now - e.t <= 8000);
  return Math.round(shootout.recentCash.reduce((a, b) => a + b.amount, 0) / 8);
}

function dropRareGearCard(stageNum, hasDynastyZone, isEliteReward = false) {
  // Progressively scarcer drop weights from C- (easiest) to S (rarest)
  const stageBoost = Math.min(1.6, 1 + Math.floor((stageNum - 1) / 10) * 0.12);
  const weights = GEAR_QUALITIES.map((q, idx) => {
    let w = q.weight;
    if (idx >= 5) w *= stageBoost;
    if (hasDynastyZone && idx >= 6) w *= 1.35;
    return w;
  });
  const totalW = weights.reduce((a, b) => a + b, 0);
  let r = Math.random() * totalW, tier = 0;
  for (let i = 0; i < weights.length; i++) {
    r -= weights[i];
    if (r <= 0) { tier = i; break; }
  }

  // Dropped gear is always plain (un-affixed); affixes (水花 / 铁血 / 曼巴) are rolled via 装备打造!
  const slotId = GEAR_SLOTS[Math.floor(Math.random() * GEAR_SLOTS.length)].id;
  const card = { uid: nextUid(), seriesId: 'plain', slotId, tier };
  state.gearBag.push(card);
  state.stats.gearDropped = (state.stats.gearDropped || 0) + 1;

  const q = GEAR_QUALITIES[tier];
  const gm = getGearDisplayMeta(card);
  sound.playReveal(q.sound || 'rare');
  const prefix = isEliteReward ? '👑 精英关战利品！' : '🌟 掉落护具！';
  showToast(`${prefix}【${q.id}】${gm.name}（去护具打造可出词条）`);
  renderGearTab();
}

function fireNextPlayerShot(forcedIdx = null, isAssistBonus = false) {
  const team = getTeamComputed();
  const cfg = getStageConfig(state.stage);
  const combo = getComboBonuses();
  const tb = getTacticBonuses();
  const sysB = team.sysB || {};
  const opp = getStageOpponent(state.stage);

  const prevHolder = shootout.ballHolder;
  const idx = forcedIdx != null ? (forcedIdx % 5) : (shootout.nextShooterIdx % 5);
  if (forcedIdx == null) shootout.nextShooterIdx = (shootout.nextShooterIdx + 1) % 5;
  shootout.ballHolder = idx;

  const actor = team.members[idx];
  const pState = shootout.playerPos[idx] || { x: SHOOTER_SPOTS[idx].x, y: SHOOTER_SPOTS[idx].y };
  const prevPos = shootout.playerPos[prevHolder] || SHOOTER_SPOTS[prevHolder] || pState;
  const rules = actor.stats.rules || {};
  const ruleBoost = (actor.stats.pct?.ruleBoost || 0) + (tb.ruleBoost || 0);

  // Visual pass arc from previous ball handler to current shooter
  if (prevHolder !== idx) {
    shootout.passes.push({
      sx: prevPos.x, sy: prevPos.y - 10,
      ex: pState.x, ey: pState.y - 10,
      t: 0, dur: 0.18,
      color: isAssistBonus ? '#fde047' : '#fb923c',
    });
  }

  // Stamina drain & fatigue modifier (skip drain on Jokic free assist bonus!)
  const actorStamina = getPlayerStamina(actor.id);
  const stMod = getStaminaModifiers(actorStamina);
  if (!isAssistBonus) {
    const drain = Math.max(1.0, 3.0 * (1 + (tb.staminaDrainMult || 0)));
    setPlayerStamina(actor.id, actorStamina - drain);
    if (getPlayerStamina(actor.id) < 25) tryAutoRotatePosition(actor.player.pos, false);
  }

  // Signature passive: 老霍 (sg_hxy) charges team Clutch Time +6% on every shot
  if (actor.id === 'sg_hxy' && shootout.clutchTimer <= 0) {
    shootout.clutchCharge = Math.min(100, shootout.clutchCharge + 6);
  }
  // Signature passive: 文班亚马 (c_wemby) generates +1 free brick shield every 3 shots
  if (actor.id === 'c_wemby') {
    shootout.wembyShotCount = (shootout.wembyShotCount || 0) + 1;
    if (shootout.wembyShotCount >= 3) {
      shootout.wembyShotCount = 0;
      if (shootout.brickShields < 4) {
        shootout.brickShields += 1;
        spawnPopup(pState.x, pState.y - 26, '👽长臂护盾+1', '#38bdf8');
      }
    }
  }

  const aceMember = [...team.members].sort((a, b) => b.eff.power - a.eff.power)[0];
  const isAce = aceMember && aceMember.id === actor.id;

  let threeProb = actor.player.style === 'three' ? 0.78 : actor.player.style === 'dunk' ? 0.22 : 0.50;
  if (rules.force_three) threeProb = Math.max(threeProb, 0.85);
  if (tb.threeProb) threeProb = Math.max(0.1, Math.min(0.95, threeProb + tb.threeProb));
  const shotType = Math.random() < threeProb ? 'three' : 'dunk';

  // Animate jump shot OR rim-attacking dunk drive!
  if (shotType === 'dunk') {
    pState.driveFromX = pState.x;
    pState.driveFromY = pState.y;
    pState.driveT = 1.0;
  } else {
    shootout.playerJump[idx] = 1.0;
  }
  if (cfg.isBoss && shootout.defenders) {
    shootout.defenders.forEach(d => { if (Math.random() < 0.65) d.jump = 0.85; });
  }

  // Signature checks
  const isMjGodMode = actor.id === 'sg_mj' && shootout.streak >= 5;
  const isKobeMambaTime = actor.id === 'sg_kobe' && cfg.isBoss && shootout.timeLeft <= 5;
  const isKdIgnorePen = actor.id === 'sf_kd';
  const lebronAuraActive = shootout.lebronAuraTimer > 0;

  const pressure = Math.min(0.15, shootout.streak * 0.009);
  const powerAcc = Math.min(0.22, Math.log2(1 + actor.eff.power / 40) * 0.042);
  const rawBossHit = cfg.isBoss && cfg.boss ? (cfg.boss.hitDelta || 0) : 0;
  const effBossHit = isKdIgnorePen ? Math.max(0, rawBossHit) : rawBossHit;
  const effStamHit = isKdIgnorePen ? Math.max(0, stMod.hitDelta) : stMod.hitDelta;
  let hitChance = 0.64 + powerAcc + (combo.hitBonus || 0) + (team.teamHit || 0) + (tb.hitDelta || 0) + (sysB.hitDelta || 0) + effStamHit + effBossHit + (lebronAuraActive ? 0.08 : 0) - pressure;

  const isClutch = shootout.clutchTimer > 0;
  const isBuzzer = Boolean(tb.buzzerBeater && cfg.isBoss && shootout.timeLeft <= 8);
  const skill = actor.player.skill;
  const baseTrigger = skill ? (isMjGodMode ? skill.trigger * 2 : skill.trigger) : 0;
  const extraSkill = (tb.skillChance || 0) + (sysB.skillChance || 0) + (isAce ? (tb.aceSkill || 0) : 0);
  const skillFired = Boolean(skill && (isClutch || isBuzzer || isKobeMambaTime || isAssistBonus || Math.random() < baseTrigger + combo.skillChance + (team.teamSkill || 0) + extraSkill));
  if (skillFired) hitChance += 0.35;

  hitChance = Math.max(0.36, Math.min(0.97, hitChance));
  let made = (isClutch || isBuzzer || skillFired || isMjGodMode || isKobeMambaTime || isAssistBonus) ? true : Math.random() < hitChance;
  let putbackSaved = false;
  let laodaoPutback = false;

  if (!made && rules.putback_save && Math.random() < rules.putback_save + ruleBoost) {
    made = true;
    putbackSaved = true;
  }
  // Signature passive: 老刀 (pf_lzc) grabs teammate's miss and slams a putback dunk (45%)!
  if (!made && actor.id !== 'pf_lzc') {
    const ldIdx = team.members.findIndex(m => m.id === 'pf_lzc');
    if (ldIdx !== -1 && Math.random() < 0.45) {
      made = true;
      putbackSaved = true;
      laodaoPutback = true;
      const ldPos = shootout.playerPos[ldIdx];
      if (ldPos) { ldPos.driveFromX = ldPos.x; ldPos.driveFromY = ldPos.y; ldPos.driveT = 1.0; }
    }
  }

  const startX = shotType === 'dunk' ? HOOP_X + (pState.x < HOOP_X ? -18 : 18) : pState.x;
  const startY = shotType === 'dunk' ? HOOP_Y + 20 : pState.y - 14;
  const trailColor = actor.stats.gradeObj.tier === 'ssr'
    ? '#f472b6'
    : actor.stats.bestSetSeries && actor.stats.bestSetCount >= 4
    ? actor.stats.bestSetSeries.color
    : (skillFired || isClutch || isMjGodMode || isKobeMambaTime)
    ? '#fde047'
    : shotType === 'three'
    ? '#38bdf8'
    : '#fb923c';

  shootout.balls.push({
    sx: startX, sy: startY, t: 0, dur: shotType === 'dunk' ? 0.28 : 0.42,
    made, resolved: false, trailColor, shotType,
    onResolve: () => {
      if (shootout.pausedTimer > 0) return;

      const maxShields = Math.max(0, ...team.members.map(m => m.stats.rules.brick_shield || 0));
      if (shootout.brickShields > Math.max(maxShields, 4)) shootout.brickShields = Math.max(maxShields, 4);

      const rebirthCashMult = 1 + (state.rebirthCashBonus || 0);
      const codexCashPct = getCodexStats().cashPct || 0;
      const ringCashPct = (state.hallOfFame?.rings || 0) * 0.08 + (state.hallOfFame?.grassrootsChampion ? 0.25 : 0);
      const baseCash = cfg.baseShotCash * (1 + combo.cash + codexCashPct + ringCashPct + (tb.cashMult || 0) + (sysB.cashMult || 0)) * rebirthCashMult;

      const stats = shootout.stats;
      stats.shots++;
      if (skillFired) stats.skills++;

      if (made) {
        recordDailyStat('shotsMade', 1);
        let streakGain = 1;
        if (shotType === 'three' && rules.double_streak && Math.random() < rules.double_streak + ruleBoost) streakGain = 2;
        if (shotType === 'dunk' && tb.dunkExtraStreak) streakGain += tb.dunkExtraStreak;
        if (skillFired && (actor.id === 'sg_klay' || actor.id === 'pg_magic' || actor.id === 'sf_hhw' || actor.id === 'sg_kobe')) streakGain = Math.max(streakGain, 2);

        shootout.streak += streakGain;
        if (shootout.streak > state.stats.maxStreak) state.stats.maxStreak = shootout.streak;

        if (maxShields > 0 && shootout.brickShields < maxShields) {
          shootout.makesSinceShield += 1;
          if (shootout.makesSinceShield >= 4) { shootout.makesSinceShield = 0; shootout.brickShields += 1; }
        }
        if (actor.stats.pct?.zoneMamba && shootout.streak % 2 === 0) {
          shootout.mambaZoneBonus = Math.round((shootout.mambaZoneBonus + 0.3) * 10) / 10;
        }

        const powerScale = 0.45 + Math.pow(actor.eff.power / 45, 0.85);
        const effStamScore = isKdIgnorePen ? 1.0 : stMod.scoreMult;
        let pts = Math.max(2, Math.round((shotType === 'three' ? 3 : 2) * powerScale * effStamScore));
        let sigTag = '';

        if (skillFired || isClutch) pts = Math.round(pts * 1.45);
        if (lebronAuraActive) pts = Math.round(pts * 1.30);
        if (isAce && tb.aceScore) pts = Math.round(pts * (1 + tb.aceScore));
        if (shotType === 'three' && (combo.threeScoreBonus || tb.threeScore || sysB.threeScore)) pts = Math.round(pts * (1 + (combo.threeScoreBonus || 0) + (tb.threeScore || 0) + (sysB.threeScore || 0)));
        if (shotType === 'dunk' && (rules.dunk_boost || tb.dunkScore || sysB.dunkScore)) pts = Math.round(pts * (1 + (rules.dunk_boost || 0) + (tb.dunkScore || 0) + (sysB.dunkScore || 0)));
        if (shootout.streak >= 6 && tb.hotScoreBonus) pts = Math.round(pts * (1 + tb.hotScoreBonus));
        if (isBuzzer) pts = Math.round(pts * 1.50);

        // === SIGNATURE SUPERSTAR MECHANICS ===
        if (actor.id === 'pg_curry' && shotType === 'three') {
          if (shootout.curryThreeStreak >= 2) {
            pts = Math.round(pts * 2.0);
            shootout.curryThreeStreak = 0;
            sigTag = '💦库日天×2';
          } else {
            shootout.curryThreeStreak += 1;
          }
        } else if (actor.id === 'sf_lebron' && skillFired) {
          shootout.lebronAuraTimer = 5.0;
          sigTag = '👑统帅光环5s';
        } else if (isKobeMambaTime) {
          pts = Math.round(pts * 2.0);
          sigTag = '🐍曼巴绝杀×2';
        } else if (actor.id === 'c_shaq' && shotType === 'dunk') {
          pts = Math.round(pts * 1.35);
          sigTag = '🦈禁区霸主';
        } else if (isMjGodMode) {
          pts = Math.round(pts * 1.50);
          sigTag = '🐐神之领域';
        } else if (actor.id === 'sf_kd' && shotType === 'three') {
          pts = Math.round(pts * 1.25);
          if (skillFired) sigTag = '💀死神干拔';
        } else if (actor.id === 'pf_giannis' && shotType === 'dunk') {
          const gBonus = Math.min(0.60, shootout.streak * 0.05);
          pts = Math.round(pts * (1 + gBonus));
          if (gBonus >= 0.25) sigTag = '🦌欧洲步暴扣';
        } else if (actor.id === 'sf_hhw' && shotType === 'three') {
          pts = Math.round(pts * 1.35);
          if (skillFired) sigTag = '🎯老胡神射';
        } else if (actor.id === 'sg_hxy' && skillFired) {
          for (const id of Object.values(state.lineup)) setPlayerStamina(id, getPlayerStamina(id) + 8);
          sigTag = '⚡老霍回体';
        } else if (actor.id === 'c_jokic' && skillFired && !isAssistBonus) {
          sigTag = '🃏约老师策应';
          const mates = [0, 1, 2, 3, 4].filter(i => i !== idx);
          const mateIdx = mates[Math.floor(Math.random() * mates.length)];
          shootout.assist = { idx: mateIdx, delay: 0.17 };
        }

        if (opp) {
          if (actor.player.pos === opp.weakPos) pts = Math.round(pts * 1.22);
          else if (actor.player.pos === opp.strongPos && !(actor.id === 'c_shaq' && shotType === 'dunk')) pts = Math.round(pts * 0.88);
        }
        if (cfg.isBoss) {
          const eliteMult = 1 + (rules.elite_dmg || 0) + (actor.stats.pct?.eliteBonus || 0) + (combo.eliteBonus || 0) + (tb.eliteScore || 0) + (sysB.eliteScore || 0);
          pts = Math.round(pts * eliteMult);
          if (cfg.boss) {
            if (shotType === 'dunk' && cfg.boss.dunkMult && cfg.boss.dunkMult !== 1) {
              if (!(actor.id === 'c_shaq' && cfg.boss.dunkMult < 1)) pts = Math.round(pts * cfg.boss.dunkMult);
            }
            if (shotType === 'three' && cfg.boss.threeMult && cfg.boss.threeMult !== 1) pts = Math.round(pts * cfg.boss.threeMult);
            if (cfg.boss.clutchSplit) pts = Math.round(pts * (shootout.timeLeft <= 10 ? 1.60 : 0.80));
          }
        }
        pts = Math.max(2, Math.round(pts * (combo.scoreMult || 1) * (1 + (combo.scoreBonus || 0))));

        let mult = getTotalHotMult();
        if (shotType === 'three') {
          mult *= 1.12;
          if (actor.id === 'sf_hhw') mult *= 1.40;
          if (rules.force_three) mult *= 1 + rules.force_three * 0.65;
          if (actor.stats.pct?.threeCash) mult *= 1 + actor.stats.pct.threeCash;
          if (combo.threeCash) mult *= 1 + combo.threeCash;
          if (tb.threeCash) mult *= 1 + tb.threeCash;
          if (actor.stats.pct?.zoneSplash && shootout.streak >= 6) mult *= 2.0;
        }
        if (skillFired) mult *= 1.35;

        let earned = Math.round(baseCash * mult);
        let followup = false;
        if (rules.clutch_followup && Math.random() < rules.clutch_followup + ruleBoost) {
          followup = true;
          pts = Math.round(pts * 1.6);
          earned = Math.round(earned * 1.7);
          shootout.streak += 1;
        }

        shootout.score += pts;
        stats.makes++;
        if (shotType === 'three') stats.threes++;
        else stats.dunks++;
        stats.playerPts[actor.id] = (stats.playerPts[actor.id] || 0) + pts;
        recordCash(earned);
        shootout.netSwish = 1.0;
        if (shotType === 'dunk' || putbackSaved) shootout.rimFlex = 1.0;
        if (actor.stats.gradeObj.tier === 'ssr') shootout.ssrFlash = 1.0;

        if (shootout.clutchTimer <= 0) {
          const baseCharge = shotType === 'three' || shotType === 'dunk' ? 10 : 8;
          shootout.clutchCharge = Math.min(100, shootout.clutchCharge + baseCharge * (1 + (tb.clutchChargeMult || 0)));
        }

        if (shotType === 'dunk' || putbackSaved) { sound.playDunk(); shakeCourt(); spawnParticles(HOOP_X, HOOP_Y, actor.stats.bestSetSeries?.color || '#fb923c', actor.stats.bestSetCount >= 6 ? 22 : 14); }
        else { sound.playSwish(true); spawnParticles(HOOP_X, HOOP_Y, trailColor, actor.stats.bestSetCount >= 6 ? 18 : 10); }

        const isTrioShot = combo.trioActive && ['pf_lzc', 'sf_hhw', 'sg_hxy'].includes(actor.id);
        const popTxt = laodaoPutback
          ? `🔪老刀单手摘板 +${pts}`
          : putbackSaved
          ? `🐍补扣 +${pts}`
          : sigTag
          ? `${sigTag} +${pts}`
          : isAssistBonus
          ? `🃏策应快攻 +${pts}`
          : followup
          ? `⚡追击 +${pts}`
          : isTrioShot
          ? `🔥铁三角×2 +${pts}`
          : skillFired
          ? `${skill.name} +${formatCompactNum(pts)}`
          : combo.trioActive
          ? `🔥+${pts}`
          : `${shotType === 'dunk' ? '扣篮' : '三分'} +${formatCompactNum(pts)}`;
        spawnPopup(97, 45, popTxt, (laodaoPutback || sigTag || isTrioShot || skillFired || followup) ? '#fde047' : '#f8fafc');
        spawnPopup(323, 45, `+${formatMoney(earned)}`, '#4ade80');

        if (shootout.score >= cfg.targetScore) handleStageClear(cfg, team, combo);
      } else {
        sound.playBlock();
        if (actor.id === 'pg_curry') shootout.curryThreeStreak = 0;
        let shieldSaved = false;
        if (shootout.brickShields > 0) { shootout.brickShields -= 1; shieldSaved = true; }
        else if (combo.keepStreakChance && Math.random() < combo.keepStreakChance) { shieldSaved = true; }
        else if (tb.keepStreak && Math.random() < tb.keepStreak) { shieldSaved = true; }
        else if (sysB.keepStreak && Math.random() < sysB.keepStreak) { shieldSaved = true; }
        if (rules.brick_cash) {
          const bc = Math.round(baseCash * rules.brick_cash * 1.3);
          recordCash(bc);
          spawnPopup(323, 45, `吸金+${formatMoney(bc)}`, '#fde047');
        } else {
          spawnPopup(97, 45, shieldSaved ? '🛡️保连' : '打铁', shieldSaved ? '#38bdf8' : '#fb7185');
        }

        if (!shieldSaved) {
          const keepPct = Math.max(0, ...team.members.map(m => m.stats.rules.keep_streak || 0));
          if (keepPct > 0 && shootout.streak >= 3) {
            shootout.streak = Math.max(1, Math.floor(shootout.streak * keepPct));
            shootout.mambaZoneBonus = Math.round(shootout.mambaZoneBonus * keepPct * 10) / 10;
          } else {
            shootout.streak = 0;
            shootout.mambaZoneBonus = 0;
          }
        }
      }

      updateShootoutHUD();
      updateHUD();
      updateMissionBar();
    },
  });
}

function handleStageClear(cfg, team, combo) {
  sound.playWin();
  const tb = getTacticBonuses();
  const clearCash = Math.round(cfg.clearBonus * (1 + (tb.cashMult || 0)));
  recordCash(clearCash);
  recordDailyStat('stagesCleared', 1);

  // Elite stage (every 10th) ALWAYS drops 1 random gear (C- ~ S) & restores +40% starter stamina!
  const dropChance = BASE_GEAR_DROP_RATE + (team?.gearDropBonus || 0) + (combo?.gearDropBonus || 0);
  const dropped = cfg.isBoss ? true : Math.random() < dropChance;
  if (dropped) dropRareGearCard(cfg.stageNum, Boolean(team?.hasDynastyZone) || Boolean(cfg.boss?.gearQualityBoost), cfg.isBoss);
  if (cfg.isBoss) {
    state.lastEliteReport = captureReport('won');
    for (const id of Object.values(state.lineup)) setPlayerStamina(id, getPlayerStamina(id) + 40);
  }

  const waitingForElite = state.pendingEliteStage > 0 && state.stage === state.pendingEliteStage - 1;
  const banner = document.getElementById('stage-clear-banner');
  document.getElementById('scb-title').textContent = cfg.isBoss
    ? `👑 击败 ${cfg.boss?.name || `第${cfg.stageNum}精英关`}!`
    : waitingForElite
    ? `💰 第 ${cfg.stageNum} 关挂机收益!`
    : `🎉 第 ${cfg.stageNum} 关通过!`;
  document.getElementById('scb-sub').textContent =
    `+${formatMoney(clearCash)}${dropped ? (cfg.isBoss ? ' · 🎁必掉护具!' : ' · 🌟掉护具!') : ''}`;
  banner.classList.remove('hidden');

  if (cfg.isBoss) {
    if (state.pendingEliteStage === state.stage) state.pendingEliteStage = 0;
    state.stage += 1;
  } else if (!waitingForElite) {
    state.stage += 1;
  }
  if (state.stage > (state.maxStage || 1)) state.maxStage = state.stage;
  shootout.pausedTimer = cfg.isBoss ? 1.45 : 0.85;
  saveState();
  renderPackShop();
  updateHUD();
  updateMissionBar();
}

function resetStageRound() {
  shootout.score = 0;
  shootout.pausedTimer = 0;
  shootout.shotCooldown = 0;
  shootout.assist = null;
  shootout.passes = [];
  shootout.timeLeft = getStageConfig(state.stage).duration;
  shootout.balls = [];
  shootout.stats = { stage: state.stage, shots: 0, makes: 0, threes: 0, dunks: 0, skills: 0, playerPts: {} };
  document.getElementById('stage-clear-banner').classList.add('hidden');
  updateShootoutHUD();
}

function captureReport(result) {
  return {
    ...shootout.stats, score: shootout.score, result, playerPts: { ...shootout.stats.playerPts },
    cards: state.activeTactics.map(card => card.id),
  };
}

let currentReport;
function openReport(tab) {
  currentReport = captureReport(shootout.pausedTimer > 0 ? 'won' : 'live');
  const last = document.querySelector('[data-report="last"]');
  last.disabled = !state.lastEliteReport;
  renderReport(tab);
  document.getElementById('elite-report-modal').classList.remove('hidden');
}

function renderReport(tab) {
  const stats = tab === 'last' ? state.lastEliteReport : currentReport;
  const cfg = getStageConfig(stats.stage);
  const won = stats.result === 'won';
  const lost = stats.result === 'lost';
  const retry = lost && state.pendingEliteStage === stats.stage && state.stage < stats.stage;
  const gap = Math.max(0, cfg.targetScore - stats.score);
  const acc = stats.shots ? Math.round(stats.makes * 100 / stats.shots) : 0;
  const opponent = cfg.boss || getStageOpponent(stats.stage);
  document.querySelectorAll('[data-report]').forEach(btn => btn.setAttribute('aria-pressed', btn.dataset.report === tab));
  document.getElementById('er-title').textContent = `第 ${stats.stage} 关 · ${opponent.name}`;
  const banner = document.getElementById('er-score-banner');
  banner.classList.toggle('success', won);
  banner.classList.toggle('live', !won && !lost);
  banner.innerHTML = `
    <div class="er-score-main">${formatCompactNum(stats.score)} / ${formatCompactNum(cfg.targetScore)} 分</div>
    <div class="er-score-gap">${won ? '挑战成功' : (lost ? '挑战超时' : '打开时快照') + ' · 还差 ' + formatCompactNum(gap) + ' 分'}</div>`;
  document.getElementById('er-stats-grid').innerHTML = `
    <div class="er-stat-cell"><span>命中 / 出手</span><b>${stats.makes}/${stats.shots}</b></div>
    <div class="er-stat-cell"><span>三分命中</span><b>${stats.threes}</b></div>
    <div class="er-stat-cell"><span>扣篮命中</span><b>${stats.dunks}</b></div>
    <div class="er-stat-cell"><span>绝技触发</span><b>${stats.skills}</b></div>`;
  const leaders = Object.entries(stats.playerPts).filter(([id]) => PLAYER_MAP[id]).sort((a, b) => b[1] - a[1]);
  const top = leaders.filter(([, pts]) => pts === leaders[0][1]).map(([id]) => PLAYER_MAP[id].name);
  document.getElementById('er-mvp-box').textContent = leaders.length
    ? `命中率 ${acc}%　·　${top.length > 1 ? '并列' : ''}得分王 ${top.join('、')}` : '本场尚未得分';
  document.getElementById('er-leaders').innerHTML = leaders.map(([id, pts]) => `
    <div><span>${PLAYER_MAP[id].name}</span><i><b style="width:${Math.min(100, pts / stats.score * 100)}%"></b></i>
    <strong>${formatPower(pts)}</strong></div>`).join('');
  const tips = cfg.boss ? [cfg.boss.modTag] :
    [`主攻 ${opponent.weakPos}（得分 +22%），避开 ${opponent.strongPos}（得分 −12%）。`];
  if (lost) {
    const cards = stats.cards || [];
    if (acc < 68) tips.push(cards.includes('tc_laser_aim') ? '命中率偏低，检查首发体力，及时轮换。' : '命中率偏低，试试「精准制导」。');
    if (cfg.boss.threeMult > 1) tips.push(cards.includes('tc_run_gun') ? '优先上阵外线射手。' : '试试「跑轰三分雨」增加三分出手。');
    else if (cfg.boss.dunkMult > 1) tips.push(cards.includes('tc_paint_king') ? '优先上阵内线扣将。' : '换上扣将，搭配「禁区统治」。');
    else if (cfg.boss.clutchSplit) tips.push('把关键时刻留到后 10 秒。');
    else if (!cards.includes('tc_buzzer_beater')) tips.push('用「读秒绝杀」争取最后 8 秒的必中加成。');
    if (gap > cfg.targetScore * 0.3) tips.push('分差较大，先提升主力等级或补齐护具。');
    else if (!cfg.boss.clutchSplit) tips.push('蓄满关键时刻再挑战。');
  }
  document.getElementById('er-advice-box').textContent = tips.join(' ');
  document.getElementById('btn-er-retry').classList.toggle('hidden', !retry);
  document.getElementById('btn-er-farm').textContent = retry ? '继续挂机' : '返回球场';
}

// The upper 20 units are reserved for the sideline. Keep the original shot coordinates.
const COURT_W = 420;
const COURT_H = 192;
const hardwood = document.createElement('canvas');

let paintedCourt = -1;
function paintHardwood() {
  hardwood.width = canvas.width;
  hardwood.height = canvas.height;
  const c = hardwood.getContext('2d');
  c.scale(canvas.width / COURT_W, canvas.height / COURT_H);
  paintArena(c, state.court);
  paintedCourt = state.court;
  app.style.setProperty('--arena-accent', COURTS[state.court].accent);
}

function syncHiDPICanvas() {
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  const targetW = Math.max(COURT_W, Math.round(rect.width * dpr));
  const targetH = Math.max(COURT_H, Math.round(rect.height * dpr));
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }
  if (hardwood.width !== targetW || hardwood.height !== targetH || paintedCourt !== state.court) paintHardwood();
}

function drawShootoutCanvas(dt) {
  syncHiDPICanvas();
  const W = COURT_W, H = COURT_H;
  hctx.setTransform(canvas.width / COURT_W, 0, 0, canvas.height / COURT_H, 0, 0);

  hctx.drawImage(hardwood, 0, 0, W, H);
  hctx.translate(0, 20);

  // Natural arena overhead spotlight & subtle hardwood vignette
  const spotGrad = hctx.createRadialGradient(HOOP_X, 66, 24, HOOP_X, 86, 250);
  spotGrad.addColorStop(0, 'rgba(255, 244, 214, 0.11)');
  spotGrad.addColorStop(0.65, 'rgba(0, 0, 0, 0)');
  spotGrad.addColorStop(1, 'rgba(9, 12, 24, 0.24)');
  hctx.fillStyle = spotGrad;
  hctx.fillRect(0, 0, W, H);

  const time = performance.now() / 1000;

  // Soft blended screen-mode arena lighting (LeBron aura, SSR flash, hot-hand glow)
  hctx.save();
  hctx.globalCompositeOperation = 'screen';

  if (shootout.lebronAuraTimer > 0) {
    const pulse = 0.22 + Math.sin(time * 7) * 0.08;
    const lg = hctx.createRadialGradient(HOOP_X, 82, 30, HOOP_X, 82, 210);
    lg.addColorStop(0, `rgba(253, 224, 71, ${pulse})`);
    lg.addColorStop(1, 'rgba(253, 224, 71, 0)');
    hctx.fillStyle = lg;
    hctx.fillRect(0, 0, W, H);
  }

  if (shootout.ssrFlash > 0) {
    shootout.ssrFlash = Math.max(0, shootout.ssrFlash - dt * 2.4);
    const rg = hctx.createRadialGradient(HOOP_X, HOOP_Y, 4, HOOP_X, HOOP_Y, 72);
    rg.addColorStop(0, `rgba(250, 204, 21, ${shootout.ssrFlash * 0.35})`);
    rg.addColorStop(0.55, `rgba(244, 114, 182, ${shootout.ssrFlash * 0.18})`);
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    hctx.fillStyle = rg;
    hctx.beginPath(); hctx.arc(HOOP_X, HOOP_Y, 72, 0, Math.PI * 2); hctx.fill();
  }

  if (shootout.streak >= 3) {
    const tier = getHotTier(shootout.streak);
    const pulse = 0.72 + Math.sin(time * 7) * 0.22;
    const g = hctx.createRadialGradient(HOOP_X, HOOP_Y, 4, HOOP_X, HOOP_Y, 52);
    g.addColorStop(0, tier.color);
    g.addColorStop(0.55, tier.color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    hctx.globalAlpha = 0.22 * pulse;
    hctx.fillStyle = g;
    hctx.beginPath(); hctx.arc(HOOP_X, HOOP_Y, 52, 0, Math.PI * 2); hctx.fill();
    hctx.globalAlpha = 1;
  }
  hctx.restore();

  // Backboard & Rim with Dunk Flex recoil
  const flexY = Math.sin(shootout.rimFlex * Math.PI * 3) * shootout.rimFlex * 3.5;
  shootout.rimFlex = Math.max(0, shootout.rimFlex - dt * 4.0);
  hctx.fillStyle = '#afd9ffce'; hctx.strokeStyle = '#101831'; hctx.lineWidth = 3;
  hctx.fillRect(HOOP_X - 26, 5 + flexY * 0.4, 52, 21);
  hctx.strokeRect(HOOP_X - 26, 5 + flexY * 0.4, 52, 21);
  hctx.strokeStyle = '#fff'; hctx.lineWidth = 1.6;
  hctx.strokeRect(HOOP_X - 9, 14 + flexY * 0.4, 18, 11);

  const wobble = Math.sin(shootout.netSwish * Math.PI * 5) * shootout.netSwish * 4.5;
  shootout.netSwish = Math.max(0, shootout.netSwish - dt * 2.8);
  if (shootout.netSwish > 0) {
    const life = shootout.netSwish;
    hctx.save();
    hctx.globalAlpha = life * .9;
    hctx.strokeStyle = shootout.clutchTimer > 0 ? '#fff1a6' : COURTS[state.court].accent;
    hctx.lineWidth = 1.5 + 2 * life;
    hctx.beginPath();
    hctx.ellipse(HOOP_X, HOOP_Y, 12 + (1 - life) * 38, 7 + (1 - life) * 16, 0, 0, 2 * Math.PI);
    hctx.stroke(); hctx.restore();
  }

  hctx.strokeStyle = 'rgba(255,255,255,0.88)'; hctx.lineWidth = 1.5;
  hctx.beginPath();
  hctx.moveTo(HOOP_X - 10, HOOP_Y + flexY);
  hctx.lineTo(HOOP_X - 7 + wobble, HOOP_Y + 14 + flexY);
  hctx.lineTo(HOOP_X + 7 + wobble, HOOP_Y + 14 + flexY);
  hctx.lineTo(HOOP_X + 10, HOOP_Y + flexY);
  hctx.moveTo(HOOP_X - 8, HOOP_Y + 5 + flexY);
  hctx.lineTo(HOOP_X + 8, HOOP_Y + 5 + flexY);
  hctx.moveTo(HOOP_X - 7 + wobble * 0.6, HOOP_Y + 10 + flexY);
  hctx.lineTo(HOOP_X + 7 + wobble * 0.6, HOOP_Y + 10 + flexY);
  hctx.stroke();

  hctx.beginPath(); hctx.ellipse(HOOP_X, HOOP_Y + flexY, 11.5, 5, 0, 0, Math.PI * 2);
  hctx.strokeStyle = '#621e22'; hctx.lineWidth = 5; hctx.stroke();
  hctx.strokeStyle = '#ff7333'; hctx.lineWidth = 3; hctx.stroke();

  const team = getTeamComputed();
  const cfg = getStageConfig(shootout.stats.stage);

  // Draw 3 animated Boss Defenders during 20s Elite Boss stages!
  if (cfg.isBoss && shootout.defenders) {
    const holderPos = shootout.playerPos[shootout.ballHolder] || SHOOTER_SPOTS[0];
    const anchors = [
      { ax: 174, ay: 68, isCaptain: false },
      { ax: 246, ay: 68, isCaptain: false },
      { ax: 210, ay: 88, isCaptain: true },
    ];
    shootout.defenders.forEach((def, di) => {
      const anc = anchors[di];
      const tx = anc.ax + (holderPos.x - HOOP_X) * 0.14 + Math.sin(time * 2.6 + di * 2) * 8;
      const ty = anc.ay + Math.cos(time * 2.1 + di) * 4;
      def.x += (tx - def.x) * Math.min(1, dt * 6);
      def.y += (ty - def.y) * Math.min(1, dt * 6);
      def.jump = Math.max(0, def.jump - dt * 3.8);
      drawBossDefender(def.x, def.y - Math.sin(def.jump * Math.PI) * 11, def.y, anc.isCaptain);
    });
  }

  // Update 5 players' dynamic cutting, dunk drives & draw sorted by Y depth
  const drawList = [];
  for (let i = 0; i < 5; i++) {
    const m = team.members[i], spot = SHOOTER_SPOTS[i], pSt = shootout.playerPos[i];
    if (!m || !spot || !pSt) continue;

    let px, py, lift = 0, pose = 'idle';
    if (pSt.driveT > 0) {
      pSt.driveT = Math.max(0, pSt.driveT - dt * 2.3 * Math.min(2, state.speed));
      const u = 1 - pSt.driveT; // 0 -> 1
      const go = u < 0.5 ? u * 2 : (1 - u) * 2;
      const rimX = HOOP_X + (spot.x < HOOP_X ? -16 : 16);
      const rimY = HOOP_Y + 24;
      px = pSt.driveFromX + (rimX - pSt.driveFromX) * go;
      py = pSt.driveFromY + (rimY - pSt.driveFromY) * go;
      lift = Math.sin(go * Math.PI * 0.85) * 20;
      pose = u < 0.55 ? 'dunk' : 'idle';
      pSt.x = px; pSt.y = py;
    } else {
      // Smooth off-ball cutting weave around tactical spot
      const cutX = Math.sin(time * 1.65 + pSt.phase) * (i === 0 ? 18 : 11);
      const cutY = Math.cos(time * 1.3 + pSt.phase) * 5;
      const targetX = spot.x + cutX;
      const targetY = spot.y + cutY;
      pSt.x += (targetX - pSt.x) * Math.min(1, dt * 6);
      pSt.y += (targetY - pSt.y) * Math.min(1, dt * 6);
      px = pSt.x; py = pSt.y;
      shootout.playerJump[i] = Math.max(0, shootout.playerJump[i] - dt * 3.2);
      if (shootout.playerJump[i] > 0) {
        lift = Math.sin(shootout.playerJump[i] * Math.PI) * 14;
        pose = 'shoot';
      } else {
        lift = Math.abs(Math.sin(time * 5.2 + i * 1.1)) * 2.2;
        pose = i === shootout.ballHolder && shootout.balls.length === 0 ? 'dribble' : 'idle';
      }
    }
    drawList.push({ i, px, py, lift, pose, m });
  }
  drawList.sort((a, b) => a.py - b.py);
  for (const d of drawList) {
    hctx.save();
    hctx.translate(d.px, d.py);
    hctx.scale(1.18, 1.18);
    hctx.translate(-d.px, -d.py);
    drawMiniShooter(
      d.px, d.py - d.lift, d.py,
      d.m.player, d.m.stats.gradeObj.tier, time, d.pose,
      d.m.owned?.gear || null, d.m.stats.bestSetSeries || null, d.m.stats.bestSetCount || 0
    );
    hctx.restore();
  }

  // Live crisp pass trails between teammates
  for (let i = shootout.passes.length - 1; i >= 0; i--) {
    const p = shootout.passes[i];
    p.t += (dt * Math.min(2.2, state.speed)) / p.dur;
    if (p.t >= 1) { shootout.passes.splice(i, 1); continue; }
    const u = p.t;
    const bx = p.sx + (p.ex - p.sx) * u;
    const by = p.sy + (p.ey - p.sy) * u - Math.sin(u * Math.PI) * 14;
    hctx.save();
    hctx.strokeStyle = p.color || '#fb923c';
    hctx.globalAlpha = 0.65 * (1 - u * 0.5);
    hctx.lineWidth = 2.2;
    hctx.beginPath(); hctx.moveTo(p.sx, p.sy); hctx.quadraticCurveTo((p.sx + p.ex) / 2, (p.sy + p.ey) / 2 - 18, bx, by); hctx.stroke();
    hctx.globalAlpha = 1;
    drawBall(hctx, bx, by, 5, u * 6);
    hctx.restore();
  }

  // Live shot arcs with glowing trails
  for (let i = shootout.balls.length - 1; i >= 0; i--) {
    const b = shootout.balls[i];
    b.t += (dt * state.speed) / b.dur;
    if (b.t >= 1) { if (!b.resolved) { b.resolved = true; b.onResolve(); } shootout.balls.splice(i, 1); continue; }
    const u = b.t;
    const arcH = b.shotType === 'dunk' ? 22 : 48;
    const bx = b.sx + (HOOP_X - b.sx) * u;
    const baseY = b.sy + (HOOP_Y - b.sy) * u;
    const by = baseY - Math.sin(u * Math.PI) * arcH;

    // Glowing trail
    const uPrev = Math.max(0, u - 0.16);
    const px0 = b.sx + (HOOP_X - b.sx) * uPrev;
    const py0 = (b.sy + (HOOP_Y - b.sy) * uPrev) - Math.sin(uPrev * Math.PI) * arcH;
    hctx.save();
    hctx.strokeStyle = b.trailColor || '#38bdf8';
    hctx.globalAlpha = 0.7;
    hctx.lineWidth = 3.2;
    hctx.lineCap = 'round';
    hctx.beginPath(); hctx.moveTo(px0, py0); hctx.lineTo(bx, by); hctx.stroke();
    hctx.restore();

    hctx.fillStyle = 'rgba(0,0,0,0.22)'; hctx.beginPath(); hctx.ellipse(bx, baseY + 6, 5, 2.2, 0, 0, Math.PI * 2); hctx.fill();
    drawBall(hctx, bx, by, 6.5, u * 9);
  }

  for (let i = shootout.particles.length - 1; i >= 0; i--) {
    const pt = shootout.particles[i]; pt.life -= dt;
    if (pt.life <= 0) { shootout.particles.splice(i, 1); continue; }
    pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vy += 180 * dt;
    hctx.globalAlpha = Math.max(0, pt.life / pt.maxLife); hctx.fillStyle = pt.color;
    hctx.beginPath(); hctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2); hctx.fill();
  }
  hctx.globalAlpha = 1;

  for (let i = shootout.popups.length - 1; i >= 0; i--) {
    const pop = shootout.popups[i]; pop.life -= dt * state.speed;
    if (pop.life <= 0) { shootout.popups.splice(i, 1); continue; }
    pop.y -= 30 * dt * state.speed;
    hctx.save(); hctx.globalAlpha = Math.min(1, pop.life / 0.3);
    hctx.font = '900 12.5px "PingFang SC", sans-serif'; hctx.textAlign = 'center';
    const width = pop.x === HOOP_X ? 320 : 164;
    hctx.lineWidth = 3.2; hctx.strokeStyle = '#090c18'; hctx.strokeText(pop.text, pop.x, pop.y, width);
    hctx.fillStyle = pop.color; hctx.fillText(pop.text, pop.x, pop.y, width); hctx.restore();
  }
}

function drawBossDefender(x, y, groundY, isCaptain = false) {
  hctx.save();
  hctx.fillStyle = 'rgba(0,0,0,0.28)';
  hctx.beginPath(); hctx.ellipse(x, groundY + 11, 11, 3.8, 0, 0, Math.PI * 2); hctx.fill();
  // Legs
  hctx.strokeStyle = '#090c18'; hctx.lineWidth = 2.8;
  hctx.beginPath(); hctx.moveTo(x - 3, y + 4); hctx.lineTo(x - 4, y + 10); hctx.moveTo(x + 3, y + 4); hctx.lineTo(x + 4, y + 10); hctx.stroke();
  // Red defender jersey
  hctx.fillStyle = isCaptain ? '#991b1b' : '#b91c1c';
  hctx.strokeStyle = '#090c18'; hctx.lineWidth = 1.8;
  hctx.beginPath(); hctx.roundRect(x - 6.5, y - 5, 13, 10, 3); hctx.fill(); hctx.stroke();
  // Raised defensive hands
  hctx.strokeStyle = '#fca5a5'; hctx.lineWidth = 2;
  hctx.beginPath(); hctx.moveTo(x - 6, y - 3); hctx.lineTo(x - 10, y - 10); hctx.moveTo(x + 6, y - 3); hctx.lineTo(x + 10, y - 10); hctx.stroke();
  // Head
  hctx.fillStyle = '#d89b6b'; hctx.strokeStyle = '#090c18'; hctx.lineWidth = 1.4;
  hctx.beginPath(); hctx.arc(x, y - 9.5, 5.2, 0, Math.PI * 2); hctx.fill(); hctx.stroke();
  if (isCaptain) {
    hctx.fillStyle = '#fbbf24';
    hctx.beginPath(); hctx.moveTo(x - 5, y - 14); hctx.lineTo(x - 3, y - 19); hctx.lineTo(x, y - 16); hctx.lineTo(x + 3, y - 19); hctx.lineTo(x + 5, y - 14); hctx.closePath(); hctx.fill();
  }
  hctx.restore();
}

const COURT_GEAR_PAL = {
  plain:   { c1: '#475569', c2: '#e2e8f0' },
  mamba:   { c1: '#18181b', c2: '#fbbf24' },
  splash:  { c1: '#0c4a6e', c2: '#38bdf8' },
  dynasty: { c1: '#7f1d1d', c2: '#f472b6' },
  air:     { c1: '#7c2d12', c2: '#fb923c' },
};

function drawMiniShooter(x, y, groundY, player, gradeTier = 'c', time = 0, pose = 'idle', gearObj = null, setSeries = null, setCount = 0) {
  hctx.save();
  // Ground shadow
  hctx.fillStyle = 'rgba(0,0,0,0.32)';
  hctx.beginPath(); hctx.ellipse(x, groundY + 12, 13, 4.2, 0, 0, Math.PI * 2); hctx.fill();

  // === SOFT COURT-BLENDED SET ENERGY AURA (screen blend, zero harsh boxes) ===
  if (setSeries && setCount >= 2) {
    const sc = setSeries.color || '#fbbf24';
    const sid = setSeries.id;
    const pulse = 0.65 + Math.sin(time * 6) * 0.28;
    hctx.save();
    hctx.globalCompositeOperation = 'screen';

    // Soft radial floor reflection under player
    const fg = hctx.createRadialGradient(x, groundY + 11, 2, x, groundY + 11, setCount >= 6 ? 24 : 19);
    fg.addColorStop(0, sc);
    fg.addColorStop(1, 'rgba(0,0,0,0)');
    hctx.globalAlpha = (setCount >= 6 ? 0.30 : 0.20) * pulse;
    hctx.fillStyle = fg;
    hctx.beginPath(); hctx.ellipse(x, groundY + 11, setCount >= 6 ? 24 : 19, 8.5, 0, 0, Math.PI * 2); hctx.fill();

    // Subtle crisp floor ring
    hctx.globalAlpha = setCount >= 6 ? 0.68 : 0.48;
    hctx.strokeStyle = sc;
    hctx.lineWidth = setCount >= 6 ? 2.0 : 1.5;
    hctx.setLineDash(setCount >= 4 ? [5, 3] : [3, 3]);
    hctx.beginPath();
    hctx.ellipse(x, groundY + 12, 19.5, 7.6, 0, time * 1.8, time * 1.8 + Math.PI * 2);
    hctx.stroke();
    hctx.setLineDash([]);

    // 4+ piece signature floating aura effects (softly blended)
    if (setCount >= 4) {
      hctx.globalAlpha = 0.8;
      if (sid === 'mamba') {
        for (let k = 0; k < 2; k++) {
          const ang = time * 4.2 + k * Math.PI;
          hctx.fillStyle = '#fde047';
          hctx.beginPath(); hctx.arc(x + Math.cos(ang) * 14, y - 2 + Math.sin(ang) * 9, 2.0, 0, Math.PI * 2); hctx.fill();
        }
      } else if (sid === 'splash') {
        const rWave = 14 + ((time * 16) % 9);
        hctx.globalAlpha = Math.max(0, 1 - (rWave - 14) / 9) * 0.45;
        hctx.beginPath(); hctx.ellipse(x, groundY + 12, rWave, rWave * 0.36, 0, 0, Math.PI * 2); hctx.stroke();
        hctx.globalAlpha = 0.8;
        const ang = time * 4.0;
        hctx.fillStyle = '#7dd3fc';
        hctx.beginPath(); hctx.arc(x + Math.cos(ang) * 13, y - 4 + Math.sin(ang) * 7, 2.0, 0, Math.PI * 2); hctx.fill();
      } else if (sid === 'air') {
        hctx.globalAlpha = 0.32 * pulse;
        hctx.fillStyle = '#fb923c';
        hctx.beginPath(); hctx.moveTo(x - 8, y - 2); hctx.lineTo(x - 18, y - 8); hctx.lineTo(x - 13, y + 3); hctx.closePath(); hctx.fill();
        hctx.beginPath(); hctx.moveTo(x + 8, y - 2); hctx.lineTo(x + 18, y - 8); hctx.lineTo(x + 13, y + 3); hctx.closePath(); hctx.fill();
      } else {
        hctx.globalAlpha = 0.45 * pulse;
        hctx.strokeStyle = '#f472b6';
        hctx.lineWidth = 1.4;
        hctx.beginPath();
        for (let s = 0; s < 6; s++) {
          const a = time * 1.3 + (s * Math.PI) / 3;
          const hx = x + Math.cos(a) * 14;
          const hy = y - 2 + Math.sin(a) * 13;
          if (s === 0) hctx.moveTo(hx, hy); else hctx.lineTo(hx, hy);
        }
        hctx.closePath(); hctx.stroke();
      }
    }
    // 10-piece soft radial halo (no rectangular fillRect!)
    if (setCount >= 10) {
      const ug = hctx.createRadialGradient(x, y - 4, 2, x, y - 4, 24);
      ug.addColorStop(0, sc);
      ug.addColorStop(1, 'rgba(0,0,0,0)');
      hctx.globalAlpha = 0.24 * pulse;
      hctx.fillStyle = ug;
      hctx.beginPath(); hctx.arc(x, y - 4, 24, 0, Math.PI * 2); hctx.fill();
    }
    hctx.restore();
  }

  // Foot aura matching player's own grade border color
  hctx.save();
  if (gradeTier === 'ssr') {
    const phase = (time * 0.45) % 1;
    const grad = hctx.createLinearGradient(x - 18, groundY + 6, x + 18, groundY + 18);
    const stops = ['#ff2e93', '#fbbf24', '#4ade80', '#38bdf8', '#c084fc'];
    for (let k = 0; k < 5; k++) grad.addColorStop(k / 4, stops[(k + Math.floor(phase * 5)) % 5]);
    hctx.strokeStyle = grad; hctx.shadowColor = '#f472b6'; hctx.shadowBlur = 9; hctx.lineWidth = 2.8;
  } else if (gradeTier === 'ss') {
    hctx.strokeStyle = '#fde047'; hctx.shadowColor = '#fbbf24'; hctx.shadowBlur = 7; hctx.lineWidth = 2.5;
  } else if (gradeTier === 's') {
    hctx.strokeStyle = '#f59e0b'; hctx.shadowColor = '#d97706'; hctx.shadowBlur = 4; hctx.lineWidth = 2.2;
  } else if (gradeTier === 'a') {
    hctx.strokeStyle = '#c084fc'; hctx.lineWidth = 1.9;
  } else if (gradeTier === 'b') {
    hctx.strokeStyle = '#38bdf8'; hctx.lineWidth = 1.6;
  } else {
    hctx.strokeStyle = '#94a3b8'; hctx.lineWidth = 1.3;
  }
  hctx.beginPath(); hctx.ellipse(x, groundY + 12, 15.5, 5.8, 0, 0, Math.PI * 2); hctx.stroke();
  hctx.restore();

  const av = player.avatar || {};
  const stride = pose === 'dunk' ? 3.5 : Math.sin(time * 9 + x) * 1.6;
  const gPal = slot => {
    const g = gearObj?.[slot];
    return g ? (COURT_GEAR_PAL[g.seriesId] || COURT_GEAR_PAL.plain) : null;
  };
  const pHeadband = gPal('headband');
  const pGoggles  = gPal('goggles');
  const pShirt    = gPal('shirt');
  const pSleeve   = gPal('sleeve');
  const pElbow    = gPal('elbow');
  const pWrist    = gPal('wrist');
  const pWaist    = gPal('waist');
  const pTights   = gPal('tights');
  const pPad      = gPal('pad');
  const pShoes    = gPal('shoes');

  // Legs (or Compression Tights if equipped!)
  hctx.strokeStyle = pTights ? pTights.c1 : (av.skin || '#d89b6b');
  hctx.lineWidth = 3.2; hctx.lineCap = 'round';
  hctx.beginPath();
  hctx.moveTo(x - 3.5, y + 3); hctx.lineTo(x - 4 - stride * 0.5, y + 10);
  hctx.moveTo(x + 3.5, y + 3); hctx.lineTo(x + 4 + stride * 0.5, y + 10);
  hctx.stroke();

  // Knee Pads on court
  if (pPad) {
    hctx.fillStyle = pPad.c2; hctx.strokeStyle = pPad.c1; hctx.lineWidth = 1;
    hctx.fillRect(x - 5.6 - stride * 0.25, y + 5.2, 3.6, 2.8);
    hctx.fillRect(x + 2.0 + stride * 0.25, y + 5.2, 3.6, 2.8);
  }

  // Signature Sneakers on court
  hctx.fillStyle = pShoes ? pShoes.c2 : (av.accent || '#fff');
  hctx.strokeStyle = pShoes ? pShoes.c1 : '#090c18'; hctx.lineWidth = 1;
  hctx.fillRect(x - 6.5 - stride * 0.5, y + 8.6, 4.8, 2.8);
  hctx.fillRect(x + 1.8 + stride * 0.5, y + 8.6, 4.8, 2.8);
  if (pShoes) {
    hctx.strokeRect(x - 6.5 - stride * 0.5, y + 8.6, 4.8, 2.8);
    hctx.strokeRect(x + 1.8 + stride * 0.5, y + 8.6, 4.8, 2.8);
  }

  // Compression Undershirt sleeves peeking under jersey
  if (pShirt) {
    hctx.strokeStyle = pShirt.c1; hctx.lineWidth = 3.6;
    hctx.beginPath();
    hctx.moveTo(x - 7, y - 4); hctx.lineTo(x - 10, y - 1);
    hctx.moveTo(x + 7, y - 4); hctx.lineTo(x + 10, y - 1);
    hctx.stroke();
  }

  // Jersey torso
  hctx.fillStyle = player.id.endsWith('_rookie') ? '#2259ae' : av.jersey || '#2563eb';
  hctx.strokeStyle = '#090c18'; hctx.lineWidth = 2;
  hctx.beginPath(); hctx.roundRect(x - 8, y - 6, 16, 11.5, 4); hctx.fill(); hctx.stroke();
  hctx.fillStyle = av.accent || '#fff';
  hctx.fillRect(x - 7, y - 3, 1.5, 6); hctx.fillRect(x + 5.5, y - 3, 1.5, 6);
  if (pShirt) {
    hctx.strokeStyle = pShirt.c2; hctx.lineWidth = 1.4;
    hctx.beginPath(); hctx.arc(x, y - 5.5, 3.2, 0.1 * Math.PI, 0.9 * Math.PI); hctx.stroke();
  }
  // Waist Belt on court
  if (pWaist) {
    hctx.fillStyle = pWaist.c1; hctx.fillRect(x - 8, y + 2.8, 16, 2.6);
    hctx.fillStyle = pWaist.c2; hctx.fillRect(x - 2.2, y + 2.5, 4.4, 3.1);
  }
  // Jersey number
  hctx.fillStyle = av.accent || '#fff';
  hctx.font = '900 7.2px Impact, sans-serif'; hctx.textAlign = 'center';
  hctx.fillText(`#${player.num}`, x, y + 2.0);

  // Animated arms (with Right Shooter Sleeve, Left Elbow Pad & Wristbands!)
  const db = pose === 'dribble' ? Math.abs(Math.sin(time * 14)) * 5 : 0;
  const lHandX = pose === 'shoot' || pose === 'dunk' ? x - 10 : x - 10.5;
  const lHandY = pose === 'shoot' || pose === 'dunk' ? y - 12 : y + 2;
  const rHandX = pose === 'shoot' || pose === 'dunk' ? x + 9.5 : x + 11;
  const rHandY = pose === 'shoot' || pose === 'dunk' ? y - (pose === 'dunk' ? 16 : 13) : y + 1 + db * 0.4;

  // Left arm (skin) + Elbow Pad
  hctx.strokeStyle = av.skin || '#d89b6b'; hctx.lineWidth = 2.5;
  hctx.beginPath(); hctx.moveTo(x - 7.5, y - 3.5); hctx.lineTo(lHandX, lHandY); hctx.stroke();
  if (pElbow) {
    hctx.fillStyle = pElbow.c2; hctx.strokeStyle = pElbow.c1; hctx.lineWidth = 1.1;
    hctx.beginPath(); hctx.arc((x - 7.5 + lHandX) / 2, (y - 3.5 + lHandY) / 2, 2.3, 0, Math.PI * 2); hctx.fill(); hctx.stroke();
  }
  // Right arm (Shooter Sleeve if equipped!)
  hctx.strokeStyle = pSleeve ? pSleeve.c2 : (av.skin || '#d89b6b'); hctx.lineWidth = pSleeve ? 3.0 : 2.5;
  hctx.beginPath(); hctx.moveTo(x + 7.5, y - 3.5); hctx.lineTo(rHandX, rHandY); hctx.stroke();
  // Wristbands on both wrists
  if (pWrist) {
    hctx.fillStyle = pWrist.c2;
    hctx.beginPath(); hctx.arc(lHandX, lHandY, 1.9, 0, Math.PI * 2); hctx.arc(rHandX, rHandY, 1.9, 0, Math.PI * 2); hctx.fill();
  }
  if (pose === 'dribble') {
    drawBall(hctx, x + 12, y + 5 + db, 4.3, db * .1);
  }

  // Head
  hctx.fillStyle = av.skin || '#d89b6b'; hctx.strokeStyle = '#090c18'; hctx.lineWidth = 1.6;
  hctx.beginPath(); hctx.arc(x, y - 11, 6.2, 0, Math.PI * 2); hctx.fill(); hctx.stroke();

  // Hair
  if (av.hair && av.hair !== 'bald') {
    hctx.fillStyle = av.hairColor || '#111';
    if (av.hair === 'afro') {
      hctx.beginPath(); hctx.arc(x, y - 14, 7.2, Math.PI, Math.PI * 2); hctx.fill();
    } else {
      hctx.beginPath(); hctx.arc(x, y - 12.2, 6.1, Math.PI * 1.05, Math.PI * 1.95); hctx.fill();
    }
  }
  // Equipped Headband (overrides default headband with glowing set color!)
  if (pHeadband) {
    hctx.fillStyle = pHeadband.c1; hctx.fillRect(x - 6, y - 15, 12, 2.6);
    hctx.fillStyle = pHeadband.c2; hctx.fillRect(x - 1.8, y - 15, 3.6, 2.6);
  } else if (av.acc === 'headband') {
    hctx.fillStyle = av.accent || '#f8fafc';
    hctx.fillRect(x - 5.6, y - 14.2, 11.2, 2.2);
  } else if (av.acc === 'crown') {
    hctx.fillStyle = '#fbbf24';
    hctx.beginPath(); hctx.moveTo(x - 4.5, y - 16.5); hctx.lineTo(x - 2.5, y - 20.5); hctx.lineTo(x, y - 18); hctx.lineTo(x + 2.5, y - 20.5); hctx.lineTo(x + 4.5, y - 16.5); hctx.closePath(); hctx.fill();
  }
  // Equipped Sports Goggles OR Eyes/Glasses
  if (pGoggles) {
    hctx.fillStyle = pGoggles.c2; hctx.strokeStyle = pGoggles.c1; hctx.lineWidth = 1.1;
    hctx.fillRect(x - 5.2, y - 12.6, 4.4, 2.6); hctx.strokeRect(x - 5.2, y - 12.6, 4.4, 2.6);
    hctx.fillRect(x + 0.8, y - 12.6, 4.4, 2.6); hctx.strokeRect(x + 0.8, y - 12.6, 4.4, 2.6);
  } else if (av.acc === 'glasses') {
    hctx.strokeStyle = '#111'; hctx.lineWidth = 1.1;
    hctx.strokeRect(x - 4.4, y - 12.4, 3.5, 2.4); hctx.strokeRect(x + 0.9, y - 12.4, 3.5, 2.4);
  } else {
    hctx.fillStyle = '#090c18';
    hctx.beginPath(); hctx.arc(x - 2.1, y - 11.2, 1.0, 0, Math.PI * 2); hctx.arc(x + 2.1, y - 11.2, 1.0, 0, Math.PI * 2); hctx.fill();
  }
  if (av.acc === 'bigbeard' || av.acc === 'beard') {
    hctx.fillStyle = av.hairColor || '#111';
    hctx.beginPath(); hctx.arc(x, y - 7.5, av.acc === 'bigbeard' ? 4.4 : 3.2, 0, Math.PI); hctx.fill();
  }

  // Player name plate (with set icon when 4+ set is active!)
  hctx.font = '800 8.5px "Microsoft YaHei","PingFang SC",sans-serif';
  hctx.strokeStyle = '#090c18'; hctx.lineWidth = 2.6;
  const sn = (setSeries && setCount >= 4 ? setSeries.icon : '') + player.name.split('·')[0];
  hctx.strokeText(sn, x, groundY + 21);
  hctx.fillStyle = setSeries && setCount >= 4 ? setSeries.color : '#f8fafc';
  hctx.fillText(sn, x, groundY + 21);
  hctx.restore();
}

// ================= MAIN LOOP =================
let lastFrame = performance.now();
let uiAccum = 0;

function mainLoop(now) {
  const rawDt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  if (document.getElementById('roof-dialog').open || pendingInheritSwap || !document.getElementById('tactic-modal').classList.contains('hidden') ||
      (state.stage % 10 === 0 && !document.getElementById('elite-report-modal').classList.contains('hidden'))) {
    requestAnimationFrame(mainLoop);
    return;
  }

  if (shootout.pausedTimer <= 0 && shootout.clutchTimer > 0) {
    // Sync Clutch Time clock with game speed so 4x speed doesn't extend in-game Clutch duration
    shootout.clutchTimer = Math.max(0, shootout.clutchTimer - rawDt * state.speed);
  }
  if (shootout.pausedTimer <= 0 && shootout.lebronAuraTimer > 0) {
    shootout.lebronAuraTimer = Math.max(0, shootout.lebronAuraTimer - rawDt * state.speed);
  }

  if (shootout.pausedTimer > 0) {
    shootout.pausedTimer -= rawDt;
    if (shootout.pausedTimer <= 0) resetStageRound();
  } else {
    const cfg = getStageConfig(state.stage);
    if (cfg.isTimed) {
      shootout.timeLeft -= rawDt * state.speed;
      if (shootout.timeLeft <= 0) {
        const failedElite = state.stage;
        state.lastEliteReport = captureReport('lost');
        state.pendingEliteStage = failedElite;
        state.stage = Math.max(1, failedElite - 1);
        saveState();
        spawnPopup(HOOP_X, HOOP_Y + 26, `⏳ 精英关未过 · 回第${state.stage}关挂机`, '#fb7185');
        resetStageRound();
        openReport('last');
      }
    }
    const clutchSpeedMult = shootout.clutchTimer > 0 ? 2.0 : 1.0;
    if (shootout.assist && (shootout.assist.delay -= rawDt * state.speed) <= 0) {
      const { idx } = shootout.assist;
      shootout.assist = null;
      fireNextPlayerShot(idx, true);
    }
    const speedMult = (1 + (getComboBonuses().speedBonus || 0) + (getTacticBonuses().speedBonus || 0) + (getTeamComputed().sysB?.speedBonus || 0)) * clutchSpeedMult;
    shootout.shotCooldown += rawDt * state.speed * speedMult;
    while (shootout.shotCooldown >= shootout.shotInterval) {
      shootout.shotCooldown -= shootout.shotInterval;
      fireNextPlayerShot();
    }
  }

  uiAccum += rawDt;
  if (uiAccum >= 0.25) {
    uiAccum -= 0.25;
    tickBenchStaminaRecovery(0.25 * state.speed);
    updateShootoutHUD();
  }

  drawShootoutCanvas(rawDt);
  requestAnimationFrame(mainLoop);
}

// ================= UNIFIED CINEMATIC 2-CARD ADVANCEMENT & 5-CARD SYNTHESIS FX =================
function playFusionCinema({ mode = 'twin', orbHtmls = [], resultCardHtml = '', multiItems = null, bannerText = '', nameText = '', subText = '', btnText = '✨ 收下', chargeText = '⚡ 聚能融合 ⚡', palette = null }) {
  const modal = document.getElementById('ss-synth-modal');
  const vortex = document.getElementById('ss-vortex-stage');
  const reveal = document.getElementById('ss-reveal-stage');
  const flash = document.getElementById('ss-flash-veil');
  const fxCanvas = document.getElementById('ss-fx-canvas');
  const fctx = fxCanvas.getContext('2d');

  vortex.classList.toggle('mode-twin', mode === 'twin');
  vortex.classList.toggle('mode-five', mode === 'five');

  const count = mode === 'five' ? 5 : 2;
  for (let i = 1; i <= 5; i++) {
    const el = document.getElementById(`ss-orb-${i}`);
    if (!el) continue;
    if (i <= count) {
      el.classList.remove('hidden');
      el.innerHTML = orbHtmls[i - 1] || orbHtmls[0] || '';
      el.style.animation = 'none';
      void el.offsetWidth;
      el.style.animation = '';
    } else {
      el.classList.add('hidden');
      el.innerHTML = '';
    }
  }

  const chargeEl = document.getElementById('ss-charge-txt');
  if (chargeEl) chargeEl.textContent = chargeText;
  const bannerEl = document.getElementById('ss-banner-pill');
  if (bannerEl) bannerEl.textContent = bannerText;
  const closeBtn = document.getElementById('btn-close-ss');
  if (closeBtn) closeBtn.textContent = btnText;

  const grandCard = document.getElementById('ss-grand-card');
  if (Array.isArray(multiItems) && multiItems.length > 1) {
    grandCard.classList.add('batch-grid');
    grandCard.innerHTML = multiItems.map(it => `
      <div class="batch-reveal-item">
        ${it.cardHtml}
        <div class="batch-reveal-name">${it.label}</div>
        <div class="batch-reveal-sub">${it.sub || ''}</div>
      </div>
    `).join('');
  } else {
    grandCard.classList.remove('batch-grid');
    grandCard.innerHTML = resultCardHtml;
  }
  document.getElementById('ss-grand-name').textContent = nameText;
  document.getElementById('ss-ovr-jump').textContent = subText;

  flash.classList.remove('boom');
  vortex.classList.remove('hidden');
  reveal.classList.add('hidden');
  modal.classList.remove('hidden');

  sound.playSynthCharge();

  const cx = fxCanvas.width / 2;
  const cy = fxCanvas.height / 2 - 20;
  const parts = [];
  const colors = palette || ['#f472b6', '#fbbf24', '#38bdf8', '#c084fc', '#4ade80', '#ffffff'];
  let exploded = false;
  const startTime = performance.now();

  if (ssFxAnimId) cancelAnimationFrame(ssFxAnimId);

  function tickFx(now) {
    const elapsed = (now - startTime) / 1000;
    fctx.clearRect(0, 0, fxCanvas.width, fxCanvas.height);

    if (!exploded) {
      for (let i = 0; i < 3; i++) {
        const ang = Math.random() * Math.PI * 2;
        const dist = 120 + Math.random() * 80;
        parts.push({
          x: cx + Math.cos(ang) * dist,
          y: cy + Math.sin(ang) * dist,
          vx: -Math.cos(ang) * (170 + Math.random() * 90),
          vy: -Math.sin(ang) * (170 + Math.random() * 90),
          life: 0.55, maxLife: 0.55,
          color: colors[Math.floor(Math.random() * colors.length)],
          size: 2.5 + Math.random() * 3,
          gravity: 0,
        });
      }
    }

    if (!exploded && elapsed >= 1.1) {
      exploded = true;
      vortex.classList.add('hidden');
      flash.classList.add('boom');
      reveal.classList.remove('hidden');
      sound.playSSExplosion();

      for (let i = 0; i < 75; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 90 + Math.random() * 290;
        parts.push({
          x: cx, y: cy,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 40,
          life: 1.2 + Math.random() * 0.8, maxLife: 2.0,
          color: colors[Math.floor(Math.random() * colors.length)],
          size: 3 + Math.random() * 4.5,
          gravity: 210,
        });
      }
    }

    if (exploded && Math.random() < 0.35) {
      const ang = Math.random() * Math.PI * 2;
      const dist = 60 + Math.random() * 95;
      parts.push({
        x: cx + Math.cos(ang) * dist,
        y: cy + Math.sin(ang) * dist,
        vx: (Math.random() - 0.5) * 20,
        vy: -25 - Math.random() * 35,
        life: 0.85, maxLife: 0.85,
        color: colors[Math.floor(Math.random() * colors.length)],
        size: 2 + Math.random() * 2.5,
        gravity: 0,
      });
    }

    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.life -= 0.016;
      if (p.life <= 0) { parts.splice(i, 1); continue; }
      p.x += p.vx * 0.016;
      p.y += p.vy * 0.016;
      p.vy += p.gravity * 0.016;
      fctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      fctx.fillStyle = p.color;
      fctx.beginPath();
      fctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      fctx.fill();
    }
    fctx.globalAlpha = 1;

    if (!modal.classList.contains('hidden')) {
      ssFxAnimId = requestAnimationFrame(tickFx);
    }
  }
  ssFxAnimId = requestAnimationFrame(tickFx);
}

function playSSSynthesisCinema(player, oldOvr, newOvr, fromGradeId = 'S', toGradeId = 'SS') {
  const isSSR = toGradeId === 'SSR';
  const orbHtml = renderFramedPlayer(player, { gradeId: fromGradeId });
  playFusionCinema({
    mode: 'twin',
    orbHtmls: [orbHtml, orbHtml],
    resultCardHtml: renderFramedPlayer(player, { gradeId: toGradeId }),
    bannerText: isSSR ? '👑 神话 SSR 诞生！' : '✨ 传说 SS 诞生！',
    nameText: `${toGradeId} · ${player.name}${player.realName ? ` (${player.realName})` : ''}`,
    subText: `⚡ ${formatPower(oldOvr)} ➔ ${formatPower(newOvr)} (+${formatPower(Math.max(0, newOvr - oldOvr))})`,
    btnText: isSSR ? '👑 收下 SSR 神卡' : '✨ 收下 SS 神卡',
    chargeText: isSSR ? '👑 双 SS 对撞 · 神话降临 👑' : '✨ 双 S 对撞 · 突破升阶 ✨',
    palette: isSSR
      ? ['#ff2e93', '#fbbf24', '#4ade80', '#38bdf8', '#c084fc', '#ffffff']
      : ['#fffbeb', '#fde047', '#f59e0b', '#fbbf24', '#ffffff'],
  });
}

// ================= DETAIL MODAL (NICKNAME + REAL NAME, INTEGRATED GEAR & BONDS) =================
function openPlayerDetail(playerId, playSfx = true) {
  const p = PLAYER_MAP[playerId];
  if (!p) return;
  activeDetailPlayerId = playerId;
  const owned = state.roster[playerId];
  const st = getPlayerStats(playerId, Boolean(owned));
  const gObj = owned ? st.gradeObj : (GRADE_MAP[p.grade] || GRADES[0]);
  const dups = state.dupCards[playerId] || 0;
  const eraInfo = ERAS[p.era] || ERAS.active;
  const relatedBonds = COMBOS.filter(c => c.members.includes(playerId));

  let gearSectionHtml = '';
  if (owned) {
    if (st.gearUnlocked) {
      const slotBoxes = GEAR_SLOTS.map(sl => {
        const g = owned.gear[sl.id];
        if (g) {
          const gm = getGearDisplayMeta(g);
          return `
            <div class="detail-gear-slot filled" data-dslot="${sl.id}" style="border-color:${gm.q.color}">
              ${renderFramedGear(g)}
              <div class="dgs-name" style="color:${gm.color}">${gm.name}</div>
              <div class="dgs-tag">${gm.hasAffix ? `⚡${gm.ruleTag}` : '⚙️无词条'}</div>
            </div>
          `;
        }
        return `
          <div class="detail-gear-slot" data-dslot="${sl.id}">
            <div class="dgs-empty-icon">${sl.icon}</div>
            <div class="dgs-name">${sl.short}</div>
            <div class="dgs-tag">+ 点击穿戴</div>
          </div>
        `;
      }).join('');
      const setHtml = st.activeSets.length
        ? `<div class="detail-gear-sets">${st.activeSets.map(a => `${a.isZone ? '👑' : '✨'} ${a.desc}`).join('<br/>')}</div>`
        : `<div class="detail-gear-sets muted">点击任意槽位打开全身 10 部位试衣间 · 集齐 2/4/6/10 件激活多档套装</div>`;
      gearSectionHtml = `
        <div class="detail-gear-panel">
          <div class="dgp-head">🛡️ 护具配置（点击槽位穿戴/更换）</div>
          <div class="detail-gear-row">${slotBoxes}</div>
          ${setHtml}
        </div>
      `;
    } else {
      gearSectionHtml = `
        <div class="detail-box" style="color:#94a3b8;text-align:center">
          🔒 能力值达 <b>${GEAR_UNLOCK_POWER}</b> 解锁 3 个稀世护具槽（当前 ${st.basePower} / ${GEAR_UNLOCK_POWER}）
        </div>
      `;
    }
  }

  let btHtml = '';
  if (owned && p.grade === 'S') {
    const adv = getPlayerAdvanceInfo(playerId);
    if (adv.isMax) {
      btHtml = `<div class="detail-box" style="color:#ff4d4f;text-align:center">👑 已进阶至最高神话品级 <b>SSR</b>！</div>`;
    } else if (adv.nextTier === 1) {
      btHtml = `<div class="detail-box" style="color:#fde047;text-align:center">🌈 S 级超巨进阶：2 张同卡 S 可进阶为 <b>SS</b>（当前 ${1 + dups}/2）</div>`;
    } else {
      btHtml = `<div class="detail-box" style="color:#f472b6;text-align:center">👑 SS 级进阶：再集 2 张同卡可进阶 <b>SSR</b>（当前 ${dups}/2）</div>`;
    }
  }

  document.getElementById('detail-title').textContent = `${eraInfo.icon}${eraInfo.name} · ${p.pos} · ${gObj.id} 级`;
  document.getElementById('detail-body').innerHTML = `
    <div class="detail-hero">
      ${renderFramedPlayer(p, { silhouette: !owned, gradeId: gObj.id, zone: Boolean(owned && st.zoneSeries), lv: owned ? owned.level : null })}
      <div class="detail-name" style="color:${gObj.color}">
        ${p.name}${p.realName ? ` <span class="detail-realname">· ${p.realName}</span>` : ''}
      </div>
      <div class="detail-sub">
        ${owned ? `Lv.${owned.level} · ` : ''}${p.title}${
          owned
            ? owned.tier >= 2
              ? ' · 👑 已进阶 SSR'
              : owned.tier === 1
              ? ` · ✨ 已进阶 SS（同卡 ${dups}/2）`
              : p.grade === 'S'
              ? ` · S同卡 ${1 + dups}/2`
              : ` · ${p.grade}级${dups > 0 ? `（重复×${dups}可合成）` : ''}`
            : ' · 🔒 未拥有'
        } · 无限升级
      </div>
      <div class="detail-power-grid">
        <div class="dstat-box primary"><div class="dstat-lbl">⚡ 当前能力值</div><div class="dstat-val">${formatPower(st.power)}</div></div>
        <div class="dstat-box"><div class="dstat-lbl">📈 每级成长</div><div class="dstat-val">+${st.perLv}</div></div>
        <div class="dstat-box"><div class="dstat-lbl">🏀 风格</div><div class="dstat-val">${p.style === 'three' ? '外线' : p.style === 'dunk' ? '扣将' : '全能'}</div></div>
      </div>
      ${btHtml}
      ${gearSectionHtml}
      ${p.skill ? `<div class="detail-box"><b>⚡ ${p.skill.name}</b><br/>${p.skill.desc}</div>` : ''}
      ${relatedBonds.length ? `<div class="detail-box">${relatedBonds.map(c => {
        const lit = isComboActive(c);
        const badge = lit
          ? ' <span style="color:#4ade80">[✅ 已激活]</span>'
          : ' <span style="color:#64748b">[未激活]</span>';
        return `<b>${c.icon} ${c.name}</b>${badge}<br/><span style="color:#cbd5e1">${c.desc}</span>`;
      }).join('<br/>')}</div>` : ''}
    </div>
  `;

  document.querySelectorAll('#detail-body .detail-gear-slot').forEach(el => {
    el.addEventListener('click', () => openGearModal(playerId, el.dataset.dslot));
  });

  if (playSfx) sound.playClick();
  document.getElementById('detail-modal').classList.remove('hidden');
  if (playSfx) document.getElementById('detail-body').scrollTop = 0;
}

function rollForgedAffix(excludeSeriesId = null, rate = GEAR_DIRECT_FORGE_RATE) {
  if (Math.random() >= rate) return null;
  const pool = excludeSeriesId && GEAR_AFFIX_IDS.includes(excludeSeriesId)
    ? GEAR_AFFIX_IDS.filter(id => id !== excludeSeriesId)
    : GEAR_AFFIX_IDS;
  return pool[Math.floor(Math.random() * pool.length)];
}

function forgeGearAffix(gear, ownerId = null, stayInGearModal = false) {
  if (!gear) return;
  const gm = getGearDisplayMeta(gear);
  const cost = GEAR_FORGE_COSTS[gm.tier] || 70000;
  if (state.cash < cost) {
    showToast(`💵 钞票不足（需要 ${formatMoney(cost)}）`);
    return;
  }
  if (gm.hasAffix) {
    if (!confirm(`该护具已拥有【${gm.affixTag}】词条，确认花费 ${formatMoney(cost)} 重铸词条吗？`)) return;
  }

  state.cash -= cost;
  recordDailyStat('crafts', 1);
  const rolled = rollForgedAffix(gm.hasAffix ? gear.seriesId : null, GEAR_DIRECT_FORGE_RATE);
  if (rolled) {
    gear.seriesId = rolled;
    const nextMeta = getGearDisplayMeta(gear);
    sound.playReveal('legendary');
    showToast(`✨ 重铸出传奇词条【${nextMeta.affixTag}】！变为 ${nextMeta.name}！`);
  } else {
    sound.playBlock();
    showToast(`🔨 本次重铸未出新词条（${Math.round(GEAR_DIRECT_FORGE_RATE * 100)}% 概率出 水花/铁血/曼巴/飞人），可继续重铸！`);
  }

  saveState();
  renderAllPanels();
  if (!document.getElementById('gear-modal').classList.contains('hidden')) renderGearModal();
  if (!stayInGearModal) openGearDetail(gear, ownerId, false);
}

function openGearDetail(gear, ownerId = null, playSfx = true) {
  const gm = getGearDisplayMeta(gear);
  const pwr = getGearPiecePower(gear);
  const forgeCost = GEAR_FORGE_COSTS[gm.tier] || 70000;
  const canAffordForge = state.cash >= forgeCost;

  document.getElementById('detail-title').textContent = gm.hasAffix
    ? `${gm.series.icon} ${gm.series.name} · ${gm.q.name}`
    : `⚙️ 无词条护具 · ${gm.q.name}`;

  const ruleBoxHtml = gm.hasAffix
    ? `
      <div class="detail-box"><b>⚡ ${gm.item.ruleTag}</b><br/>${gm.item.ruleDesc(getGearRuleValue(gear))}</div>
      <div class="detail-box" style="color:#cbd5e1">${gm.series.tiers.map((t, i) => `<div style="${i >= 2 ? 'color:#fde047' : ''}">${t.desc}</div>`).join('')}</div>
    `
    : `<div class="detail-box" style="color:#94a3b8;text-align:center">⚙️ 当前为基础护具（仅提供战力）<br/>点击下方「🔨 打造词条」有几率觉醒 <b>💦水花 / 🛡️铁血 / 🐍曼巴</b> 词条！</div>`;

  document.getElementById('detail-body').innerHTML = `
    <div class="detail-hero">
      ${renderFramedGear(gear)}
      <div class="detail-name" style="color:${gm.color}">${gm.name}</div>
      <div class="detail-sub">${gm.hasAffix ? `词条：${gm.affixTag}（${gm.series.archetype}）` : '词条：无（装备打造可出词条）'}</div>
      <div class="detail-power-grid two-col">
        <div class="dstat-box primary"><div class="dstat-lbl">⚡ 能力值加成</div><div class="dstat-val">+${formatPower(pwr)}</div></div>
        <div class="dstat-box"><div class="dstat-lbl">🏷️ 专属词条</div><div class="dstat-val" style="font-size:13px;color:${gm.hasAffix ? gm.series.color : '#94a3b8'}">${gm.affixTag}</div></div>
      </div>
      <div class="detail-forge-box">
        <div class="df-head">
          <span>🔨 装备词条打造</span>
          <span>${Math.round(GEAR_DIRECT_FORGE_RATE * 100)}% 概率出词条</span>
        </div>
        <div class="df-sub">可打造出四大传奇词条：💦水花 ｜ 🛡️铁血 ｜ 🐍曼巴 ｜ ⚡飞人（穿齐 2/4/6/10 件激活套装）</div>
        <button class="big-btn primary" id="btn-forge-gear-affix" ${canAffordForge ? '' : 'disabled'}>
          🔨 ${gm.hasAffix ? '重铸词条' : '打造词条'}（${formatMoney(forgeCost)}）
        </button>
      </div>
      ${ruleBoxHtml}
    </div>
  `;

  const fBtn = document.getElementById('btn-forge-gear-affix');
  if (fBtn) fBtn.addEventListener('click', () => forgeGearAffix(gear, ownerId));

  if (playSfx) sound.playClick();
  document.getElementById('detail-modal').classList.remove('hidden');
  syncFrameAnimations();
}

// ================= PACK OPENING (SINGLE $120 / TEN $1000 / 100-PULL A+ PITY / SCOUT LEVEL) =================
function getScoutLevelInfo() {
  const totalPulls = state.totalPulls || 0;
  let cur = SCOUT_LEVELS[0];
  let next = null;
  for (let i = 0; i < SCOUT_LEVELS.length; i++) {
    if (totalPulls >= SCOUT_LEVELS[i].minPulls) {
      cur = SCOUT_LEVELS[i];
      next = SCOUT_LEVELS[i + 1] || null;
    }
  }
  const pct = next
    ? Math.min(100, ((totalPulls - cur.minPulls) / Math.max(1, next.minPulls - cur.minPulls)) * 100)
    : 100;
  const needNext = next ? Math.max(0, next.minPulls - totalPulls) : 0;
  return { cur, next, totalPulls, pct, needNext };
}

function rollPlayerGrade(pack) {
  const weights = getScoutLevelInfo().cur.weights || pack.gradeWeights;
  const entries = Object.entries(weights);
  const total = entries.reduce((sum, [, w]) => sum + w, 0);
  let r = Math.random() * total;
  for (const [gId, w] of entries) { r -= w; if (r <= 0) return gId; }
  return entries[entries.length - 1][0];
}

function rollPityGrade(pack) {
  const weights = getScoutLevelInfo().cur.weights || pack.gradeWeights;
  const wAp = weights['A+'] || 3.7;
  const wS = weights['S'] || 2.0;
  return Math.random() * (wAp + wS) < wS ? 'S' : 'A+';
}

function openPackModal(packId) {
  const pack = PACKS.find(p => p.id === packId);
  if (!pack) return;
  if (state.stage < pack.unlockStage) { showToast(`🔒 第 ${pack.unlockStage} 关解锁`); return; }

  const mult = state.packMult;
  const totalCost = getPackTotalCost(pack, mult);
  const useTickets = (state.freeTickets || 0) >= mult;
  if (useTickets) {
    state.freeTickets -= mult;
  } else {
    if (state.cash < totalCost) { showToast('💵 钞票不足'); return; }
    state.cash -= totalCost;
  }
  recordDailyStat('pulls', mult);

  sound.playClick();
  const pulled = [];
  const minRank = pack.minGrade ? GRADE_MAP[pack.minGrade].rank : 0;

  const eraPool = Array.isArray(pack.eras)
    ? PLAYERS.filter(p => pack.eras.includes(p.era))
    : pack.era && pack.era !== 'all'
    ? PLAYERS.filter(p => p.era === pack.era)
    : PLAYERS;

  const beforeScoutLv = getScoutLevelInfo().cur.lv;
  for (let rep = 0; rep < mult; rep++) {
    for (let i = 0; i < pack.count; i++) {
      state.totalPulls = (state.totalPulls || 0) + 1;
      state.pityCounter = (state.pityCounter || 0) + 1;
      let isPity = false;
      let gId;
      if (state.pityCounter >= PITY_THRESHOLD) {
        state.pityCounter = 0;
        isPity = true;
        gId = rollPityGrade(pack);
      } else {
        gId = rollPlayerGrade(pack);
        if (i === pack.count - 1 && GRADE_MAP[gId].rank < minRank) gId = pack.minGrade;
      }

      let pool = eraPool.filter(p => p.grade === gId);
      if (pool.length === 0) {
        const targetRank = GRADE_MAP[gId].rank;
        const sorted = [...eraPool].sort((a, b) => Math.abs(GRADE_MAP[a.grade].rank - targetRank) - Math.abs(GRADE_MAP[b.grade].rank - targetRank));
        pool = [sorted[0]];
      }
      const player = pool[Math.floor(Math.random() * pool.length)];
      const gObj = GRADE_MAP[player.grade];

      let statusText = isPity ? '🎯 百抽保底·新入队' : '✨ 新入队', isNew = true;
      markCodexUnlocked(player.id);
      if (!state.roster[player.id]) {
        state.roster[player.id] = makeRosterEntry();
      } else {
        isNew = false;
        state.dupCards[player.id] = (state.dupCards[player.id] || 0) + 1;
        const owned = state.roster[player.id];
        const dups = state.dupCards[player.id];
        if (player.grade === 'S') {
          if (owned.tier === 0) {
            statusText = isPity ? '🎯保底·可进阶SS!' : '🌈 可进阶SS!';
          } else if (owned.tier === 1) {
            statusText = dups >= 2 ? '👑 可进阶SSR!' : `👑 进阶SSR (${dups}/2)`;
          } else {
            statusText = '👑 已满阶SSR';
          }
        } else {
          statusText = isPity ? '🎯 百抽保底·可合成' : '⚗️ 可5合1升阶';
        }
      }
      pulled.push({ player, gObj, tierClass: gObj.tier, soundKey: gObj.sound, isNew, isPity, statusText, flipped: false });
    }
    state.stats.packsOpened += 1;
  }

  const afterScout = getScoutLevelInfo();
  if (afterScout.cur.lv > beforeScoutLv) {
    sound.playWin();
    showToast(`🔎 球探升至 Lv.${afterScout.cur.lv}！高品级与 S 爆率永久提升！`);
  }

  saveState();
  activePackSession = { pack, mult, cards: pulled, ripped: false };
  renderAllPanels();

  document.getElementById('foil-pack').classList.remove('ripping');
  document.getElementById('tear-progress').style.width = '0%';
  document.getElementById('foil-body').style.background = pack.color;
  document.getElementById('foil-badge').textContent = mult === 10 ? '📦 全明星十连 · $1000' : '🎴 单包 · $120';
  document.getElementById('foil-icon').innerHTML = renderBoosterPackSVG('sm');
  document.getElementById('foil-title').textContent = mult === 10 ? '全明星十连礼盒' : pack.name;
  document.getElementById('foil-sub').textContent = mult === 10 ? '一盒 10 张' : '1 张';

  document.getElementById('rip-stage').classList.remove('hidden');
  document.getElementById('reveal-stage').classList.add('hidden');
  document.getElementById('pack-modal').classList.remove('hidden');
}

function executePackRip() {
  if (!activePackSession || activePackSession.ripped) return;
  activePackSession.ripped = true;
  sound.playRip();
  document.getElementById('foil-pack').classList.add('ripping');
  setTimeout(() => {
    document.getElementById('rip-stage').classList.add('hidden');
    showRevealStage();
  }, 340);
}

function showRevealStage() {
  const row = document.getElementById('reveal-cards-row');
  row.innerHTML = '';
  const total = activePackSession.cards.length;
  row.classList.toggle('ten-pull', total > 6);
  const sCount = activePackSession.cards.filter(c => c.tierClass === 's').length;
  document.getElementById('reveal-title').textContent = sCount > 0
    ? `🌟 爆出 ${sCount} 张 S 级传奇金光！（共 ${total} 张）`
    : total > 6
    ? `📦 一盒十连 · 共 ${total} 张（点全翻极速开启）`
    : '点击翻开球星卡';

  activePackSession.cards.forEach((item, idx) => {
    const p = item.player, gObj = item.gObj;
    const card = document.createElement('div');
    card.className = `flip-card rarity-${item.tierClass}`;
    card.innerHTML = `
      <div class="flip-card-inner">
        <div class="flip-face flip-back"><div class="back-ball">🏀</div><div class="back-label">${gObj.tier === 's' ? '✨ S级金卡' : '翻开'}</div></div>
        <div class="flip-face flip-front avatar-frame frame-${gObj.tier}">
          <div class="flip-front-content" style="background: linear-gradient(180deg, ${gObj.bg} 0%, #0c1224 100%)">
            <div class="card-top-bar"><span class="card-pos-tag">${p.pos}</span><span class="rarity-pill" style="background:${gObj.color}">${gObj.id}</span></div>
            <div class="card-av-box">${renderFramedPlayer(p, { gradeId: gObj.id })}</div>
            <div class="card-player-name">${p.name.split('·')[0]}</div>
            <div class="card-result-tag ${item.isNew ? '' : 'is-dup'}">${item.statusText}</div>
          </div>
        </div>
      </div>
    `;
    card.addEventListener('click', () => flipRevealCard(idx, card));
    row.appendChild(card);
  });

  document.getElementById('btn-flip-all').classList.remove('hidden');
  document.getElementById('btn-open-again').classList.add('hidden');
  document.getElementById('btn-close-pack').classList.add('hidden');
  document.getElementById('reveal-stage').classList.remove('hidden');
  syncFrameAnimations();
}

function flipRevealCard(idx, cardEl) {
  if (!activePackSession) return;
  const item = activePackSession.cards[idx];
  if (item.flipped) return;
  item.flipped = true;
  cardEl.classList.add('flipped');
  sound.playReveal(item.soundKey);

  if (activePackSession.cards.every(c => c.flipped)) {
    document.getElementById('btn-flip-all').classList.add('hidden');
    document.getElementById('btn-close-pack').classList.remove('hidden');
    const againBtn = document.getElementById('btn-open-again');
    const cost = getPackTotalCost(activePackSession.pack, activePackSession.mult);
    const hasTickets = (state.freeTickets || 0) >= activePackSession.mult;
    const canAgain = hasTickets || state.cash >= cost;
    if (canAgain) {
      againBtn.textContent = hasTickets
        ? `🎟️ 免费再抽 (余${state.freeTickets}券)`
        : `🎴 再抽 ${formatMoney(cost)}`;
      againBtn.classList.remove('hidden');
    }
    renderAllPanels();
  }
}

function setupTearInteractions() {
  const strip = document.getElementById('foil-tear-strip');
  const packEl = document.getElementById('foil-pack');
  const prog = document.getElementById('tear-progress');
  let dragging = false, startX = 0;

  strip.addEventListener('pointerdown', e => { dragging = true; startX = e.clientX; strip.setPointerCapture(e.pointerId); e.stopPropagation(); });
  strip.addEventListener('pointermove', e => {
    if (!dragging) return;
    const pct = Math.min(100, (Math.max(0, e.clientX - startX) / 130) * 100);
    prog.style.width = `${pct}%`;
    if (pct >= 65) { dragging = false; executePackRip(); }
  });
  strip.addEventListener('pointerup', () => { if (dragging) { dragging = false; executePackRip(); } });
  packEl.addEventListener('click', () => executePackRip());
}

// ================= PLAYER ADVANCEMENT (2x S -> SS | 2x SS -> SSR) & 5-TO-1 SYNTHESIS =================
function getPlayerAdvanceInfo(playerId) {
  const p = PLAYER_MAP[playerId];
  const owned = state.roster[playerId];
  if (!p || !owned || p.grade !== 'S') return { eligible: false, canAdvance: false, isMax: false };
  const dups = state.dupCards[playerId] || 0;
  if (owned.tier >= 2) return { eligible: true, canAdvance: false, isMax: true, fromGradeId: 'SSR', nextGradeId: 'SSR', nextTier: 2, dups, costDups: 0 };
  if (owned.tier === 0) {
    // 2x S -> SS (1 owned S + 1 spare S duplicate)
    return { eligible: true, canAdvance: dups >= 1, isMax: false, fromGradeId: 'S', nextGradeId: 'SS', nextTier: 1, dups, costDups: 1 };
  }
  // tier === 1 (SS): 2x SS -> SSR (1 owned SS + 2 spare S duplicates forming the 2nd SS)
  return { eligible: true, canAdvance: dups >= 2, isMax: false, fromGradeId: 'SS', nextGradeId: 'SSR', nextTier: 2, dups, costDups: 2 };
}

function canAdvancePlayer(playerId) {
  return getPlayerAdvanceInfo(playerId).canAdvance;
}

function advancePlayer(playerId) {
  const adv = getPlayerAdvanceInfo(playerId);
  if (!adv.canAdvance) return;
  const p = PLAYER_MAP[playerId];
  const oldPwr = getPlayerStats(playerId, true).power;

  state.dupCards[playerId] -= adv.costDups;
  if (state.dupCards[playerId] <= 0) delete state.dupCards[playerId];
  state.roster[playerId].tier = adv.nextTier;
  state.stats.ssSynthesized = (state.stats.ssSynthesized || 0) + 1;
  recordDailyStat('crafts', 1);

  const newPwr = getPlayerStats(playerId, true).power;
  saveState();
  renderAllPanels();
  playSSSynthesisCinema(p, oldPwr, newPwr, adv.fromGradeId, adv.nextGradeId);
}

function advanceAllPlayers() {
  let count = 0;
  let bestHero = null;
  const results = [];
  const logs = [];

  let progressed = true;
  while (progressed) {
    progressed = false;
    const readyIds = Object.keys(state.roster).filter(id => canAdvancePlayer(id));
    for (const id of readyIds) {
      const adv = getPlayerAdvanceInfo(id);
      if (!adv.canAdvance) continue;
      const p = PLAYER_MAP[id];
      const oldPwr = getPlayerStats(id, true).power;
      state.dupCards[id] -= adv.costDups;
      if (state.dupCards[id] <= 0) delete state.dupCards[id];
      state.roster[id].tier = adv.nextTier;
      state.stats.ssSynthesized = (state.stats.ssSynthesized || 0) + 1;
      recordDailyStat('crafts', 1);
      const newPwr = getPlayerStats(id, true).power;
      count += 1;
      progressed = true;
      logs.push(`${p.name}➔${adv.nextGradeId}`);
      results.push({ p, oldPwr, newPwr, fromGradeId: adv.fromGradeId, toGradeId: adv.nextGradeId, nextTier: adv.nextTier });
      if (!bestHero || adv.nextTier > bestHero.nextTier || (adv.nextTier === bestHero.nextTier && newPwr > bestHero.newPwr)) {
        bestHero = { p, oldPwr, newPwr, fromGradeId: adv.fromGradeId, toGradeId: adv.nextGradeId, nextTier: adv.nextTier };
      }
    }
  }

  if (count === 0) {
    showToast('🌈 暂无可进阶的 S / SS 球星');
    return;
  }
  saveState();
  renderAllPanels();
  if (results.length === 1 && bestHero) {
    playSSSynthesisCinema(bestHero.p, bestHero.oldPwr, bestHero.newPwr, bestHero.fromGradeId, bestHero.toGradeId);
  } else if (results.length > 1 && bestHero) {
    results.sort((a, b) => b.nextTier - a.nextTier || b.newPwr - a.newPwr);
    const orbHtml = renderFramedPlayer(bestHero.p, { gradeId: bestHero.fromGradeId });
    playFusionCinema({
      mode: 'twin',
      orbHtmls: [orbHtml, orbHtml],
      resultCardHtml: renderFramedPlayer(bestHero.p, { gradeId: bestHero.toGradeId }),
      multiItems: results.map(r => ({
        cardHtml: renderFramedPlayer(r.p, { gradeId: r.toGradeId }),
        label: r.p.name,
        sub: `${r.fromGradeId}➔${r.toGradeId}`,
      })),
      bannerText: `🌈 一键进阶 ${count} 位球星成功！`,
      nameText: `全部 ${count} 次进阶成果`,
      subText: `最高进阶：${bestHero.toGradeId} · ${bestHero.p.name}（⚡${formatPower(bestHero.newPwr)}）`,
      btnText: '✨ 全部收下',
      chargeText: `⚡ 批量聚能 · 进阶 ${count} 位超巨 ⚡`,
    });
  }
  const preview = logs.length > 3 ? `${logs.slice(0, 3).join('、')}等${count}次` : logs.join('、');
  showToast(`🌈 一键进阶成功：${preview}！`);
}

// 5-Slot Interactive Player Synthesis Workbench (C- ~ A+ -> random next grade; NEVER consumes on-court lineup!)
function getSelectablePlayerCopies(playerId) {
  const p = PLAYER_MAP[playerId];
  const owned = state.roster[playerId];
  if (!p || !owned || p.grade === 'S') return 0; // S grade cannot be synthesized
  const dups = state.dupCards[playerId] || 0;
  // On-court starting 5 are strictly protected; only their extra duplicates can be used!
  // Bench (off-court) players can use both extra duplicates AND their bench copy.
  return isPlayerOnCourt(playerId) ? dups : 1 + dups;
}

function getTotalSelectableByGrade(gradeId) {
  let sum = 0;
  for (const id of Object.keys(state.roster)) {
    if (PLAYER_MAP[id]?.grade === gradeId) sum += getSelectablePlayerCopies(id);
  }
  return sum;
}

function sanitizeSelectedPlayerSlots() {
  const counts = {};
  const cleaned = [];
  let lockGrade = null;
  for (const id of selectedPlayerSlots) {
    const p = PLAYER_MAP[id];
    if (!p || p.grade === 'S') continue;
    if (lockGrade === null) lockGrade = p.grade;
    if (p.grade !== lockGrade) continue;
    const avail = getSelectablePlayerCopies(id);
    const used = counts[id] || 0;
    if (used < avail && cleaned.length < 5) {
      counts[id] = used + 1;
      cleaned.push(id);
    }
  }
  selectedPlayerSlots = cleaned;
}

function togglePlayerSynthPick(playerId) {
  sanitizeSelectedPlayerSlots();
  const p = PLAYER_MAP[playerId];
  if (!p || p.grade === 'S') return;
  const avail = getSelectablePlayerCopies(playerId);
  if (avail <= 0) {
    showToast('🛡️ 已上阵球员受保护，不能作为合成材料');
    return;
  }
  const lockGrade = selectedPlayerSlots.length > 0 ? PLAYER_MAP[selectedPlayerSlots[0]]?.grade : null;
  if (lockGrade && lockGrade !== p.grade) {
    showToast(`需选择 5 张同评价（${lockGrade}）球员，或点清空重选`);
    return;
  }
  const picked = selectedPlayerSlots.filter(x => x === playerId).length;
  sound.playClick();
  if (picked < avail && selectedPlayerSlots.length < 5) {
    selectedPlayerSlots.push(playerId);
  } else if (picked > 0) {
    const idx = selectedPlayerSlots.lastIndexOf(playerId);
    if (idx !== -1) selectedPlayerSlots.splice(idx, 1);
  } else {
    showToast('已选满 5 张，点击槽位可移除，或点「🔥 合成」');
    return;
  }
  renderFusionTab();
}

function removePlayerSynthSlot(slotIdx) {
  if (slotIdx < 0 || slotIdx >= selectedPlayerSlots.length) return;
  sound.playClick();
  selectedPlayerSlots.splice(slotIdx, 1);
  renderFusionTab();
}

function clearPlayerSynthSlots() {
  if (!selectedPlayerSlots.length) return;
  sound.playClick();
  selectedPlayerSlots = [];
  renderFusionTab();
}

function autoPickFivePlayers() {
  sanitizeSelectedPlayerSlots();
  const eligibleGrades = [];
  for (let r = 0; r <= 8; r++) {
    const gId = GRADES[r].id;
    if (getTotalSelectableByGrade(gId) >= 5) eligibleGrades.push(gId);
  }
  if (!eligibleGrades.length) {
    showToast('⚡ 暂无凑齐 5 张同评价（未上阵/多余）球员可选中');
    return;
  }

  let targetGrade = eligibleGrades[0];
  if (selectedPlayerSlots.length > 0) {
    const curG = PLAYER_MAP[selectedPlayerSlots[0]]?.grade;
    if (selectedPlayerSlots.length < 5 && eligibleGrades.includes(curG)) {
      targetGrade = curG; // Top off current partial selection
    } else if (selectedPlayerSlots.length === 5 && eligibleGrades.includes(curG)) {
      // Cycle to next eligible grade if user taps 一键选中 again!
      const nextIdx = (eligibleGrades.indexOf(curG) + 1) % eligibleGrades.length;
      targetGrade = eligibleGrades[nextIdx];
      selectedPlayerSlots = [];
    } else {
      selectedPlayerSlots = [];
    }
  }

  // Build ordered pool for targetGrade: spare duplicates FIRST, then lowest-level bench copies!
  const dupUnits = [];
  const benchUnits = [];
  const ids = Object.keys(state.roster)
    .filter(id => PLAYER_MAP[id]?.grade === targetGrade)
    .sort((a, b) => (state.roster[a].level || 1) - (state.roster[b].level || 1));

  ids.forEach(id => {
    const dups = state.dupCards[id] || 0;
    for (let i = 0; i < dups; i++) dupUnits.push(id);
    if (!isPlayerOnCourt(id)) benchUnits.push(id);
  });

  const existingCounts = {};
  selectedPlayerSlots.forEach(id => { existingCounts[id] = (existingCounts[id] || 0) + 1; });

  const allUnits = [...dupUnits, ...benchUnits];
  // Subtract already selected units from allUnits
  const remainingUnits = [];
  const skip = { ...existingCounts };
  for (const id of allUnits) {
    if (skip[id] > 0) { skip[id] -= 1; continue; }
    remainingUnits.push(id);
  }

  for (const id of remainingUnits) {
    if (selectedPlayerSlots.length >= 5) break;
    selectedPlayerSlots.push(id);
  }

  sound.playClick();
  renderFusionTab();
  showToast(`✅ 已选中 5 张 ${targetGrade} 球员，请确认槽位后点击合成`);
}

function confirmSynthesizePlayers() {
  sanitizeSelectedPlayerSlots();
  if (selectedPlayerSlots.length !== 5) {
    showToast('请先选满 5 张同评价球员');
    return;
  }
  const gradeId = PLAYER_MAP[selectedPlayerSlots[0]]?.grade;
  const g = GRADE_MAP[gradeId];
  if (!g || g.rank >= 9) return;
  const nextG = GRADES[g.rank + 1];
  const pool = PLAYERS.filter(p => p.grade === nextG.id);
  if (!pool.length) return;

  // Final safety verification: NEVER consume an on-court starter!
  const needMap = {};
  for (const id of selectedPlayerSlots) needMap[id] = (needMap[id] || 0) + 1;
  for (const [id, cnt] of Object.entries(needMap)) {
    if (cnt > getSelectablePlayerCopies(id)) {
      showToast('⚠️ 选中球员状态已变化，请重新选择');
      sanitizeSelectedPlayerSlots();
      renderFusionTab();
      return;
    }
  }

  // Capture 5 real card visuals for the 5-card pentagon synthesis cinema
  const orbHtmls = selectedPlayerSlots.map(id => renderFramedPlayer(PLAYER_MAP[id], { gradeId }));

  // Consume exact 5 selected cards (consume spare duplicates first; if bench copy consumed, safely return gear!)
  for (const id of selectedPlayerSlots) {
    if ((state.dupCards[id] || 0) > 0) {
      state.dupCards[id] -= 1;
      if (state.dupCards[id] <= 0) delete state.dupCards[id];
    } else if (!isPlayerOnCourt(id) && state.roster[id]) {
      const gearObj = state.roster[id].gear || {};
      for (const sl of GEAR_SLOTS) {
        if (gearObj[sl.id]) state.gearBag.push(gearObj[sl.id]);
      }
      delete state.roster[id];
    }
  }

  selectedPlayerSlots = [];
  const result = pool[Math.floor(Math.random() * pool.length)];
  markCodexUnlocked(result.id);
  let isNew = false;
  if (!state.roster[result.id]) {
    state.roster[result.id] = makeRosterEntry();
    isNew = true;
  } else {
    state.dupCards[result.id] = (state.dupCards[result.id] || 0) + 1;
  }
  state.stats.playerSynthesized = (state.stats.playerSynthesized || 0) + 1;
  recordDailyStat('crafts', 1);

  saveState();
  renderAllPanels();
  playFusionCinema({
    mode: 'five',
    orbHtmls,
    resultCardHtml: renderFramedPlayer(result, { gradeId: nextG.id }),
    bannerText: `⚡ 5 合 1 合成成功！`,
    nameText: `${nextG.id} · ${result.name}${result.realName ? ` (${result.realName})` : ''}`,
    subText: `${gradeId}×5 ➔ ${nextG.id} 级 · ${isNew ? '✨ 新入队' : '⚗️ 重复+1'}`,
    btnText: '✨ 收下新球员',
    chargeText: `⚡ 五卡聚阵 · ${gradeId} ➔ ${nextG.id} ⚡`,
  });
}

function synthesizeAllPlayers() {
  selectedPlayerSlots = [];
  let count = 0;
  let best = null;
  const allResults = [];

  for (let rank = 0; rank <= 8; rank++) {
    const gradeId = GRADES[rank].id;
    const nextG = GRADES[rank + 1];
    const pool = PLAYERS.filter(p => p.grade === nextG.id);
    if (!pool.length) continue;

    while (getTotalSelectableByGrade(gradeId) >= 5) {
      const ids = Object.keys(state.roster)
        .filter(id => PLAYER_MAP[id]?.grade === gradeId)
        .sort((a, b) => (state.roster[a].level || 1) - (state.roster[b].level || 1));

      const dupUnits = [];
      const benchUnits = [];
      ids.forEach(id => {
        const dups = state.dupCards[id] || 0;
        for (let i = 0; i < dups; i++) dupUnits.push(id);
        if (!isPlayerOnCourt(id)) benchUnits.push(id);
      });
      const five = [...dupUnits, ...benchUnits].slice(0, 5);
      if (five.length < 5) break;

      const orbHtmls = five.map(id => renderFramedPlayer(PLAYER_MAP[id], { gradeId }));
      for (const id of five) {
        if ((state.dupCards[id] || 0) > 0) {
          state.dupCards[id] -= 1;
          if (state.dupCards[id] <= 0) delete state.dupCards[id];
        } else if (!isPlayerOnCourt(id) && state.roster[id]) {
          const gearObj = state.roster[id].gear || {};
          for (const sl of GEAR_SLOTS) {
            if (gearObj[sl.id]) state.gearBag.push(gearObj[sl.id]);
          }
          delete state.roster[id];
        }
      }

      const result = pool[Math.floor(Math.random() * pool.length)];
      markCodexUnlocked(result.id);
      let isNew = false;
      if (!state.roster[result.id]) {
        state.roster[result.id] = makeRosterEntry();
        isNew = true;
      } else {
        state.dupCards[result.id] = (state.dupCards[result.id] || 0) + 1;
      }
      state.stats.playerSynthesized = (state.stats.playerSynthesized || 0) + 1;
      recordDailyStat('crafts', 1);
      count += 1;
      allResults.push({ result, nextG, isNew });

      if (!best || nextG.rank > best.nextG.rank) {
        best = { result, gradeId, nextG, isNew, orbHtmls };
      }
    }
  }

  if (count === 0) {
    showToast('⚡ 暂无凑齐 5 张同评价（未上阵/多余）球员可合成');
    return;
  }
  saveState();
  renderAllPanels();
  if (best) {
    allResults.sort((a, b) => b.nextG.rank - a.nextG.rank);
    playFusionCinema({
      mode: 'five',
      orbHtmls: best.orbHtmls,
      resultCardHtml: renderFramedPlayer(best.result, { gradeId: best.nextG.id }),
      multiItems: allResults.length > 1 ? allResults.map(it => ({
        cardHtml: renderFramedPlayer(it.result, { gradeId: it.nextG.id }),
        label: it.result.name,
        sub: `${it.nextG.id}${it.isNew ? ' · 新' : ''}`,
      })) : null,
      bannerText: `🔥 一键合成 ${count} 次！`,
      nameText: allResults.length > 1 ? `全部 ${count} 位合成产出` : `${best.nextG.id} · ${best.result.name}`,
      subText: `最高获得：${best.nextG.id} · ${best.result.name}（已保护全部首发）`,
      btnText: '✨ 全部收下',
      chargeText: `⚡ 五卡聚阵 · 批量合成中 ⚡`,
    });
  }
  showToast(`🔥 一键合成 ${count} 次！最高获得【${best.nextG.id}】${best.result.name}！`);
}

// ================= 5-SLOT INTERACTIVE GEAR SYNTHESIS (C- ~ A+ -> MAX S) =================
function getGearBagCountByTier(tier) {
  return state.gearBag.filter(g => g.tier === tier).length;
}

function sanitizeSelectedGearUids() {
  const bagMap = new Map(state.gearBag.map(g => [g.uid, g]));
  const cleaned = [];
  const seen = new Set();
  let lockTier = null;
  for (const uid of selectedGearUids) {
    const g = bagMap.get(uid);
    if (!g || g.tier >= GEAR_QUALITIES.length - 1 || seen.has(uid)) continue;
    if (lockTier === null) lockTier = g.tier;
    if (g.tier !== lockTier) continue;
    if (cleaned.length < 5) {
      seen.add(uid);
      cleaned.push(uid);
    }
  }
  selectedGearUids = cleaned;
}

function toggleGearGroupPick(seriesId, slotId, tier) {
  sanitizeSelectedGearUids();
  if (tier >= GEAR_QUALITIES.length - 1) {
    const sample = state.gearBag.find(g => g.seriesId === seriesId && g.slotId === slotId && g.tier === tier);
    if (sample) openGearDetail(sample);
    return;
  }
  const lockTier = selectedGearUids.length > 0
    ? state.gearBag.find(g => g.uid === selectedGearUids[0])?.tier
    : null;
  if (lockTier !== null && lockTier !== undefined && lockTier !== tier) {
    showToast(`需选择 5 件同评价（${GEAR_QUALITIES[lockTier].id}）护具，或点清空重选`);
    return;
  }
  const matches = state.gearBag.filter(g => g.seriesId === seriesId && g.slotId === slotId && g.tier === tier);
  const pickedSet = new Set(selectedGearUids);
  const nextFree = matches.find(g => !pickedSet.has(g.uid));
  sound.playClick();
  if (nextFree && selectedGearUids.length < 5) {
    selectedGearUids.push(nextFree.uid);
  } else {
    // Remove last selected piece from this group
    const matchUids = new Set(matches.map(g => g.uid));
    for (let i = selectedGearUids.length - 1; i >= 0; i--) {
      if (matchUids.has(selectedGearUids[i])) {
        selectedGearUids.splice(i, 1);
        break;
      }
    }
  }
  renderGearTab();
}

function removeGearSynthSlot(slotIdx) {
  if (slotIdx < 0 || slotIdx >= selectedGearUids.length) return;
  sound.playClick();
  selectedGearUids.splice(slotIdx, 1);
  renderGearTab();
}

function clearGearSynthSlots() {
  if (!selectedGearUids.length) return;
  sound.playClick();
  selectedGearUids = [];
  renderGearTab();
}

function isAffixedGear(g) {
  return Boolean(g && GEAR_SERIES[g.seriesId]);
}

function getPlainGearCountByTier(tier) {
  return state.gearBag.filter(g => g.tier === tier && !isAffixedGear(g)).length;
}

function autoPickFiveGear() {
  sanitizeSelectedGearUids();
  // Default-protect gear that already has a legendary affix (水花 / 铁血 / 曼巴)!
  const eligibleTiers = [];
  for (let t = 0; t < GEAR_QUALITIES.length - 1; t++) {
    if (getPlainGearCountByTier(t) >= 5) eligibleTiers.push(t);
  }
  if (!eligibleTiers.length) {
    showToast('🛡️ 暂无凑齐 5 件无词条空闲护具（已自动保护带词条护具）');
    return;
  }

  let targetTier = eligibleTiers[0];
  if (selectedGearUids.length > 0) {
    const curT = state.gearBag.find(g => g.uid === selectedGearUids[0])?.tier;
    if (selectedGearUids.length < 5 && eligibleTiers.includes(curT)) {
      targetTier = curT;
    } else if (selectedGearUids.length === 5 && eligibleTiers.includes(curT)) {
      const nextIdx = (eligibleTiers.indexOf(curT) + 1) % eligibleTiers.length;
      targetTier = eligibleTiers[nextIdx];
      selectedGearUids = [];
    } else {
      selectedGearUids = [];
    }
  }

  const pickedSet = new Set(selectedGearUids);
  const candidates = state.gearBag.filter(g => g.tier === targetTier && !isAffixedGear(g) && !pickedSet.has(g.uid));
  for (const g of candidates) {
    if (selectedGearUids.length >= 5) break;
    selectedGearUids.push(g.uid);
  }

  sound.playClick();
  renderGearTab();
  showToast(`✅ 已选中 5 件无词条 ${GEAR_QUALITIES[targetTier].id} 护具（词条护具已保护）`);
}

function confirmSynthesizeGear() {
  sanitizeSelectedGearUids();
  if (selectedGearUids.length !== 5) {
    showToast('请先选满 5 件同评价护具');
    return;
  }
  const bagMap = new Map(state.gearBag.map(g => [g.uid, g]));
  const pickedItems = selectedGearUids.map(uid => bagMap.get(uid)).filter(Boolean);
  const affixedCnt = pickedItems.filter(isAffixedGear).length;
  if (affixedCnt > 0) {
    if (!confirm(`⚠️ 当前选中的材料中包含 ${affixedCnt} 件已拥有传奇词条（水花/铁血/曼巴）的护具，确认消耗它们进行升阶打造吗？`)) return;
  }
  const first = pickedItems[0];
  if (!first || first.tier >= GEAR_QUALITIES.length - 1) return;

  const orbHtmls = selectedGearUids.map(uid => renderFramedGear(bagMap.get(uid)));
  const fromQ = GEAR_QUALITIES[first.tier];

  const removeSet = new Set(selectedGearUids);
  state.gearBag = state.gearBag.filter(g => !removeSet.has(g.uid));
  selectedGearUids = [];

  const slotId = GEAR_SLOTS[Math.floor(Math.random() * GEAR_SLOTS.length)].id;
  const nextTier = first.tier + 1;
  const affixRate = GEAR_SYNTH_AFFIX_RATES[nextTier] || 0.4;
  const rolledAffix = rollForgedAffix(null, affixRate);
  const seriesId = rolledAffix || 'plain';
  const card = { uid: nextUid(), seriesId, slotId, tier: nextTier };
  state.gearBag.push(card);
  state.stats.gearSynthesized = (state.stats.gearSynthesized || 0) + 1;
  recordDailyStat('crafts', 1);

  const gm = getGearDisplayMeta(card);
  saveState();
  renderAllPanels();
  playFusionCinema({
    mode: 'five',
    orbHtmls,
    resultCardHtml: renderFramedGear(card),
    bannerText: gm.hasAffix ? `✨ 打造出【${gm.affixTag}】词条！` : '🔨 护具升阶打造成功！',
    nameText: `${gm.q.id} · ${gm.name}`,
    subText: `${fromQ.id}×5 ➔ ${gm.q.id}级 · ⚡+${formatPower(getGearPiecePower(card))}${gm.hasAffix ? ` · ${gm.affixTag}` : ' · 无词条(可继续打造)'}`,
    btnText: '✨ 收下护具',
    chargeText: `🔨 五件聚炉 · ${fromQ.id} ➔ ${gm.q.id} 🔨`,
  });
}

function synthesizeAllGear() {
  selectedGearUids = [];
  let count = 0;
  let affixHitCount = 0;
  let best = null;
  const allGearResults = [];

  for (let t = 0; t < GEAR_QUALITIES.length - 1; t++) {
    while (getPlainGearCountByTier(t) >= 5) {
      const five = state.gearBag.filter(g => g.tier === t && !isAffixedGear(g)).slice(0, 5);
      const orbHtmls = five.map(g => renderFramedGear(g));
      const removeSet = new Set(five.map(g => g.uid));
      state.gearBag = state.gearBag.filter(g => !removeSet.has(g.uid));

      const slotId = GEAR_SLOTS[Math.floor(Math.random() * GEAR_SLOTS.length)].id;
      const nextTier = t + 1;
      const rolledAffix = rollForgedAffix(null, GEAR_SYNTH_AFFIX_RATES[nextTier] || 0.4);
      const seriesId = rolledAffix || 'plain';
      if (rolledAffix) affixHitCount += 1;
      const card = { uid: nextUid(), seriesId, slotId, tier: nextTier };
      state.gearBag.push(card);
      state.stats.gearSynthesized = (state.stats.gearSynthesized || 0) + 1;
      recordDailyStat('crafts', 1);
      count += 1;

      const gm = getGearDisplayMeta(card);
      allGearResults.push({ card, gm });
      if (!best || nextTier > best.gm.tier || (nextTier === best.gm.tier && gm.hasAffix && !best.gm.hasAffix)) {
        best = { card, gm, orbHtmls };
      }
    }
  }

  if (count === 0) {
    showToast('🔨 暂无凑齐 5 件无词条空闲护具可打造（已自动保护带词条护具）');
    return;
  }
  saveState();
  renderAllPanels();
  if (best) {
    allGearResults.sort((a, b) => b.gm.tier - a.gm.tier || (b.gm.hasAffix ? 1 : 0) - (a.gm.hasAffix ? 1 : 0));
    playFusionCinema({
      mode: 'five',
      orbHtmls: best.orbHtmls,
      resultCardHtml: renderFramedGear(best.card),
      multiItems: allGearResults.length > 1 ? allGearResults.map(it => ({
        cardHtml: renderFramedGear(it.card),
        label: it.gm.name,
        sub: `${it.gm.q.id}${it.gm.hasAffix ? ` · ${it.gm.affixTag}` : ''}`,
      })) : null,
      bannerText: `🔥 一键打造 ${count} 次${affixHitCount > 0 ? `（出词条×${affixHitCount}）` : ''}！`,
      nameText: allGearResults.length > 1 ? `全部 ${count} 件打造产出` : `${best.gm.q.id} · ${best.gm.name}`,
      subText: `最高获得：${best.gm.q.id} · ${best.gm.name}（⚡+${formatPower(getGearPiecePower(best.card))}）`,
      btnText: '✨ 全部收下',
      chargeText: `🔨 五件聚炉 · 批量打造中 🔨`,
    });
  }
  showToast(`🔥 一键打造 ${count} 次（出词条 ${affixHitCount} 件）！最高【${best.gm.q.id}】${best.gm.name}`);
}

function hasAnyFusionOrDismantleReady() {
  if (Object.keys(state.roster).some(id => canAdvancePlayer(id))) return true;
  for (let r = 0; r <= 8; r++) if (getTotalSelectableByGrade(GRADES[r].id) >= 5) return true;
  for (let t = 0; t < GEAR_QUALITIES.length - 1; t++) if (getGearBagCountByTier(t) >= 5) return true;
  return false;
}

function openGearModal(playerId, slotId = 'shoes') {
  const st = getPlayerStats(playerId, true);
  if (!st.gearUnlocked) { showToast(`🔒 需升至 ${GEAR_UNLOCK_POWER} 能力值（差 ${GEAR_UNLOCK_POWER - st.basePower}）`); return; }
  sound.playClick();
  activeGearModal = { playerId, slotId };
  renderGearModal();
  document.getElementById('gear-modal').classList.remove('hidden');
}

function autoEquipBestGearForPlayer(playerId) {
  const owned = state.roster[playerId];
  if (!owned) return;
  let changed = 0;
  for (const sl of GEAR_SLOTS) {
    const cur = owned.gear[sl.id];
    const curScore = cur ? (cur.tier * 100 + (GEAR_SERIES[cur.seriesId] ? 35 : 0)) : -1;
    const cands = state.gearBag
      .filter(g => g.slotId === sl.id)
      .sort((a, b) => (b.tier * 100 + (GEAR_SERIES[b.seriesId] ? 35 : 0)) - (a.tier * 100 + (GEAR_SERIES[a.seriesId] ? 35 : 0)));
    if (cands.length > 0) {
      const best = cands[0];
      const bestScore = best.tier * 100 + (GEAR_SERIES[best.seriesId] ? 35 : 0);
      if (bestScore > curScore) {
        if (cur) state.gearBag.push(cur);
        state.gearBag = state.gearBag.filter(x => x.uid !== best.uid);
        owned.gear[sl.id] = best;
        changed += 1;
      }
    }
  }
  if (changed === 0) {
    showToast('当前已穿戴背包中各部位最强护具');
    return;
  }
  sound.playUpgrade();
  saveState();
  renderGearModal();
  renderAllPanels();
  if (activeDetailPlayerId === playerId && !document.getElementById('detail-modal').classList.contains('hidden')) openPlayerDetail(playerId, false);
  showToast(`⚡ 已一键换上 ${changed} 件更强护具！`);
}

function unequipAllGearForPlayer(playerId) {
  const owned = state.roster[playerId];
  if (!owned) return;
  let removed = 0;
  for (const sl of GEAR_SLOTS) {
    if (owned.gear[sl.id]) {
      state.gearBag.push(owned.gear[sl.id]);
      owned.gear[sl.id] = null;
      removed += 1;
    }
  }
  if (removed === 0) { showToast('当前未穿戴任何护具'); return; }
  sound.playClick();
  saveState();
  renderGearModal();
  renderAllPanels();
  if (activeDetailPlayerId === playerId && !document.getElementById('detail-modal').classList.contains('hidden')) openPlayerDetail(playerId, false);
  showToast(`🧹 已卸下全部 ${removed} 件护具到背包`);
}

function renderGearModal() {
  const { playerId, slotId } = activeGearModal;
  if (!playerId) return;
  const p = PLAYER_MAP[playerId], owned = state.roster[playerId], st = getPlayerStats(playerId, true);
  const eqCount = GEAR_SLOTS.filter(sl => Boolean(owned.gear[sl.id])).length;

  document.getElementById('gs-avatar').innerHTML = renderFramedPlayer(p, { gradeId: st.gradeObj.id, zone: Boolean(st.zoneSeries) });
  document.getElementById('gs-name').textContent = `${p.name} · 穿戴 ${eqCount}/10`;
  document.getElementById('gs-sub').textContent = `能力值 ${formatPower(st.power)}${st.zoneSeries ? ` · ${st.zoneSeries.icon}${st.zoneSeries.name}` : ''}`;

  // Live full-body visual paper-doll wearing all equipped gear + flashy set aura!
  const fbEl = document.getElementById('gs-fullbody');
  if (fbEl) fbEl.innerHTML = renderFullBodyGearSVG(p, owned.gear, st.bestSetSeries || st.zoneSeries, st.bestSetCount || 0);
  const pdStage = document.querySelector('#gear-modal .paperdoll-stage');
  if (pdStage) pdStage.classList.toggle('set-lit', (st.bestSetCount || 0) >= 2);

  const leftCol = document.getElementById('gs-slots-left');
  const rightCol = document.getElementById('gs-slots-right');
  if (leftCol) leftCol.innerHTML = '';
  if (rightCol) rightCol.innerHTML = '';

  GEAR_SLOTS.forEach(sl => {
    const eq = owned.gear[sl.id];
    const box = document.createElement('div');
    box.className = `pd-slot ${slotId === sl.id ? 'selected' : ''}`;
    if (eq) {
      const gm = getGearDisplayMeta(eq);
      box.style.borderColor = slotId === sl.id ? '#fde047' : gm.q.color;
      box.innerHTML = `${renderFramedGear(eq)}<div class="pd-slot-lbl" style="color:${gm.color}">${sl.short}</div>`;
    } else {
      box.innerHTML = `<div class="pd-slot-empty">${sl.icon}</div><div class="pd-slot-lbl">${sl.short}</div>`;
    }
    box.addEventListener('click', () => { sound.playClick(); activeGearModal.slotId = sl.id; renderGearModal(); });
    if (sl.side === 'left' && leftCol) leftCol.appendChild(box);
    else if (rightCol) rightCol.appendChild(box);
  });

  const setBox = document.getElementById('gs-set-status');
  setBox.innerHTML = st.activeSets.length
    ? st.activeSets.map(a => `<div class="set-lit">${a.count >= 10 ? '👑' : a.isZone ? '🔥' : '✨'} ${a.series.name}(${a.count}/10) · ${a.desc}</div>`).join('')
    : `<div>穿齐同词条 2 / 4 / 6 / 10 件激活多档套装（曼巴 / 水花 / 铁血 / 飞人）</div>`;

  const list = document.getElementById('gs-pick-list');
  list.innerHTML = '';

  const eq = owned.gear[slotId];
  if (eq) {
    const gm = getGearDisplayMeta(eq);
    const row = document.createElement('div');
    row.className = 'vault-item';
    row.style.borderColor = gm.q.color;
    const reforgeCost = GEAR_FORGE_COSTS[gm.tier] || 70000;
    row.innerHTML = `${renderFramedGear(eq)}<div><div class="gtc-name" style="text-align:left;color:${gm.color}">${gm.name} <span style="font-size:10px;color:#94a3b8">⚡+${formatPower(getGearPiecePower(eq))}</span></div><div style="font-size:10px;color:${gm.hasAffix ? '#fde047' : '#94a3b8'}">${gm.hasAffix ? `⚡ ${gm.ruleTag}` : '⚙️ 无词条（可重铸出词条）'}</div></div><div class="vault-btns"><button class="card-btn starup" data-forge="1" title="花费 ${formatMoney(reforgeCost)} 重铸词条">✨重铸词条</button><button class="card-btn shard-info" data-unequip="1" style="cursor:pointer;color:#fb7185;border-color:#fb7185">卸下</button></div>`;
    row.querySelector('.avatar-frame').addEventListener('click', () => openGearDetail(eq, playerId));
    row.querySelector('[data-forge]').addEventListener('click', () => forgeGearAffix(eq, playerId, true));
    row.querySelector('[data-unequip]').addEventListener('click', () => {
      sound.playClick(); state.gearBag.push(eq); owned.gear[slotId] = null; saveState(); renderGearModal(); renderAllPanels();
      if (activeDetailPlayerId === playerId && !document.getElementById('detail-modal').classList.contains('hidden')) openPlayerDetail(playerId, false);
    });
    list.appendChild(row);
  }

  const cands = state.gearBag.filter(g => g.slotId === slotId).sort((a, b) => b.tier - a.tier || (GEAR_SERIES[b.seriesId] ? 1 : 0) - (GEAR_SERIES[a.seriesId] ? 1 : 0));
  if (cands.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'gear-empty';
    empty.textContent = `暂无空闲【${GEAR_SLOTS.find(x => x.id === slotId).short}】（打完精英关必掉护具）`;
    list.appendChild(empty);
  } else {
    cands.forEach(g => {
      const gm = getGearDisplayMeta(g);
      const row = document.createElement('div');
      row.className = 'vault-item';
      row.style.borderColor = gm.q.color;
      row.innerHTML = `${renderFramedGear(g)}<div><div class="gtc-name" style="text-align:left;color:${gm.color}">${gm.name} <span style="font-size:10px;color:#94a3b8">⚡+${formatPower(getGearPiecePower(g))}</span></div><div style="font-size:10px;color:${gm.hasAffix ? '#fde047' : '#94a3b8'}">${gm.hasAffix ? `⚡ ${gm.ruleTag}` : '⚙️ 无词条'}</div></div><button class="card-btn lvlup">穿戴</button>`;
      row.querySelector('.avatar-frame').addEventListener('click', () => openGearDetail(g));
      row.querySelector('button').addEventListener('click', () => {
        sound.playUpgrade();
        if (owned.gear[slotId]) state.gearBag.push(owned.gear[slotId]);
        state.gearBag = state.gearBag.filter(x => x.uid !== g.uid);
        owned.gear[slotId] = g;
        saveState(); renderGearModal(); renderAllPanels();
        if (activeDetailPlayerId === playerId && !document.getElementById('detail-modal').classList.contains('hidden')) openPlayerDetail(playerId, false);
      });
      list.appendChild(row);
    });
  }
}

// ================= FRIEND CLASH / SEASON PLAYOFFS / SECRET CHALLENGE =================
function startBossShowdown(opts) {
  const team = getTeamComputed();
  const effectivePower = Math.round(team.power * (team.hasDynastyZone ? 1.22 : 1));
  activeBossSession = {
    kind: opts.kind || 'friend',
    tagText: opts.tagText || '⚔️ 好友约战',
    name: opts.name || '好友战队',
    bossPower: opts.power,
    rewardCash: opts.rewardCash != null ? opts.rewardCash : Math.max(500, Math.round(opts.power * 2.5)),
    rewardTickets: opts.rewardTickets || 0,
    rewardGear: opts.rewardGear || 0,
    onWin: opts.onWin || null,
    team, effectivePower, round: 0, maxRounds: 6, homeScore: 0, awayScore: 0,
    clutchAvailable: true, clutchArmed: false, timer: null,
  };

  const tagEl = document.querySelector('#boss-modal .boss-tag');
  if (tagEl) tagEl.textContent = activeBossSession.tagText;
  document.getElementById('boss-modal-title').textContent = `⚔️ VS ${activeBossSession.name}`;
  document.getElementById('boss-away-label').textContent = activeBossSession.name.slice(0, 6);
  document.getElementById('boss-home-score').textContent = '0';
  document.getElementById('boss-away-score').textContent = '0';
  document.getElementById('boss-round-txt').textContent = '1 / 6';
  document.getElementById('boss-power-txt').textContent = `${formatPower(effectivePower)} vs ${formatPower(activeBossSession.bossPower)}`;
  document.getElementById('boss-clash-log').innerHTML = '';

  const btn = document.getElementById('btn-boss-clutch');
  btn.disabled = false; btn.classList.remove('hidden'); btn.textContent = '🔥 绝杀爆发';
  document.getElementById('btn-boss-close').classList.add('hidden');
  document.getElementById('boss-modal').classList.remove('hidden');
  sound.playSkill();
  activeBossSession.timer = setInterval(stepBossRound, 680);
}

function stepBossRound() {
  const s = activeBossSession;
  if (!s) return;
  s.round += 1;
  document.getElementById('boss-round-txt').textContent = `${s.round} / ${s.maxRounds}`;
  const actor = s.team.members[Math.floor(Math.random() * 5)];
  const ratio = s.effectivePower / Math.max(1, s.bossPower);
  const logBox = document.getElementById('boss-clash-log');
  const addLine = (txt, cls) => { const d = document.createElement('div'); d.className = `bcl-line ${cls}`; d.textContent = txt; logBox.prepend(d); };

  let hp = 0;
  const trioMult = getComboBonuses().trioActive ? 2 : 1;
  if (s.clutchArmed) { s.clutchArmed = false; hp = 5 * trioMult; sound.playDunk(); addLine(`🔥 ${actor.player.name} 绝杀爆发 +${hp}${trioMult > 1 ? ' (铁三角×2)' : ''}`, 'skill'); }
  else if (Math.random() < Math.min(0.95, Math.max(0.28, 0.56 * ratio))) { hp = (Math.random() < 0.45 ? 3 : 2) * trioMult; sound.playSwish(hp >= 3); addLine(`🏀 ${actor.player.name} +${hp}${trioMult > 1 ? ' (铁三角×2)' : ''}`, trioMult > 1 ? 'skill' : 'good'); }
  else { sound.playBlock(); addLine(`💨 我方打铁`, ''); }

  const ap = Math.random() < Math.min(0.88, Math.max(0.20, 0.56 / ratio)) ? (Math.random() < 0.35 ? 3 : 2) : 0;
  if (ap) addLine(`⚠️ ${s.name.slice(0, 4)} +${ap}`, 'bad');
  s.homeScore += hp; s.awayScore += ap;
  document.getElementById('boss-home-score').textContent = s.homeScore;
  document.getElementById('boss-away-score').textContent = s.awayScore;

  if (s.round >= s.maxRounds) {
    clearInterval(s.timer);
    if (s.homeScore === s.awayScore) { s.homeScore += 2; document.getElementById('boss-home-score').textContent = s.homeScore; }
    document.getElementById('btn-boss-clutch').classList.add('hidden');
    document.getElementById('btn-boss-close').classList.remove('hidden');
    if (s.homeScore > s.awayScore) {
      sound.playWin();
      if (s.rewardCash) state.cash += s.rewardCash;
      if (s.rewardTickets) state.freeTickets = (state.freeTickets || 0) + s.rewardTickets;
      for (let i = 0; i < (s.rewardGear || 0); i++) dropRareGearCard(state.stage + 10, true, true);
      const extra = `${s.rewardTickets ? ` · 🎟️×${s.rewardTickets}` : ''}${s.rewardGear ? ` · 🛡️×${s.rewardGear}` : ''}`;
      addLine(`🏆 胜利！+${formatMoney(s.rewardCash)}${extra}`, 'skill');
      if (typeof s.onWin === 'function') s.onWin(addLine);
    } else {
      addLine(`💔 惜败，升级阵容后再战！`, 'bad');
    }
    saveState(); renderAllPanels();
  }
}

// ================= v2.9.4 SEASON PLAYOFFS, HALL OF FAME & GRASSROOTS AWAKENING =================
function getOriginalAwakenLevel(playerId) {
  return Math.max(0, Math.min(4, Number(state.awakenLevels?.[playerId]) || 0));
}

function getOriginalAwakenTitle(player) {
  if (!player || player.era !== 'original') return player?.title || '';
  const lv = getOriginalAwakenLevel(player.id);
  const titles = ORIGINAL_AWAKEN_TITLES[player.id];
  return (titles && titles[lv]) ? titles[lv] : player.title;
}

function getSeasonMatchConfig(seasonNum, roundIdx) {
  const rnd = SEASON_ROUNDS[Math.max(0, Math.min(SEASON_ROUNDS.length - 1, roundIdx))];
  const oppIdx = (seasonNum * 5 + roundIdx * 3) % OPPONENT_TEAMS.length;
  const opp = OPPONENT_TEAMS[oppIdx] || OPPONENT_TEAMS[0];
  // Tougher season scaling: Season 1 Finals ~16K, Season 2 ~51K, Season 3 ~164K...
  const seasonBase = 4800 * Math.pow(3.2, seasonNum - 1);
  const oppPower = Math.round(seasonBase * rnd.powerMult);
  const rewardCash = Math.round(rnd.rewardCash * Math.pow(1.9, seasonNum - 1));
  return { seasonNum, rnd, opp, oppPower, rewardCash };
}

function startSeasonMatch() {
  if (!state.season) state.season = { num: 1, roundIdx: 0, completed: false };
  if (state.season.completed) {
    startNextSeason();
    return;
  }
  const mc = getSeasonMatchConfig(state.season.num, state.season.roundIdx);
  startBossShowdown({
    kind: 'season',
    tagText: `🏆 第 ${mc.seasonNum} 赛季 · ${mc.rnd.icon} ${mc.rnd.name}`,
    name: `${mc.opp.icon}${mc.opp.name}`,
    power: mc.oppPower,
    rewardCash: mc.rewardCash,
    rewardTickets: mc.rnd.tickets,
    rewardGear: mc.rnd.gear,
    onWin: addLine => {
      if (mc.rnd.isFinals) {
        // NBA CHAMPIONSHIP WON!
        if (!state.hallOfFame) state.hallOfFame = { rings: 0, championships: [], grassrootsChampion: false };
        state.hallOfFame.rings += 1;
        state.season.completed = true;

        const team = getTeamComputed();
        const sorted = [...team.members].sort((a, b) => b.eff.power - a.eff.power);
        const fmvp = sorted[0]?.player?.name || '无';
        const mvp = sorted[1]?.player?.name || fmvp;
        const threeKing = (sorted.find(m => m.player.style === 'three') || sorted[0])?.player?.name || fmvp;
        state.hallOfFame.championships.unshift({
          season: mc.seasonNum,
          opponent: `${mc.opp.icon}${mc.opp.name}`,
          fmvp,
          mvp,
          threeKing,
          rosterNames: team.members.map(m => m.player.name),
          power: team.power,
        });
        if (state.hallOfFame.championships.length > 20) state.hallOfFame.championships.length = 20;
        sound.playSSExplosion();
        addLine(`💍 夺得第 ${mc.seasonNum} 赛季总冠军！FMVP：${fmvp}（永久能力+8%·钞票+8%）`, 'skill');
        showToast(`🏆 恭喜夺得第 ${mc.seasonNum} 赛季总冠军！💍 戒指 +1！`);
      } else {
        state.season.roundIdx += 1;
        addLine(`✅ 晋级下一轮：${SEASON_ROUNDS[state.season.roundIdx].name}！`, 'good');
      }
    },
  });
}

function startNextSeason() {
  if (!state.season) state.season = { num: 1, roundIdx: 0, completed: false };
  state.season.num += 1;
  state.season.roundIdx = 0;
  state.season.completed = false;
  sound.playUpgrade();
  saveState();
  renderAllPanels();
  showToast(`🏆 第 ${state.season.num} 赛季开幕！向下一枚总冠军戒指进发！`);
}

function startGrassrootsChallenge() {
  const team = getTeamComputed();
  const origCount = team.members.filter(m => m.player.era === 'original').length;
  if (origCount < 5) {
    showToast(`🌟 隐藏挑战需要首发 5 人全部为「原创」球星（当前 ${origCount}/5）`);
    return;
  }
  const allStarPower = Math.max(15000, Math.round(team.power * 1.45));
  startBossShowdown({
    kind: 'grassroots',
    tagText: '🌟 隐藏终极挑战 · 草根逆袭',
    name: '⭐NBA全明星联队',
    power: allStarPower,
    rewardCash: 50000,
    rewardTickets: 10,
    rewardGear: 1,
    onWin: addLine => {
      if (!state.hallOfFame) state.hallOfFame = { rings: 0, championships: [], grassrootsChampion: false };
      const firstClear = !state.hallOfFame.grassrootsChampion;
      state.hallOfFame.grassrootsChampion = true;
      sound.playSSExplosion();
      addLine(firstClear ? '👑 解锁【草根传奇冠军】永久称号：原创球星能力+50% · 钞票+25%！' : '👑 再次击败全明星联队！草根不朽！', 'skill');
      showToast('👑 草根逆袭成功！全队原创球星永久能力 +50% · 钞票 +25%！');
    },
  });
}

function awakenOriginalPlayer(playerId) {
  const p = PLAYER_MAP[playerId];
  const owned = state.roster[playerId];
  if (!p || p.era !== 'original' || !owned) return;
  const curLv = getOriginalAwakenLevel(playerId);
  if (curLv >= ORIGINAL_AWAKEN_STAGES.length) return;
  const nextStage = ORIGINAL_AWAKEN_STAGES[curLv];
  if (owned.level < nextStage.reqLv) {
    showToast(`🔒 需先将 ${p.name} 升至 Lv.${nextStage.reqLv}（当前 Lv.${owned.level}）`);
    return;
  }
  if (state.cash < nextStage.cost) {
    showToast(`💵 钞票不足（需要 ${formatMoney(nextStage.cost)}）`);
    return;
  }
  state.cash -= nextStage.cost;
  if (!state.awakenLevels) state.awakenLevels = {};
  state.awakenLevels[playerId] = curLv + 1;
  recordDailyStat('crafts', 1);
  sound.playSSExplosion();
  saveState();
  renderAllPanels();
  const newTitle = getOriginalAwakenTitle(p);
  showToast(`🌟 ${p.name} 完成${nextStage.label}！获得称号【${newTitle}】，永久能力 +${Math.round(nextStage.powerBonus * 100)}%！`);
}

function renderSeasonTab() {
  if (!state.season) state.season = { num: 1, roundIdx: 0, completed: false };
  if (!state.hallOfFame) state.hallOfFame = { rings: 0, championships: [], grassrootsChampion: false };
  const team = getTeamComputed();
  const rings = state.hallOfFame.rings || 0;

  // 1. Playoffs Sub-tab
  const poBody = document.getElementById('season-playoffs-body');
  if (poBody) {
    const mc = getSeasonMatchConfig(state.season.num, state.season.roundIdx);
    const done = state.season.completed;
    const stepsHtml = SEASON_ROUNDS.map(r => {
      const isDone = done || r.idx < state.season.roundIdx;
      const isCur = !done && r.idx === state.season.roundIdx;
      return `<div class="bracket-step ${isDone ? 'done' : isCur ? 'current' : ''}">
        <span style="font-size:15px">${isDone ? '✅' : r.icon}</span>
        <span>${r.name.replace('NBA ', '').replace('排位战', '')}</span>
      </div>`;
    }).join('');

    poBody.innerHTML = `
      <div class="season-hero-card">
        <div class="season-hero-top">
          <div class="season-title">🏆 第 ${state.season.num} 赛季 · 季后赛征程</div>
          <div class="season-ring-pill">💍 ×${rings}（全队+${rings * 8}%）</div>
        </div>
        <div class="bracket-steps">${stepsHtml}</div>
      </div>
      <div class="season-match-card">
        ${done ? `
          <div style="text-align:center;padding:8px 0">
            <div style="font-size:28px">🏆💍🎉</div>
            <div style="font-size:15px;font-weight:900;color:#fde047;margin:4px 0">第 ${state.season.num} 赛季总冠军已收入囊中！</div>
            <div style="font-size:11px;color:#94a3b8;margin-bottom:10px">冠军旗帜与 FMVP 已永久铭刻在球队荣誉室</div>
            <button type="button" class="big-btn primary" id="btn-season-next" style="width:100%">🚀 开启第 ${state.season.num + 1} 赛季</button>
          </div>
        ` : `
          <div style="font-size:12px;font-weight:900;color:#fde047;text-align:center">${mc.rnd.icon} 当前轮次：${mc.rnd.name}</div>
          <div class="smc-vs-row">
            <div class="smc-team">
              <div class="smc-team-name">🏀 我方五虎</div>
              <div class="smc-team-pwr">⚡ ${formatPower(team.power)}</div>
            </div>
            <div style="font-weight:900;color:#fb7185;font-size:14px">VS</div>
            <div class="smc-team">
              <div class="smc-team-name">${mc.opp.icon} ${mc.opp.name}</div>
              <div class="smc-team-pwr" style="color:#fbbf24">⚡ ${formatPower(mc.oppPower)}</div>
            </div>
          </div>
          <div class="smc-reward-row">
            胜场奖励：💵 ${formatMoney(mc.rewardCash)} · 🎟️ 抽卡券×${mc.rnd.tickets}${mc.rnd.gear ? ' · 🛡️ 护具×1' : ''}${mc.rnd.isFinals ? ' · 💍 总冠军戒指×1' : ''}
          </div>
          <button type="button" class="big-btn primary" id="btn-season-play" style="width:100%">⚔️ 出战 ${mc.rnd.name}</button>
        `}
      </div>
    `;
    const playBtn = document.getElementById('btn-season-play');
    if (playBtn) playBtn.addEventListener('click', () => startSeasonMatch());
    const nextBtn = document.getElementById('btn-season-next');
    if (nextBtn) nextBtn.addEventListener('click', () => startNextSeason());
  }

  // 2. Hall of Fame Sub-tab
  const hallBody = document.getElementById('season-hall-body');
  if (hallBody) {
    const champs = state.hallOfFame.championships || [];
    const origOnCourt = team.members.filter(m => m.player.era === 'original').length;
    const grCleared = Boolean(state.hallOfFame.grassrootsChampion);
    hallBody.innerHTML = `
      <div class="hall-summary-card">
        <div class="hall-rings-big">💍 球队总冠军戒指 ×${rings}</div>
        <div class="hall-buff-line">永久王朝光环：⚡ 全队能力 +${rings * 8}% ｜ 💵 钞票收益 +${rings * 8}%</div>
      </div>
      <div class="secret-challenge-card ${grCleared ? 'cleared' : ''}">
        <div class="sc-ch-title">${grCleared ? '👑 隐藏成就已达成：草根传奇冠军！' : '🌟 隐藏终极挑战：草根五虎 VS 全明星联队'}</div>
        <div class="sc-ch-desc">
          ${grCleared
            ? '永久称号已生效：全部原创球星能力 +50% · 全队钞票收益 +25%！（仍可随时重战刷奖）'
            : `条件：首发 5 人全部上阵「原创」球星（当前 ${origOnCourt}/5），击败全明星联队解锁永久草根传奇光环（原创能力 +50% · 钞票 +25%）！`}
        </div>
        <button type="button" class="big-btn ${origOnCourt >= 5 ? 'primary' : 'secondary'}" id="btn-grassroots-challenge" style="width:100%;padding:9px">
          ${origOnCourt >= 5 ? '🔥 发起草根逆袭挑战！' : `🔒 需全原创首发（当前 ${origOnCourt}/5）`}
        </button>
      </div>
      <div class="champ-banner-list">
        ${champs.length === 0
          ? `<div class="tactic-empty">暂未夺得总冠军 · 在「🏆 季后赛」赢下 NBA 总决赛即可点亮第一面冠军旗帜！</div>`
          : champs.map(c => `
            <div class="champ-banner-card">
              <div class="cbc-head">
                <span>🏆 第 ${c.season} 赛季总冠军</span>
                <span>击败 ${c.opponent}</span>
              </div>
              <div class="cbc-awards">
                <span class="cbc-award-chip">🏆 FMVP: ${c.fmvp}</span>
                <span class="cbc-award-chip">⭐ MVP: ${c.mvp}</span>
                <span class="cbc-award-chip">💦 三分王: ${c.threeKing}</span>
              </div>
              <div class="cbc-roster-line">夺冠五虎：${(c.rosterNames || []).join(' · ')}（总战力 ⚡${formatPower(c.power || 0)}）</div>
            </div>
          `).join('')}
      </div>
    `;
    const grBtn = document.getElementById('btn-grassroots-challenge');
    if (grBtn) grBtn.addEventListener('click', () => startGrassrootsChallenge());
  }

  // 3. Grassroots Original Awakening Sub-tab
  const awkBody = document.getElementById('season-awaken-body');
  if (awkBody) {
    const originals = PLAYERS.filter(p => p.era === 'original');
    awkBody.innerHTML = `
      <div class="awaken-intro">
        🌟 <b>草根球星逆袭觉醒</b>：10 位原创球星可进行 4 阶觉醒，解锁专属传奇称号并获得最高 <b>+150% 永久独立能力加成</b>（转生永久保留！）
      </div>
      <div class="awaken-list">
        ${originals.map(p => {
          const owned = state.roster[p.id];
          const lv = getOriginalAwakenLevel(p.id);
          const curTitle = getOriginalAwakenTitle(p);
          const curBonus = lv > 0 ? Math.round(ORIGINAL_AWAKEN_STAGES[lv - 1].powerBonus * 100) : 0;
          const next = ORIGINAL_AWAKEN_STAGES[lv];
          const maxed = !next;
          const nextTitle = next && ORIGINAL_AWAKEN_TITLES[p.id]?.[lv + 1] ? ORIGINAL_AWAKEN_TITLES[p.id][lv + 1] : '';
          const canDo = Boolean(owned && next && owned.level >= next.reqLv && state.cash >= next.cost);
          return `
            <div class="awaken-card ${maxed ? 'maxed' : ''}">
              ${renderFramedPlayer(p, { gradeId: owned ? getEffectiveGradeId(p.id) : p.grade })}
              <div class="awaken-info">
                <div class="awaken-name-row">
                  <span>${p.name}</span>
                  <span class="awaken-title-pill">${curTitle}</span>
                </div>
                <div class="awaken-bonus">觉醒 ${lv}/4 · 永久能力 +${curBonus}%</div>
                <div class="awaken-sub">
                  ${!owned ? '尚未招募（抽卡获得）' : maxed ? '👑 已达最终传奇觉醒！' : `下一阶【${nextTitle}】：需 Lv.${next.reqLv}（现Lv.${owned.level}）`}
                </div>
              </div>
              ${owned && !maxed ? `
                <button type="button" class="card-btn ${canDo ? 'lvlup' : 'shard-info'}" data-awaken="${p.id}" ${canDo ? '' : 'disabled'}>
                  ✨ ${formatMoney(next.cost)}
                </button>
              ` : maxed ? `<span style="font-size:18px">👑</span>` : ''}
            </div>
          `;
        }).join('')}
      </div>
    `;
    awkBody.querySelectorAll('[data-awaken]').forEach(btn => {
      btn.addEventListener('click', () => awakenOriginalPlayer(btn.dataset.awaken));
    });
  }
}

// ================= MISSIONS =================
function getMissionHelpers() {
  return {
    equippedGearCount: () => Object.values(state.roster).reduce((sum, r) => sum + Object.values(r.gear).filter(Boolean).length, 0),
  };
}

function updateMissionBar() {
  const m = MISSIONS[state.missionIdx];
  const bar = document.getElementById('mission-bar');
  const btn = document.getElementById('btn-claim-mission');
  const txt = document.getElementById('mission-text');
  if (!bar || !btn || !txt) return;

  if (m) {
    activeGoalAction = null;
    bar.classList.remove('hidden', 'goal-mode');
    const ready = m.check(state, getMissionHelpers());
    txt.textContent = `🎯 ${m.text}`;
    btn.disabled = !ready;
    btn.classList.toggle('ready', ready);
    btn.textContent = ready ? `🎁 领 ${m.rewardText}` : m.rewardText;
    return;
  }

  // All tutorial missions completed -> Smart Next-Goal Tracker!
  bar.classList.remove('hidden');
  bar.classList.add('goal-mode');
  if (hasAnyDailyRewardReady()) {
    txt.textContent = `📅 今日签到 / 每日任务有福利可领取！`;
    btn.textContent = '🎁 去领取';
    btn.disabled = false;
    btn.classList.add('ready');
    activeGoalAction = () => openDailyModal('auto');
  } else if (state.stage >= 11 && (state.rebirthCount || 0) === 0) {
    txt.textContent = `👑 已解锁王朝转生！永久提升全队能力与钞票收益`;
    btn.textContent = '👑 去转生';
    btn.disabled = false;
    btn.classList.add('ready');
    activeGoalAction = () => switchTab('settings');
  } else {
    const nextElite = Math.ceil((state.stage + 1) / 10) * 10;
    const distElite = Math.max(1, nextElite - state.stage);
    const pityLeft = Math.max(1, PITY_THRESHOLD - (state.pityCounter || 0));
    const codex = getCodexStats();
    const codexHint = codex.nextMilestone
      ? ` · 图鉴差 ${codex.nextMilestone.count - codex.count} 人解锁${codex.nextMilestone.label}`
      : '';
    txt.textContent = `🎯 距第${nextElite}精英关差 ${distElite} 关 · 保底差 ${pityLeft} 抽${codexHint}`;
    btn.textContent = '🎴 抽卡';
    btn.disabled = false;
    btn.classList.remove('ready');
    activeGoalAction = () => switchTab('packs');
  }
}

function triggerOfflineModal(sec) {
  ensureDailyFresh();
  const cfg = getStageConfig(state.stage);
  const rebirthCashMult = 1 + (state.rebirthCashBonus || 0);
  const codexCashMult = 1 + (getCodexStats().cashPct || 0);
  pendingOfflineCash = Math.round(sec * cfg.baseShotCash * codexCashMult * rebirthCashMult * 0.45);
  pendingOfflineGear = sec >= 900 ? Math.min(3, Math.floor(sec / 7200) + 1) : 0;
  pendingOfflineTickets = sec >= 3600 ? Math.min(3, Math.floor(sec / 7200) + 1) : 0;

  document.getElementById('offline-summary').textContent = `离线 ${Math.max(1, Math.round(sec / 60))} 分钟`;
  document.getElementById('offline-cash').textContent = `+ ${formatMoney(pendingOfflineCash)}`;
  const extrasEl = document.getElementById('offline-extras');
  if (extrasEl) {
    const chips = [];
    if (pendingOfflineGear > 0) chips.push(`<span class="offline-extra-chip">🛡️ 额外护具 ×${pendingOfflineGear}</span>`);
    if (pendingOfflineTickets > 0) chips.push(`<span class="offline-extra-chip">🎟️ 免费抽卡券 ×${pendingOfflineTickets}</span>`);
    extrasEl.innerHTML = chips.join('');
  }
  const dblBtn = document.getElementById('btn-claim-offline-double');
  if (dblBtn) {
    const canDbl = state.daily.offlineDoubleDate !== getTodayKey();
    dblBtn.classList.toggle('hidden', !canDbl);
  }
  document.getElementById('offline-modal').classList.remove('hidden');
}

// ================= UI RENDERERS =================
function updateShootoutHUD() {
  const stats = shootout.stats;
  const cfg = getStageConfig(stats.stage);
  document.getElementById('live-fg').textContent = `${stats.makes}/${stats.shots}`;
  document.getElementById('live-three').textContent = stats.threes;
  document.getElementById('live-dunk').textContent = stats.dunks;
  document.getElementById('live-skill').textContent = stats.skills;
  const pill = document.getElementById('stage-pill');
  pill.textContent = cfg.isBoss ? `👑 第${cfg.stageNum}精英关` : `第 ${cfg.stageNum} 关`;
  pill.classList.toggle('boss-stage', cfg.isBoss);

  const pct = Math.min(100, (shootout.score / cfg.targetScore) * 100);
  document.getElementById('score-goal-fill').style.width = `${pct}%`;
  document.getElementById('score-goal-txt').textContent = `🏀 ${formatCompactNum(shootout.score)} / ${formatCompactNum(cfg.targetScore)} 分`;

  const tPill = document.getElementById('timer-pill');
  const eliteBtn = document.getElementById('btn-challenge-elite');
  const waitingForElite = state.pendingEliteStage > 0 && state.stage < state.pendingEliteStage;
  if (cfg.isTimed) {
    const sec = Math.max(0, Math.ceil(shootout.timeLeft));
    tPill.textContent = `⏱️ ${sec}s`;
    tPill.classList.remove('idle-mode', 'hidden');
    tPill.classList.toggle('urgent', sec <= 5);
    if (eliteBtn) eliteBtn.classList.add('hidden');
  } else if (waitingForElite && eliteBtn) {
    tPill.classList.add('hidden');
    eliteBtn.textContent = `⚔️ 挑战第${state.pendingEliteStage}精英关`;
    eliteBtn.classList.remove('hidden');
  } else {
    tPill.textContent = `👑 ${state.rebirthCount || 0}转`;
    tPill.classList.remove('urgent', 'hidden');
    tPill.classList.add('idle-mode');
    if (eliteBtn) eliteBtn.classList.add('hidden');
  }

  const tier = getHotTier(shootout.streak);
  const heatEl = document.getElementById('heat-badge');
  heatEl.textContent = `${tier.icon} x${getTotalHotMult().toFixed(1)} · ${shootout.streak}连`;
  heatEl.style.color = tier.color;

  const bossStrip = document.getElementById('elite-boss-strip');
  if (bossStrip) {
    if (cfg.isBoss && cfg.boss) {
      if (lastRenderedBossStage !== cfg.stageNum) {
        lastRenderedBossStage = cfg.stageNum;
        const bp = PLAYER_MAP[cfg.boss.playerId];
        bossStrip.innerHTML = `
          ${bp ? `<div class="elite-boss-av">${renderFramedPlayer(bp, { gradeId: 'S' })}</div>` : ''}
          <div class="elite-boss-info">
            <div class="elite-boss-title">${cfg.boss.icon} BOSS · ${cfg.boss.name}</div>
            <div class="elite-boss-mod">${cfg.boss.modTag}</div>
          </div>
          <span class="elite-boss-counter">${cfg.boss.counterHint.replace('推荐：', '')}</span>
        `;
      }
      bossStrip.classList.remove('hidden');
    } else {
      lastRenderedBossStage = -1;
      bossStrip.classList.add('hidden');
    }
  }

  const clutchBtn = document.getElementById('btn-clutch');
  const clutchFill = document.getElementById('clutch-fill');
  const clutchLabel = document.getElementById('clutch-label');
  const hoopStage = document.getElementById('hoop-stage');
  if (clutchBtn && clutchFill && clutchLabel) {
    if (shootout.clutchTimer > 0) {
      clutchBtn.disabled = true;
      clutchBtn.classList.remove('ready');
      clutchBtn.classList.add('active');
      clutchFill.style.width = `${Math.min(100, (shootout.clutchTimer / shootout.clutchDuration) * 100)}%`;
      clutchLabel.textContent = `🔥 关键时刻 ${shootout.clutchTimer.toFixed(1)}s`;
      if (hoopStage) hoopStage.classList.add('clutch-active');
    } else if (shootout.clutchCharge >= 100) {
      clutchBtn.disabled = false;
      clutchBtn.classList.add('ready');
      clutchBtn.classList.remove('active');
      clutchFill.style.width = '100%';
      clutchLabel.textContent = '🔥 开启关键时刻！';
      if (hoopStage) hoopStage.classList.remove('clutch-active');
    } else {
      clutchBtn.disabled = true;
      clutchBtn.classList.remove('ready', 'active');
      const pctC = Math.floor(shootout.clutchCharge);
      clutchFill.style.width = `${pctC}%`;
      clutchLabel.textContent = `🔥 关键时刻 ${pctC}%`;
      if (hoopStage) hoopStage.classList.remove('clutch-active');
    }
  }

  document.getElementById('income-rate').textContent = `+${formatMoney(getIncomePerSec())}/s`;
  document.getElementById('hoop-shield-row').textContent = shootout.brickShields > 0 ? '🛡️'.repeat(shootout.brickShields) : '';

  const tacBtn = document.getElementById('btn-tactic-draft');
  if (tacBtn) {
    const cnt = (state.activeTactics || []).length;
    tacBtn.textContent = `战术 ${cnt}/${MAX_ACTIVE_TACTICS}`;
  }

  const oppPill = document.getElementById('opponent-court-pill');
  if (oppPill) {
    const opp = getStageOpponent(cfg.stageNum);
    if (opp) {
      oppPill.classList.remove('hidden');
      if (oppPill.dataset.team !== opp.id) {
        oppPill.dataset.team = opp.id;
        oppPill.innerHTML = `<span>${opp.name}</span> <b>${opp.weakPos} +22%</b> <b>${opp.strongPos} −12%</b>`;
      }
      oppPill.style.borderColor = opp.color;
    } else {
      oppPill.classList.add('hidden');
    }
  }
}

function refreshRosterUpgradeButtons() {
  const btns = document.querySelectorAll('#roster-list .card-btn.lvlup[data-pid]');
  btns.forEach(btn => {
    const id = btn.dataset.pid;
    if (!state.roster[id]) return;
    const plan = getBulkLevelPlan(id);
    btn.disabled = !plan.affordable;
    const label = `⬆️ ${plan.levels > 1 ? `+${plan.levels} ` : ''}${formatMoney(plan.cost)}`;
    if (btn.textContent !== label) btn.textContent = label;
  });
}

function updateHUD() {
  const team = getTeamComputed();
  document.getElementById('hud-cash').textContent = formatMoney(state.cash);
  document.getElementById('hud-power').textContent = formatPower(team.power);
  document.getElementById('gear-cnt-pill').textContent = state.gearBag.length;

  const dailyBtn = document.getElementById('btn-daily-hub');
  if (dailyBtn) dailyBtn.classList.toggle('has-reward', hasAnyDailyRewardReady());

  const mgBtn = document.getElementById('btn-minigame');
  if (mgBtn) mgBtn.classList.toggle('has-tries', getMinigameTriesLeft() > 0);

  const rotBtn = document.getElementById('btn-auto-rotate');
  if (rotBtn) {
    rotBtn.classList.toggle('rotate-on', Boolean(state.autoRotate));
    rotBtn.classList.toggle('rotate-off', !state.autoRotate);
    rotBtn.textContent = state.autoRotate ? '🔄轮换:开' : '🔄轮换:关';
  }

  document.querySelectorAll('.buy-pack-btn').forEach(btn => {
    const cost = Number(btn.dataset.cost);
    const needTickets = Number(btn.dataset.mult) || 1;
    const hasTix = (state.freeTickets || 0) >= needTickets;
    btn.disabled = btn.dataset.locked === '1' || (!hasTix && state.cash < cost);
  });

  refreshRosterUpgradeButtons();
}

function renderLineupSystemModal() {
  const team = getTeamComputed();
  const members = team.members;
  const threeCnt = members.filter(m => m.player.style === 'three').length;
  const dunkCnt = members.filter(m => m.player.style === 'dunk').length;
  const balCnt = members.filter(m => m.player.style === 'balanced').length;
  const origCnt = members.filter(m => m.player.era === 'original').length;
  const actCnt = members.filter(m => m.player.era === 'active').length;
  const legCnt = members.filter(m => m.player.era === 'legend').length;

  const compBox = document.getElementById('sys-comp-box');
  if (compBox) {
    compBox.innerHTML = `
      <div>当前首发风格：<b>三分 ${threeCnt}</b> · <b>扣篮 ${dunkCnt}</b> · <b>均衡 ${balCnt}</b></div>
      <div>当前首发时代：<b>原创 ${origCnt}</b> · <b>现役 ${actCnt}</b> · <b>历史 ${legCnt}</b>（可同时叠加多个体系）</div>
    `;
  }

  const list = document.getElementById('sys-cards-list');
  if (list) {
    list.innerHTML = LINEUP_SYSTEMS.map(sys => {
      const lit = sys.check(members);
      const prog = sys.progress ? sys.progress(members) : { text: '' };
      return `
        <div class="sys-card ${lit ? 'active' : ''}" style="${lit ? `border-color:${sys.color}` : ''}">
          <div class="sys-card-head">
            <span class="sys-card-name">${sys.icon} ${sys.name}</span>
            <span class="sys-card-status ${lit ? 'lit' : ''}">${lit ? '✅ 已激活' : prog.text || '未激活'}</span>
          </div>
          <div class="sys-card-cond">条件：${sys.condText}</div>
          <div class="sys-card-eff">效果：${sys.desc}</div>
        </div>
      `;
    }).join('');
  }
}

function openLineupSystemModal() {
  sound.playClick();
  renderLineupSystemModal();
  document.getElementById('system-modal').classList.remove('hidden');
}

function renderStartingFiveStrip() {
  const strip = document.getElementById('starting-five-strip');
  const team = getTeamComputed();
  const sysBar = document.getElementById('lineup-system-bar');
  if (sysBar) {
    const active = team.sysB?.activeSystems || [];
    document.getElementById('compact-systems').textContent = `体系 ${active.length}`;
    sysBar.classList.toggle('has-active', active.length > 0);
    const chipsHtml = active.length > 0
      ? active.map(s => `<span class="sys-chip" style="border-color:${s.color}">${s.icon} ${s.name}</span>`).join('')
      : `<span class="sys-chip muted">未激活（点击查看 5 大体系条件）</span>`;
    sysBar.innerHTML = `
      <div class="sys-bar-left">
        <span class="sys-bar-label">🔥 体系</span>
        ${chipsHtml}
      </div>
      <button type="button" class="sys-info-btn" aria-label="查看全部阵容体系">!</button>
    `;
  }
  strip.innerHTML = '';
  team.members.forEach(m => {
    const pos = m.player.pos;
    const isSelectedPos = currentPosFilter === pos;
    const isLocked = Boolean(state.lockedPositions?.[pos]);
    const div = document.createElement('div');
    div.className = `mini-starter ${isSelectedPos ? 'selected-pos' : ''} ${isLocked ? 'pos-locked' : ''}`;
    div.title = '点击卡片筛选该位置 · 点击锁图标锁定/解锁';
    const lockBgSvg = isLocked
      ? `<svg class="mini-lock-bg" viewBox="0 0 80 96" preserveAspectRatio="none" aria-hidden="true">
          <path d="M22 30 V18 C22 8 30 3 40 3 C50 3 58 8 58 18 V30" fill="none" stroke="#fde047" stroke-width="6.5" stroke-linecap="round"/>
          <rect x="7" y="26" width="66" height="66" rx="12" fill="rgba(251,191,36,0.22)" stroke="#fbbf24" stroke-width="2.5"/>
          <circle cx="40" cy="54" r="7" fill="rgba(253,224,71,0.35)"/>
          <path d="M37 59 L43 59 L45 73 L35 73 Z" fill="rgba(253,224,71,0.35)"/>
        </svg>`
      : '';
    const stam = getPlayerStamina(m.id);
    const stMod = getStaminaModifiers(stam);
    div.innerHTML = `
      ${lockBgSvg}
      <span class="mini-pos">${pos}</span>
      <button type="button" class="mini-lock-btn ${isLocked ? 'locked' : ''}" title="${isLocked ? '点击解锁该位置' : '点击锁定该位置'}">${isLocked ? '🔒' : '🔓'}</button>
      ${renderFramedPlayer(m.player, { gradeId: m.stats.gradeObj.id, zone: Boolean(m.stats.zoneSeries), lv: m.owned.level })}
      <span class="starter-name">${m.player.name}</span>
      <div class="mini-ovr">⚡${formatPower(m.eff.power)}</div>
      <div class="mini-stamina-track" title="体力 ${Math.round(stam)}% (${stMod.label})"><div class="mini-stamina-fill st-${stMod.status}" data-pid="${m.id}" style="width:${Math.round(stam)}%"></div></div>
    `;

    const lockBtn = div.querySelector('.mini-lock-btn');
    lockBtn.addEventListener('click', e => {
      e.stopPropagation();
      if (!state.lockedPositions) state.lockedPositions = { PG: false, SG: false, SF: false, PF: false, C: false };
      const next = !state.lockedPositions[pos];
      state.lockedPositions[pos] = next;
      if (next) sound.playUpgrade();
      else sound.playClick();
      saveState();
      renderStartingFiveStrip();
      if (navigator.vibrate) { try { navigator.vibrate(25); } catch (_) {} }
      showToast(next ? `🔒 已锁定 ${pos}（${m.player.name}），一键上阵不会替换` : `🔓 已解锁 ${pos}（${m.player.name}）`);
    });

    div.addEventListener('click', () => {
      sound.playClick();
      currentPosFilter = currentPosFilter === pos ? 'ALL' : pos;
      refreshRosterFilters();
    });
    strip.appendChild(div);
  });
  document.getElementById('roster-position').value = currentPosFilter;
}

function activateClutchTime() {
  if (shootout.clutchCharge < 100 || shootout.clutchTimer > 0) return;
  const tb = getTacticBonuses();
  const dur = Math.round((5.0 + (tb.clutchDur || 0)) * 10) / 10;
  shootout.clutchCharge = 0;
  shootout.clutchDuration = dur;
  shootout.clutchTimer = dur;
  recordDailyStat('clutchUsed', 1);
  for (const id of Object.values(state.lineup)) setPlayerStamina(id, getPlayerStamina(id) + 30);
  sound.playSSExplosion();
  shakeCourt();
  spawnParticles(HOOP_X, HOOP_Y + 20, '#fbbf24', 24);
  spawnParticles(HOOP_X, HOOP_Y + 20, '#f97316', 18);
  spawnPopup(HOOP_X, HOOP_Y + 34, `🔥 关键时刻 · ${dur}秒必中爆发！`, '#fde047');
  updateShootoutHUD();
  updateHUD();
  showToast(`🔥 关键时刻开启！${dur} 秒内 100% 必中 · 攻速翻倍 · 全员回体 +30%！`);
}

function requestEquipPlayer(newId) {
  const newP = PLAYER_MAP[newId];
  if (!newP || !state.roster[newId]) return;
  const pos = newP.pos;
  const oldId = state.lineup[pos];
  const oldOwned = oldId ? state.roster[oldId] : null;
  const newOwned = state.roster[newId];

  if (!oldOwned || oldId === newId) return;
  sound.playClick();
  pendingInheritSwap = { pos, oldId, newId };
  const canInherit = oldOwned.level > newOwned.level;
  const team = getTeamComputed();
  const direct = getTeamComputed(newId);
  const changes = [];
  for (const system of LINEUP_SYSTEMS) {
    const was = team.sysB.activeSystems.includes(system);
    const now = direct.sysB.activeSystems.includes(system);
    if (was !== now) changes.push((now ? '激活' : '失去') + system.name);
  }
  const playerCard = (id, role) => `
    <div class="inherit-card-col">
      <div class="swap-role">${role} · ${pos}</div>
      ${renderFramedPlayer(PLAYER_MAP[id], { gradeId: getEffectiveGradeId(id) })}
      <div class="inherit-name">${PLAYER_MAP[id].name}</div>
      <div class="inherit-lv">Lv.${state.roster[id].level} · 体力 ${Math.round(getPlayerStamina(id))}%</div>
    </div>`;
  document.getElementById('inherit-compare').innerHTML =
    playerCard(oldId, '首发') + '<div class="inherit-arrow">→</div>' + playerCard(newId, '替补');
  document.getElementById('inherit-desc').textContent = changes.join(' · ') || '阵容体系保持不变';
  const impactRow = (label, power) => {
    const delta = power - team.power;
    const change = delta ? (delta > 0 ? '+' : '−') + formatPower(Math.abs(delta)) : '持平';
    return `<div>${label}<b>${formatPower(power)}</b><strong class="${delta < 0 ? 'loss' : ''}">${change}</strong></div>`;
  };
  const inherited = canInherit ? getTeamComputed(newId, oldOwned.level) : null;
  document.getElementById('swap-impact').innerHTML = `
    <div>当前全队战力<b>${formatPower(team.power)}</b></div>
    ${inherited ? impactRow('继承后', inherited.power) : ''}
    ${impactRow('直接上阵', direct.power)}
    <small>护具各自保留。${canInherit ? `继承后，${PLAYER_MAP[oldId].name} 回到 Lv.1。` : '两人等级均不变。'}</small>`;
  const inheritBtn = document.getElementById('btn-inherit-yes');
  inheritBtn.classList.toggle('hidden', !canInherit);
  inheritBtn.textContent = `继承 Lv.${oldOwned.level} 并上阵`;
  document.getElementById('inherit-modal').classList.remove('hidden');
  syncFrameAnimations();
}

function resolveInheritSwap(inheritLevel) {
  const sw = pendingInheritSwap;
  pendingInheritSwap = null;
  document.getElementById('inherit-modal').classList.add('hidden');
  if (!sw) return;
  const oldOwned = state.roster[sw.oldId];
  const newOwned = state.roster[sw.newId];
  const newP = PLAYER_MAP[sw.newId];
  if (!newOwned || !newP) return;

  if (inheritLevel && oldOwned && oldOwned.level > newOwned.level) {
    const inheritedLv = oldOwned.level;
    newOwned.level = inheritedLv;
    oldOwned.level = 1;
    sound.playUpgrade();
    showToast(`🔄 ${newP.name} 已继承 Lv.${inheritedLv} 并上阵！`);
  } else {
    sound.playClick();
  }
  state.lineup[sw.pos] = sw.newId;
  saveState();
  renderAllPanels();
}

function matchesRoster(id) {
  const p = PLAYER_MAP[id];
  if (!p || (benchOnly && isPlayerOnCourt(id))) return false;
  if (currentPosFilter !== 'ALL' && p.pos !== currentPosFilter) return false;
  const query = rosterQuery.value.trim().toLowerCase();
  if (!query) return true;
  if (/^#?\d+$/.test(query)) return String(p.num) === query.replace('#', '');
  return [p.name, p.realName, p.title].some(label => label?.toLowerCase().includes(query));
}

function refreshRosterFilters() {
  workspace.scrollTop = 0;
  renderStartingFiveStrip();
  renderRosterList();
}

function setStartersOpen(open) {
  document.getElementById('starters-panel').hidden = !open;
  document.getElementById('toggle-starters').setAttribute('aria-expanded', open);
  workspace.scrollTop = 0;
}

function setRosterFocus(enabled) {
  app.classList.toggle('roster-focus', enabled);
  const toggle = document.getElementById('toggle-roster');
  toggle.setAttribute('aria-pressed', enabled);
  toggle.querySelector('span').textContent = enabled ? '看球' : '大名单';
  document.getElementById('roster-tools').hidden = !enabled;
  setStartersOpen(!enabled && wideRoster.matches);
  if (!enabled) {
    rosterQuery.value = '';
    rosterSort.value = 'starter';
  }
  renderRosterList();
}

const wideRoster = matchMedia('(min-width: 600px) and (min-height: 600px) and (orientation: landscape), (min-width: 1040px) and (min-height: 600px)');
function bindRosterControls() {
  setStartersOpen(wideRoster.matches);
  wideRoster.addEventListener('change', () => setStartersOpen(wideRoster.matches && !app.classList.contains('roster-focus')));
  document.getElementById('toggle-starters').onclick = () => {
    setStartersOpen(document.getElementById('starters-panel').hidden);
    sound.playClick();
  };
  document.getElementById('compact-systems').onclick = openLineupSystemModal;
  document.getElementById('toggle-roster').onclick = () => {
    setRosterFocus(!app.classList.contains('roster-focus'));
    sound.playClick();
  };
  document.querySelectorAll('[data-scope]').forEach(btn => btn.onclick = () => {
    benchOnly = btn.dataset.scope === 'bench';
    if (!benchOnly) {
      currentPosFilter = 'ALL';
      rosterQuery.value = '';
    }
    refreshRosterFilters();
  });
  document.getElementById('roster-position').onchange = e => {
    currentPosFilter = e.target.value;
    refreshRosterFilters();
  };
  rosterQuery.oninput = rosterSort.onchange = () => {
    workspace.scrollTop = 0;
    renderRosterList();
  };
}

function renderRosterList() {
  const list = document.getElementById('roster-list');
  list.innerHTML = '';

  const filtered = Object.keys(state.roster)
    .filter(matchesRoster)
    .map(id => ({ id, player: PLAYER_MAP[id], owned: state.roster[id], stats: getPlayerStats(id, true) }))
    .sort((a, b) => {
      const powerDiff = b.stats.power - a.stats.power;
      if (rosterSort.value === 'power') return powerDiff;
      if (rosterSort.value === 'grade') return b.stats.gradeObj.rank - a.stats.gradeObj.rank || powerDiff;
      if (rosterSort.value === 'stamina') return getPlayerStamina(b.id) - getPlayerStamina(a.id) || powerDiff;
      return Number(isPlayerOnCourt(b.id)) - Number(isPlayerOnCourt(a.id)) || powerDiff;
    });

  document.querySelectorAll('[data-scope]').forEach(btn => {
    btn.setAttribute('aria-pressed', (btn.dataset.scope === 'bench') === benchOnly);
  });
  document.getElementById('roster-count').textContent = `${filtered.length} 人`;
  const upgrade = document.getElementById('btn-upgrade-all');
  upgrade.disabled = !filtered.length;
  upgrade.textContent = benchOnly || currentPosFilter !== 'ALL' || rosterQuery.value.trim() ? '升级筛选项' : '⬆️一键升级';
  if (!filtered.length) {
    const empty = document.createElement('button');
    empty.className = 'roster-empty';
    empty.textContent = benchOnly && !rosterQuery.value ? '暂无可用替补 · 查看全部' : '没有匹配的球员 · 查看全部';
    empty.onclick = () => document.querySelector('[data-scope="all"]').click();
    list.appendChild(empty);
  }

  filtered.forEach(({ id, player, owned, stats }) => {
    const isEquipped = state.lineup[player.pos] === id;
    const plan = getBulkLevelPlan(id);
    const adv = getPlayerAdvanceInfo(id);
    const eqGearCnt = GEAR_SLOTS.filter(sl => Boolean(owned.gear[sl.id])).length;

    let gearPill = '';
    if (stats.zoneSeries) {
      gearPill = `<span class="zone-pill">${stats.zoneSeries.icon}${stats.zoneSeries.name}</span>`;
    } else if (stats.activeSets.length > 0) {
      const aSet = stats.activeSets[0].series;
      gearPill = `<span class="gear-mini-pill lit">${aSet.icon}${aSet.name}·2</span>`;
    } else if (eqGearCnt > 0) {
      gearPill = `<span class="gear-mini-pill lit">🛡️${eqGearCnt}/10</span>`;
    } else if (stats.gearUnlocked) {
      gearPill = `<span class="gear-mini-pill">🛡️配装</span>`;
    }

    const stam = Math.round(getPlayerStamina(id));
    const stMod = getStaminaModifiers(stam);
    const card = document.createElement('div');
    card.className = `roster-card ${isEquipped ? 'equipped' : ''}`;
    card.innerHTML = `
      ${renderFramedPlayer(player, { gradeId: stats.gradeObj.id, zone: Boolean(stats.zoneSeries), lv: owned.level })}
      <div class="roster-meta">
        <div class="roster-head">
          <span class="roster-name" style="color:${stats.gradeObj.color}">${player.name}</span>
          <span class="lv-inline">Lv.${owned.level}</span>
          <span class="roster-trait">${player.pos} · ${player.skill?.name || (player.style === 'three' ? '外线投手' : player.style === 'dunk' ? '内线扣将' : '攻守均衡')}</span>
        </div>
        <div class="roster-sub-row">
          <span class="ovr-chip">⚡${formatPower(stats.power)}</span>
          <span class="roster-stamina-pill st-${stMod.status}" data-pid="${id}">🔋${stam}%</span>
          ${gearPill}
        </div>
      </div>
      <div class="roster-actions">
        <button class="card-btn lvlup" data-pid="${id}" ${plan.affordable ? '' : 'disabled'}>⬆️ ${plan.levels > 1 ? `+${plan.levels} ` : ''}${formatMoney(plan.cost)}</button>
        ${
          adv.canAdvance
            ? `<button class="card-btn ${adv.nextTier >= 2 ? 'ssr-btn' : 'ss-btn'}">${adv.nextTier >= 2 ? '👑 进阶SSR' : '🌈 进阶SS'}</button>`
            : ''
        }
        ${!isEquipped ? '<button class="card-btn equip">换人</button>' : ''}
      </div>
    `;

    card.querySelector('.avatar-frame').addEventListener('click', () => openPlayerDetail(id));
    card.querySelector('.roster-meta').addEventListener('click', () => openPlayerDetail(id));
    const lvBtn = card.querySelector('.card-btn.lvlup');
    if (lvBtn) {
      lvBtn.addEventListener('click', () => {
        const cur = getBulkLevelPlan(id);
        if (!cur.affordable) return;
        const wasUnlocked = stats.gearUnlocked;
        state.cash -= cur.cost;
        owned.level += cur.levels;
        sound.playUpgrade();
        saveState();
        if (!wasUnlocked && getPlayerStats(id, true).gearUnlocked) {
          sound.playReveal('legendary');
          showToast(`🎉 ${player.name} 突破 ${GEAR_UNLOCK_POWER} 能力值！点进详情即可穿护具！`);
        }
        renderAllPanels();
      });
    }

    const advBtn = card.querySelector('.card-btn.ss-btn, .card-btn.ssr-btn');
    if (advBtn) advBtn.addEventListener('click', () => advancePlayer(id));

    const eqBtn = card.querySelector('.card-btn.equip');
    if (eqBtn) eqBtn.addEventListener('click', () => requestEquipPlayer(id));

    list.appendChild(card);
  });
}

function renderGearTab() {
  sanitizeSelectedGearUids();

  // 1. 5-Slot Interactive Gear Synthesis Workbench (C- ~ A+ -> up to S)
  const slotsEl = document.getElementById('gear-synth-slots');
  const hintEl = document.getElementById('gear-synth-hint');
  const confirmBtn = document.getElementById('btn-confirm-synth-gear');
  const clearBtn = document.getElementById('btn-clear-pick-gear');
  const bagMap = new Map(state.gearBag.map(g => [g.uid, g]));

  const pickedItems = selectedGearUids.map(uid => bagMap.get(uid)).filter(Boolean);
  const lockTier = pickedItems.length > 0 ? pickedItems[0].tier : null;

  if (slotsEl) {
    slotsEl.innerHTML = '';
    for (let i = 0; i < 5; i++) {
      const g = pickedItems[i];
      const slot = document.createElement('div');
      if (g) {
        const gm = getGearDisplayMeta(g);
        slot.className = 'synth-slot filled';
        slot.innerHTML = `
          <span class="synth-slot-x">✕</span>
          ${renderFramedGear(g)}
          <div class="synth-slot-name">${gm.name.slice(0, 4)}</div>
        `;
        slot.addEventListener('click', () => removeGearSynthSlot(i));
      } else {
        slot.className = 'synth-slot';
        slot.innerHTML = `<div class="synth-slot-plus">+</div><div class="synth-slot-hint">${lockTier !== null ? GEAR_QUALITIES[lockTier].id : '选护具'}</div>`;
      }
      slotsEl.appendChild(slot);
    }
  }

  if (clearBtn) clearBtn.disabled = pickedItems.length === 0;
  const synthAllGearBtn = document.getElementById('btn-synth-all-gear');
  if (synthAllGearBtn) {
    let anyGearReady = false;
    for (let t = 0; t < GEAR_QUALITIES.length - 1; t++) if (getGearBagCountByTier(t) >= 5) { anyGearReady = true; break; }
    synthAllGearBtn.disabled = !anyGearReady;
  }
  if (hintEl) {
    if (lockTier !== null) {
      const curQ = GEAR_QUALITIES[lockTier], nextQ = GEAR_QUALITIES[lockTier + 1];
      const ratePct = Math.round((GEAR_SYNTH_AFFIX_RATES[lockTier + 1] || 0.4) * 100);
      hintEl.innerHTML = `已选 <b>${pickedItems.length}/5</b> 件 <b>${curQ.id}</b> ➔ <b>${nextQ.id}</b>（${ratePct}% 出词条）`;
    } else {
      hintEl.textContent = '5件同评价打造高1阶，有几率出 水花/铁血/曼巴 词条';
    }
  }
  if (confirmBtn) {
    const ready = pickedItems.length === 5 && lockTier !== null && lockTier < GEAR_QUALITIES.length - 1;
    confirmBtn.disabled = !ready;
    confirmBtn.textContent = ready
      ? `🔨 打造 ${GEAR_QUALITIES[lockTier + 1].id}`
      : `🔨 打造 (${pickedItems.length}/5)`;
  }

  // 2. 10-Slot Gear Bag Filter Bar
  const slotFilterBar = document.getElementById('gear-slot-filters');
  if (slotFilterBar) {
    slotFilterBar.innerHTML = '';
    const slotCounts = {};
    state.gearBag.forEach(g => { slotCounts[g.slotId] = (slotCounts[g.slotId] || 0) + 1; });

    const allBtn = document.createElement('button');
    allBtn.type = 'button';
    allBtn.className = `filter-chip ${currentGearSlotFilter === 'ALL' ? 'active' : ''}`;
    allBtn.textContent = `全部(${state.gearBag.length})`;
    allBtn.addEventListener('click', () => { sound.playClick(); currentGearSlotFilter = 'ALL'; renderGearTab(); });
    slotFilterBar.appendChild(allBtn);

    GEAR_SLOTS.forEach(sl => {
      const cnt = slotCounts[sl.id] || 0;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `filter-chip ${currentGearSlotFilter === sl.id ? 'active' : ''}`;
      btn.textContent = cnt > 0 ? `${sl.icon}${sl.short}(${cnt})` : `${sl.icon}${sl.short}`;
      btn.addEventListener('click', () => { sound.playClick(); currentGearSlotFilter = sl.id; renderGearTab(); });
      slotFilterBar.appendChild(btn);
    });
  }

  // 3. Filtered Direct-Equip & Tap-to-Select Gear Bag
  const grid = document.getElementById('gear-cards-grid');
  grid.innerHTML = '';
  if (state.gearBag.length === 0) {
    grid.innerHTML = `<div class="gear-empty">🎒 暂无空闲护具<br/>打完每 10 关精英关必掉随机护具（C- ~ S级）！</div>`;
    return;
  }

  const filteredBag = currentGearSlotFilter === 'ALL'
    ? state.gearBag
    : state.gearBag.filter(g => g.slotId === currentGearSlotFilter);

  if (filteredBag.length === 0) {
    const slObj = GEAR_SLOTS.find(x => x.id === currentGearSlotFilter);
    grid.innerHTML = `<div class="gear-empty">🎒 暂无空闲【${slObj ? slObj.name : ''}】护具</div>`;
    return;
  }

  const pickedSet = new Set(selectedGearUids);
  const groups = new Map();
  filteredBag.forEach(g => {
    const k = `${g.seriesId}_${g.slotId}_${g.tier}`;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(g);
  });

  Array.from(groups.values())
    .sort((a, b) => b[0].tier - a[0].tier || (GEAR_SERIES[b[0].seriesId] ? 1 : 0) - (GEAR_SERIES[a[0].seriesId] ? 1 : 0) || b.length - a.length)
    .forEach(items => {
      const top = items[0];
      const gm = getGearDisplayMeta(top);
      const isMaxS = top.tier >= GEAR_QUALITIES.length - 1;
      const pickedCnt = items.filter(g => pickedSet.has(g.uid)).length;
      const dimmed = lockTier !== null && top.tier !== lockTier;

      const card = document.createElement('div');
      card.className = `gear-trading-card ${pickedCnt > 0 ? 'picked' : ''} ${dimmed ? 'dimmed' : ''}`;
      card.style.borderColor = gm.q.color;
      card.innerHTML = `
        <button class="gtc-info-btn" title="打造词条/详情">🔨</button>
        <div class="gtc-art-wrap">
          <span class="gtc-count-badge">×${items.length}</span>
          ${renderFramedGear(top)}
        </div>
        <div class="gtc-name" style="color:${gm.color}">${gm.name}</div>
        <div class="gtc-grade-row" style="color:${gm.q.color}">${gm.q.id}级 · ⚡+${formatPower(getGearPiecePower(top))}</div>
        <div class="gtc-rule-pill">${gm.hasAffix ? `⚡ ${gm.ruleTag}` : '⚙️ 无词条'}</div>
        <button class="card-btn starup gtc-forge-btn">${gm.hasAffix ? '🔨 重铸词条' : '🔨 打造词条'}</button>
        <div class="gtc-pick-pill">${isMaxS ? '👑 满阶S' : pickedCnt > 0 ? `已选 ${pickedCnt}/${items.length}` : '点选升阶'}</div>
      `;

      card.querySelector('.gtc-info-btn').addEventListener('click', e => {
        e.stopPropagation();
        openGearDetail(top);
      });
      card.querySelector('.gtc-forge-btn').addEventListener('click', e => {
        e.stopPropagation();
        openGearDetail(top);
      });
      card.addEventListener('click', () => toggleGearGroupPick(top.seriesId, top.slotId, top.tier));
      grid.appendChild(card);
    });
}

function renderPackShop() {
  const grid = document.getElementById('pack-grid');
  grid.innerHTML = '';
  const mult = state.packMult;
  const pityCur = state.pityCounter || 0;
  const pityLeft = Math.max(1, PITY_THRESHOLD - pityCur);
  const pityPct = Math.min(100, (pityCur / PITY_THRESHOLD) * 100);
  const scout = getScoutLevelInfo();

  const tix = state.freeTickets || 0;
  if (tix > 0) {
    const tb = document.createElement('div');
    tb.className = 'ticket-banner';
    tb.innerHTML = `<span>🎟️ 免费抽卡券</span><span>可用 ${tix} 张（优先抵扣）</span>`;
    grid.appendChild(tb);
  }

  PACKS.forEach(pack => {
    const locked = state.stage < pack.unlockStage;
    const totalCost = getPackTotalCost(pack, mult);
    const useTix = tix >= mult;
    const canAfford = useTix || state.cash >= totalCost;

    const card = document.createElement('div');
    card.className = `pack-card ${locked ? 'locked' : ''}`;
    card.style.background = pack.color;
    card.innerHTML = `
      <div class="pack-badge">${pack.badge}</div>
      <div class="pack-hero-art">${renderBoosterPackSVG('lg')}</div>
      <div class="pack-name">${pack.name}</div>
      <div class="pack-rates">${pack.subtitle}</div>
      <div class="pack-rate-line">${scout.cur.rateText}</div>
      <div class="scout-box">
        <div class="scout-row">
          <span>🔎 球探等级 <span class="scout-lv-pill">Lv.${scout.cur.lv}${scout.next ? '' : ' MAX'}</span></span>
          <span>${scout.next ? `再抽 ${scout.needNext} 抽升 Lv.${scout.next.lv}` : `累计 ${scout.totalPulls} 抽 · 满级爆率`}</span>
        </div>
        <div class="pity-bar-track"><div class="scout-bar-fill" style="width:${scout.pct}%"></div></div>
      </div>
      <div class="pity-box">
        <div class="pity-row">
          <span>🎯 百抽保底 A+ 以上</span>
          <span>${pityCur} / ${PITY_THRESHOLD}（差 ${pityLeft} 抽）</span>
        </div>
        <div class="pity-bar-track"><div class="pity-bar-fill" style="width:${pityPct}%"></div></div>
      </div>
      <button class="buy-pack-btn" data-cost="${totalCost}" data-mult="${mult}" data-locked="${locked ? 1 : 0}" ${locked || !canAfford ? 'disabled' : ''}>
        ${locked ? `🔒 第${pack.unlockStage}关` : useTix ? `🎟️ 免费${mult === 10 ? '十连(10券)' : '单包(1券)'}` : `${mult === 10 ? '📦 十连抽(10张) ' : '✨ 单包抽(1张) '}${formatMoney(totalCost)}`}
      </button>
    `;
    card.querySelector('.buy-pack-btn').addEventListener('click', () => openPackModal(pack.id));
    grid.appendChild(card);
  });
}

function renderFusionTab() {
  // 1. Player Advancement (2x S -> SS | 2x SS -> SSR)
  const ssList = document.getElementById('ss-fusion-list');
  ssList.innerHTML = '';

  const advCandidates = Object.keys(state.roster)
    .filter(id => PLAYER_MAP[id]?.grade === 'S' && state.roster[id].tier < 2)
    .map(id => ({ id, p: PLAYER_MAP[id], owned: state.roster[id], adv: getPlayerAdvanceInfo(id) }))
    .sort((a, b) => (b.adv.canAdvance ? 1 : 0) - (a.adv.canAdvance ? 1 : 0) || b.owned.tier - a.owned.tier || b.adv.dups - a.adv.dups);

  const readyAdvCnt = advCandidates.filter(x => x.adv.canAdvance).length;
  const advAllBtn = document.getElementById('btn-advance-all');
  if (advAllBtn) {
    advAllBtn.textContent = readyAdvCnt > 0 ? `🌈 一键进阶(${readyAdvCnt})` : '🌈 一键进阶';
    advAllBtn.disabled = readyAdvCnt === 0;
  }

  if (advCandidates.length === 0) {
    ssList.innerHTML = `<div class="gear-empty">🌈 抽到 S 级球星后即可在此进阶</div>`;
  } else {
    advCandidates.forEach(({ id, p, owned, adv }) => {
      const isToSSR = adv.nextTier >= 2;
      const gColor = isToSSR ? '#f472b6' : '#fde047';
      const curProg = isToSSR ? `进阶进度 ${adv.dups} / 2` : `进阶进度 ${1 + adv.dups} / 2`;
      const lack = Math.max(0, adv.costDups - adv.dups);
      const row = document.createElement('div');
      row.className = `vault-item ${adv.canAdvance ? 'hot-card' : ''}`;
      row.innerHTML = `
        ${renderFramedPlayer(p, { gradeId: adv.canAdvance ? adv.nextGradeId : adv.fromGradeId, lv: owned.level })}
        <div>
          <div class="gtc-name" style="text-align:left;color:${adv.canAdvance ? gColor : GRADE_MAP[adv.fromGradeId].color}">${p.name} <span class="lv-inline">Lv.${owned.level}</span> (${adv.fromGradeId} ➔ ${adv.nextGradeId})</div>
          <div style="font-size:10.5px;color:${adv.canAdvance ? '#fde047' : '#94a3b8'};font-weight:900;margin-top:2px">
            ${curProg} ${adv.canAdvance ? '✨ 可进阶!' : ''}
          </div>
        </div>
        <button class="card-btn ${adv.canAdvance ? (isToSSR ? 'ssr-btn' : 'ss-btn') : 'shard-info'}" ${adv.canAdvance ? '' : 'disabled'}>
          ${adv.canAdvance ? (isToSSR ? '👑 进阶SSR' : '✨ 进阶SS') : `差${lack}张S`}
        </button>
      `;
      row.querySelector('.avatar-frame').addEventListener('click', () => openPlayerDetail(id));
      if (adv.canAdvance) row.querySelector('button').addEventListener('click', () => advancePlayer(id));
      ssList.appendChild(row);
    });
  }

  // 2. Interactive 5-Slot Player Synthesis Workbench (C- ~ A+ -> +1 Grade; On-court players protected!)
  sanitizeSelectedPlayerSlots();
  const slotsEl = document.getElementById('player-synth-slots');
  const hintEl = document.getElementById('player-synth-hint');
  const confirmBtn = document.getElementById('btn-confirm-synth-players');
  const clearBtn = document.getElementById('btn-clear-pick-players');
  const lockGrade = selectedPlayerSlots.length > 0 ? PLAYER_MAP[selectedPlayerSlots[0]]?.grade : null;

  if (slotsEl) {
    slotsEl.innerHTML = '';
    for (let i = 0; i < 5; i++) {
      const pid = selectedPlayerSlots[i];
      const slot = document.createElement('div');
      if (pid && PLAYER_MAP[pid]) {
        const p = PLAYER_MAP[pid];
        slot.className = 'synth-slot filled';
        slot.innerHTML = `
          <span class="synth-slot-x">✕</span>
          ${renderFramedPlayer(p, { gradeId: p.grade })}
          <div class="synth-slot-name">${p.name}</div>
        `;
        slot.addEventListener('click', () => removePlayerSynthSlot(i));
      } else {
        slot.className = 'synth-slot';
        slot.innerHTML = `<div class="synth-slot-plus">+</div><div class="synth-slot-hint">${lockGrade || '选球员'}</div>`;
      }
      slotsEl.appendChild(slot);
    }
  }

  if (clearBtn) clearBtn.disabled = selectedPlayerSlots.length === 0;
  const synthAllPlBtn = document.getElementById('btn-synth-all-players');
  if (synthAllPlBtn) {
    let anyPlReady = false;
    for (let r = 0; r <= 8; r++) if (getTotalSelectableByGrade(GRADES[r].id) >= 5) { anyPlReady = true; break; }
    synthAllPlBtn.disabled = !anyPlReady;
  }
  if (hintEl) {
    if (lockGrade) {
      const nextG = GRADES[GRADE_MAP[lockGrade].rank + 1];
      hintEl.innerHTML = `已选 <b>${selectedPlayerSlots.length}/5</b> 张 <b>${lockGrade}</b> ➔ 随机 <b>${nextG.id}</b> 球员`;
    } else {
      hintEl.textContent = '点选下方球员或「⚡ 一键选中」（不消耗已上阵球员）';
    }
  }
  if (confirmBtn) {
    const ready = selectedPlayerSlots.length === 5 && Boolean(lockGrade);
    confirmBtn.disabled = !ready;
    confirmBtn.textContent = ready
      ? `🔥 合成 ${GRADES[GRADE_MAP[lockGrade].rank + 1].id}`
      : `🔥 合成 (${selectedPlayerSlots.length}/5)`;
  }

  // 3. Selectable Player Pool (C- ~ A+, strictly excluding on-court copies!)
  const poolEl = document.getElementById('player-synth-pool');
  if (poolEl) {
    poolEl.innerHTML = '';
    const pickedCounts = {};
    selectedPlayerSlots.forEach(id => { pickedCounts[id] = (pickedCounts[id] || 0) + 1; });

    const candidates = Object.keys(state.roster)
      .map(id => ({
        id,
        p: PLAYER_MAP[id],
        owned: state.roster[id],
        avail: getSelectablePlayerCopies(id),
        dups: state.dupCards[id] || 0,
        onCourt: isPlayerOnCourt(id),
      }))
      .filter(it => it.p && it.p.grade !== 'S' && it.avail > 0)
      .sort((a, b) => {
        const ap = pickedCounts[a.id] ? 1 : 0;
        const bp = pickedCounts[b.id] ? 1 : 0;
        return bp - ap || GRADE_MAP[b.p.grade].rank - GRADE_MAP[a.p.grade].rank || b.avail - a.avail;
      });

    if (candidates.length === 0) {
      poolEl.innerHTML = `<div class="gear-empty" style="grid-column:1/-1">⚡ 暂无可用于合成的替补或多余球员（已上阵球员受保护）</div>`;
    } else {
      candidates.forEach(({ id, p, owned, avail, dups, onCourt }) => {
        const picked = pickedCounts[id] || 0;
        const dimmed = Boolean(lockGrade && p.grade !== lockGrade);
        const gObj = GRADE_MAP[p.grade];
        const card = document.createElement('div');
        card.className = `synth-pick-card ${picked > 0 ? 'picked' : ''} ${dimmed ? 'dimmed' : ''}`;
        const subTxt = picked > 0
          ? `已选 ${picked}/${avail}`
          : onCourt
          ? `多余×${dups}`
          : dups > 0
          ? `可选×${avail}`
          : `替补 Lv.${owned.level}`;
        card.innerHTML = `
          ${renderFramedPlayer(p, { gradeId: p.grade })}
          <div class="synth-pick-name" style="color:${gObj.color}">${p.name}</div>
          <div class="synth-pick-sub">${subTxt}</div>
        `;
        card.addEventListener('click', () => togglePlayerSynthPick(id));
        poolEl.appendChild(card);
      });
    }
  }
}

function upgradeAllPlayersRoundRobin() {
  const ids = Object.keys(state.roster)
    .filter(matchesRoster)
    .sort((a, b) => {
      const ae = isPlayerOnCourt(a) ? 1 : 0;
      const be = isPlayerOnCourt(b) ? 1 : 0;
      return be - ae || state.roster[a].level - state.roster[b].level;
    });
  if (!ids.length) return;

  let totalUpgrades = 0, totalSpent = 0;
  const unlockedNames = [];
  let progress = true;
  while (progress && totalUpgrades < 500) {
    progress = false;
    for (const id of ids) {
      const cost = getSingleLevelCost(id, state.roster[id].level);
      if (state.cash >= cost) {
        const wasUnlocked = getPlayerStats(id, true).gearUnlocked;
        state.cash -= cost;
        state.roster[id].level += 1;
        totalUpgrades += 1;
        totalSpent += cost;
        progress = true;
        if (!wasUnlocked && getPlayerStats(id, true).gearUnlocked) unlockedNames.push(PLAYER_MAP[id].name);
      }
    }
  }

  if (totalUpgrades === 0) {
    sound.playBlock();
    showToast('💵 当前钞票不足以升级任何球员');
    return;
  }
  sound.playUpgrade();
  saveState();
  renderAllPanels();
  const unlockTip = unlockedNames.length ? `（${unlockedNames.slice(0, 2).join('、')}解锁护具！）` : '';
  showToast(`⬆️ 一键依次升级共 +${totalUpgrades} 级（消耗 ${formatMoney(totalSpent)}）${unlockTip}`);
}

function renderCodexEraFilters() {
  document.querySelectorAll('#codex-era-filters .filter-chip').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.cera === currentCodexEra);
  });
}

function renderCodexTab() {
  // 1. Permanent Codex-Activation Bonds & Synergies
  const bondsList = document.getElementById('bonds-list');
  if (bondsList) {
    bondsList.innerHTML = '';
    let activeCount = 0;
    const sortedCombos = [...COMBOS].sort((a, b) => (isComboActive(b) ? 1 : 0) - (isComboActive(a) ? 1 : 0));
    sortedCombos.forEach(c => {
      const lit = isComboActive(c);
      if (lit) activeCount += 1;
      const unlockedMembers = c.members.filter(id => isPlayerUnlocked(id)).length;
      const statusHtml = lit ? '✅ 已永久激活' : `🔒 未激活 (${unlockedMembers}/${c.members.length})`;
      const card = document.createElement('div');
      card.className = `bond-card ${c.isSpecial ? 'special' : ''} ${lit ? (c.isSpecial ? 'doubled active' : 'owned-active active') : ''}`;
      card.innerHTML = `
        <div class="bond-head">
          <div class="bond-title-wrap">
            <span class="bond-title">${c.icon} ${c.name}</span>
            <span class="bond-tag ${c.isSpecial ? 'special' : ''}">${c.tag || '羁绊'}</span>
          </div>
          <span class="bond-status-pill">${statusHtml}</span>
        </div>
        <div class="bond-desc">${c.desc}</div>
        <div class="bond-members"></div>
      `;
      const memBox = card.querySelector('.bond-members');
      c.members.forEach(pid => {
        const p = PLAYER_MAP[pid];
        if (!p) return;
        const unlocked = isPlayerUnlocked(pid);
        const owned = state.roster[pid];
        const chip = document.createElement('div');
        chip.className = `bond-member-chip ${unlocked ? '' : 'dimmed'}`;
        chip.innerHTML = `
          ${renderFramedPlayer(p, { silhouette: !unlocked, gradeId: owned ? getEffectiveGradeId(pid) : p.grade })}
          <div class="bond-member-name">${p.name}</div>
          <div class="bond-member-state ${unlocked ? 'lit' : ''}">${unlocked ? '✓已点亮' : '未解锁'}</div>
        `;
        chip.addEventListener('click', () => openPlayerDetail(pid));
        memBox.appendChild(chip);
      });
      bondsList.appendChild(card);
    });
    const activePill = document.getElementById('bonds-active-pill');
    if (activePill) activePill.textContent = `${activeCount}/${COMBOS.length}`;
  }

  // 2. Permanent Codex Milestones & Full Player Gallery
  const cs = getCodexStats();
  const progPill = document.getElementById('codex-progress-pill');
  if (progPill) progPill.textContent = `${cs.count}/${cs.total}`;

  const msBox = document.getElementById('codex-milestone-box');
  if (msBox) {
    const bonusTxt = cs.activeMilestone
      ? `✅ ${cs.activeMilestone.label}（${cs.activeMilestone.desc}）`
      : `再点亮 ${Math.max(1, CODEX_MILESTONES[0].count - cs.count)} 名球员开启收集加成`;
    const pct = Math.min(100, (cs.count / cs.total) * 100);
    msBox.innerHTML = `
      <div class="cm-head">
        <span>🏆 图鉴永久点亮 ${cs.count}/${cs.total}</span>
        <span class="cm-bonus">${bonusTxt}</span>
      </div>
      <div class="cm-track"><div class="cm-fill" style="width:${pct}%"></div></div>
      <div class="cm-pills">
        ${CODEX_MILESTONES.map(m => {
          const hit = cs.count >= m.count;
          return `<div class="cm-pill ${hit ? 'lit' : ''}">${m.count}人<br/>+${Math.round(m.powerPct * 100)}%⚡</div>`;
        }).join('')}
      </div>
    `;
  }

  const grid = document.getElementById('codex-grid');
  if (!grid) return;
  grid.innerHTML = '';

  const shown = PLAYERS
    .filter(p => currentCodexEra === 'ALL' || p.era === currentCodexEra)
    .sort((a, b) => {
      const ao = isPlayerUnlocked(a.id) ? 1 : 0;
      const bo = isPlayerUnlocked(b.id) ? 1 : 0;
      return bo - ao || GRADE_MAP[b.grade].rank - GRADE_MAP[a.grade].rank;
    });

  const shownUnlocked = shown.filter(p => isPlayerUnlocked(p.id)).length;
  const eraCount = document.getElementById('codex-era-count');
  if (eraCount) eraCount.textContent = `${shownUnlocked} / ${shown.length}`;

  shown.forEach(p => {
    const owned = state.roster[p.id];
    const unlocked = isPlayerUnlocked(p.id);
    const gId = owned ? getEffectiveGradeId(p.id) : p.grade;
    const gObj = GRADE_MAP[gId] || GRADES[0];
    const tile = document.createElement('div');
    tile.className = `coll-tile ${unlocked ? 'owned' : 'locked'}`;
    tile.innerHTML = `
      ${renderFramedPlayer(p, { silhouette: !unlocked, gradeId: gId })}
      <div class="coll-name" style="color:${unlocked ? gObj.color : '#94a3b8'}">${p.name}</div>
      <div class="coll-sub">${p.pos} · ${gId}${owned ? ` · Lv.${owned.level}` : unlocked ? ' · ✓已点亮' : ''}</div>
    `;
    tile.addEventListener('click', () => openPlayerDetail(p.id));
    grid.appendChild(tile);
  });
}

function getRebirthPreview() {
  const unlocked = state.stage >= 11;
  const extraTiers = Math.max(0, Math.floor((state.stage - 1) / 10) - 1);
  const powerGain = 0.25 + extraTiers * 0.08;
  const cashGain = 0.30 + extraTiers * 0.10;
  return { unlocked, powerGain, cashGain };
}

function performRebirth() {
  const prev = getRebirthPreview();
  if (!prev.unlocked) {
    showToast('🔒 需闯过第 10 关才可开启王朝转生');
    return;
  }
  const msg = `确认进行【第 ${(state.rebirthCount || 0) + 1} 世王朝转生】？\n\n`
    + `✅ 完整保留：全部球员、SS/SSR、护具、抽卡保底\n`
    + `🔄 重置内容：关卡回第 1 关、全员等级重置为 Lv.1、当前钞票清零重开\n`
    + `🌟 永久获得：全队能力 +${Math.round(prev.powerGain * 100)}% ｜ 钞票 +${Math.round(prev.cashGain * 100)}%`;
  if (!confirm(msg)) return;

  state.rebirthCount = (state.rebirthCount || 0) + 1;
  state.rebirthPowerBonus = Math.round(((state.rebirthPowerBonus || 0) + prev.powerGain) * 100) / 100;
  state.rebirthCashBonus = Math.round(((state.rebirthCashBonus || 0) + prev.cashGain) * 100) / 100;
  state.stage = 1;
  state.pendingEliteStage = 0;
  state.cash = 180;
  state.lastEliteReport = null;
  state.activeTactics = [];
  state.pendingTacticDrafts = 0;
  state.tacticDraftPool = [];
  state.tacticRerollUsed = false;
  state.stamina = {};
  for (const entry of Object.values(state.roster)) {
    entry.level = 1;
  }
  shootout.streak = 0;
  shootout.mambaZoneBonus = 0;

  sound.playSSExplosion();
  resetStageRound();
  saveState();
  renderAllPanels();
  showToast(`👑 转生成功！第 ${state.rebirthCount} 世开启：永久能力 +${Math.round(state.rebirthPowerBonus * 100)}% · 钞票 +${Math.round(state.rebirthCashBonus * 100)}%！`);
}

function renderSettingsTab() {
  const chip = document.getElementById('settings-ver-chip');
  if (chip) chip.textContent = `v${APP_VERSION}`;
  const usedEl = document.getElementById('redeem-used');
  if (usedEl) {
    usedEl.textContent = state.redeemedCodes.length
      ? `已兑换：${state.redeemedCodes.join(' · ')}`
      : '输入有效礼包码即可立即到账（每个码限用 1 次）';
  }
  const soundBtn = document.getElementById('btn-sound');
  if (soundBtn) {
    soundBtn.textContent = sound.enabled ? '已开启' : '已静音';
    soundBtn.className = `card-btn ${sound.enabled ? 'lvlup' : 'shard-info'}`;
  }
  const shakeBtn = document.getElementById('btn-toggle-shake');
  if (shakeBtn) {
    const on = state.screenShake !== false;
    shakeBtn.textContent = on ? '已开启' : '已关闭';
    shakeBtn.className = `card-btn ${on ? 'lvlup' : 'shard-info'}`;
  }
  const rbChip = document.getElementById('rebirth-count-chip');
  if (rbChip) rbChip.textContent = `第 ${state.rebirthCount || 0} 世`;
  const rbCur = document.getElementById('rebirth-current-stats');
  if (rbCur) {
    rbCur.textContent = `当前永久加成：⚡ 能力 +${Math.round((state.rebirthPowerBonus || 0) * 100)}% ｜ 💵 钞票 +${Math.round((state.rebirthCashBonus || 0) * 100)}%`;
  }
  const prev = getRebirthPreview();
  const rbPrev = document.getElementById('rebirth-preview-box');
  const rbBtn = document.getElementById('btn-rebirth');
  if (rbPrev) {
    rbPrev.textContent = prev.unlocked
      ? `✨ 本次转生永久新增：⚡ 能力 +${Math.round(prev.powerGain * 100)}% ｜ 💵 钞票 +${Math.round(prev.cashGain * 100)}%（关卡越高加成越多）`
      : `🔒 需先闯过第 10 关开启转生（当前第 ${state.stage} 关）`;
  }
  if (rbBtn) rbBtn.disabled = !prev.unlocked;
}

function handleRedeemCode() {
  const input = document.getElementById('redeem-input');
  if (!input) return;
  const code = input.value.trim().toUpperCase();
  if (!code) { showToast('请输入兑换码'); return; }

  // Special command code: RESET -> wipe save after confirmation
  if (code === 'RESET') {
    if (!confirm('⚠️ 确认重置全部本地存档吗？\n\n将清空所有球员、护具、关卡、转生与图鉴记录并从第 1 关重新开始！')) return;
    const keepSound = sound.enabled;
    const keepShake = state.screenShake !== false;
    try { localStorage.removeItem(SAVE_KEY); } catch (_) {}
    state = createInitialState();
    state.soundEnabled = keepSound;
    state.screenShake = keepShake;
    selectedPlayerSlots = [];
    selectedGearUids = [];
    currentPosFilter = 'ALL';
    lastRenderedBossStage = -1;
    benchOnly = false;
    rosterQuery.value = '';
    rosterSort.value = 'starter';
    shootout.streak = 0;
    shootout.mambaZoneBonus = 0;
    shootout.pausedTimer = 0;
    input.value = '';
    sound.playClick();
    saveState();
    resetStageRound();
    renderAllPanels();
    showToast('🔄 存档已彻底重置，欢迎重新开启王朝！');
    return;
  }

  const reward = REDEEM_CODES[code];
  if (!reward) { sound.playBlock(); showToast('❌ 无效的兑换码，请检查拼写'); return; }
  if (!reward.repeatable && state.redeemedCodes.includes(code)) { sound.playBlock(); showToast('⚠️ 该兑换码已经领取过了'); return; }

  if (!reward.repeatable) state.redeemedCodes.push(code);
  const parts = [];
  if (reward.cash) { state.cash += reward.cash; parts.push(`+${formatMoney(reward.cash)}`); }
  if (reward.rareGear) {
    const sl = GEAR_SLOTS[Math.floor(Math.random() * GEAR_SLOTS.length)].id;
    const tier = Math.random() < 0.35 ? 7 : 6; // A or A-!
    const card = { uid: nextUid(), seriesId: 'plain', slotId: sl, tier };
    state.gearBag.push(card);
    parts.push(`🌟【${GEAR_QUALITIES[tier].id}】${getGearDisplayMeta(card).name}`);
  }
  input.value = '';
  sound.playWin();
  saveState();
  renderAllPanels();
  showToast(`🎁 兑换成功【${reward.label}】：${parts.join(' ')}`);
}

// ================= UNIFIED BORDER VFX SYNC =================
function syncFrameAnimations() {
  try {
    if (typeof document.getAnimations !== 'function') return;
    for (const anim of document.getAnimations()) {
      if (anim.animationName === 'spinFrame' || anim.animationName === 'glareSweep') {
        anim.startTime = 0;
      }
    }
  } catch (_) {}
}

// ================= SHAREABLE FIVE-STAR LINEUP POSTER =================
function svgStringToImage(svgStr) {
  return new Promise(resolve => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgStr.trim());
  });
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

async function openLineupPoster() {
  sound.playClick();
  showToast('📸 正在生成高清五虎战绩海报...');
  const team = getTeamComputed();
  const combo = getComboBonuses();
  const cs = getCodexStats();

  const W = 720, H = 1040;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');

  // 1. Arena Cosmic Background
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#090e20');
  bg.addColorStop(0.5, '#151e42');
  bg.addColorStop(1, '#090c18');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Subtle sunburst & court arcs
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.14)';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(W / 2, 160, 290, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(W / 2, 160, 180, 0, Math.PI * 2); ctx.stroke();

  // Outer gold frame
  drawRoundedRect(ctx, 18, 18, W - 36, H - 36, 26);
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 4;
  ctx.stroke();

  // 2. Title Header
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fde047';
  ctx.font = '900 42px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillText('🏀 口袋全明星 · 五虎战绩', W / 2, 86);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '800 20px "PingFang SC", sans-serif';
  ctx.fillText('POCKET ALL-STAR · CHAMPIONSHIP LINEUP', W / 2, 118);

  // 3. Top 4 Stats Cards
  const statBoxes = [
    { lbl: '最高关卡', val: `第 ${Math.max(state.stage, state.maxStage || 1)} 关`, col: '#38bdf8' },
    { lbl: '全队总战力', val: `⚡${formatPower(team.power)}`, col: '#fde047' },
    { lbl: '王朝转生', val: `👑 ${state.rebirthCount || 0}转`, col: '#f472b6' },
    { lbl: '图鉴点亮', val: `${cs.count}/${cs.total}`, col: '#4ade80' },
  ];
  const bw = 152, bh = 84, gap = 14, sx0 = (W - (bw * 4 + gap * 3)) / 2;
  statBoxes.forEach((sb, idx) => {
    const x = sx0 + idx * (bw + gap), y = 144;
    drawRoundedRect(ctx, x, y, bw, bh, 14);
    ctx.fillStyle = 'rgba(10, 15, 34, 0.85)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#94a3b8';
    ctx.font = '800 17px "PingFang SC", sans-serif';
    ctx.fillText(sb.lbl, x + bw / 2, y + 30);
    ctx.fillStyle = sb.col;
    ctx.font = '900 24px Impact, "PingFang SC", sans-serif';
    ctx.fillText(sb.val, x + bw / 2, y + 66);
  });

  // 4. Five Starters Showcase (Top row 3 cards, Bottom row 2 cards)
  const imgs = await Promise.all(
    team.members.map(m => svgStringToImage(renderAvatarSVG(m.player, false, m.stats.gradeObj.tier)))
  );
  const positionsLayout = [
    { x: 42,  y: 256, w: 204, h: 280 },
    { x: 258, y: 256, w: 204, h: 280 },
    { x: 474, y: 256, w: 204, h: 280 },
    { x: 146, y: 556, w: 204, h: 280 },
    { x: 370, y: 556, w: 204, h: 280 },
  ];

  team.members.forEach((m, idx) => {
    const box = positionsLayout[idx];
    const gObj = m.stats.gradeObj;
    const isSSR = gObj.tier === 'ssr';
    const isSS = gObj.tier === 'ss';
    drawRoundedRect(ctx, box.x, box.y, box.w, box.h, 18);
    ctx.fillStyle = '#0e152c';
    ctx.fill();

    // Grade border gradient
    const bGrad = ctx.createLinearGradient(box.x, box.y, box.x + box.w, box.y + box.h);
    if (isSSR) {
      bGrad.addColorStop(0, '#ff2e93'); bGrad.addColorStop(0.35, '#fbbf24');
      bGrad.addColorStop(0.7, '#38bdf8'); bGrad.addColorStop(1, '#a855f7');
    } else if (isSS) {
      bGrad.addColorStop(0, '#fffbeb'); bGrad.addColorStop(0.5, '#fbbf24'); bGrad.addColorStop(1, '#d97706');
    } else {
      bGrad.addColorStop(0, gObj.color); bGrad.addColorStop(1, gObj.bg);
    }
    ctx.strokeStyle = bGrad;
    ctx.lineWidth = isSSR ? 6 : isSS ? 5 : 4;
    ctx.stroke();

    // Portrait image
    const pad = 14, avSize = box.w - pad * 2;
    ctx.save();
    drawRoundedRect(ctx, box.x + pad, box.y + 14, avSize, avSize, 12);
    ctx.clip();
    if (imgs[idx]) ctx.drawImage(imgs[idx], box.x + pad, box.y + 14, avSize, avSize);
    ctx.restore();

    // Pos pill (top-left) & Grade pill (top-right)
    drawRoundedRect(ctx, box.x + 20, box.y + 20, 46, 24, 7);
    ctx.fillStyle = 'rgba(7, 10, 20, 0.88)'; ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = '900 14px Impact, sans-serif';
    ctx.fillText(m.player.pos, box.x + 43, box.y + 37);

    drawRoundedRect(ctx, box.x + box.w - 68, box.y + 20, 48, 24, 7);
    ctx.fillStyle = isSSR ? '#f472b6' : gObj.color; ctx.fill();
    ctx.fillStyle = '#090c18'; ctx.font = '900 14px Impact, sans-serif';
    ctx.fillText(gObj.id, box.x + box.w - 44, box.y + 37);

    // Player name + Level + Power + Set
    ctx.fillStyle = gObj.color;
    ctx.font = '900 22px "PingFang SC", sans-serif';
    ctx.fillText(`${m.player.name} Lv.${m.owned.level}`, box.x + box.w / 2, box.y + avSize + 44);

    const setTag = m.stats.zoneSeries
      ? ` · ${m.stats.zoneSeries.icon}${m.stats.zoneSeries.name}`
      : m.stats.activeSets.length > 0
      ? ` · ${m.stats.activeSets[0].series.name}2`
      : '';
    ctx.fillStyle = '#fde047';
    ctx.font = '900 18px "PingFang SC", sans-serif';
    ctx.fillText(`⚡${formatPower(m.eff.power)}${setTag}`, box.x + box.w / 2, box.y + avSize + 72);
  });

  // 5. Active Bonds & Footer Banner
  drawRoundedRect(ctx, 42, 858, W - 84, 86, 14);
  ctx.fillStyle = 'rgba(10, 15, 34, 0.85)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#fde047';
  ctx.font = '900 18px "PingFang SC", sans-serif';
  const bondsTxt = combo.activeBonds.length > 0
    ? `✨ 已激活 ${combo.activeBonds.length} 组羁绊：` + combo.activeBonds.slice(0, 4).map(b => b.name).join(' · ') + (combo.activeBonds.length > 4 ? '…' : '')
    : '✨ 收集球星解锁专属羁绊与图鉴里程碑加成！';
  ctx.fillText(bondsTxt, W / 2, 894);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '800 16px "PingFang SC", sans-serif';
  ctx.fillText('来战我的最强五虎 👉 legend-pack-league.pages.dev', W / 2, 926);

  ctx.fillStyle = '#64748b';
  ctx.font = '800 15px "PingFang SC", sans-serif';
  ctx.fillText(`口袋全明星 v${APP_VERSION} · 全明星百人卡池`, W / 2, 992);

  latestPosterDataUrl = c.toDataURL('image/png');
  const imgEl = document.getElementById('poster-preview-img');
  if (imgEl) imgEl.src = latestPosterDataUrl;
  document.getElementById('poster-modal').classList.remove('hidden');
}

async function downloadOrSharePoster() {
  if (!latestPosterDataUrl) return;
  sound.playWin();
  try {
    const res = await fetch(latestPosterDataUrl);
    const blob = await res.blob();
    const file = new File([blob], `口袋全明星-五虎战绩-第${state.stage}关.png`, { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ title: '🏀 口袋全明星 · 五虎战绩', text: '看看我的最强五虎阵容！', files: [file] });
      return;
    }
  } catch (_) {}
  const a = document.createElement('a');
  a.href = latestPosterDataUrl;
  a.download = `口袋全明星-五虎战绩-第${state.stage}关.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  showToast('💾 海报已保存！快发给好友晒阵容吧');
}

function renderAllPanels() {
  updateHUD();
  updateShootoutHUD();
  updateMissionBar();
  renderStartingFiveStrip();
  renderRosterList();
  renderGearTab();
  renderPackShop();
  renderFusionTab();
  renderCodexTab();
  renderSeasonTab();
  renderSettingsTab();
  syncFrameAnimations();
}

function switchTab(tabId) {
  if (tabId !== 'lineup' && app.classList.contains('roster-focus')) setRosterFocus(false);
  workspace.scrollTop = 0;
  document.querySelectorAll('.bnav-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === tabId));
  document.querySelectorAll('.tab-content').forEach(c => c.classList.toggle('active', c.id === `tab-${tabId}`));
  const topSetBtn = document.getElementById('btn-open-settings');
  if (topSetBtn) topSetBtn.classList.toggle('active', tabId === 'settings');
  syncFrameAnimations();
}

function showToast(msg) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  document.getElementById('toast-container').appendChild(el);
  setTimeout(() => el.remove(), 2300);
}

// ================= EVENTS =================
function bindEvents() {
  setupRooftop(() => state, () => {
    saveState();
    renderPackShop();
    updateHUD();
  }, sound);
  setupCardGame(() => state, {
    sound,
    showToast,
    formatMoney,
    getEffectiveGradeId,
    dropGear: dropRareGearCard,
    onReward: () => { saveState(); renderAllPanels(); },
  });
  document.querySelectorAll('.bnav-btn').forEach(btn => btn.addEventListener('click', () => { sound.playClick(); switchTab(btn.dataset.tab); }));

  const topSettingsBtn = document.getElementById('btn-open-settings');
  if (topSettingsBtn) topSettingsBtn.addEventListener('click', () => { sound.playClick(); switchTab('settings'); });

  // Season sub-tabs
  document.querySelectorAll('#season-subtabs .subtab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      sound.playClick();
      document.querySelectorAll('#season-subtabs .subtab-btn').forEach(b => b.classList.toggle('active', b === btn));
      document.querySelectorAll('#tab-season .subtab-pane').forEach(p => p.classList.toggle('active', p.id === `ssub-${btn.dataset.ssub}`));
    });
  });

  // Fusion sub-tabs
  document.querySelectorAll('#fusion-subtabs .subtab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      sound.playClick();
      document.querySelectorAll('#fusion-subtabs .subtab-btn').forEach(b => b.classList.toggle('active', b === btn));
      document.querySelectorAll('#tab-fusion .subtab-pane').forEach(p => p.classList.toggle('active', p.id === `sub-${btn.dataset.sub}`));
    });
  });

  // Codex sub-tabs & era filters
  document.querySelectorAll('#codex-subtabs .subtab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      sound.playClick();
      document.querySelectorAll('#codex-subtabs .subtab-btn').forEach(b => b.classList.toggle('active', b === btn));
      document.querySelectorAll('#tab-codex .subtab-pane').forEach(p => p.classList.toggle('active', p.id === `csub-${btn.dataset.csub}`));
    });
  });

  document.querySelectorAll('#codex-era-filters .filter-chip').forEach(btn => btn.addEventListener('click', () => {
    sound.playClick(); currentCodexEra = btn.dataset.cera; renderCodexEraFilters(); renderCodexTab();
  }));

  bindRosterControls();

  document.getElementById('btn-auto-lineup').addEventListener('click', () => {
    let lockedCnt = 0;
    let inheritCnt = 0;
    POSITIONS.forEach(pos => {
      if (state.lockedPositions?.[pos]) { lockedCnt += 1; return; }
      const curId = state.lineup[pos];
      const curLv = state.roster[curId]?.level || 1;
      // Evaluate every candidate at their post-inheritance level (max of their level and current starter's level)!
      const c = Object.keys(state.roster)
        .filter(id => PLAYER_MAP[id]?.pos === pos)
        .map(id => {
          const ownLv = state.roster[id].level || 1;
          const evalLv = Math.max(ownLv, curLv);
          return { id, ownLv, evalLv, projPower: getPlayerStats(id, true, evalLv).power };
        })
        .sort((a, b) => b.projPower - a.projPower);
      if (c.length) {
        const best = c[0];
        if (best.id !== curId) {
          if (best.ownLv < curLv && state.roster[curId]) {
            state.roster[best.id].level = curLv;
            state.roster[curId].level = best.ownLv;
            inheritCnt += 1;
          }
          state.lineup[pos] = best.id;
        }
      }
    });
    if (lockedCnt === POSITIONS.length) {
      sound.playClick();
      showToast('🔒 全部 5 个位置均已锁定，点击右上角 🔒 可解锁');
      return;
    }
    sound.playUpgrade();
    saveState();
    renderAllPanels();
    const parts = [];
    if (inheritCnt > 0) parts.push(`无损继承 ${inheritCnt} 人等级`);
    if (lockedCnt > 0) parts.push(`保留 ${lockedCnt} 个锁定位 🔒`);
    showToast(parts.length ? `⚡ 已按继承后最高战力上阵（${parts.join(' · ')}）` : '⚡ 已按继承后各位置最高战力一键上阵！');
  });

  const upgAllBtn = document.getElementById('btn-upgrade-all');
  if (upgAllBtn) upgAllBtn.addEventListener('click', () => upgradeAllPlayersRoundRobin());

  document.querySelectorAll('#mult-toggle .mult-btn').forEach(btn => btn.addEventListener('click', () => {
    sound.playClick(); state.upgradeMult = btn.dataset.mult;
    document.querySelectorAll('#mult-toggle .mult-btn').forEach(b => b.classList.toggle('active', b === btn));
    renderRosterList();
  }));

  document.querySelectorAll('#pack-mult-toggle .mult-btn').forEach(btn => btn.addEventListener('click', () => {
    sound.playClick(); state.packMult = Number(btn.dataset.pmult);
    document.querySelectorAll('#pack-mult-toggle .mult-btn').forEach(b => b.classList.toggle('active', b === btn));
    renderPackShop();
  }));

  const posterBtn = document.getElementById('btn-poster');
  if (posterBtn) posterBtn.addEventListener('click', () => openLineupPoster());
  const dlPosterBtn = document.getElementById('btn-download-poster');
  if (dlPosterBtn) dlPosterBtn.addEventListener('click', () => downloadOrSharePoster());
  const closePosterBtn = document.getElementById('btn-close-poster');
  if (closePosterBtn) closePosterBtn.addEventListener('click', () => {
    sound.playClick();
    document.getElementById('poster-modal').classList.add('hidden');
  });
  const posterModal = document.getElementById('poster-modal');
  if (posterModal) posterModal.addEventListener('click', e => {
    if (e.target.id === 'poster-modal') posterModal.classList.add('hidden');
  });

  document.getElementById('btn-share').addEventListener('click', async () => {
    sound.playClick();
    const team = getTeamComputed();
    const encoded = btoa(unescape(encodeURIComponent(JSON.stringify({ p: team.power, s: state.stage }))));
    const url = `${window.location.origin}${window.location.pathname}?challenge=${encodeURIComponent(encoded)}`;
    const txt = `🏀 我在《口袋全明星》闯到第 ${state.stage} 关（战力 ${team.power}），点开挑战我的五虎！`;
    if (navigator.share) { try { await navigator.share({ title: '🏀 口袋全明星', text: txt, url }); return; } catch (_) {} }
    try { await navigator.clipboard.writeText(`${txt}\n${url}`); showToast('🔗 约战链接已复制，快发好友！'); }
    catch (_) { prompt('复制约战链接：', url); }
  });

  const clutchBtn = document.getElementById('btn-clutch');
  if (clutchBtn) clutchBtn.addEventListener('click', () => activateClutchTime());

  const inhYes = document.getElementById('btn-inherit-yes');
  if (inhYes) inhYes.addEventListener('click', () => resolveInheritSwap(true));
  const inhNo = document.getElementById('btn-inherit-no');
  if (inhNo) inhNo.addEventListener('click', () => resolveInheritSwap(false));
  const inhCancel = document.getElementById('btn-inherit-cancel');
  if (inhCancel) inhCancel.addEventListener('click', () => {
    sound.playClick();
    pendingInheritSwap = null;
    document.getElementById('inherit-modal').classList.add('hidden');
  });

  const challengeEliteBtn = document.getElementById('btn-challenge-elite');
  if (challengeEliteBtn) challengeEliteBtn.addEventListener('click', () => {
    if (!state.pendingEliteStage || state.stage >= state.pendingEliteStage) return;
    sound.playSkill();
    state.stage = state.pendingEliteStage;
    shootout.pausedTimer = 0;
    saveState();
    resetStageRound();
    renderAllPanels();
    showToast(`⚔️ 再次向第 ${state.stage} 精英关发起挑战！（限时 20s）`);
  });

  const speedBtn = document.getElementById('btn-speed');
  speedBtn.addEventListener('click', () => {
    const s = [1, 2, 4]; state.speed = s[(s.indexOf(state.speed) + 1) % s.length];
    speedBtn.textContent = `${state.speed}x`; sound.playClick(); saveState();
  });
  speedBtn.textContent = `${state.speed}x`;

  const soundBtn = document.getElementById('btn-sound');
  if (soundBtn) soundBtn.addEventListener('click', () => {
    const on = sound.toggle();
    state.soundEnabled = on;
    saveState();
    renderSettingsTab();
    showToast(on ? '🔊 已开启游戏音效' : '🔇 已切换为静音模式（已自动记住）');
  });

  const redeemBtn = document.getElementById('btn-redeem');
  if (redeemBtn) redeemBtn.addEventListener('click', () => handleRedeemCode());
  const redeemInput = document.getElementById('redeem-input');
  if (redeemInput) redeemInput.addEventListener('keydown', e => { if (e.key === 'Enter') handleRedeemCode(); });

  const shakeBtn = document.getElementById('btn-toggle-shake');
  if (shakeBtn) shakeBtn.addEventListener('click', () => {
    sound.playClick();
    state.screenShake = state.screenShake === false;
    saveState();
    renderSettingsTab();
    showToast(state.screenShake ? '📳 已开启暴扣震屏特效' : '🔇 已关闭进球抖动特效');
  });

  const checkUpdBtn = document.getElementById('btn-check-update');
  if (checkUpdBtn) checkUpdBtn.addEventListener('click', () => { sound.playClick(); checkForAppUpdate({ manual: true }); });

  const updLaterBtn = document.getElementById('btn-update-later');
  if (updLaterBtn) updLaterBtn.addEventListener('click', () => {
    sound.playClick();
    if (pendingUpdateInfo) dismissedUpdateBuild = Number(pendingUpdateInfo.build) || 0;
    document.getElementById('update-modal').classList.add('hidden');
  });

  const updNowBtn = document.getElementById('btn-update-now');
  if (updNowBtn) updNowBtn.addEventListener('click', () => {
    if (updNowBtn.dataset.mode === 'close') {
      sound.playClick();
      document.getElementById('update-modal').classList.add('hidden');
    } else {
      performAppUpdate();
    }
  });

  const rbBtn = document.getElementById('btn-rebirth');
  if (rbBtn) rbBtn.addEventListener('click', () => performRebirth());

  document.getElementById('btn-claim-mission').addEventListener('click', e => {
    e.stopPropagation();
    const m = MISSIONS[state.missionIdx];
    if (!m) {
      if (typeof activeGoalAction === 'function') activeGoalAction();
      return;
    }
    if (!m.check(state, getMissionHelpers())) return;
    state.cash += m.rewardCash || 0;
    state.missionIdx += 1; sound.playWin(); saveState(); renderAllPanels();
    showToast(`🎁 领取 ${m.rewardText}`);
  });
  const missionBarEl = document.getElementById('mission-bar');
  if (missionBarEl) missionBarEl.addEventListener('click', () => {
    if (!MISSIONS[state.missionIdx] && typeof activeGoalAction === 'function') activeGoalAction();
  });

  // v2.8.0 Daily Hub, Tactic Draft & Auto-Rotation Events
  const dailyHubBtn = document.getElementById('btn-daily-hub');
  if (dailyHubBtn) dailyHubBtn.addEventListener('click', () => openDailyModal('auto'));
  const closeDailyBtn = document.getElementById('btn-close-daily');
  if (closeDailyBtn) closeDailyBtn.addEventListener('click', () => { sound.playClick(); document.getElementById('daily-modal').classList.add('hidden'); });
  const dailyModalEl = document.getElementById('daily-modal');
  if (dailyModalEl) dailyModalEl.addEventListener('click', e => { if (e.target.id === 'daily-modal') dailyModalEl.classList.add('hidden'); });
  document.querySelectorAll('#daily-subtabs .subtab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      sound.playClick();
      document.querySelectorAll('#daily-subtabs .subtab-btn').forEach(b => b.classList.toggle('active', b === btn));
      document.querySelectorAll('#daily-modal .daily-pane').forEach(p => p.classList.toggle('active', p.id === `dpane-${btn.dataset.dsub}`));
    });
  });
  const doSignBtn = document.getElementById('btn-do-signin');
  if (doSignBtn) doSignBtn.addEventListener('click', () => claimDailySignIn());

  const tacticPillBtn = document.getElementById('btn-tactic-draft');
  bindTactics();
  if (tacticPillBtn) tacticPillBtn.addEventListener('click', () => openTacticModal());
  const closeTacticBtn = document.getElementById('btn-close-tactic');
  if (closeTacticBtn) closeTacticBtn.addEventListener('click', () => { sound.playClick(); document.getElementById('tactic-modal').classList.add('hidden'); });
  const tacticModalEl = document.getElementById('tactic-modal');
  if (tacticModalEl) tacticModalEl.addEventListener('click', e => { if (e.target.id === 'tactic-modal') tacticModalEl.classList.add('hidden'); });

  const autoRotBtn = document.getElementById('btn-auto-rotate');
  if (autoRotBtn) autoRotBtn.addEventListener('click', () => {
    state.autoRotate = !state.autoRotate;
    sound.playClick();
    saveState();
    updateHUD();
    showToast(state.autoRotate ? '🔄 已开启自动轮换：体力低时自动派替补上场' : '⏸️ 已关闭自动轮换：将保持当前首发');
  });

  // v2.9.0 Opponent Matchup Pill & 3-Point Contest Mini-Game
  const oppPillBtn = document.getElementById('opponent-court-pill');
  if (oppPillBtn) oppPillBtn.addEventListener('click', () => {
    const opp = getStageOpponent(shootout.stats.stage);
    if (!opp) return;
    sound.playClick();
    showToast(`🏟️ 对手：${opp.icon}${opp.name}（${opp.styleTag}）｜强点 ${opp.strongPos} (-12%) · 弱点 ${opp.weakPos} (+22%)`);
  });

  const sysBarEl = document.getElementById('lineup-system-bar');
  if (sysBarEl) sysBarEl.addEventListener('click', () => openLineupSystemModal());
  const closeSysBtn = document.getElementById('btn-close-system');
  if (closeSysBtn) closeSysBtn.addEventListener('click', () => { sound.playClick(); document.getElementById('system-modal').classList.add('hidden'); });
  const sysModalEl = document.getElementById('system-modal');
  if (sysModalEl) sysModalEl.addEventListener('click', e => { if (e.target.id === 'system-modal') sysModalEl.classList.add('hidden'); });

  // v2.9.2 Elite Battle Report Events
  const closeErModal = () => {
    sound.playClick();
    document.getElementById('elite-report-modal').classList.add('hidden');
  };
  const erCloseBtn = document.getElementById('btn-close-er');
  document.getElementById('live-stats').onclick = () => openReport('current');
  document.getElementById('report-tabs').onclick = event => {
    if (event.target.dataset.report) renderReport(event.target.dataset.report);
  };
  document.getElementById('btn-er-coach').onclick = () => {
    closeErModal();
    openTacticModal();
    if (state.pendingEliteStage || state.stage % 10 === 0) document.querySelector('[data-plan="elite"]').click();
  };
  if (erCloseBtn) erCloseBtn.addEventListener('click', closeErModal);
  const erFarmBtn = document.getElementById('btn-er-farm');
  if (erFarmBtn) erFarmBtn.addEventListener('click', closeErModal);
  const erModalEl = document.getElementById('elite-report-modal');
  if (erModalEl) erModalEl.addEventListener('click', e => { if (e.target.id === 'elite-report-modal') closeErModal(); });
  const erRetryBtn = document.getElementById('btn-er-retry');
  if (erRetryBtn) erRetryBtn.addEventListener('click', () => {
    document.getElementById('elite-report-modal').classList.add('hidden');
    if (state.pendingEliteStage > 0) {
      state.stage = state.pendingEliteStage;
      sound.playSkill();
      saveState();
      resetStageRound();
      renderAllPanels();
      showToast(`⚔️ 再次挑战第 ${state.stage} 精英关！`);
    }
  });

  const mgOpenBtn = document.getElementById('btn-minigame');
  if (mgOpenBtn) mgOpenBtn.addEventListener('click', () => openMinigameModal());
  const mgCloseBtn = document.getElementById('btn-close-minigame');
  if (mgCloseBtn) mgCloseBtn.addEventListener('click', () => closeMinigameModal());
  const mgModalEl = document.getElementById('minigame-modal');
  if (mgModalEl) mgModalEl.addEventListener('click', e => { if (e.target.id === 'minigame-modal') closeMinigameModal(); });
  const mgActBtn = document.getElementById('btn-mg-action');
  if (mgActBtn) mgActBtn.addEventListener('click', () => {
    if (mgState.running) shootMinigameBall();
    else startMinigameRound();
  });
  document.addEventListener('keydown', e => {
    if (e.code === 'Space' && !document.getElementById('minigame-modal')?.classList.contains('hidden')) {
      e.preventDefault();
      if (mgState.running) shootMinigameBall();
      else if (getMinigameTriesLeft() > 0) startMinigameRound();
    }
  });

  // Close SS cinema modal
  document.getElementById('btn-close-ss').addEventListener('click', () => {
    sound.playClick();
    document.getElementById('ss-synth-modal').classList.add('hidden');
    if (ssFxAnimId) cancelAnimationFrame(ssFxAnimId);
  });

  setupTearInteractions();
  document.getElementById('btn-flip-all').addEventListener('click', () => {
    const cards = Array.from(document.querySelectorAll('#reveal-cards-row .flip-card'));
    const step = cards.length > 6 ? 22 : 65;
    cards.forEach((c, i) => setTimeout(() => flipRevealCard(i, c), i * step));
  });
  document.getElementById('btn-close-pack').addEventListener('click', () => {
    sound.playClick(); document.getElementById('pack-modal').classList.add('hidden'); activePackSession = null; renderAllPanels();
  });
  document.getElementById('btn-open-again').addEventListener('click', () => { if (activePackSession) openPackModal(activePackSession.pack.id); });

  document.getElementById('btn-close-gear').addEventListener('click', () => { sound.playClick(); document.getElementById('gear-modal').classList.add('hidden'); });
  const autoEqGearBtn = document.getElementById('btn-auto-equip-gear');
  if (autoEqGearBtn) autoEqGearBtn.addEventListener('click', () => { if (activeGearModal.playerId) autoEquipBestGearForPlayer(activeGearModal.playerId); });
  const uneqAllGearBtn = document.getElementById('btn-unequip-all-gear');
  if (uneqAllGearBtn) uneqAllGearBtn.addEventListener('click', () => { if (activeGearModal.playerId) unequipAllGearForPlayer(activeGearModal.playerId); });
  document.getElementById('btn-close-detail').addEventListener('click', () => { sound.playClick(); document.getElementById('detail-modal').classList.add('hidden'); });
  document.getElementById('detail-modal').addEventListener('click', e => { if (e.target.id === 'detail-modal') document.getElementById('detail-modal').classList.add('hidden'); });

  const advAllBtn = document.getElementById('btn-advance-all');
  if (advAllBtn) advAllBtn.addEventListener('click', () => advanceAllPlayers());

  const autoPickPlBtn = document.getElementById('btn-auto-pick-players');
  if (autoPickPlBtn) autoPickPlBtn.addEventListener('click', () => autoPickFivePlayers());
  const clearPickPlBtn = document.getElementById('btn-clear-pick-players');
  if (clearPickPlBtn) clearPickPlBtn.addEventListener('click', () => clearPlayerSynthSlots());
  const confirmSynthPlBtn = document.getElementById('btn-confirm-synth-players');
  if (confirmSynthPlBtn) confirmSynthPlBtn.addEventListener('click', () => confirmSynthesizePlayers());
  const synthAllPlBtn = document.getElementById('btn-synth-all-players');
  if (synthAllPlBtn) synthAllPlBtn.addEventListener('click', () => synthesizeAllPlayers());

  const autoPickGearBtn = document.getElementById('btn-auto-pick-gear');
  if (autoPickGearBtn) autoPickGearBtn.addEventListener('click', () => autoPickFiveGear());
  const clearPickGearBtn = document.getElementById('btn-clear-pick-gear');
  if (clearPickGearBtn) clearPickGearBtn.addEventListener('click', () => clearGearSynthSlots());
  const confirmSynthGearBtn = document.getElementById('btn-confirm-synth-gear');
  if (confirmSynthGearBtn) confirmSynthGearBtn.addEventListener('click', () => confirmSynthesizeGear());
  const synthAllGearBtn = document.getElementById('btn-synth-all-gear');
  if (synthAllGearBtn) synthAllGearBtn.addEventListener('click', () => synthesizeAllGear());

  document.getElementById('btn-boss-clutch').addEventListener('click', () => {
    if (!activeBossSession || !activeBossSession.clutchAvailable) return;
    activeBossSession.clutchAvailable = false; activeBossSession.clutchArmed = true;
    const b = document.getElementById('btn-boss-clutch'); b.disabled = true; b.textContent = '🔥 已蓄力'; sound.playSkill();
  });
  document.getElementById('btn-boss-close').addEventListener('click', () => {
    document.getElementById('boss-modal').classList.add('hidden');
    if (activeBossSession?.timer) clearInterval(activeBossSession.timer);
    activeBossSession = null;
  });

  const finishOfflineClaim = (mult = 1) => {
    const cashGain = Math.round(pendingOfflineCash * mult);
    const gearGain = pendingOfflineGear;
    const tixGain = pendingOfflineTickets;
    state.cash += cashGain;
    if (tixGain > 0) state.freeTickets = (state.freeTickets || 0) + tixGain;
    for (let i = 0; i < gearGain; i++) dropRareGearCard(state.stage, false, false);
    if (mult > 1) {
      ensureDailyFresh();
      state.daily.offlineDoubleDate = getTodayKey();
    }
    pendingOfflineCash = 0;
    pendingOfflineGear = 0;
    pendingOfflineTickets = 0;
    sound.playWin();
    document.getElementById('offline-modal').classList.add('hidden');
    saveState();
    renderAllPanels();
    const extraTxt = `${gearGain ? ` + ${gearGain}护具` : ''}${tixGain ? ` + ${tixGain}抽卡券` : ''}`;
    showToast(`${mult > 1 ? '✨ 双倍领取！' : '💵 领取离线收益：'}+${formatMoney(cashGain)}${extraTxt}`);
  };
  document.getElementById('btn-claim-offline').addEventListener('click', () => finishOfflineClaim(1));
  const dblOffBtn = document.getElementById('btn-claim-offline-double');
  if (dblOffBtn) dblOffBtn.addEventListener('click', () => finishOfflineClaim(2));
}

function checkIncomingFriendChallenge() {
  try {
    const raw = new URLSearchParams(window.location.search).get('challenge');
    if (!raw) return;
    const d = JSON.parse(decodeURIComponent(escape(atob(raw))));
    if (!d || !d.p) return;
    setTimeout(() => {
      if (confirm(`⚔️ 好友向你约战！（已闯到第 ${d.s || 1} 关 · 战力 ${d.p}）\n是否立刻迎战？`)) {
        startBossShowdown({ name: '好友战队', power: Number(d.p) });
      }
    }, 800);
    window.history.replaceState({}, '', window.location.pathname);
  } catch (_) {}
}

// ================= IN-APP AUTO-UPDATE & CHANGELOG MODAL =================
function openUpdateModal(info, { mode = 'update' } = {}) {
  pendingUpdateInfo = info;
  const titleEl = document.getElementById('update-title');
  const pillEl = document.getElementById('update-ver-pill');
  const notesEl = document.getElementById('update-notes');
  const laterBtn = document.getElementById('btn-update-later');
  const nowBtn = document.getElementById('btn-update-now');
  const tipEl = document.querySelector('#update-modal .update-tip');

  const notes = Array.isArray(info?.notes) && info.notes.length ? info.notes : FALLBACK_CHANGELOG;
  notesEl.innerHTML = notes.map(n => `<li>${n}</li>`).join('');

  if (mode === 'changelog') {
    titleEl.textContent = `📋 当前已是最新版`;
    pillEl.textContent = `v${APP_VERSION} · 上次更新日志`;
    if (tipEl) tipEl.textContent = '✅ 你的游戏已处于最新版本，以上为最近一次更新内容';
    laterBtn.classList.add('hidden');
    nowBtn.dataset.mode = 'close';
    nowBtn.disabled = false;
    nowBtn.textContent = '✓ 知道了';
  } else if (mode === 'just_updated') {
    titleEl.textContent = `🎉 已更新至 v${APP_VERSION}`;
    pillEl.textContent = `v${APP_VERSION} · 本次更新日志`;
    if (tipEl) tipEl.textContent = '💾 本地存档已完整继承，祝你游戏愉快！';
    laterBtn.classList.add('hidden');
    nowBtn.dataset.mode = 'close';
    nowBtn.disabled = false;
    nowBtn.textContent = '🏀 开始游戏';
  } else {
    titleEl.textContent = info.title || `发现新版本 v${info.version}`;
    pillEl.textContent = `v${APP_VERSION} ➔ v${info.version}`;
    if (tipEl) tipEl.textContent = '💾 本地存档将完整保留，点击即刻完成热更新';
    laterBtn.classList.remove('hidden');
    nowBtn.dataset.mode = 'update';
    nowBtn.disabled = false;
    nowBtn.textContent = '⚡ 立即更新';
  }
  document.getElementById('update-modal').classList.remove('hidden');
}

async function checkForAppUpdate({ manual = false, showJustUpdated = false } = {}) {
  try {
    const res = await fetch(`./version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) {
      if (manual) openUpdateModal({ version: APP_VERSION, notes: FALLBACK_CHANGELOG }, { mode: 'changelog' });
      return;
    }
    const remote = await res.json();
    const remoteBuild = Number(remote.build) || 0;
    const hasNew = remoteBuild > APP_BUILD || (remote.version && remote.version !== APP_VERSION);

    if (hasNew) {
      pendingUpdateInfo = remote;
      if (manual || dismissedUpdateBuild !== remoteBuild) {
        sound.playReveal('epic');
        openUpdateModal(remote, { mode: 'update' });
      }
    } else if (showJustUpdated) {
      sound.playWin();
      openUpdateModal(remote, { mode: 'just_updated' });
    } else if (manual) {
      openUpdateModal(remote, { mode: 'changelog' });
    }
  } catch (_) {
    if (showJustUpdated) openUpdateModal({ version: APP_VERSION, notes: FALLBACK_CHANGELOG }, { mode: 'just_updated' });
    else if (manual) openUpdateModal({ version: APP_VERSION, notes: FALLBACK_CHANGELOG }, { mode: 'changelog' });
  }
}

async function performAppUpdate() {
  const btn = document.getElementById('btn-update-now');
  if (btn) { btn.disabled = true; btn.textContent = '⏳ 正在拉取更新...'; }
  saveState();
  sound.playUpgrade();

  try {
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      for (const reg of regs) {
        if (reg.active) reg.active.postMessage({ type: 'PURGE_CACHE' });
        await reg.unregister().catch(() => {});
      }
    }
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map(k => caches.delete(k)));
    }
  } catch (_) {}

  const nextUrl = new URL(window.location.href);
  nextUrl.searchParams.set('v', String(pendingUpdateInfo?.build || Date.now()));
  if (window.AndroidUpdater && typeof window.AndroidUpdater.clearCacheAndReload === 'function') {
    window.AndroidUpdater.clearCacheAndReload(nextUrl.toString());
  } else {
    window.location.replace(nextUrl.toString());
  }
}

function initAutoUpdater() {
  let justUpdated = false;
  try {
    const u = new URL(window.location.href);
    if (u.searchParams.has('v')) {
      u.searchParams.delete('v');
      window.history.replaceState({}, '', u.pathname + u.search);
      justUpdated = true;
    }
  } catch (_) {}

  if ('serviceWorker' in navigator && window.location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  if (justUpdated) {
    setTimeout(() => checkForAppUpdate({ showJustUpdated: true }), 450);
  } else {
    setTimeout(() => checkForAppUpdate({ manual: false }), 1800);
  }
  setInterval(() => checkForAppUpdate({ manual: false }), 5 * 60 * 1000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') checkForAppUpdate({ manual: false });
  });
}

// ================= BOOT =================
loadState();
bindEvents();
resetStageRound();
renderAllPanels();
checkIncomingFriendChallenge();
initAutoUpdater();
setInterval(saveState, 8000);
requestAnimationFrame(mainLoop);
