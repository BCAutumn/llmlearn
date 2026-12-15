import { meanLoss, negativeLogLikelihood, perplexity } from '../../../shared/math/cross-entropy';
import { TARGET_INPUT, TARGET_NEXT } from '../../../shared/toy-translation/toy-translation';

/**
 * 2.8 节那句译文的 5 个位置：输入一个词，预测下一个词。
 * “模型给正确答案的概率”是手工设定的示意数值：“爱”后面可以接很多动词，所以第 3 个位置最没把握。
 */
export const INITIAL_PROBABILITIES: readonly number[] = [0.5, 0.6, 0.2, 0.7, 0.8];

export interface PositionLoss {
  readonly input: string;
  readonly answer: string;
  readonly probability: number;
  readonly loss: number;
}

export interface LossSummary {
  readonly positions: readonly PositionLoss[];
  readonly total: number;
  readonly mean: number;
  readonly perplexity: number;
}

/** 每个位置的损失 −ln p，以及整句的总损失、平均损失和困惑度。 */
export function summarizeLoss(probabilities: readonly number[]): LossSummary {
  if (probabilities.length !== TARGET_INPUT.length) {
    throw new Error(`需要 ${TARGET_INPUT.length} 个概率，收到 ${probabilities.length}`);
  }
  const positions = probabilities.map((p, i) => ({
    input: TARGET_INPUT[i] ?? '',
    answer: TARGET_NEXT[i] ?? '',
    probability: p,
    loss: negativeLogLikelihood(p),
  }));
  const mean = meanLoss(probabilities);
  return {
    positions,
    total: positions.reduce((sum, p) => sum + p.loss, 0),
    mean,
    perplexity: perplexity(mean),
  };
}
