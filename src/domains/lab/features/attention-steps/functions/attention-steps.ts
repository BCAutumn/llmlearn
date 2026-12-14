import { matmul, transpose, type Matrix } from '../../../shared/math/linear-algebra';
import { rowSoftmax } from '../../../shared/math/softmax';
import { W_K, W_Q, W_V, X } from '../../../shared/toy-sentence/toy-sentence';

/** 缩放点积注意力每一步的中间结果，对应 softmax(QKᵀ / √d_k) V 从里到外的四步。 */
export interface AttentionSteps {
  readonly dk: number;
  readonly queries: Matrix;
  readonly keys: Matrix;
  readonly values: Matrix;
  /** ① S = QKᵀ */
  readonly scores: Matrix;
  /** ② S / √d_k */
  readonly scaled: Matrix;
  /** ③ 按行 softmax，得到权重矩阵 A */
  readonly weights: Matrix;
  /** ④ A V */
  readonly output: Matrix;
}

export function attentionSteps(x: Matrix, wq: Matrix, wk: Matrix, wv: Matrix): AttentionSteps {
  const queries = matmul(x, wq);
  const keys = matmul(x, wk);
  const values = matmul(x, wv);
  const dk = keys[0]?.length ?? 0;
  if (dk === 0) throw new Error('键向量的维度不能是 0');
  const scores = matmul(queries, transpose(keys));
  const scaled = scores.map((row) => row.map((s) => s / Math.sqrt(dk)));
  const weights = rowSoftmax(scaled);
  return { dk, queries, keys, values, scores, scaled, weights, output: matmul(weights, values) };
}

/** 2.5 节正文用的那一组：2.4 节的“我爱吃苹果”，值矩阵取单位矩阵。 */
export const TOY_STEPS = attentionSteps(X, W_Q, W_K, W_V);
