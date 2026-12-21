/**
 * 均方根归一化（Zhang & Sennrich，2019）：省去减平均值的步骤，只除以向量的均方根，
 *   RMSNorm(x) = γ ⊙ (x / RMS(x))，其中 RMS(x) = √((1/d) ∑ x_i²)。
 * 与 layer-norm.ts 保持同样约定：不额外加 ε，全 0 向量单独按 0 处理，方便和手算对照。
 */

export interface RmsNormSteps {
  /** 均方根 √(mean(x_i²)) */
  readonly rms: number;
  /** x / RMS(x) */
  readonly normalized: number[];
  /** γ ⊙ (x / RMS(x)) */
  readonly output: number[];
}

export function rootMeanSquare(x: readonly number[]): number {
  if (x.length === 0) return 0;
  let sumSq = 0;
  for (const v of x) sumSq += v * v;
  return Math.sqrt(sumSq / x.length);
}

export function rmsNormSteps(
  x: readonly number[],
  gamma: readonly number[] | number = 1,
): RmsNormSteps {
  const r = rootMeanSquare(x);
  const normalized = x.map((v) => (r === 0 ? 0 : v / r));
  const pick = (p: readonly number[] | number, i: number) =>
    typeof p === 'number' ? p : (p[i] ?? Number.NaN);
  const output = normalized.map((v, i) => pick(gamma, i) * v);
  return { rms: r, normalized, output };
}

export function rmsNorm(x: readonly number[], gamma: readonly number[] | number = 1): number[] {
  return rmsNormSteps(x, gamma).output;
}
