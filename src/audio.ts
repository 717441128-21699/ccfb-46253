/**
 * Web Audio 桥接: 建 AudioContext, 装载 AudioWorklet 合成器,
 * 混音(主增益 + 一点混响感)与播放都在这里。
 */
import type { InstrumentId } from './types.js';

export class PercussionAudio {
  private ctx!: AudioContext;
  private worklet!: AudioWorkletNode;
  private master!: GainNode;
  private ready = false;

  async init(): Promise<void> {
    if (this.ready) return;
    this.ctx = new AudioContext({ latencyHint: 'interactive' });
    await this.ctx.audioWorklet.addModule('./dist/worklet/percussion.js');
    this.worklet = new AudioWorkletNode(this.ctx, 'luogu-percussion', {
      outputChannelCount: [2],
    });
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.9;

    // 简单的延迟反馈给大锣添一点厅堂感
    const delay = this.ctx.createDelay(0.5);
    delay.delayTime.value = 0.16;
    const fb = this.ctx.createGain();
    fb.gain.value = 0.18;
    const wet = this.ctx.createGain();
    wet.gain.value = 0.12;
    this.worklet.connect(delay);
    delay.connect(fb);
    fb.connect(delay);
    delay.connect(wet);
    wet.connect(this.master);

    this.worklet.connect(this.master);
    this.master.connect(this.ctx.destination);
    this.ready = true;
  }

  async resume(): Promise<void> {
    if (this.ctx.state !== 'running') await this.ctx.resume();
  }

  /** 在指定 AudioContext 时刻击打某样乐器 */
  hit(instrument: InstrumentId, velocity: number, when: number): void {
    this.worklet.port.postMessage({ type: 'hit', instrument, velocity, when });
  }

  now(): number { return this.ctx.currentTime; }
  get context(): AudioContext { return this.ctx; }
  get isReady(): boolean { return this.ready; }
}
