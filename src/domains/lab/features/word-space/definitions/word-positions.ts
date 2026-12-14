/**
 * “嵌入空间里的苹果”示意图的词和坐标。位置是手工设定的，不来自任何真实模型：
 * 这张图只说明一件事——查表得到的向量不随上下文变化，“苹果”只能夹在两团中间。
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
      { word: '香蕉', x: -2.9, y: -1.3 },
      { word: '橙子', x: -1.8, y: -2.1 },
      { word: '葡萄', x: -3.4, y: -2.5 },
    ],
  },
  {
    name: '电子产品',
    words: [
      { word: '手机', x: 2.5, y: 0.2 },
      { word: '电脑', x: 3.5, y: 0.9 },
      { word: '芯片', x: 3.2, y: -0.8 },
    ],
  },
];

/** “苹果”放在水果和电子产品两团的中间。 */
export const AMBIGUOUS_WORD: PlacedWord = { word: '苹果', x: 0.3, y: -0.9 };

/** 坐标范围：x 从 −X_RANGE 到 X_RANGE，y 从 −Y_RANGE 到 Y_RANGE。 */
export const X_RANGE = 4.5;
export const Y_RANGE = 3.8;
