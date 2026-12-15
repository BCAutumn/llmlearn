import type { Point } from '../../../../../design-system/viz/geometry';
import { softmax } from '../../../shared/math/softmax';
import {
  AMBIGUOUS_WORD,
  WORD_CLUSTERS,
  type PlacedWord,
} from '../../../shared/word-plane/word-positions';

/**
 * 输出层用的词表：就是 2.3 节“词的平面”上那 10 个词。
 * 论文 §3.4 让输出层和嵌入层共用同一个矩阵，所以每个词的“输出向量”就是它在平面上的位置。
 */
export const VOCABULARY: readonly PlacedWord[] = [
  ...WORD_CLUSTERS.flatMap((cluster) => cluster.words),
  AMBIGUOUS_WORD,
];

// 初始的 h 指向水果那一团，但不压在任何一个词上，免得箭头的标签和词挡在一起
export const INITIAL_H: Point = { x: -1, y: -2 };

export interface WordScore {
  readonly word: string;
  /** h · eᵢ */
  readonly score: number;
  readonly probability: number;
}

/** 输出层：h 和词表里每个词的向量做点积，再做 softmax，得到下一个词的概率。顺序和 VOCABULARY 相同。 */
export function nextWordScores(h: Point): WordScore[] {
  const scores = VOCABULARY.map((w) => h.x * w.x + h.y * w.y);
  const probabilities = softmax(scores);
  return VOCABULARY.map((w, i) => ({
    word: w.word,
    score: scores[i] ?? 0,
    probability: probabilities[i] ?? 0,
  }));
}

/** 按概率从高到低排好的前 k 个词。 */
export function topWords(h: Point, k: number): WordScore[] {
  return [...nextWordScores(h)].sort((a, b) => b.probability - a.probability).slice(0, k);
}
