// The home court and the three-shot challenge share the same painted city.
export const COURTS = [
  { name: '落日海湾', sky: ['#392b72','#f47768','#ffcb72'], sun: '#fff3af', accent: '#ff9350', wood: ['#ce634b','#ffbd72'], key: '#173666' },
  { name: '霓虹之城', sky: ['#100d48','#7538ae','#fb5793'], sun: '#ffb7dc', accent: '#38f4ff', wood: ['#262064','#4755b8'], key: '#18163e' },
  { name: '极光之巅', sky: ['#081836','#087c95','#8fffd1'], sun: '#ccffff', accent: '#59ffd5', wood: ['#114366','#188c98'], key: '#112542' },
  { name: '黄金王朝', sky: ['#170f31','#922f4f','#ff922f'], sun: '#fff6c3', accent: '#ffcc50', wood: ['#38214b','#984339'], key: '#221637' },
];

function gradient(c, y, bottom, colors) {
  const g = c.createLinearGradient(0, y, 0, bottom);
  colors.forEach((col, i) => g.addColorStop(i / (colors.length - 1), col));
  return g;
}

function disc(c, x, y, r, fill) {
  c.fillStyle = fill;
  c.beginPath(); c.arc(x, y, r, 0, 2 * Math.PI); c.fill();
}

function city(c, w, h, theme) {
  const p = COURTS[theme];
  c.save();
  c.beginPath(); c.rect(0, 0, w, h); c.clip();
  c.fillStyle = gradient(c, 0, h, p.sky);
  c.fillRect(0, 0, w, h);
  let seed = 137 + theme;
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 86; i++) disc(c, rnd() * w, rnd() * h * .7, rnd() * .8, '#ffffffa0');
  const sx = w * (theme === 2 ? .72 : .26), sy = h * .48, r = Math.min(h * .32, w * .09);
  const halo = c.createRadialGradient(sx, sy, r * .6, sx, sy, r * 3);
  halo.addColorStop(0, p.sun + 'bd'); halo.addColorStop(1, p.sun + '00');
  c.fillStyle = halo; c.fillRect(0, 0, w, h);
  disc(c, sx, sy, r, p.sun);
  if (theme === 2) {
    for (let x = 0; x < w; x += 2) {
      const y = h * (.23 + .16 * Math.sin(x / 39));
      c.fillStyle = gradient(c, y, y + h * .54, ['#84ffcb00','#84ffcb95','#bbfdff00']);
      c.fillRect(x, y, 2, h * .54);
    }
  } else {
    for (let i = 0; i < 16; i++) {
      c.fillStyle = '#fff6cf40';
      c.fillRect(rnd() * w, rnd() * h * .6 + 2, rnd() * 54, .5 + rnd() * h * .012);
    }
  }
  for (let layer = 0; layer < 2; layer++) {
    for (let x = -3; x < w;) {
      const width = 6 + Math.floor(rnd() * (h > 80 ? 25 : 13));
      const y = h * (1 - (.17 + rnd() * .56) * (1 - .45 * layer));
      const color = layer ? '#101936' : '#292350af';
      c.fillStyle = color;
      c.fillRect(x, y, width, h - y);
      c.fillRect(x + width * .3, y - 3, width * .45, 4);
      if (rnd() < .25) {
        c.fillRect(x + 4, y - 8, 1, 8);
        disc(c, x + 4.5, y - 8, 1, p.accent);
      }
      for (let a = x + 2; a < x + width - 1; a += 4)
        for (let b = y + 2; b < h; b += 5) {
          if (rnd() < .46) continue;
          c.fillStyle = rnd() > .42 ? p.sun + 'bf' : '#95d5ff7a';
          c.fillRect(a, b, 1.6, 2);
        }
      x += width + 1;
    }
  }
  c.restore();
}

export function paintArena(c, theme) {
  const p = COURTS[theme];
  city(c, 420, 45, theme);
  c.fillStyle = '#101b33'; c.fillRect(0, 39, 420, 153);
  // Lit rail, courtside floodlights and a recessed strip of floor LEDs.
  for (const x of [30, 390]) {
    c.fillStyle = '#0a1633'; c.fillRect(x - 1.5, 13, 3, 30); c.fillRect(x - 17, 7, 34, 12);
    c.shadowBlur = 7; c.shadowColor = '#99deff';
    c.fillStyle = '#f0ffff';
    for (let i = -2; i <= 2; i++) for (let j = 0; j < 2; j++) c.fillRect(x + i * 6 - 2, 9 + j * 5, 4, 3);
    c.shadowBlur = 0;
  }
  c.fillStyle = p.accent;
  c.fillRect(0, 38, 420, 1);
  for (let x = 2; x < 420; x += 7) c.fillRect(x, 41, 4, 1.5);
  c.save();
  const court = new Path2D('M22 45H398L435 195H-15Z');
  c.clip(court);
  c.fillStyle = gradient(c, 45, 192, p.wood); c.fillRect(0, 45, 420, 148);
  for (let i = 0; i < 21; i++) {
    for (let x = (i * 23) % 69 - 69; x < 420; x += 69) {
      c.fillStyle = (x + i) % 5 < 2 ? '#fff6bd14' : '#1207250f';
      c.fillRect(x, 45 + i * 7.3, 68.5, 6.8);
    }
  }
  for (const x of [21, 375]) {
    c.fillStyle = gradient(c, 46, 158, ['#fffded77','#fffbea00']);
    c.fillRect(x, 46, 24, 112);
    c.fillRect(x + 26, 46, 4, 112);
  }
  const lines = theme ? p.accent : '#fff4cf';
  c.strokeStyle = lines; c.lineWidth = 1.8;
  c.stroke(new Path2D('M28 49H392L428 187H-8Z'));
  const key = new Path2D('M168 49H252L262 102H158Z');
  c.fillStyle = gradient(c, 48, 102, [p.key, p.key + 'da']); c.fill(key); c.stroke(key);
  c.stroke(new Path2D('M158 102C154 139 266 139 262 102M189 63C189 83 231 83 231 63M58 49L51 83C52 198 368 198 369 83L362 49'));
  c.setLineDash([4, 4]); c.stroke(new Path2D('M158 102C158 70 262 70 262 102')); c.setLineDash([]);
  c.fillStyle = lines;
  for (let y = 68; y < 98; y += 9) {
    const x = 168 - (y - 49) / 5;
    c.fillRect(x - 5, y, 5, 1.5); c.fillRect(420 - x, y, 5, 1.5);
  }
  c.fillStyle = theme ? '#ffffff50' : '#7f322966';
  c.textAlign = 'center'; c.font = 'italic 900 12px Arial';
  c.fillText('POCKET', 86, 175); c.fillText('ALL ★ STAR', 334, 175);
  c.restore();
}

export function drawBall(c, x, y, r, spin) {
  c.save();
  c.translate(x, y); c.rotate(spin); c.scale(r / 10, r / 10);
  disc(c, 0, 0, 10, gradient(c, -9, 9, ['#ffcc64','#ff7823','#c62e12']));
  c.strokeStyle = '#351925'; c.lineWidth = 1.55; c.stroke();
  c.lineWidth = 1.3;
  c.stroke(new Path2D('M0 -10V10M-10 0H10M-7 -7Q1 0 -7 7M7 -7Q-1 0 7 7'));
  c.restore();
}

const rounds = [
  { name: '海湾初赛', goal: 5, reward: 3, winds: [0, 0, 0] },
  { name: '逆风之战', goal: 6, reward: 5, winds: [70, -95, 110] },
  { name: '移动篮筐', goal: 8, reward: 10, winds: [-70, 100, 0] },
];

const rimY = 115, startY = 211, gravity = 800;
const rimAt = (level, clock) => 280 + (level === 2 ? 29 * Math.sin(clock * 2.3) : 0);
const point = (shot, t) => ({
  x: shot.x + shot.vx * t + shot.wind * t * t / 2,
  y: startY - shot.vy * t + gravity * t * t / 2,
});

// Intersect the descending parabola with the hoop plane, independent of frame rate.
function crossing(shot) {
  const d = shot.vy ** 2 - 2 * gravity * (startY - rimY);
  if (d <= 0) return null;
  const t = (shot.vy + Math.sqrt(d)) / gravity;
  return { t, x: point(shot, t).x };
}

function paintRoof(c, level) {
  const p = COURTS[level];
  city(c, 360, 182, level);
  c.fillStyle = '#111b37'; c.fillRect(0, 180, 360, 80);
  c.fillStyle = p.accent; c.fillRect(0, 181, 360, 2);
  c.fillStyle = gradient(c, 187, 260, p.wood); c.fillRect(0, 187, 360, 73);
  c.lineWidth = 1; c.strokeStyle = '#fff6cf42';
  for (let x = -20; x < 385; x += 20) {
    c.beginPath(); c.moveTo(x, 187); c.lineTo(x + (x - 180) * .5, 260); c.stroke();
  }
  c.strokeStyle = '#fff6dcaa'; c.lineWidth = 2.5;
  c.stroke(new Path2D('M0 194H360M0 253H360M353 201H219C122 201 122 243 219 243H365'));
  c.fillStyle = p.key + 'a6'; c.fillRect(223, 203, 137, 38);
  c.fillStyle = '#ffffff8a'; c.font = 'italic 900 13px Arial'; c.textAlign = 'center';
  c.fillText('POCKET  /  03', 288, 229);
}

function paintHoop(c, x, kick) {
  c.save();
  c.translate(x, rimY);
  c.fillStyle = '#172743'; c.fillRect(31, -21, 7, 113);
  c.fillStyle = '#5074aa'; c.fillRect(32, -20, 2, 100);
  c.fillStyle = '#132445'; c.fillRect(25, 66, 19, 29);
  c.fillStyle = '#ff743e'; c.fillRect(25, 66, 19, 4);
  c.fillStyle = '#cbe9ffbb'; c.strokeStyle = '#102243'; c.lineWidth = 3;
  c.fillRect(20, -59, 10, 68); c.strokeRect(20, -59, 10, 68);
  c.fillStyle = '#f2ffff'; c.fillRect(21, -53, 3, 49);
  c.scale(1, 1 + kick * .26);
  c.lineWidth = 1.3; c.strokeStyle = '#ffffffdc';
  for (let i = -2; i <= 2; i++) {
    c.beginPath(); c.moveTo(i * 9, 1); c.lineTo(i * 5 - 4, 26);
    c.moveTo(i * 9, 1); c.lineTo(i * 5 + 4, 26); c.stroke();
  }
  c.stroke(new Path2D('M-16 10H16M-14 19H14M-14 26H14'));
  c.fillStyle = '#621f25'; c.fillRect(-21, -2, 45, 6);
  c.fillStyle = '#ff6827'; c.fillRect(-21, -3, 45, 4);
  c.restore();
}

export function setupRooftop(getState, save, sound) {
  const el = id => document.getElementById(id);
  const dialog = el('roof-dialog');
  const field = el('roof-game');
  const c = field.getContext('2d');
  c.scale(2, 2);
  const backdrop = document.createElement('canvas');
  backdrop.width = field.width; backdrop.height = field.height;
  const bg = backdrop.getContext('2d'); bg.scale(2, 2);
  let level, results, score, clock, lastFrame, raf, value, drag, aim, flight, over;
  const origin = () => value === 2 ? 123 : 56;
  const wind = () => rounds[level].winds[results.length] || 0;

  function syncThemes() {
    const state = getState();
    el('roof-themes').innerHTML = COURTS.map((p, i) => `
      <button style="--swatch:${p.accent}" data-court="${i}" aria-pressed="${state.court === i}" ${i > state.roofWins ? 'disabled' : ''}>
        ${i > state.roofWins ? '🔒' : '●'} ${p.name}
      </button>`).join('');
  }

  function syncInfo() {
    const round = rounds[level];
    const remaining = 3 - results.length;
    el('roof-total').textContent = score;
    el('roof-goal').textContent = round.goal;
    el('roof-shots').textContent = Array.from({length: 3}, (_, i) => results[i] === undefined ? '○' : results[i] ? '+' + results[i] : '×').join('  ');
    el('roof-wind').textContent = over ? '终场' : wind() ? `${wind() > 0 ? '顺风 →' : '逆风 ←'} ${Math.abs(wind())}` : '无风';
    el('roof-progress').textContent = `第 ${level + 1} 场 · ${round.name}　最佳 ${getState().roofBest[level]} 分`;
    el('roof-prize').textContent = getState().roofWins > level ? '已通关 · 可重复练习' : `首胜解锁「${COURTS[level + 1].name}」和 ${round.reward} 张抽卡券`;
    el('roof-actions').hidden = over;
    el('roof-end').hidden = !over;
    el('roof-next').hidden = level >= 2 || getState().roofWins <= level;
    el('roof-two').setAttribute('aria-pressed', value === 2);
    el('roof-three').setAttribute('aria-pressed', value === 3);
    el('roof-two').disabled = el('roof-three').disabled = !!flight;
    if (!over) {
      const gap = round.goal - score;
      el('roof-message').textContent = gap <= 0 ? '已达标，最后一球冲击满分！' :
        `剩 ${remaining} 球，还差 ${gap} 分 · ${gap > remaining * 3 ? '继续练习，结束后可重试' : gap === remaining * 3 ? '接下来需要全中三分' : '向右上拖动篮球，松手投篮'}`;
    }
    el('roof-levels').innerHTML = rounds.map((r, i) =>
      `<button data-level="${i}" aria-pressed="${level === i}" ${i > getState().roofWins ? 'disabled' : ''}>${i > getState().roofWins ? '🔒' : ''}${r.name}</button>`).join('');
    syncThemes();
  }

  function start(index) {
    level = index; results = []; score = 0; clock = 0;
    drag = aim = flight = null; over = false;
    value = index === 2 ? 3 : 2;
    paintRoof(bg, level);
    syncInfo();
  }

  function settle() {
    const points = flight.hit ? value : 0;
    results.push(points);
    score += points;
    flight = null;
    const state = getState(), round = rounds[level];
    over = results.length === 3;
    if (over) {
      const won = score >= round.goal;
      const first = won && state.roofWins === level;
      state.roofBest[level] = Math.max(score, state.roofBest[level]);
      if (first) {
        state.roofWins++;
        state.court = state.roofWins;
        state.freeTickets += round.reward;
      }
      save();
      if (won) sound.playWin();
      el('roof-message').textContent = first ? `首胜！已启用${COURTS[state.court].name} · 抽卡券 +${round.reward}` :
        won ? '挑战成功！' : `还差 ${round.goal - score} 分 · 重试不消耗资源`;
    }
    syncInfo();
  }

  function setAim(dx, dy) {
    aim = { x: origin(), vx: Math.max(20, Math.min(400, dx * 2.35)),
      vy: Math.max(100, Math.min(565, dy * 4)), wind: wind() };
  }

  function release() {
    if (!aim || flight || over) return;
    const cross = crossing(aim);
    const offset = cross ? cross.x - rimAt(level, clock + cross.t) : -Infinity;
    const hit = Math.abs(offset) <= (value === 2 ? 14 : 10);
    const land = (aim.vy + Math.sqrt(aim.vy ** 2 + 2 * gravity * 10)) / gravity;
    let impact = hit ? cross.t : land;
    let contact = hit ? 'net' : 'floor';
    if (!hit) {
      // Find the first backboard or rim contact before the floor bounce.
      for (let t = 0; t < land; t += 1 / 240) {
        const { x, y } = point(aim, t);
        const dx = x - rimAt(level, clock + t);
        if (dx >= 10 && dx <= 40 && y >= rimY - 68 && y <= rimY + 17) contact = 'board';
        else if (Math.hypot(dx + 20, y - rimY) < 11) contact = 'rim';
        if (contact !== 'floor') { impact = t; break; }
      }
    }
    flight = { ...aim, t: 0, hit, contact, impact, sounded: false };
    el('roof-two').disabled = el('roof-three').disabled = true;
    drag = aim = null;
  }

  function draw(ts) {
    const dt = Math.max(0, Math.min(.05, (ts - lastFrame) / 1000));
    lastFrame = ts;
    clock += dt;
    c.drawImage(backdrop, 0, 0, 360, 260);
    const rim = rimAt(level, clock);
    if (level === 2) {
      c.strokeStyle = '#fff9'; c.lineWidth = 1; c.setLineDash([3, 3]);
      c.beginPath(); c.moveTo(251, 45); c.lineTo(309, 45); c.stroke(); c.setLineDash([]);
      disc(c, rim, 45, 3, '#f9e280');
    }
    if (wind()) {
      c.strokeStyle = '#fff9'; c.lineWidth = 1.25;
      for (let i = 0; i < 6; i++) {
        const x = ((i * 91 + clock * wind() * 1.5) % 400 + 400) % 400 - 20;
        c.beginPath(); c.moveTo(x, 60 + i * 19);
        c.lineTo(x + Math.sign(wind()) * 17, 60 + i * 19); c.stroke();
      }
    }
    let ball = { x: origin(), y: startY }, kick = 0;
    if (flight) {
      flight.t += dt;
      const t = flight.t - flight.impact;
      ball = point(flight, flight.t);
      if (t >= 0) {
        if (!flight.sounded) {
          flight.sounded = true;
          if (flight.hit) sound.playSwish(value === 3);
          else sound.playBlock();
        }
        const at = point(flight, flight.impact);
        if (flight.hit) {
          ball.x = at.x + (rim - at.x) * Math.min(1, t * 6);
          ball.y = rimY + 180 * t + gravity * t * t / 2;
          kick = Math.sin(Math.min(1, t * 4) * Math.PI);
        } else {
          const floor = flight.contact === 'floor';
          ball.x = at.x + (floor ? 56 : -136) * t;
          ball.y = at.y - (floor ? 210 : 108) * t + gravity * t * t / 2;
        }
      }
    }
    paintHoop(c, rim, kick);
    c.textAlign = 'center';
    if (flight?.sounded) {
      c.font = '900 22px "Microsoft YaHei",sans-serif';
      c.lineWidth = 4; c.strokeStyle = '#0b1536';
      const result = flight.hit ? `命中  +${value}` : flight.contact === 'board' ? '碰板' : flight.contact === 'rim' ? '弹框' : '未命中';
      c.strokeText(result, 180, 76);
      c.fillStyle = flight.hit ? '#bcff97' : '#ffe4da'; c.fillText(result, 180, 76);
      if (flight.t - flight.impact >= .55) {
        settle();
        ball = { x: origin(), y: startY };
      }
    }
    if (aim) {
      const cross = crossing(aim);
      const aligned = cross && Math.abs(cross.x - rim) <= (value === 2 ? 14 : 10);
      if (cross && level === 2) {
        const future = rimAt(level, clock + cross.t);
        c.strokeStyle = '#ffdc78'; c.lineWidth = 2;
        c.beginPath(); c.moveTo(future - 10, rimY - 11); c.lineTo(future + 10, rimY - 11); c.stroke();
      }
      for (let t = .045; t < 1.5; t += .045) {
        const pt = point(aim, t);
        if (pt.y > 216 || pt.x > 360 || (cross && t > cross.t)) break;
        disc(c, pt.x, pt.y, 2.3, aligned ? '#aaff9a' : '#fff');
      }
    }
    if (!over) {
      if (!flight && !aim) {
        c.strokeStyle = '#fffc'; c.lineWidth = 2; c.setLineDash([4,4]);
        c.beginPath(); c.arc(ball.x, ball.y, 22 + Math.sin(clock * 5) * 2, 0, Math.PI * 2); c.stroke();
        c.setLineDash([]);
        c.stroke(new Path2D(`M${ball.x + 15} 190l25 -31m-12 1 12 -1 1 12`));
      }
      if (!flight?.hit || flight.t - flight.impact < .39)
        drawBall(c, ball.x, ball.y, flight ? 10 : 15, flight ? flight.t * 8 : -.4);
    } else {
      const won = score >= rounds[level].goal;
      c.fillStyle = '#070d24b5'; c.fillRect(0, 48, 360, 160);
      if (won) {
        for (let i = 0; i < 42; i++) {
          const x = (i * 97 + Math.sin(clock * 3 + i) * 8) % 360;
          if (x > 73 && x < 287) continue;
          c.fillStyle = ['#ffd875', '#71ffe1', '#ff7795'][i % 3];
          c.fillRect(x, 48 + (clock * 46 + i * 41) % 154, 4, 6);
        }
      }
      c.fillStyle = won ? '#ffd278' : '#ff9f92';
      c.font = 'italic 900 16px Arial'; c.fillText(won ? 'VICTORY' : 'TRY AGAIN', 180, 89);
      c.font = 'italic 900 31px "Microsoft YaHei",sans-serif';
      c.fillStyle = '#fff';
      c.fillText(won ? (score === 9 ? '完美三投' : '绝杀成功') : '惜败', 180, 134);
      c.font = 'bold 14px "Microsoft YaHei",sans-serif';
      c.fillText(`本场 ${score} 分   /   目标 ${rounds[level].goal} 分`, 180, 169);
    }
    raf = requestAnimationFrame(draw);
  }

  field.onpointerdown = e => {
    if (!e.isPrimary || e.button || flight || over) return;
    field.setPointerCapture(e.pointerId);
    drag = { x: e.clientX, y: e.clientY, id: e.pointerId };
    aim = null;
  };
  field.onpointermove = e => {
    if (drag?.id !== e.pointerId) return;
    const scale = 360 / field.getBoundingClientRect().width;
    const dx = (e.clientX - drag.x) * scale, dy = (drag.y - e.clientY) * scale;
    if (dx > 8 && dy > 15) setAim(dx, dy);
    else aim = null;
  };
  field.onpointerup = e => {
    if (drag?.id !== e.pointerId) return;
    field.onpointermove(e);
    drag = null;
    release();
  };
  field.onpointercancel = e => { if (drag?.id === e.pointerId) drag = aim = null; };
  field.onkeydown = e => {
    if (flight || over || drag || !['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Enter',' '].includes(e.key)) return;
    e.preventDefault();
    if (!aim) setAim(70, 105);
    if (['Enter',' '].includes(e.key)) { release(); return; }
    setAim(aim.vx / 2.35 + (e.key === 'ArrowLeft' ? -2 : e.key === 'ArrowRight' ? 2 : 0),
      aim.vy / 4 + (e.key === 'ArrowDown' ? -2 : e.key === 'ArrowUp' ? 2 : 0));
  };
  el('roof-actions').onclick = e => {
    const btn = e.target.closest('[data-points]');
    if (!btn || flight || drag) return;
    value = Number(btn.dataset.points);
    aim = null;
    syncInfo();
  };
  el('roof-levels').onclick = e => {
    const button = e.target.closest('[data-level]');
    if (button && !flight && !drag && !button.disabled && Number(button.dataset.level) !== level) start(Number(button.dataset.level));
  };
  el('roof-themes').onclick = e => {
    const button = e.target.closest('[data-court]');
    if (!button || button.disabled) return;
    getState().court = Number(button.dataset.court);
    syncThemes();
    save();
  };
  el('roof-replay').onclick = () => start(level);
  el('roof-next').onclick = () => start(level + 1);
  el('roof-close').onclick = () => dialog.close();
  dialog.addEventListener('close', () => { if (!dialog.open) cancelAnimationFrame(raf); });
  document.querySelectorAll('[data-open-roof]').forEach(btn => btn.onclick = () => {
    cancelAnimationFrame(raf);
    start(Math.min(2, getState().roofWins));
    dialog.showModal();
    dialog.scrollTop = 0;
    lastFrame = performance.now();
    raf = requestAnimationFrame(draw);
  });
}
