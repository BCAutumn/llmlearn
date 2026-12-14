/**
 * 用 k 个 ReLU 单元拼一条折线，去贴一条曲线。
 * 把区间 [a, b] 等分成 k 段，折点 t₀ = a, t₁, …, t_k = b。在每个折点上取曲线的值，连成折线：
 *   g(x) = f(t₀) + Σⱼ cⱼ · ReLU(x − tⱼ)，j = 0 … k − 1
 * 第 j 个单元从 tⱼ 开始起作用，cⱼ 是折线在 tⱼ 处斜率的变化量（第 0 段之前斜率当作 0）。
 * 这正是一个输入 1 维、中间 k 维、输出 1 维的前馈网络：W₁ 全是 1，b₁ = −tⱼ，W₂ = cⱼ，b₂ = f(t₀)。
 * 这里的折点和系数是直接算出来的，不是训练出来的；训练出来的网络会把折点挪到曲线弯得厉害的地方。
 */

export interface Target {
  readonly label: string;
  readonly f: (x: number) => number;
  readonly domain: readonly [number, number];
  /** 画图时纵轴的范围 */
  readonly range: readonly [number, number];
}

export const TARGETS = {
  sine: { label: '正弦曲线', f: Math.sin, domain: [-Math.PI, Math.PI], range: [-1.4, 1.4] },
  bell: {
    label: '钟形曲线',
    f: (x: number) => Math.exp(-x * x),
    domain: [-3, 3],
    range: [-0.35, 1.25],
  },
} as const satisfies Record<string, Target>;

export type TargetKey = keyof typeof TARGETS;

export interface Folds {
  /** 每个单元开始起作用的位置 tⱼ，共 k 个 */
  readonly breakpoints: number[];
  /** 每个单元的系数 cⱼ */
  readonly coefficients: number[];
  /** 常数项 f(t₀) */
  readonly constant: number;
}

export function fitFolds(target: Target, k: number): Folds {
  if (!Number.isInteger(k) || k < 1) throw new Error(`单元数必须是正整数：${k}`);
  const [a, b] = target.domain;
  const step = (b - a) / k;
  const knots = Array.from({ length: k + 1 }, (_, j) => a + j * step);
  const values = knots.map((t) => target.f(t));
  const slopes = Array.from(
    { length: k },
    (_, j) => ((values[j + 1] ?? 0) - (values[j] ?? 0)) / step,
  );
  return {
    breakpoints: knots.slice(0, k),
    coefficients: slopes.map((s, j) => s - (j === 0 ? 0 : (slopes[j - 1] ?? 0))),
    constant: values[0] ?? 0,
  };
}

export function evaluateFolds(folds: Folds, x: number): number {
  return folds.breakpoints.reduce(
    (sum, t, j) => sum + (folds.coefficients[j] ?? 0) * Math.max(0, x - t),
    folds.constant,
  );
}

/** 在区间上密集取点，求折线和曲线最大相差多少。 */
export function maxError(target: Target, folds: Folds, samples = 2001): number {
  const [a, b] = target.domain;
  let worst = 0;
  for (let s = 0; s < samples; s++) {
    const x = a + ((b - a) * s) / (samples - 1);
    worst = Math.max(worst, Math.abs(evaluateFolds(folds, x) - target.f(x)));
  }
  return worst;
}
