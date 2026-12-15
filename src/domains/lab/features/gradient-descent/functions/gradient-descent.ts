import type { Point } from '../../../../../design-system/viz/geometry';

/**
 * 一个只有两个参数的示意损失：L(w₁, w₂) = ½(0.1·w₁² + 10·w₂²)，最低点在原点。
 * 两个方向陡峭程度差 100 倍，像一道又窄又长的山谷：沿 w₂ 方向很陡，沿 w₁ 方向很平。
 * 真实模型的损失有几千万个参数，形状也不是这样规整的碗；这里只用来看学习率和优化器的行为。
 * 平面上 x 表示 w₁，y 表示 w₂。
 */
export const CURVATURE: Point = { x: 0.1, y: 10 };
export const START: Point = { x: -4, y: 1.5 };
export const MAX_STEPS = 50;

/** 论文 §5.3 用的 Adam 超参数。Adam 原论文的默认值是 β₂ = 0.999、ε = 10⁻⁸。 */
export const PAPER_ADAM = { beta1: 0.9, beta2: 0.98, epsilon: 1e-9 } as const;

export type Optimizer = 'sgd' | 'adam';

export function bowlLoss(w: Point): number {
  return 0.5 * (CURVATURE.x * w.x * w.x + CURVATURE.y * w.y * w.y);
}

/** 梯度 = 两个偏导数 (∂L/∂w₁, ∂L/∂w₂) = (0.1·w₁, 10·w₂)。 */
export function bowlGradient(w: Point): Point {
  return { x: CURVATURE.x * w.x, y: CURVATURE.y * w.y };
}

/**
 * 从 START 出发走 steps 步，返回经过的每个点（第 0 个是起点）。
 *
 * 梯度下降：w ← w − η·g。
 * Adam（Kingma 与 Ba 2014，算法 1）：m、v 分别是梯度和梯度平方的滑动平均，
 * 除以 1 − βᵗ 修正“从 0 起步”造成的偏小，再按 w ← w − α·m̂/(√v̂ + ε) 更新。
 * 每个参数各除各的 √v̂，所以梯度大的参数步子被压小，梯度小的参数步子被放大。
 */
export function descend(optimizer: Optimizer, learningRate: number, steps: number): Point[] {
  if (!(learningRate > 0)) throw new Error(`学习率必须大于 0，收到 ${learningRate}`);
  if (!Number.isInteger(steps) || steps < 0) throw new Error(`步数必须是非负整数，收到 ${steps}`);
  const path: Point[] = [START];
  let w = START;
  let m: Point = { x: 0, y: 0 };
  let v: Point = { x: 0, y: 0 };
  const { beta1, beta2, epsilon } = PAPER_ADAM;
  for (let t = 1; t <= steps; t++) {
    const g = bowlGradient(w);
    if (optimizer === 'sgd') {
      w = { x: w.x - learningRate * g.x, y: w.y - learningRate * g.y };
    } else {
      m = { x: beta1 * m.x + (1 - beta1) * g.x, y: beta1 * m.y + (1 - beta1) * g.y };
      v = { x: beta2 * v.x + (1 - beta2) * g.x ** 2, y: beta2 * v.y + (1 - beta2) * g.y ** 2 };
      const step = (mi: number, vi: number) => {
        const mHat = mi / (1 - beta1 ** t);
        const vHat = vi / (1 - beta2 ** t);
        return (learningRate * mHat) / (Math.sqrt(vHat) + epsilon);
      };
      w = { x: w.x - step(m.x, v.x), y: w.y - step(m.y, v.y) };
    }
    path.push(w);
  }
  return path;
}

/**
 * 梯度下降在这个碗里每走一步，各个方向离最低点的距离乘上 1 − η·曲率：
 * 绝对值小于 1 就越走越近；是负数就每步跨过谷底、来回摆；绝对值大于 1 就越摆越远。
 */
export function sgdFactors(learningRate: number): Point {
  return { x: 1 - learningRate * CURVATURE.x, y: 1 - learningRate * CURVATURE.y };
}
