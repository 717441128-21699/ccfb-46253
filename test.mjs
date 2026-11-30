// 冒烟测试: 解析器 + 速度跟随器(不含音频引擎)
import { expandScore } from './dist/parser.js';
import { TempoFollower } from './dist/tempo.js';
import { getScore } from './dist/scores.js';

let fail = 0;
function check(name, cond) {
  console.log(cond ? `  ✓ ${name}` : `  ✗ ${name}`);
  if (!cond) fail++;
}

// 1. 锣鼓字 -> 乐器映射
const siji = expandScore(getScore('sijitou'));
const cang = siji.find(e => e.char === '仓');
const tai = siji.find(e => e.char === '台');
check('仓 = 大锣+铙钹', cang.instruments.join() === 'daluo,naobo');
check('台 = 小锣', tai.instruments.join() === 'xiaoluo');

// 2. 亮相记号: 最后一下 >仓 之前停住
const last = siji[siji.length - 2]; // 最后是休止乙
check('亮相落点是强击仓', last.char === '仓' && last.holdBefore && last.mark === '强');

// 3. 急急风: 每遍 bpmScale 递增
const jjf = expandScore(getScore('jijifeng'));
const scales = [...new Set(jjf.map(e => e.bpmScale))];
check('急急风 6 遍 6 档速度', scales.length === 6);
check('每遍比上遍快', scales.every((s, i) => i === 0 || s > scales[i - 1]));

// 4. 轻重: 谱面记号固定, 与速度无关
check('强弱力度不同', siji.find(e => e.mark === '强').velocity > siji.find(e => e.mark === '常').velocity);

// 5. 起板: 冲头首事件必须是板鼓
const chong = expandScore(getScore('chongtou'));
check('冲头由板鼓起板', chong[0].instruments.join() === 'bangu');

// 6. 速度跟随: 渐进, 不跳变
const f = new TempoFollower(60);
for (let t = 0; t < 10; t++) f.tap(t * 0.4); // 演员按 150BPM 的步子走
let prev = 60, maxJump = 0;
for (let i = 0; i < 30; i++) {
  f.nextStepDuration(1);
  maxJump = Math.max(maxJump, Math.abs(f.currentBpm - prev) / prev);
  prev = f.currentBpm;
}
check('单拍变速不超过 7%', maxJump <= 0.0701);
check('最终跟上演员步子(>120)', f.currentBpm > 120);

// 7. 空拍占位: 乙占一拍不发声
const yi = siji.find(e => e.char === '乙');
check('乙为休止不发声', yi && yi.instruments.length === 0);

console.log(fail ? `\n${fail} 项失败` : '\n全部通过');
process.exit(fail ? 1 : 0);
