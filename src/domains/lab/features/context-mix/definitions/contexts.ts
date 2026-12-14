/**
 * “让上下文改写苹果”示意图的数据。坐标和权重都是手工设定的示意数值：
 * 真实模型在几百维的空间里做同样的事，权重由注意力算出来（2.4 节后半讲怎么算）。
 * 例句与 2.3 节查表实验里的切分一致。
 */
import type { PlacedWord } from '../../../shared/word-plane/word-positions';

/**
 * 例句里出现、但不属于任何一团的词。“吃”放在水果一团的左下方，“发布”放在电子产品一团的右下方；
 * 虚词放在原点附近，混进来时几乎不改变方向。
 */
export const CONTEXT_WORDS: readonly PlacedWord[] = [
  { word: '我', x: -0.8, y: 1.2 },
  { word: '吃', x: -4.0, y: -3.1 },
  { word: '了', x: 0.7, y: 0.6 },
  { word: '一个', x: 0.2, y: 1.4 },
  { word: '发布', x: 3.9, y: -1.9 },
  { word: '新', x: 1.6, y: 1.6 },
];

export interface MixTerm {
  readonly word: string;
  readonly weight: number;
}

export interface MixContext {
  readonly key: string;
  readonly label: string;
  /** 按词在句子里的顺序排列；权重之和为 1。 */
  readonly terms: readonly MixTerm[];
  /** 混合之后应当落进哪一团；不看上下文时为 undefined。测试据此核对示意图没有画错。 */
  readonly expectedCluster: string | undefined;
}

export const MIX_CONTEXTS: readonly MixContext[] = [
  {
    key: 'none',
    label: '不看上下文',
    terms: [{ word: '苹果', weight: 1 }],
    expectedCluster: undefined,
  },
  {
    key: 'eat',
    label: '我吃了一个苹果',
    terms: [
      { word: '我', weight: 0.05 },
      { word: '吃', weight: 0.6 },
      { word: '了', weight: 0.05 },
      { word: '一个', weight: 0.05 },
      { word: '苹果', weight: 0.25 },
    ],
    expectedCluster: '水果',
  },
  {
    key: 'phone',
    label: '苹果发布了新手机',
    terms: [
      { word: '苹果', weight: 0.2 },
      { word: '发布', weight: 0.3 },
      { word: '了', weight: 0.05 },
      { word: '新', weight: 0.05 },
      { word: '手机', weight: 0.4 },
    ],
    expectedCluster: '电子产品',
  },
];
