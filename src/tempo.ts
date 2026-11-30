/**
 * 速度跟随: 老师用脚踏板/空格键给出演员的步子, 伴奏速度跟着走。
 * 关键约束: 不能一下子跳快——每拍最多向目标速度靠拢 7%,
 * 演员走得急, 鼓点逐渐催紧; 演员慢了, 也缓缓拖下来。
 */

const MAX_STEP_CHANGE = 0.07; // 每拍最大变速幅度
const MIN_BPM = 40;
const MAX_BPM = 300;
const TAP_WINDOW = 5;         // 取最近几踏求间隔
const TAP_TIMEOUT = 3.0;      // 超过 3 秒没踏, 认为上一步的间隔作废

export class TempoFollower {
  currentBpm: number;
  private targetBpm: number;
  private taps: number[] = [];

  constructor(baseBpm: number) {
    this.currentBpm = baseBpm;
    this.targetBpm = baseBpm;
  }

  /** 记下一踏(参数: 当前时刻, 秒) */
  tap(now: number): void {
    const last = this.taps[this.taps.length - 1];
    if (last !== undefined && now - last > TAP_TIMEOUT) this.taps = [];
    this.taps.push(now);
    if (this.taps.length > TAP_WINDOW) this.taps.shift();
    if (this.taps.length < 2) return;
    const intervals: number[] = [];
    for (let i = 1; i < this.taps.length; i++) intervals.push(this.taps[i] - this.taps[i - 1]);
    intervals.sort((a, b) => a - b);
    const median = intervals[Math.floor(intervals.length / 2)];
    if (median > 0.12) this.targetBpm = clamp(60 / median, MIN_BPM, MAX_BPM);
  }

  /** 外部直接给定目标速度(如切到下一套点子) */
  setTarget(bpm: number): void {
    this.targetBpm = clamp(bpm, MIN_BPM, MAX_BPM);
  }

  /**
   * 取下一拍的时长(秒)。在这里做渐进调速:
   * 当前速度每拍最多变化 MAX_STEP_CHANGE, 再乘上本拍的速度倍率(急急风)。
   */
  nextStepDuration(bpmScale = 1): number {
    const diff = this.targetBpm - this.currentBpm;
    const maxDelta = this.currentBpm * MAX_STEP_CHANGE;
    this.currentBpm += Math.max(-maxDelta, Math.min(maxDelta, diff));
    return 60 / (this.currentBpm * bpmScale);
  }

  get tapCount(): number { return this.taps.length; }
}

function clamp(x: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, x));
}
