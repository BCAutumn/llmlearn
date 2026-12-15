import type { Matrix } from '../../../shared/math/linear-algebra';
import { attentionSteps, causalMask } from '../../../shared/math/scaled-attention';
import { W_K, W_Q, W_V } from '../../../shared/toy-sentence/toy-sentence';
import { X_TARGET } from '../../../shared/toy-translation/toy-translation';

export const SENTENCE_LENGTH = X_TARGET.length;

export interface Comparison {
  /** 生成到第 t 步：只把前 t 个词送进去算出的权重，t × t */
  readonly generation: Matrix;
  /** 训练：整句一次送进去算出的权重，5 × 5 */
  readonly training: Matrix;
  /** 前 t 行里，两边算出的输出完全相同的行号（从 0 数） */
  readonly sameRows: readonly number[];
  /** 前 t 行里，两边算出的输出不同的行号 */
  readonly differentRows: readonly number[];
}

function selfAttention(x: Matrix, masked: boolean) {
  return attentionSteps(x, W_Q, W_K, W_V, masked ? causalMask(x.length) : undefined);
}

/**
 * 生成到第 t 步时，解码器的输入只有前 t 个词；训练时整句一次送进去。
 * 比较两边前 t 行的输出：加了掩码，每一行只看自己和前面的词，两边一模一样；
 * 不加掩码，训练时的行还看得到后面的词，就和生成时不一样了。
 */
export function compareGenerationWithTraining(step: number, masked: boolean): Comparison {
  if (!Number.isInteger(step) || step < 1 || step > SENTENCE_LENGTH) {
    throw new Error(`步数必须是 1 到 ${SENTENCE_LENGTH} 的整数，收到 ${step}`);
  }
  const generation = selfAttention(X_TARGET.slice(0, step), masked);
  const training = selfAttention(X_TARGET, masked);
  const rows = Array.from({ length: step }, (_, i) => i);
  // 用一个很小的容差比较：同一组数按不同的长度求和，浮点误差可能差在最后一位
  const same = (i: number) =>
    (generation.output[i] ?? []).every(
      (v, d) => Math.abs(v - (training.output[i]?.[d] ?? Number.NaN)) < 1e-12,
    );
  return {
    generation: generation.weights,
    training: training.weights,
    sameRows: rows.filter(same),
    differentRows: rows.filter((i) => !same(i)),
  };
}
