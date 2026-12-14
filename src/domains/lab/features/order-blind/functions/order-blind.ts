import { norm, type Matrix } from '../../../shared/math/linear-algebra';
import { positionalEncoding } from '../../../shared/math/positional-encoding';
import { attentionSteps } from '../../../shared/math/scaled-attention';
import { D_MODEL, EMBEDDING, W_K, W_Q, W_V, type Word } from '../definitions/sentences';

export interface SentenceRun {
  /** 送进注意力的矩阵：每个词的向量，加上位置编码时再加上它所在位置的编码。 */
  readonly inputs: Matrix;
  /** 一层自注意力的输出，行的顺序和句子里词的顺序一致。 */
  readonly outputs: Matrix;
}

export function runSentence(order: readonly Word[], withPosition: boolean): SentenceRun {
  const inputs = order.map((word, pos) => {
    const x = EMBEDDING[word];
    if (!withPosition) return [...x];
    const p = positionalEncoding(pos, D_MODEL);
    return x.map((v, d) => v + (p[d] ?? 0));
  });
  return { inputs, outputs: attentionSteps(inputs, W_Q, W_K, W_V).output };
}

/** 同一个词在两句话里的输出向量相差多远（差向量的长度）。 */
export function outputDistance(
  word: Word,
  a: readonly Word[],
  b: readonly Word[],
  withPosition: boolean,
): number {
  const outA = runSentence(a, withPosition).outputs[a.indexOf(word)] ?? [];
  const outB = runSentence(b, withPosition).outputs[b.indexOf(word)] ?? [];
  return norm(outA.map((v, d) => v - (outB[d] ?? NaN)));
}
