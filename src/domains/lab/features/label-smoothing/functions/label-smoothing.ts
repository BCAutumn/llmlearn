import { crossEntropy, smoothedTarget } from '../../../shared/math/cross-entropy';

/** 沿用 2.8 节输出层那 10 个词的词表；答案是第 0 个词。 */
export const TOY_VOCABULARY_SIZE = 10;
export const ANSWER_WORD = '葡萄';
/** 论文 §5.4 用的 ε。 */
export const PAPER_EPSILON = 0.1;
/** 论文英德翻译的词表约 37000 个词元（§5.1）。 */
export const PAPER_VOCABULARY_SIZE = 37000;

/**
 * 模型给答案的概率是 p，其余 1 − p 平均分给另外 K − 1 个词时，和平滑后答案的交叉熵。
 * 只看这一种“其余均分”的预测，是为了把损失画成 p 的一元函数；
 * 平滑后的答案本身也是“其余均分”，所以最低点仍在这条线上。
 */
export function smoothedLoss(
  p: number,
  epsilon: number,
  vocabularySize: number = TOY_VOCABULARY_SIZE,
): number {
  const rest = (1 - p) / (vocabularySize - 1);
  const predicted = Array.from({ length: vocabularySize }, (_, k) => (k === 0 ? p : rest));
  return crossEntropy(smoothedTarget(vocabularySize, 0, epsilon), predicted);
}

/** 损失最低时模型给答案的概率：预测和平滑后的答案完全一样时最低，即 1 − ε + ε/K。 */
export function bestConfidence(
  epsilon: number,
  vocabularySize: number = TOY_VOCABULARY_SIZE,
): number {
  return 1 - epsilon + epsilon / vocabularySize;
}

/** 最低的损失：预测等于答案时，交叉熵等于答案分布自己的熵，ε > 0 时大于 0。 */
export function lowestLoss(epsilon: number, vocabularySize: number = TOY_VOCABULARY_SIZE): number {
  const q = smoothedTarget(vocabularySize, 0, epsilon);
  return crossEntropy(q, q);
}
