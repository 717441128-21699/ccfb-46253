/**
 * 锣鼓经谱子解析: 把口诀文本展开成带乐器、轻重、时值的击打事件序列。
 *
 * 口诀写法:
 *   仓 才 台        —— 锣鼓字, 一字一拍
 *   >仓  ·才        —— ">" 重(强), "·" 轻(弱), 不带记号为中常
 *   乙 一 - 0       —— 休止/空拍, 占一拍不发声
 *   |               —— 小节线, 仅供阅读, 不影响时值
 *   @               —— 亮相记号: 下一字之前停住, 等演员信号再落
 * 改快改慢只改每拍时长, 字的先后与轻重由本解析结果固定, 不会变。
 */
import type { HitEvent, InstrumentId, LuoguScore } from './types.js';

interface CharDef { instruments: InstrumentId[]; velocity: number; }

/** 锣鼓字 -> 同时响的乐器与基本力度 */
const CHAR_MAP: Record<string, CharDef> = {
  '仓': { instruments: ['daluo', 'naobo'], velocity: 1.0 },   // 大锣铙钹齐响
  '匡': { instruments: ['daluo', 'naobo'], velocity: 1.0 },   // 仓的别写
  '才': { instruments: ['naobo', 'xiaoluo'], velocity: 0.8 }, // 铙钹带小锣
  '七': { instruments: ['naobo'], velocity: 0.6 },
  '且': { instruments: ['naobo'], velocity: 0.6 },
  '台': { instruments: ['xiaoluo'], velocity: 0.85 },
  '令': { instruments: ['xiaoluo'], velocity: 0.6 },
  '大': { instruments: ['bangu'], velocity: 0.95 },           // 板鼓重楗
  '八': { instruments: ['bangu'], velocity: 0.85 },
  '哒': { instruments: ['bangu'], velocity: 0.7 },
  '嘟': { instruments: ['bangu'], velocity: 0.75 },           // 板鼓滚奏
};

const REST_CHARS = new Set(['乙', '一', '-', '0']);
const HOLD_MARK = '@';

interface Token { char: string; mark: '强' | '弱' | '常'; isHold: boolean; }

function tokenize(pattern: string): Token[] {
  const tokens: Token[] = [];
  for (const raw of pattern.split(/[\s|]+/)) {
    if (!raw) continue;
    if (raw === HOLD_MARK || raw === '【亮相】') { tokens.push({ char: '', mark: '常', isHold: true }); continue; }
    let mark: Token['mark'] = '常';
    let char = raw;
    if (raw.startsWith('>')) { mark = '强'; char = raw.slice(1); }
    else if (raw.startsWith('·')) { mark = '弱'; char = raw.slice(1); }
    // 允许 "仓才" 连写: 逐字拆开
    for (const c of char) tokens.push({ char: c, mark, isHold: false });
  }
  return tokens;
}

/** 把整套谱子展开成事件流 */
export function expandScore(score: LuoguScore): HitEvent[] {
  const events: HitEvent[] = [];
  let beat = 0;
  for (const sec of score.sections) {
    const tokens = tokenize(sec.pattern);
    const accel = sec.accel ?? 1;
    for (let r = 0; r < sec.repeat; r++) {
      const bpmScale = Math.pow(accel, r); // 急急风: 一遍比一遍快
      let holdNext = false;
      for (const tok of tokens) {
        if (tok.isHold) { holdNext = true; continue; }
        const def = CHAR_MAP[tok.char];
        const isRest = REST_CHARS.has(tok.char);
        if (!def && !isRest) continue; // 不认识的字跳过(谱面批注等)
        const markScale = tok.mark === '强' ? 1.15 : tok.mark === '弱' ? 0.55 : 1;
        events.push({
          char: tok.char,
          mark: tok.mark,
          instruments: isRest ? [] : def.instruments,
          velocity: isRest ? 0 : Math.min(1, def.velocity * markScale),
          beat: beat++,
          bpmScale,
          holdBefore: holdNext,
          sectionName: sec.name ?? score.name,
          repeatIndex: r,
          scheduledTime: 0,
        });
        holdNext = false;
      }
    }
  }
  return events;
}

/** 谱面展示用: 某锣鼓字对应哪些乐器(供图例) */
export function charInstruments(char: string): InstrumentId[] {
  return CHAR_MAP[char]?.instruments ?? [];
}

export const CHAR_LEGEND: { char: string; instruments: InstrumentId[]; note: string }[] = [
  { char: '仓', instruments: CHAR_MAP['仓'].instruments, note: '大锣铙钹齐响, 大锣余音最长' },
  { char: '才', instruments: CHAR_MAP['才'].instruments, note: '铙钹带小锣' },
  { char: '台', instruments: CHAR_MAP['台'].instruments, note: '小锣单击' },
  { char: '七', instruments: CHAR_MAP['七'].instruments, note: '铙钹轻击' },
  { char: '大', instruments: CHAR_MAP['大'].instruments, note: '板鼓重楗, 起板第一下必由它领' },
  { char: '哒', instruments: CHAR_MAP['哒'].instruments, note: '板鼓轻楗' },
  { char: '乙', instruments: [], note: '休止一拍' },
];
