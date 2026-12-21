// v3.4.0 《全明星牌局》 — Roguelike Basketball Deckbuilder Card Game Mode
import { POSITIONS, PLAYER_MAP, GRADE_MAP, OPPONENT_TEAMS } from './data.js';
import { renderAvatarSVG } from './avatars.js';

// ================= CARD POOL (BASE + 18 DRAFTABLE ARCHETYPE CARDS) =================
const BASE_CARDS = [
  { id: 'b_shot',  name: '急停跳投', cost: 1, type: 'atk', icon: '🏀', pts: 6,  desc: '造成 6 分进攻得分' },
  { id: 'b_three', name: '底角三分', cost: 1, type: 'atk', icon: '💦', pts: 7,  isThree: true, desc: '三分出手：得 7 分（吃三分加成）' },
  { id: 'b_dunk',  name: '快攻上篮', cost: 1, type: 'atk', icon: '⚡', pts: 6,  isDunk: true, desc: '内线冲击：得 6 分，连击 +1' },
  { id: 'b_def',   name: '贴身联防', cost: 1, type: 'def', icon: '🛡️', block: 7, desc: '获得 7 点防守护盾（挡住对手得分）' },
  { id: 'b_box',   name: '卡位护框', cost: 1, type: 'def', icon: '🧱', block: 8, desc: '获得 8 点防守护盾' },
  { id: 'b_pass',  name: '挡拆传导', cost: 0, type: 'tac', icon: '🔄', draw: 1, energy: 1, desc: '0费：抽 1 张牌，能量 +1' },
];

const DRAFT_POOL = [
  // 💦 Three-Point Rain Archetype
  { id: 'd_logo3',   rarity: 'epic', name: 'Logo 超远三分', cost: 2, type: 'atk', icon: '💦', pts: 15, isThree: true, heat: 0.25, desc: '得 15 分，本节手感倍率 +0.25x' },
  { id: 'd_splash2', rarity: 'rare', name: '水花连珠炮',    cost: 1, type: 'atk', icon: '🌊', pts: 8,  isThree: true, draw: 1, desc: '三分得 8 分，抽 1 张牌' },
  { id: 'd_heat3',   rarity: 'rare', name: '手感发烫',      cost: 1, type: 'tac', icon: '🔥', heat: 0.45, draw: 1, desc: '本节手感倍率 +0.45x，抽 1 张牌' },
  { id: 'd_catch3',  rarity: 'common', name: '接球即投',    cost: 0, type: 'atk', icon: '🎯', pts: 5,  isThree: true, desc: '0费三分：得 5 分' },

  // 💪 Dunk & Slasher Archetype
  { id: 'd_poster',  rarity: 'epic', name: '隔人战斧暴扣',  cost: 2, type: 'atk', icon: '💪', pts: 18, isDunk: true, desc: '暴力扣篮：直接狂砍 18 分！' },
  { id: 'd_alley',   rarity: 'rare', name: '空中接力',      cost: 1, type: 'atk', icon: '✈️', pts: 10, isDunk: true, comboBonus: 6, desc: '得 10 分；若本节已出 ≥2 张牌，额外 +6 分' },
  { id: 'd_and1',    rarity: 'rare', name: '强硬 2+1',      cost: 1, type: 'atk', icon: '💥', pts: 9,  isDunk: true, block: 4, desc: '得 9 分并获得 4 点防守护盾' },
  { id: 'd_euro',    rarity: 'common', name: '欧洲步上篮',  cost: 1, type: 'atk', icon: '🦌', pts: 8,  isDunk: true, energy: 1, desc: '得 8 分，返还 1 点能量' },

  // 🛡️ Iron Defense & Steal Counter Archetype
  { id: 'd_steal',   rarity: 'epic', name: '死亡缠绕抢断',  cost: 1, type: 'def', icon: '🖐️', block: 11, pts: 6, desc: '获得 11 点护盾并快攻反击得 6 分！' },
  { id: 'd_wall',    rarity: 'rare', name: '禁飞区大帽',    cost: 2, type: 'def', icon: '🗼', block: 18, draw: 1, desc: '获得 18 点巨额护盾，抽 1 张牌' },
  { id: 'd_rebound', rarity: 'rare', name: '前场板补扣',    cost: 1, type: 'def', icon: '🔪', block: 8,  pts: 5, isDunk: true, desc: '护盾 +8，顺势补扣得 5 分' },
  { id: 'd_charge',  rarity: 'common', name: '造进攻犯规',  cost: 0, type: 'def', icon: '🚨', block: 6,  energy: 1, desc: '0费：护盾 +6，能量 +1' },

  // ⚡ Combo / Cycle / Clutch Archetype
  { id: 'd_timeout', rarity: 'epic', name: '关键战术暂停',  cost: 0, type: 'tac', icon: '📋', draw: 3, energy: 2, desc: '0费神卡：抽 3 张牌，能量 +2！' },
  { id: 'd_double',  rarity: 'epic', name: '曼巴绝杀时刻',  cost: 2, type: 'tac', icon: '🐍', doubleNext: true, draw: 1, desc: '下一张进攻卡得分直接翻倍（×2），抽 1 张牌' },
  { id: 'd_fast',    rarity: 'rare', name: '七秒跑轰',      cost: 1, type: 'tac', icon: '⚡', draw: 2, energy: 2, desc: '抽 2 张牌，能量 +2' },
  { id: 'd_assist',  rarity: 'common', name: '不看人妙传',  cost: 0, type: 'tac', icon: '🃏', draw: 2, desc: '0费：抽 2 张牌' },
  { id: 'd_clutch3', rarity: 'epic', name: '压哨绝杀球',    cost: 2, type: 'atk', icon: '🏆', pts: 14, q4Bonus: 14, desc: '得 14 分；第 4 节打出时额外 +14 分！' },
  { id: 'd_zone',    rarity: 'rare', name: '全场紧逼',      cost: 1, type: 'def', icon: '🔒', block: 10, heat: 0.25, desc: '护盾 +10，本节手感倍率 +0.25x' },
];

const RELIC_POOL = [
  { id: 'r_energy', icon: '⚡', name: '无限体能环',   desc: '每节开局能量上限 +1',       apply: r => { r.maxEnergy += 1; } },
  { id: 'r_three',  icon: '💦', name: '水花瞄准镜',   desc: '所有三分卡得分 +4',         apply: r => { r.threeBonus += 4; } },
  { id: 'r_dunk',   icon: '💪', name: '弹簧战靴芯片', desc: '所有扣篮卡得分 +4',         apply: r => { r.dunkBonus += 4; } },
  { id: 'r_star',   icon: '👑', name: '超巨核心徽章', desc: '球星王牌卡得分 +50%',       apply: r => { r.starMult += 0.5; } },
  { id: 'r_guard',  icon: '🛡️', name: '铁血防线盾',   desc: '每节开局自带 6 点护盾',     apply: r => { r.startBlock += 6; } },
  { id: 'r_draw',   icon: '🃏', name: '魔术师视野',   desc: '每节开局额外多抽 1 张牌',   apply: r => { r.extraDraw += 1; } },
];

let cardUid = 1;
function cloneCard(c) {
  return { ...c, uid: `cg_${cardUid++}` };
}

function buildStarterStarCard(player, effectiveGradeId) {
  const gRank = GRADE_MAP[effectiveGradeId]?.rank ?? 2;
  const basePts = Math.round(9 + gRank * 1.15);
  const isThree = player.style === 'three';
  const isDunk = player.style === 'dunk';
  const card = {
    id: `star_${player.id}`,
    playerId: player.id,
    isStar: true,
    gradeId: effectiveGradeId,
    rarity: gRank >= 9 ? 'epic' : gRank >= 6 ? 'rare' : 'common',
    name: `${player.name}·王牌`,
    cost: 1,
    type: 'atk',
    icon: isThree ? '💦' : isDunk ? '💪' : '⭐',
    pts: basePts,
    isThree,
    isDunk,
    desc: `球星绝技：得 ${basePts} 分`,
  };

  // Signature star bonuses!
  if (player.id === 'pg_curry') {
    card.pts = basePts + 3; card.heat = 0.35; card.desc = `Logo三分：得 ${card.pts} 分，手感 +0.35x`;
  } else if (player.id === 'sf_lebron') {
    card.block = 6; card.draw = 1; card.desc = `全能统帅：得 ${card.pts} 分，护盾 +6，抽 1 牌`;
  } else if (player.id === 'sg_kobe') {
    card.q4Bonus = 12; card.desc = `曼巴绝杀：得 ${card.pts} 分（第4节额外 +12 分）`;
  } else if (player.id === 'c_shaq') {
    card.pts = basePts + 6; card.desc = `禁区霸主：暴力扣篮得 ${card.pts} 分！`;
  } else if (player.id === 'c_jokic') {
    card.draw = 2; card.energy = 1; card.desc = `中锋策应：得 ${card.pts} 分，抽 2 牌，能量 +1`;
  } else if (player.id === 'sg_mj') {
    card.pts = basePts + 4; card.doubleNext = true; card.desc = `篮球之神：得 ${card.pts} 分，下张进攻卡 ×2！`;
  } else if (player.id === 'pf_lzc') {
    card.block = 8; card.pts = basePts + 2; card.desc = `老刀摘板：护盾 +8，补扣得 ${card.pts} 分！`;
  } else if (player.id === 'sf_hhw') {
    card.isThree = true; card.pts = basePts + 4; card.draw = 1; card.desc = `二中神射：三分得 ${card.pts} 分，抽 1 牌`;
  } else if (player.id === 'sg_hxy') {
    card.energy = 2; card.draw = 1; card.desc = `控球过狗：得 ${card.pts} 分，能量 +2，抽 1 牌`;
  } else if (isThree) {
    card.heat = 0.20; card.desc = `球星三分：得 ${card.pts} 分，手感 +0.20x`;
  } else if (isDunk) {
    card.pts = basePts + 2; card.desc = `球星暴扣：得 ${card.pts} 分`;
  } else {
    card.block = 5; card.desc = `攻防一体：得 ${card.pts} 分，护盾 +5`;
  }
  return cloneCard(card);
}

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function setupCardGame(getState, helpers) {
  const modal = document.getElementById('cardgame-modal');
  if (!modal) return;

  let run = null;

  function ensureRecord() {
    const st = getState();
    if (!st.cardGame) st.cardGame = { wins: 0, bestTurnPts: 0 };
    return st.cardGame;
  }

  function startNewRun() {
    const st = getState();
    const deck = [];
    // 5 signature cards from current starting 5!
    for (const pos of POSITIONS) {
      const pid = st.lineup?.[pos];
      const p = PLAYER_MAP[pid];
      if (!p) continue;
      const gId = helpers.getEffectiveGradeId ? helpers.getEffectiveGradeId(pid) : p.grade;
      deck.push(buildStarterStarCard(p, gId));
    }
    // 7 solid basketball tactical cards
    deck.push(
      cloneCard(BASE_CARDS[0]),
      cloneCard(BASE_CARDS[1]),
      cloneCard(BASE_CARDS[2]),
      cloneCard(BASE_CARDS[3]),
      cloneCard(BASE_CARDS[3]),
      cloneCard(BASE_CARDS[4]),
      cloneCard(BASE_CARDS[5]),
    );

    const oppOrder = shuffle(OPPONENT_TEAMS).slice(0, 3);
    run = {
      round: 0, // 0: 1/4决赛, 1: 半决赛, 2: 总决赛
      roundNames: ['1/4 决赛', '分区半决赛', '🏆 牌局总决赛'],
      opponents: oppOrder,
      deck,
      relics: [],
      relicStats: { maxEnergy: 3, threeBonus: 0, dunkBonus: 0, starMult: 1, startBlock: 0, extraDraw: 0 },
      phase: 'battle', // 'battle' | 'draft' | 'victory' | 'defeat'
      draftCards: [],
      draftRelic: null,
      match: null,
    };
    startRoundBattle();
  }

  function rollEnemyIntent(round, quarter) {
    const baseAtk = 11 + round * 5 + quarter * 2;
    const roll = Math.random();
    if (roll < 0.45) {
      return { type: 'atk', pts: baseAtk + Math.floor(Math.random() * 4), text: `🔥 猛攻得分 +${baseAtk}` };
    }
    if (roll < 0.78) {
      const heavy = baseAtk + 5;
      return { type: 'heavy', pts: heavy, text: `💥 球星强攻 +${heavy}` };
    }
    const pts = Math.max(8, baseAtk - 3);
    return { type: 'press', pts, debuff: 2, text: `🔒 紧逼 +${pts}（下节首攻-2）` };
  }

  function startRoundBattle() {
    const opp = run.opponents[run.round];
    run.phase = 'battle';
    run.match = {
      opp,
      quarter: 1,
      homeScore: 0,
      awayScore: 0,
      energy: run.relicStats.maxEnergy,
      maxEnergy: run.relicStats.maxEnergy,
      block: run.relicStats.startBlock,
      heat: 1.0,
      cardsPlayedThisTurn: 0,
      turnPts: 0,
      doubleNext: false,
      debuffPts: 0,
      drawPile: shuffle(run.deck.map(c => ({ ...c }))),
      hand: [],
      discardPile: [],
      intent: rollEnemyIntent(run.round, 1),
      log: `🏀 第 1 节开球！对阵 ${opp.icon}${opp.name}`,
    };
    drawCards(5 + run.relicStats.extraDraw);
    render();
  }

  function drawCards(n) {
    const m = run.match;
    for (let i = 0; i < n; i++) {
      if (m.hand.length >= 8) break;
      if (m.drawPile.length === 0) {
        if (m.discardPile.length === 0) break;
        m.drawPile = shuffle(m.discardPile);
        m.discardPile = [];
      }
      m.hand.push(m.drawPile.pop());
    }
  }

  function calcCardPts(c, m) {
    if (!c.pts) return 0;
    let pts = c.pts;
    if (c.isThree) pts += run.relicStats.threeBonus;
    if (c.isDunk) pts += run.relicStats.dunkBonus;
    if (c.isStar) pts = Math.round(pts * run.relicStats.starMult);
    if (c.comboBonus && m.cardsPlayedThisTurn >= 2) pts += c.comboBonus;
    if (c.q4Bonus && m.quarter === 4) pts += c.q4Bonus;
    if (m.debuffPts > 0) pts = Math.max(1, pts - m.debuffPts);
    let mult = m.heat;
    if (m.cardsPlayedThisTurn >= 2) mult += 0.4; // 3rd+ card triggers 流畅传导 +40%!
    if (m.doubleNext) mult *= 2;
    return Math.max(1, Math.round(pts * mult));
  }

  function playCard(handIdx) {
    if (!run || run.phase !== 'battle') return;
    const m = run.match;
    const c = m.hand[handIdx];
    if (!c) return;
    if (m.energy < c.cost) {
      helpers.sound?.playBlock?.();
      helpers.showToast?.('⚡ 本节球权能量不足，请点「结束本节」');
      return;
    }

    m.energy -= c.cost;
    m.hand.splice(handIdx, 1);
    m.discardPile.push(c);

    const logs = [];
    if (c.pts) {
      const gained = calcCardPts(c, m);
      m.homeScore += gained;
      m.turnPts += gained;
      m.debuffPts = 0;
      if (m.doubleNext) { m.doubleNext = false; logs.push(`×2爆发!`); }
      logs.push(`得分 +${gained}`);
      const rec = ensureRecord();
      if (m.turnPts > (rec.bestTurnPts || 0)) rec.bestTurnPts = m.turnPts;
      if (c.isDunk || c.isStar) helpers.sound?.playDunk?.();
      else helpers.sound?.playSwish?.(true);
    } else {
      helpers.sound?.playClick?.();
    }

    if (c.block) { m.block += c.block; logs.push(`护盾 +${c.block}`); }
    if (c.heat) { m.heat = Math.round((m.heat + c.heat) * 100) / 100; logs.push(`手感 x${m.heat.toFixed(2)}`); }
    if (c.energy) { m.energy += c.energy; logs.push(`能量 +${c.energy}`); }
    if (c.doubleNext) { m.doubleNext = true; logs.push(`下张进攻×2`); }
    if (c.draw) { drawCards(c.draw); logs.push(`抽 ${c.draw} 牌`); }

    m.cardsPlayedThisTurn += 1;
    const comboNote = m.cardsPlayedThisTurn === 3 ? ' · 🔥触发流畅传导(+40%得分)!' : '';
    m.log = `${c.icon} 打出【${c.name}】：${logs.join('，')}${comboNote}`;

    // Mercy blowout check (lead >= 30 after Q2)
    if (m.quarter >= 2 && m.homeScore - m.awayScore >= 32) {
      m.log = `💥 打花对手！领先 ${m.homeScore - m.awayScore} 分提前打卡获胜！`;
      handleBattleWin();
      return;
    }

    render();
  }

  function endQuarter() {
    if (!run || run.phase !== 'battle') return;
    const m = run.match;
    const intent = m.intent;

    // Resolve opponent offense vs player's Defense Block!
    const rawOppPts = intent.pts || 10;
    const blocked = Math.min(rawOppPts, m.block);
    const netOppPts = Math.max(0, rawOppPts - m.block);
    m.awayScore += netOppPts;

    let extraMsg = '';
    let bonusEnergy = 0;
    if (netOppPts === 0 && rawOppPts > 0) {
      // Perfect defensive stop -> Fast-Break Steal Counter!
      m.homeScore += 6;
      bonusEnergy = 1;
      extraMsg = `🚫 完美零封！抢断快攻反击 +6 分，下节能量 +1！`;
      helpers.sound?.playWin?.();
    } else {
      extraMsg = `${m.opp.icon}${m.opp.name} 进攻得 ${netOppPts} 分（护盾抵挡 ${blocked} 分）`;
      helpers.sound?.playBlock?.();
    }

    // End of 4th Quarter -> Final Result!
    if (m.quarter >= 4) {
      if (m.homeScore >= m.awayScore) {
        if (m.homeScore === m.awayScore) m.homeScore += 2; // Buzzer beater tie-breaker
        m.log = `${extraMsg} · 🏆 终场哨响，${m.homeScore}:${m.awayScore} 获胜！`;
        handleBattleWin();
      } else {
        m.log = `${extraMsg} · 💔 终场 ${m.homeScore}:${m.awayScore} 惜败`;
        run.phase = 'defeat';
        render();
      }
      return;
    }

    // Advance to next quarter
    m.discardPile.push(...m.hand);
    m.hand = [];
    m.quarter += 1;
    m.energy = m.maxEnergy + bonusEnergy;
    m.block = run.relicStats.startBlock;
    m.heat = 1.0;
    m.cardsPlayedThisTurn = 0;
    m.turnPts = 0;
    m.doubleNext = false;
    m.debuffPts = intent.debuff || 0;
    m.intent = rollEnemyIntent(run.round, m.quarter);
    m.log = `${extraMsg} ｜ 第 ${m.quarter} 节开始！`;
    drawCards(5 + run.relicStats.extraDraw);
    render();
  }

  function handleBattleWin() {
    const st = getState();
    const isFinal = run.round >= 2;
    const cashGain = (run.round + 1) * 4500 * Math.max(1, Math.floor(st.stage / 8));
    const ticketGain = isFinal ? 6 : 2;
    st.cash += cashGain;
    st.freeTickets = (st.freeTickets || 0) + ticketGain;

    if (isFinal) {
      const rec = ensureRecord();
      rec.wins = (rec.wins || 0) + 1;
      if (helpers.dropGear) helpers.dropGear(st.stage + 12, true, true);
      run.phase = 'victory';
      run.winRewardText = `💵 +${helpers.formatMoney(cashGain)} · 🎟️ 抽卡券 ×${ticketGain} · 🛡️ 稀世护具 ×1`;
      helpers.sound?.playSSExplosion?.();
      helpers.onReward?.();
      helpers.showToast?.(`🏆 夺得全明星牌局总冠军！获得 ${run.winRewardText}`);
      render();
      return;
    }

    // Prepare 3-pick-1 card draft + 1 free Relic for next round!
    const availRelics = RELIC_POOL.filter(r => !run.relics.some(x => x.id === r.id));
    const newRelic = availRelics.length ? availRelics[Math.floor(Math.random() * availRelics.length)] : null;
    if (newRelic) {
      run.relics.push(newRelic);
      newRelic.apply(run.relicStats);
    }
    run.draftRelic = newRelic;
    run.draftCards = shuffle(DRAFT_POOL).slice(0, 3).map(cloneCard);
    run.roundRewardText = `💵 +${helpers.formatMoney(cashGain)} · 🎟️ 抽卡券 ×${ticketGain}`;
    run.phase = 'draft';
    helpers.sound?.playWin?.();
    helpers.onReward?.();
    render();
  }

  function pickDraftCard(idx) {
    if (!run || run.phase !== 'draft') return;
    const chosen = run.draftCards[idx];
    if (chosen) run.deck.push(chosen);
    run.round += 1;
    helpers.sound?.playUpgrade?.();
    startRoundBattle();
  }

  function render() {
    const body = document.getElementById('cardgame-body');
    if (!body || !run) return;
    const rec = ensureRecord();

    if (run.phase === 'draft') {
      body.innerHTML = `
        <div class="cg-banner win">
          <div class="cg-banner-title">🎉 赢下 ${run.roundNames[run.round]}！</div>
          <div class="cg-banner-sub">已入账：${run.roundRewardText}</div>
          ${run.draftRelic ? `<div class="cg-relic-gain">✨ 获得本轮增益徽章：<b>${run.draftRelic.icon} ${run.draftRelic.name}</b>（${run.draftRelic.desc}）</div>` : ''}
        </div>
        <div class="cg-draft-title">🃏 三选一加入牌组，备战「${run.roundNames[run.round + 1]}」</div>
        <div class="cg-draft-grid">
          ${run.draftCards.map((c, idx) => `
            <button type="button" class="cg-card type-${c.type} rar-${c.rarity}" data-draft="${idx}">
              <div class="cg-card-top"><span class="cg-cost">⚡${c.cost}</span><span class="cg-icon">${c.icon}</span></div>
              <div class="cg-card-name">${c.name}</div>
              <div class="cg-card-desc">${c.desc}</div>
            </button>
          `).join('')}
        </div>
        <button type="button" class="big-btn secondary" id="btn-cg-skip-draft" style="width:100%">跳过选牌，直接进下一轮</button>
      `;
      body.querySelectorAll('[data-draft]').forEach(btn => {
        btn.addEventListener('click', () => pickDraftCard(Number(btn.dataset.draft)));
      });
      const skipBtn = document.getElementById('btn-cg-skip-draft');
      if (skipBtn) skipBtn.addEventListener('click', () => { run.round += 1; startRoundBattle(); });
      return;
    }

    if (run.phase === 'victory' || run.phase === 'defeat') {
      const won = run.phase === 'victory';
      body.innerHTML = `
        <div class="cg-banner ${won ? 'win' : 'lose'}">
          <div style="font-size:34px">${won ? '🏆🃏💍' : '💔🃏'}</div>
          <div class="cg-banner-title">${won ? '全明星牌局 · 总冠军！' : `止步 ${run.roundNames[run.round]}`}</div>
          <div class="cg-banner-sub">${won ? run.winRewardText : `终场比分 ${run.match.homeScore} : ${run.match.awayScore}，换套打法再来一局！`}</div>
          <div class="cg-record-line">累计牌局冠军：<b>${rec.wins}</b> 次 ｜ 单节最高爆发：<b>${rec.bestTurnPts}</b> 分</div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px">
          <button type="button" class="big-btn primary" id="btn-cg-restart">🃏 再开一局</button>
          <button type="button" class="big-btn secondary" id="btn-cg-exit">返回球场</button>
        </div>
      `;
      document.getElementById('btn-cg-restart')?.addEventListener('click', startNewRun);
      document.getElementById('btn-cg-exit')?.addEventListener('click', closeModal);
      return;
    }

    // Active Battle Table UI
    const m = run.match;
    const relicHtml = run.relics.length
      ? run.relics.map(r => `<span class="cg-relic-pill" title="${r.desc}">${r.icon}${r.name}</span>`).join('')
      : `<span class="cg-relic-pill muted">🃏 牌组 ${run.deck.length}张 · 冠军 ${rec.wins}次</span>`;

    body.innerHTML = `
      <div class="cg-top-bar">
        <span class="cg-round-pill">${run.roundNames[run.round]} · 第 ${m.quarter}/4 节</span>
        <div class="cg-relics-row">${relicHtml}</div>
      </div>

      <div class="cg-scoreboard">
        <div class="cg-side home">
          <div class="cg-side-lbl">🏀 我方五虎</div>
          <div class="cg-side-score">${m.homeScore}</div>
        </div>
        <div class="cg-mid-status">
          <div class="cg-intent">${m.intent.text}</div>
          <div class="cg-buffs">
            <span>🛡️护盾 <b>${m.block}</b></span>
            <span>🔥手感 <b>x${m.heat.toFixed(1)}</b></span>
            ${m.doubleNext ? `<span class="cg-x2-pill">🐍下攻×2</span>` : ''}
          </div>
        </div>
        <div class="cg-side away">
          <div class="cg-side-lbl">${m.opp.icon}${m.opp.name.slice(-2)}</div>
          <div class="cg-side-score">${m.awayScore}</div>
        </div>
      </div>

      <div class="cg-log">${m.log}</div>

      <div class="cg-energy-row">
        <div class="cg-energy-orb">⚡ ${m.energy} / ${m.maxEnergy}</div>
        <div class="cg-pile-info">牌库 ${m.drawPile.length} · 弃牌 ${m.discardPile.length} · 本节已出 ${m.cardsPlayedThisTurn} 张${m.cardsPlayedThisTurn >= 2 ? ' 🔥传导+40%' : ''}</div>
        <button type="button" class="card-btn lvlup cg-end-btn" id="btn-cg-end-turn">结束第${m.quarter}节 ➔</button>
      </div>

      <div class="cg-hand-grid">
        ${m.hand.map((c, idx) => {
          const canPlay = m.energy >= c.cost;
          const previewPts = c.pts ? calcCardPts(c, m) : 0;
          const starAv = c.isStar && PLAYER_MAP[c.playerId]
            ? `<div class="cg-star-av">${renderAvatarSVG(PLAYER_MAP[c.playerId], GRADE_MAP[c.gradeId]?.tier || 's')}</div>`
            : `<span class="cg-icon">${c.icon}</span>`;
          return `
            <button type="button" class="cg-card type-${c.type} ${c.isStar ? 'is-star' : ''} ${canPlay ? '' : 'disabled'}" data-play="${idx}" ${canPlay ? '' : 'disabled'}>
              <div class="cg-card-top">
                <span class="cg-cost">⚡${c.cost}</span>
                ${previewPts ? `<span class="cg-pts-tag">+${previewPts}分</span>` : `<span class="cg-pts-tag def">${c.block ? `🛡️${c.block}` : '战术'}</span>`}
              </div>
              <div class="cg-card-art">${starAv}</div>
              <div class="cg-card-name">${c.name}</div>
              <div class="cg-card-desc">${c.desc}</div>
            </button>
          `;
        }).join('')}
      </div>
    `;

    body.querySelectorAll('[data-play]').forEach(btn => {
      btn.addEventListener('click', () => playCard(Number(btn.dataset.play)));
    });
    document.getElementById('btn-cg-end-turn')?.addEventListener('click', endQuarter);
  }

  function openModal() {
    helpers.sound?.playClick?.();
    if (!run || run.phase === 'victory' || run.phase === 'defeat') startNewRun();
    else render();
    modal.classList.remove('hidden');
  }

  function closeModal() {
    helpers.sound?.playClick?.();
    modal.classList.add('hidden');
  }

  document.querySelectorAll('[data-open-cardgame]').forEach(btn => {
    btn.addEventListener('click', openModal);
  });
  document.getElementById('btn-close-cardgame')?.addEventListener('click', closeModal);
  modal.addEventListener('click', e => { if (e.target.id === 'cardgame-modal') closeModal(); });
  document.getElementById('btn-cg-newrun')?.addEventListener('click', () => {
    helpers.sound?.playClick?.();
    startNewRun();
  });
}
