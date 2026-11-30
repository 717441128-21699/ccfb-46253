/**
 * 打击乐合成 AudioWorklet 处理器。
 * 大锣 / 小锣 / 铙钹 / 板鼓 四样乐器全部在这里用合成方法实时生成:
 *  - 板鼓: 快速下扫的正弦膜音 + 短促噪声瞬态
 *  - 大锣: 一簇不谐和分音, 慢起音 + 数秒长尾余音, 带高频"嗡"声
 *  - 小锣: 较高的分音簇, 起音快, 余音明显短于大锣
 *  - 铙钹: 高频分音簇 + 高通噪声, 发出"沙沙"的金属声
 *
 * 主线程通过 port 发来 { type:'hit', instrument, velocity, when }(when 为 AudioContext 时间),
 * 本处理器把击打换算成采样帧, 在 process() 里按采样精度触发, 保证多人齐奏不漂移。
 */

// AudioWorklet 全局对象在 lib.dom 里没有完整声明, 这里从 globalThis 取, 避免类型冲突。
const SR: number = (globalThis as any).sampleRate;
const register = (globalThis as any).registerProcessor as (name: string, ctor: new () => unknown) => void;
const BaseProcessor: any = (globalThis as any).AudioWorkletProcessor;

type InstrumentId = 'bangu' | 'daluo' | 'xiaoluo' | 'naobo';

interface HitMsg { type: 'hit'; instrument: InstrumentId; velocity: number; when: number; }
interface PendingHit { frame: number; instrument: InstrumentId; velocity: number; }

/** 线性同余噪声源(可复现, 避免每次 process 分配) */
function makeNoise(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return (s / 4294967296) * 2 - 1;
  };
}

abstract class Voice {
  done = false;
  protected t = 0; // 已发声的采样数
  abstract render(): number;
  protected seconds(): number { return this.t / SR; }
}

/** 板鼓: 膜音短促, 音高快速下坠, 加一声脆亮的楗子瞬态 */
class BanguVoice extends Voice {
  private phase = 0;
  private noise = makeNoise(9182);
  constructor(private vel: number) { super(); }
  render(): number {
    const t = this.seconds();
    this.t++;
    if (t > 0.16) { this.done = true; return 0; }
    const f = 190 + 500 * Math.exp(-t * 38);       // 音高从 ~690Hz 坠到 ~190Hz
    this.phase += (2 * Math.PI * f) / SR;
    const tone = Math.sin(this.phase) * Math.exp(-t * 52);
    const click = this.noise() * Math.exp(-t * 380) * 0.55; // 楗子击膜的脆头
    return (tone * 0.95 + click) * this.vel;
  }
}

/** 锣类共用: 一组不谐和分音 + 可选的噪声"嗡"层 */
abstract class GongVoice extends Voice {
  protected phases: number[] = [];
  protected freqs: number[] = [];
  protected amps: number[] = [];
  protected noise = makeNoise(4711);
  private lpState = 0;
  private hpLowState = 0;
  constructor(protected vel: number) { super(); }

  protected setup(base: number[], amps: number[], detune: number): void {
    this.freqs = base.map(f => f * (1 + (Math.random() - 0.5) * 2 * detune));
    this.amps = amps;
    this.phases = base.map(() => Math.random() * Math.PI * 2);
  }
  /** 分音簇, wobble 模拟锣面受击后音高的轻微晃动 */
  protected partials(wobble: number, t: number): number {
    const w = 1 + wobble * Math.sin(2 * Math.PI * 1.8 * t) * Math.exp(-t * 0.9);
    let s = 0;
    for (let i = 0; i < this.freqs.length; i++) {
      this.phases[i] += (2 * Math.PI * this.freqs[i] * w) / SR;
      s += Math.sin(this.phases[i]) * this.amps[i];
    }
    return s;
  }
  /** 噪声经 高通+低通 形成的金属"沙"层 */
  protected shimmer(x: number, hp: number, lp: number): number {
    const aLp = 1 - Math.exp((-2 * Math.PI * lp) / SR);
    this.lpState += aLp * (x - this.lpState);
    const aHp = 1 - Math.exp((-2 * Math.PI * hp) / SR);
    this.hpLowState += aHp * (this.lpState - this.hpLowState);
    return this.lpState - this.hpLowState;
  }
}

/** 大锣(仓): 慢起音, 余音 4 秒以上, 明显长于小锣 */
class DaluoVoice extends GongVoice {
  constructor(vel: number) {
    super(vel);
    this.setup(
      [96, 143, 191, 257, 324, 408, 513, 651],
      [1.0, 0.82, 0.7, 0.56, 0.5, 0.4, 0.3, 0.24],
      0.004,
    );
  }
  render(): number {
    const t = this.seconds();
    this.t++;
    if (t > 4.6) { this.done = true; return 0; }
    const attack = Math.min(1, t / 0.045);          // 锣面"涌"起来的起音
    const decay = Math.exp(-t / 1.35);              // 长余音
    const body = this.partials(0.004, t) * attack * decay;
    const breath = this.shimmer(this.noise(), 1600, 6200) * Math.exp(-t / 0.55) * 0.5;
    return (body * 0.5 + breath) * this.vel;
  }
}

/** 小锣(台): 音色高而亮, 余音约 1 秒, 比大锣短得多 */
class XiaoluoVoice extends GongVoice {
  constructor(vel: number) {
    super(vel);
    this.setup(
      [418, 627, 886, 1238, 1726],
      [1.0, 0.7, 0.5, 0.32, 0.2],
      0.003,
    );
  }
  render(): number {
    const t = this.seconds();
    this.t++;
    if (t > 1.4) { this.done = true; return 0; }
    const attack = Math.min(1, t / 0.004);
    const decay = Math.exp(-t / 0.26);
    const body = this.partials(0.002, t) * attack * decay;
    const edge = this.shimmer(this.noise(), 2800, 9000) * Math.exp(-t / 0.12) * 0.35;
    return (body * 0.55 + edge) * this.vel;
  }
}

/** 铙钹(才): 高频分音 + 大片高通噪声, "沙沙"的高音 */
class NaoboVoice extends GongVoice {
  constructor(vel: number) {
    super(vel);
    this.setup(
      [2950, 3720, 4650, 5980, 7350, 9150],
      [0.5, 0.46, 0.4, 0.34, 0.28, 0.22],
      0.01,
    );
  }
  render(): number {
    const t = this.seconds();
    this.t++;
    if (t > 1.7) { this.done = true; return 0; }
    const attack = Math.min(1, t / 0.003);
    const decay = Math.exp(-t / 0.5);
    const body = this.partials(0.001, t) * 0.35;
    const sand = this.shimmer(this.noise(), 4300, 11500) * 1.15; // 沙沙声主体
    return (body + sand) * attack * decay * this.vel;
  }
}

function makeVoice(instrument: InstrumentId, velocity: number): Voice {
  switch (instrument) {
    case 'bangu': return new BanguVoice(velocity);
    case 'daluo': return new DaluoVoice(velocity);
    case 'xiaoluo': return new XiaoluoVoice(velocity);
    case 'naobo': return new NaoboVoice(velocity);
  }
}

class PercussionProcessor extends BaseProcessor {
  private voices: Voice[] = [];
  private pending: PendingHit[] = [];
  private frames = 0;

  constructor() {
    super();
    this.port.onmessage = (e: MessageEvent<HitMsg>) => {
      const m = e.data;
      if (m.type !== 'hit') return;
      const now: number = (globalThis as any).currentTime;
      const offset = Math.max(0, Math.round((m.when - now) * SR));
      const hit: PendingHit = { frame: this.frames + offset, instrument: m.instrument, velocity: m.velocity };
      // 按触发帧插入排序(击打很少, 插入排序足够)
      let i = this.pending.length;
      while (i > 0 && this.pending[i - 1].frame > hit.frame) i--;
      this.pending.splice(i, 0, hit);
    };
  }

  process(_inputs: Float32Array[][], outputs: Float32Array[][]): boolean {
    const out = outputs[0];
    const frames = out[0].length;
    for (let ch = 0; ch < out.length; ch++) out[ch].fill(0);

    for (let i = 0; i < frames; i++) {
      const abs = this.frames + i;
      while (this.pending.length > 0 && this.pending[0].frame <= abs) {
        const h = this.pending.shift()!;
        this.voices.push(makeVoice(h.instrument, h.velocity));
      }
      if (this.voices.length === 0) continue;
      let s = 0;
      for (const v of this.voices) s += v.render();
      s = Math.tanh(s * 0.7) * 0.9; // 混音后软限幅, 防止齐奏削波
      for (let ch = 0; ch < out.length; ch++) out[ch][i] = s;
    }
    this.frames += frames;
    this.voices = this.voices.filter(v => !v.done);
    return true;
  }
}

register('luogu-percussion', PercussionProcessor);
