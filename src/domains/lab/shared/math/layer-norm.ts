/**
 * 层归一化（Ba、Kiros、Hinton，2016）：对一个向量自己的各个分量求平均值 μ 和标准差 σ，
 *   LayerNorm(x) = γ ⊙ (x − μ) / σ + β
 * γ、β 是可学习的参数，长度和 x 相同；⊙ 是逐个分量相乘。
 * 论文公式里没有防止除以 0 的小常数，这里也不加：σ = 0（所有分量相等）时单独处理。
 */
import { mean, standardDeviation } from './random';

export interface LayerNormSteps {
  readonly mean: number;
  readonly std: number;
  /** x − μ */
  readonly centered: number[];
  /** (x − μ) / σ */
  readonly normalized: number[];
  /** γ ⊙ (x − μ) / σ + β */
  readonly output: number[];
}

export function layerNormSteps(
  x: readonly number[],
  gamma: readonly number[] | number = 1,
  beta: readonly number[] | number = 0,
): LayerNormSteps {
  const m = mean(x);
  const s = standardDeviation(x);
  const centered = x.map((v) => v - m);
  // 所有分量相等时，减去平均值后全是 0；把 0 / 0 当作 0，结果就是 β
  const normalized = centered.map((v) => (s === 0 ? 0 : v / s));
  const pick = (p: readonly number[] | number, i: number) =>
    typeof p === 'number' ? p : (p[i] ?? Number.NaN);
  const output = normalized.map((v, i) => pick(gamma, i) * v + pick(beta, i));
  return { mean: m, std: s, centered, normalized, output };
}

export function layerNorm(
  x: readonly number[],
  gamma: readonly number[] | number = 1,
  beta: readonly number[] | number = 0,
): number[] {
  return layerNormSteps(x, gamma, beta).output;
}
