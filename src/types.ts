/** 共享类型定义 */

export type InstrumentId = 'bangu' | 'daluo' | 'xiaoluo' | 'naobo';

export const INSTRUMENT_NAMES: Record<InstrumentId, string> = {
  bangu: '板鼓',
  daluo: '大锣',
  xiaoluo: '小锣',
  naobo: '铙钹',
};

/** 一套点子里的一节: 一段口诀, 可重复多遍, 可每遍加速(急急风) */
export interface ScoreSection {
  name?: string;
  pattern: string;   // 锣鼓字口诀, 空格分字, | 为小节线, @ 为亮相记号
  repeat: number;
  accel?: number;    // 每遍速度倍率, 如 1.07 表示一遍比一遍快 7%
}

export interface LuoguScore {
  id: string;
  name: string;
  kind: '锣鼓经' | '练习曲';
  description: string;
  baseBpm: number;
  sections: ScoreSection[];
}

/** 解析展开后的单个击打事件 */
export interface HitEvent {
  char: string;             // 锣鼓字(含 > · 轻重记号已剥掉)
  mark: '强' | '弱' | '常'; // 轻重
  instruments: InstrumentId[];
  velocity: number;         // 0..1
  beat: number;             // 在整套点子中的拍序
  bpmScale: number;         // 本拍的速度倍率(急急风逐遍加快)
  holdBefore: boolean;      // 亮相: 落这一下之前停住等信号
  sectionName: string;
  repeatIndex: number;      // 第几遍(从 0 起)
  scheduledTime: number;    // 调度时填: AudioContext 时间
}

export interface PracticeEntry {
  date: string;        // ISO 时间
  scoreName: string;
  durationSec: number;
  avgBpm: number;
  steps: number;       // 老师给的步子数
  holds: number;       // 亮相等待次数
}
