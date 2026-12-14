import { scoreAll } from '../../../shared/math/attention';
import { matmul, type Matrix } from '../../../shared/math/linear-algebra';
import { softmax } from '../../../shared/math/softmax';
import { W_K, W_Q, X } from '../../../shared/toy-sentence/toy-sentence';

/** x：直接拿词向量打分（s = x_i · x_j）；qk：先投影成查询和键再打分（s = q_i · k_j）。 */
export type ScoreMode = 'x' | 'qk';

export interface ScoreTable {
  /** 打分时左边的向量，一行一个词。x 模式下就是 X。 */
  readonly queries: Matrix;
  /** 打分时右边的向量，一行一个词。 */
  readonly keys: Matrix;
  /** 第 i 行第 j 列：第 i 个词给第 j 个词打的分。 */
  readonly scores: Matrix;
  /** 每一行单独做 softmax。 */
  readonly weights: Matrix;
}

export function scoreTable(mode: ScoreMode): ScoreTable {
  const queries = mode === 'x' ? X : matmul(X, W_Q);
  const keys = mode === 'x' ? X : matmul(X, W_K);
  const scores = queries.map((q) => scoreAll(q, keys));
  return { queries, keys, scores, weights: scores.map((row) => softmax(row)) };
}

/** 矩阵是否关于对角线对称：第 i 行第 j 列等于第 j 行第 i 列。 */
export function isSymmetric(m: Matrix): boolean {
  return m.every((row, i) => row.every((value, j) => Math.abs(value - (m[j]?.[i] ?? NaN)) < 1e-12));
}
