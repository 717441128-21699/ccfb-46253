/**
 * 实时伴奏引擎: 前看式调度(lookahead), 把解析好的锣鼓字事件
 * 按当前速度逐个排到 Web Audio 时间轴上。
 *
 * 三条铁律:
 *  1. 起板: 板鼓没打出第一下之前, 其他乐器一律不响(谱子没以板鼓开头就自动补一记起板)。
 *  2. 跟随: 每拍时长由 TempoFollower 给出, 只渐变不跳变。
 *  3. 亮相: 遇到带亮相记号的一拍, 停住等演员信号(脚踏/空格), 信号到了才落。
 */
import type { HitEvent, LuoguScore } from './types.js';
import { expandScore } from './parser.js';
import { TempoFollower } from './tempo.js';
import type { PercussionAudio } from './audio.js';

const LOOKAHEAD = 0.12;   // 前看窗口(秒)
const TICK_MS = 30;       // 调度器唤醒间隔

export type EngineState = 'idle' | 'playing' | 'holding' | 'finished';

export interface EngineHooks {
  onScheduled?: (index: number, ev: HitEvent) => void;
  onHold?: (ev: HitEvent) => void;
  onStateChange?: (state: EngineState) => void;
  onBpm?: (bpm: number) => void;
}

export class Engine {
  readonly events: HitEvent[];
  readonly follower: TempoFollower;
  private idx = 0;
  private nextTime = 0;
  private timer: ReturnType<typeof setInterval> | null = null;
  private state: EngineState = 'idle';
  private qibanDone = false;      // 起板是否已落
  private holdCount = 0;
  private startedAt = 0;

  constructor(
    readonly score: LuoguScore,
    private audio: PercussionAudio,
    private hooks: EngineHooks = {},
  ) {
    this.events = expandScore(score);
    this.follower = new TempoFollower(score.baseBpm);
  }

  start(): void {
    if (this.state === 'playing' || this.state === 'holding') return;
    this.idx = 0;
    this.qibanDone = false;
    this.holdCount = 0;
    this.nextTime = this.audio.now() + 0.2;
    this.startedAt = this.audio.now();
    this.setState('playing');
    this.timer = setInterval(() => this.tick(), TICK_MS);
    this.tick();
  }

  stop(): void {
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
    this.setState('idle');
  }

  /** 老师的一踏: 喂给速度跟随器; 若正在亮相等待, 这一踏就是落下的信号 */
  tap(): void {
    const now = this.audio.now();
    this.follower.tap(now);
    if (this.state === 'holding') {
      // 演员给了信号, 落亮相那一下, 然后接着走
      this.nextTime = now + 0.04;
      this.setState('playing');
    }
  }

  getState(): EngineState { return this.state; }
  get currentIndex(): number { return this.idx; }
  get holds(): number { return this.holdCount; }
  get elapsed(): number { return this.startedAt ? this.audio.now() - this.startedAt : 0; }

  private setState(s: EngineState): void {
    if (this.state === s) return;
    this.state = s;
    this.hooks.onStateChange?.(s);
  }

  private tick(): void {
    if (this.state !== 'playing') return;
    const horizon = this.audio.now() + LOOKAHEAD;

    while (this.idx < this.events.length) {
      const ev = this.events[this.idx];

      if (ev.holdBefore) {
        // 亮相: 停住等信号, 这一拍先不排
        this.holdCount++;
        this.setState('holding');
        this.hooks.onHold?.(ev);
        return;
      }
      if (this.nextTime > horizon) break;

      // 起板铁律: 板鼓未响, 别的乐器不能先出声
      if (!this.qibanDone && !ev.instruments.includes('bangu')) {
        this.audio.hit('bangu', 0.9, this.nextTime);
        this.qibanDone = true;
        this.nextTime += this.follower.nextStepDuration(1);
        continue; // 本事件顺延到下一拍
      }

      ev.scheduledTime = this.nextTime;
      for (const inst of ev.instruments) this.audio.hit(inst, ev.velocity, this.nextTime);
      if (ev.instruments.includes('bangu')) this.qibanDone = true;

      this.nextTime += this.follower.nextStepDuration(ev.bpmScale);
      this.hooks.onScheduled?.(this.idx, ev);
      this.hooks.onBpm?.(this.follower.currentBpm * ev.bpmScale);
      this.idx++;
    }

    if (this.idx >= this.events.length) {
      // 事件全部排完, 等大锣余音散尽再收尾
      if (this.timer !== null) clearInterval(this.timer);
      this.timer = null;
      const tail = 4800;
      setTimeout(() => this.setState('finished'), tail);
    }
  }
}
