/**
 * “词的平面”示意图的词和坐标，2.3 节的“嵌入空间里的苹果”和 2.4 节的“上下文混合”共用。
 * 位置是手工设定的，不来自任何真实模型：两张图只用来说明查表向量固定不变、
 * 而混进上下文之后“苹果”会被推向不同的一团。
 */

export interface PlacedWord {
  readonly word: string;
  readonly x: number;
  readonly y: number;
}

export interface WordCluster {
  readonly name: string;
  readonly words: readonly PlacedWord[];
}

// 水果和电子产品两团的中间特意留空：2.4 节的交互图里，“苹果”混进上下文后会落在那里
export const WORD_CLUSTERS: readonly WordCluster[] = [
  {
    name: '动物',
    words: [
      { word: '小狗', x: -3.0, y: 2.6 },
      { word: '小猫', x: -2.1, y: 3.1 },
      { word: '兔子', x: -3.5, y: 1.8 },
    ],
  },
  {
    name: '水果',
    words: [
      { word: '香蕉', x: -3.4, y: -1.2 },
      { word: '橙子', x: -2.1, y: -1.2 },
      { word: '葡萄', x: -3.6, y: -2.0 },
    ],
  },
  {
    name: '电子产品',
    words: [
      { word: '手机', x: 2.4, y: 0.6 },
      { word: '电脑', x: 3.6, y: 0.9 },
      { word: '芯片', x: 3.5, y: -0.9 },
    ],
  },
];

/** “苹果”放在水果和电子产品两团的中间。 */
export const AMBIGUOUS_WORD: PlacedWord = { word: '苹果', x: 0.3, y: -0.9 };

/** 坐标范围：x 从 −X_RANGE 到 X_RANGE，y 从 −Y_RANGE 到 Y_RANGE。 */
export const X_RANGE = 4.5;
export const Y_RANGE = 3.8;

/** 每一团画成以中心为圆心的椭圆，这是它的两个半轴（平面坐标单位）。 */
export const CLUSTER_RX = 1.35;
export const CLUSTER_RY = 1.05;
