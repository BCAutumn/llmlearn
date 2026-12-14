/**
 * 注意力的三步：打分、归一化、加权求和。和 2.4 节正文的写法逐字对应：
 *   s_j = q · k_j，  w = softmax(s)，  输出 = Σ_j w_j v_j
 * 缩放（除以 √d_k）和掩码属于下一节，这里不做。
 */
import { dot, type Vector } from './linear-algebra';
import { softmax } from './softmax';

/** 一个查询对每个键各打一个分：s_j = q · k_j。 */
export function scoreAll(query: Vector, keys: readonly Vector[]): number[] {
  return keys.map((key) => dot(query, key));
}

/** 按权重把向量加起来：Σ_j w_j v_j。权重和向量的个数必须相同，所有向量的维度必须相同。 */
export function weightedSum(weights: readonly number[], vectors: readonly Vector[]): number[] {
  if (weights.length !== vectors.length) {
    throw new Error(`权重和向量的个数必须相同：${weights.length} ≠ ${vectors.length}`);
  }
  const size = vectors[0]?.length ?? 0;
  if (vectors.some((v) => v.length !== size)) throw new Error('加权求和要求所有向量维度相同');
  return Array.from({ length: size }, (_, d) =>
    vectors.reduce((sum, v, j) => sum + (weights[j] ?? 0) * (v[d] ?? 0), 0),
  );
}

/**
 * 硬查找的权重：分数最高的那一个得 1，其余得 0；并列时取第一个。
 * 它是 softmax 在分数无限放大时的极限，用来和“软查找”对照。
 */
export function hardWeights(scores: readonly number[]): number[] {
  if (scores.length === 0) return [];
  const best = scores.reduce(
    (bestIndex, s, i) => (s > (scores[bestIndex] ?? s) ? i : bestIndex),
    0,
  );
  return scores.map((_, i) => (i === best ? 1 : 0));
}

/** 一个查询的完整注意力：返回分数、权重和输出，方便插图逐步展示。 */
export function attend(
  query: Vector,
  keys: readonly Vector[],
  values: readonly Vector[],
  options: { readonly scale?: number; readonly hard?: boolean } = {},
): { scores: number[]; weights: number[]; output: number[] } {
  const scale = options.scale ?? 1;
  const scores = scoreAll(query, keys);
  const scaled = scores.map((s) => s * scale);
  const weights = options.hard === true ? hardWeights(scaled) : softmax(scaled);
  return { scores, weights, output: weightedSum(weights, values) };
}
