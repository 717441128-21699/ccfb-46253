/**
 * 自编的几套常用锣鼓经与练习曲目。
 * 口诀按传统锣鼓经的路子编写, 供教学练习使用。
 * @ 为亮相记号: 伴奏停住, 等演员信号再落最后一下。
 */
import type { LuoguScore } from './types.js';

export const SCORES: LuoguScore[] = [
  {
    id: 'chongtou',
    name: '冲头',
    kind: '锣鼓经',
    description: '人物上场、行路常用。板鼓起板领奏, 仓才交替向前催。',
    baseBpm: 96,
    sections: [
      { name: '冲头', pattern: '大 大 仓 才 仓 才 仓 才 仓 乙', repeat: 2 },
    ],
  },
  {
    id: 'sijitou',
    name: '四击头',
    kind: '锣鼓经',
    description: '亮相专用。前面三击递进, 最后一记大锣等演员亮住相再落。',
    baseBpm: 84,
    sections: [
      { name: '四击头', pattern: '大 台 仓 乙 才 台 @ >仓 乙', repeat: 1 },
    ],
  },
  {
    id: 'jijifeng',
    name: '急急风',
    kind: '锣鼓经',
    description: '紧张赶路、武打场面。点子越打越紧, 每一遍都比上一遍快。',
    baseBpm: 120,
    sections: [
      { name: '急急风', pattern: '仓 才 仓 才 仓 才 仓 才', repeat: 6, accel: 1.07 },
    ],
  },
  {
    id: 'changchui',
    name: '长锤',
    kind: '锣鼓经',
    description: '慢速行走、圆场用。台仓相间, 步子平稳舒展。',
    baseBpm: 72,
    sections: [
      { name: '长锤', pattern: '大 大 台 台 仓 才 台 才 仓 乙', repeat: 2 },
    ],
  },
  {
    id: 'matui',
    name: '马腿儿',
    kind: '锣鼓经',
    description: '骑马、武打身段用。板鼓滚奏领头, 点子短促有弹性。',
    baseBpm: 108,
    sections: [
      { name: '马腿儿', pattern: '嘟 台 才 台 仓 才 台 才 仓 乙', repeat: 2 },
    ],
  },
  {
    id: 'zhutou',
    name: '住头',
    kind: '锣鼓经',
    description: '段落收尾。最后两记仓之间留空, 收得干净。',
    baseBpm: 80,
    sections: [
      { name: '住头', pattern: '大 大 台 台 仓 乙 才 >仓 乙 乙', repeat: 1 },
    ],
  },
  {
    id: 'lian-yuanchang',
    name: '圆场步练习',
    kind: '练习曲',
    description: '跟着长锤走圆场, 步子可快可慢, 伴奏会跟着步子逐渐调整。',
    baseBpm: 72,
    sections: [
      { name: '长锤', pattern: '大 大 台 台 仓 才 台 才 仓 乙', repeat: 4 },
    ],
  },
  {
    id: 'lian-liangxiang',
    name: '亮相练习',
    kind: '练习曲',
    description: '连续三组四击头。每到最后一下, 鼓点停住, 亮住相后踏一下落大锣。',
    baseBpm: 84,
    sections: [
      { name: '四击头', pattern: '大 台 仓 乙 才 台 @ >仓 乙', repeat: 3 },
    ],
  },
  {
    id: 'lian-jixing',
    name: '急行赶路练习',
    kind: '练习曲',
    description: '急急风接冲头, 越走越急, 练快步与伴奏的相互跟随。',
    baseBpm: 116,
    sections: [
      { name: '急急风', pattern: '仓 才 仓 才 仓 才 仓 才', repeat: 4, accel: 1.06 },
      { name: '冲头', pattern: '大 大 仓 才 仓 才 仓 乙', repeat: 1 },
    ],
  },
  {
    id: 'lian-zonghe',
    name: '综合身段练习',
    kind: '练习曲',
    description: '长锤走步, 冲头转急, 四击头亮相, 住头收束, 一套完整的身段组合。',
    baseBpm: 80,
    sections: [
      { name: '长锤', pattern: '大 大 台 台 仓 才 台 才 仓 乙', repeat: 2 },
      { name: '冲头', pattern: '大 大 仓 才 仓 才 仓 乙', repeat: 1 },
      { name: '四击头', pattern: '大 台 仓 乙 才 台 @ >仓 乙', repeat: 1 },
      { name: '住头', pattern: '大 大 台 台 仓 乙 才 >仓 乙 乙', repeat: 1 },
    ],
  },
];

export function getScore(id: string): LuoguScore | undefined {
  return SCORES.find(s => s.id === id);
}
