/**
 * 缩放点积注意力的矩阵写法：softmax(QKᵀ / √d_k) V，保留每一步的中间结果，
 * 方便插图逐步展示。2.5 节的四步图和 2.6 节的“顺序盲”实验都用它。
 */
import { matmul, transpose, type Matrix } from './linear-algebra';
import { rowSoftmax } from './softmax';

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
