import { describe, expect, it } from 'vitest';
import { layerNorm, layerNormSteps } from './layer-norm';
import { mean, standardDeviation } from './random';

describe('层归一化', () => {
  it('输出的平均值是 0、标准差是 1（γ = 1，β = 0）', () => {
    const out = layerNorm([3, -1, 4, 1, -5, 9, 2, -6]);
    expect(mean(out)).toBeCloseTo(0, 12);
    expect(standardDeviation(out)).toBeCloseTo(1, 12);
  });

  it('手算的小例子：(1, 2, 3, 6) 的平均值 3、标准差 √3.5', () => {
    const steps = layerNormSteps([1, 2, 3, 6]);
    expect(steps.mean).toBe(3);
    expect(steps.std).toBeCloseTo(Math.sqrt(3.5), 12);
    expect(steps.centered).toEqual([-2, -1, 0, 3]);
    expect(steps.normalized.map((v) => Number(v.toFixed(2)))).toEqual([-1.07, -0.53, 0, 1.6]);
  });

  it('整体放大、整体平移都不改变结果', () => {
    const x = [0.5, -1.2, 2, 0.1, -0.7, 1.4];
    const base = layerNorm(x);
    for (const [scale, shift] of [
      [10, 0],
      [0.1, 0],
      [1, 5],
      [37, -12],
    ] as const) {
      const moved = layerNorm(x.map((v) => v * scale + shift));
      moved.forEach((v, i) => expect(v).toBeCloseTo(base[i] ?? Number.NaN, 9));
    }
  });

  it('γ、β 决定最后的标准差和平均值', () => {
    const out = layerNorm([1, 4, 2, 7], 2, 0.5);
    expect(mean(out)).toBeCloseTo(0.5, 12);
    expect(standardDeviation(out)).toBeCloseTo(2, 12);
  });

  it('γ、β 也可以逐个分量给', () => {
    const out = layerNorm([1, 3], [1, 2], [0, 10]);
    expect(out).toEqual([-1, 12]);
  });

  it('所有分量都相等时，结果就是 β', () => {
    expect(layerNorm([4, 4, 4], 1, 0.3)).toEqual([0.3, 0.3, 0.3]);
  });
});
