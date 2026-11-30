/**
 * 页面装配: 谱子页 / 实时伴奏页 / 练习记录页, 用 hash 路由切换。
 */
import { SCORES, getScore } from './scores.js';
import { CHAR_LEGEND } from './parser.js';
import { Engine } from './engine.js';
import { PercussionAudio } from './audio.js';
import { addEntry, listEntries, clearEntries } from './log.js';
import { INSTRUMENT_NAMES } from './types.js';
import type { LuoguScore } from './types.js';

const audio = new PercussionAudio();

// ---------- 路由 ----------

function route(): void {
  const hash = location.hash || '#scores';
  const [page, arg] = hash.slice(1).split('/');
  document.querySelectorAll('.page').forEach(p => p.classList.remove('visible'));
  document.querySelectorAll('.tabs a').forEach(a =>
    a.classList.toggle('active', a.getAttribute('data-page') === page));

  if (page === 'live') {
    showPage('live');
    renderLive(arg || SCORES[0].id);
  } else if (page === 'log') {
    showPage('log');
    renderLog();
  } else {
    showPage('scores');
    renderScores();
  }
}

function showPage(name: string): void {
  document.getElementById(`page-${name}`)!.classList.add('visible');
}

// ---------- 谱子页 ----------

function renderScores(): void {
  const el = document.getElementById('page-scores')!;
  const cards = SCORES.map(s => {
    const secs = s.sections.map(sec => `
      <div class="pattern">
        <span class="sec-name">【${sec.name ?? s.name}】</span>${formatPattern(sec.pattern)}
        <span class="rep">${sec.repeat > 1 ? ` ×${sec.repeat} 遍` : ''}${sec.accel ? ' 逐遍加快' : ''}</span>
      </div>`).join('');
    return `
      <div class="score-card">
        <h3>${s.name}<span class="kind">${s.kind}</span></h3>
        <p>${s.description}</p>
        ${secs}
        <div class="meta">起速 ${s.baseBpm} BPM</div>
        <p style="margin-top:0.6rem"><button data-play="${s.id}">开始练习</button></p>
      </div>`;
  }).join('');

  const legendRows = CHAR_LEGEND.map(l =>
    `<tr><td class="char">${l.char}</td><td>${l.instruments.map(i => INSTRUMENT_NAMES[i]).join(' + ') || '—'}</td><td>${l.note}</td></tr>`).join('');

  el.innerHTML = `
    <div class="score-grid">${cards}</div>
    <div class="legend">
      <h3>锣鼓字图例</h3>
      <table>
        <tr><th>锣鼓字</th><th>同时响的乐器</th><th>说明</th></tr>
        ${legendRows}
        <tr><td class="char">&gt; ·</td><td>—</td><td>轻重记号: &gt; 为重击, · 为轻击, 改快改慢轻重不变</td></tr>
        <tr><td class="char">@</td><td>—</td><td>亮相记号: 伴奏停住, 等演员信号(脚踏/空格)再落这一下</td></tr>
      </table>
    </div>`;

  el.querySelectorAll<HTMLButtonElement>('button[data-play]').forEach(btn => {
    btn.onclick = () => { location.hash = `#live/${btn.dataset.play}`; };
  });
}

function formatPattern(pattern: string): string {
  return pattern
    .split(/(\s+)/)
    .map(tok => {
      if (/^\s+$/.test(tok)) return ' ';
      if (tok === '@') return '<span class="hold-mark">@</span>';
      if (tok === '|') return '<span style="color:var(--line)">|</span>';
      return tok;
    })
    .join('');
}

// ---------- 实时伴奏页 ----------

let engine: Engine | null = null;
let rafId = 0;
let tapTotal = 0;
let logged = false;

function renderLive(scoreId: string): void {
  stopEngine();
  const score = getScore(scoreId) ?? SCORES[0];
  const el = document.getElementById('page-live')!;

  const options = SCORES.map(s =>
    `<option value="${s.id}" ${s.id === score.id ? 'selected' : ''}>${s.name}(${s.kind})</option>`).join('');

  el.innerHTML = `
    <div class="live-layout">
      <div class="live-head">
        <h2>${score.name}</h2>
        <p>${score.description}</p>
        <select id="score-select">${options}</select>
      </div>
      <div class="stage">
        <div class="char-row" id="char-row"></div>
        <div class="status-line">
          <span class="badge">状态 <strong id="st-state">未开始</strong></span>
          <span class="badge">速度 <strong id="st-bpm">${score.baseBpm}</strong> BPM</span>
          <span class="badge">步子 <strong id="st-taps">0</strong></span>
          <span class="badge">进度 <strong id="st-prog">0 / 0</strong></span>
        </div>
        <div><span class="hold-banner" id="hold-banner">亮相 —— 等演员信号, 踏一下落大锣</span></div>
      </div>
      <div class="controls">
        <button id="btn-start">开始</button>
        <button id="btn-stop" class="secondary">停止</button>
      </div>
      <button class="tap-pad" id="tap-pad">
        踏步子(点击 / 空格键 / 脚踏板)
        <span class="hint">演员走急了就踏密些, 鼓点会渐渐催紧; 到亮相处停住, 信号一到才落最后一下</span>
      </button>
    </div>`;

  document.getElementById('score-select')!.onchange = (e) => {
    location.hash = `#live/${(e.target as HTMLSelectElement).value}`;
  };
  document.getElementById('btn-start')!.onclick = () => startEngine(score);
  document.getElementById('btn-stop')!.onclick = () => { finishSession(score, true); };
  document.getElementById('tap-pad')!.onclick = () => doTap();

  drawCharRow(score, -1);
}

async function startEngine(score: LuoguScore): Promise<void> {
  if (engine && (engine.getState() === 'playing' || engine.getState() === 'holding')) return;
  await audio.init();
  await audio.resume();
  tapTotal = 0;
  logged = false;

  engine = new Engine(score, audio, {
    onStateChange: (s) => {
      setText('st-state', stateName(s));
      document.getElementById('hold-banner')!.classList.toggle('on', s === 'holding');
      if (s === 'finished') finishSession(score, false);
    },
    onBpm: (bpm) => setText('st-bpm', String(Math.round(bpm))),
    onHold: () => { /* banner 由状态切换控制 */ },
  });
  engine.start();
  runFrameLoop(score);
}

function stopEngine(): void {
  if (engine) { engine.stop(); }
  engine = null;
  if (rafId) cancelAnimationFrame(rafId);
  rafId = 0;
}

function finishSession(score: LuoguScore, manual: boolean): void {
  if (!engine) return;
  const played = engine.currentIndex > 0;
  if (played && !logged) {
    logged = true;
    addEntry({
      date: new Date().toISOString(),
      scoreName: score.name,
      durationSec: Math.round(engine.elapsed),
      avgBpm: Math.round(engine.follower.currentBpm),
      steps: tapTotal,
      holds: engine.holds,
    });
  }
  stopEngine();
  if (manual) setText('st-state', '已停止');
  else setText('st-state', '演奏完成');
  document.getElementById('hold-banner')?.classList.remove('on');
}

function doTap(): void {
  if (!engine) return;
  const s = engine.getState();
  if (s !== 'playing' && s !== 'holding') return;
  tapTotal++;
  engine.tap();
  setText('st-taps', String(tapTotal));
}

function setText(id: string, text: string): void {
  const el = document.getElementById(id);
  if (el) el.textContent = text;
}

function stateName(s: string): string {
  return { idle: '未开始', playing: '演奏中', holding: '亮相等待', finished: '演奏完成' }[s] ?? s;
}

/** 动画帧循环: 按音频时钟找到正响着的锣鼓字并高亮 */
function runFrameLoop(score: LuoguScore): void {
  if (rafId) cancelAnimationFrame(rafId);
  const loop = () => {
    if (!engine) return;
    const now = audio.now();
    const evs = engine.events;
    let cur = -1;
    for (let i = 0; i < evs.length; i++) {
      if (evs[i].scheduledTime > 0 && evs[i].scheduledTime <= now) cur = i;
      else if (evs[i].scheduledTime > now) break;
    }
    // 亮相等待时, 预告即将落下的那一字
    if (engine.getState() === 'holding' && cur + 1 < evs.length) cur = cur + 1;
    drawCharRow(score, cur);
    setText('st-prog', `${Math.min(engine.currentIndex, evs.length)} / ${evs.length}`);
    rafId = requestAnimationFrame(loop);
  };
  rafId = requestAnimationFrame(loop);
}

function drawCharRow(score: LuoguScore, curIdx: number): void {
  const row = document.getElementById('char-row');
  if (!row) return;
  const evs = engine ? engine.events : [];
  if (evs.length === 0) {
    // 未开始: 展示谱子前几字
    const preview = new Engine(score, audio).events.slice(0, 5);
    row.innerHTML = preview.map(e => `<div class="char-cell">${e.char}</div>`).join('');
    return;
  }
  const cells: string[] = [];
  for (let i = curIdx - 2; i <= curIdx + 2; i++) {
    if (i < 0 || i >= evs.length) { cells.push('<div class="char-cell">&nbsp;</div>'); continue; }
    const e = evs[i];
    const cls = i === curIdx ? 'char-cell current hit' : 'char-cell';
    const sub = e.holdBefore ? '<span class="sub">亮相</span>'
      : e.instruments.length ? `<span class="sub">${e.instruments.map(x => INSTRUMENT_NAMES[x]).join('+')}</span>`
      : '<span class="sub">空拍</span>';
    cells.push(`<div class="${cls}">${e.char}${i === curIdx ? sub : ''}</div>`);
  }
  row.innerHTML = cells.join('');
}

// ---------- 练习记录页 ----------

function renderLog(): void {
  const el = document.getElementById('page-log')!;
  const entries = listEntries();
  const rows = entries.map(e => {
    const d = new Date(e.date);
    const when = `${d.getMonth() + 1}月${d.getDate()}日 ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    return `<tr>
      <td>${when}</td><td>${e.scoreName}</td><td>${e.durationSec} 秒</td>
      <td>${e.avgBpm}</td><td>${e.steps}</td><td>${e.holds}</td>
    </tr>`;
  }).join('');

  el.innerHTML = `
    <h2 style="color:var(--gold)">练习记录</h2>
    ${entries.length === 0
      ? '<p class="empty">还没有练习记录, 到「实时伴奏」页练一套吧。</p>'
      : `<table class="log-table">
          <tr><th>时间</th><th>曲目</th><th>时长</th><th>收速 BPM</th><th>步子数</th><th>亮相次数</th></tr>
          ${rows}
        </table>
        <div class="log-actions"><button class="secondary" id="btn-clear-log">清空记录</button></div>`}`;

  document.getElementById('btn-clear-log')?.addEventListener('click', () => {
    clearEntries();
    renderLog();
  });
}

// ---------- 全局按键: 空格 / 回车 / B 都当脚踏板 ----------

window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (e.code !== 'Space' && e.code !== 'Enter' && e.code !== 'KeyB') return;
  if (!document.getElementById('page-live')!.classList.contains('visible')) return;
  const tag = (e.target as HTMLElement).tagName;
  if (tag === 'SELECT' || tag === 'INPUT') return;
  e.preventDefault();
  doTap();
});

window.addEventListener('hashchange', route);
route();
