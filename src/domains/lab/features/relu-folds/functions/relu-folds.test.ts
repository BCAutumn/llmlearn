import { describe, expect, it } from 'vitest';
import { evaluateFolds, fitFolds, maxError, TARGETS } from './relu-folds';

describe('ReLU 折线', () => {
  it('折线经过每个折点上的曲线值', () => {
    for (const target of Object.values(TARGETS)) {
      for (const k of [1, 3, 8]) {
        const folds = fitFolds(target, k);
        const [a, b] = target.domain;
        for (let j = 0; j <= k; j++) {
          const t = a + ((b - a) * j) / k;
          expect(evaluateFolds(folds, t)).toBeCloseTo(target.f(t), 9);
        }
      }
    }
  });

  it('k 个单元就有 k 个系数、k 个折点', () => {
    const folds = fitFolds(TARGETS.sine, 5);
    expect(folds.breakpoints).toHaveLength(5);
    expect(folds.coefficients).toHaveLength(5);
  });

  it('单元越多，误差越小：正弦曲线 k = 4 时约 0.21，k = 12 时约 0.03', () => {
    const errors = [2, 4, 8, 12, 16].map((k) => maxError(TARGETS.sine, fitFolds(TARGETS.sine, k)));
    errors.slice(1).forEach((e, i) => expect(e).toBeLessThan(errors[i] ?? 0));
    expect(Number((errors[1] ?? 0).toFixed(2))).toBe(0.21);
    expect(Number((errors[3] ?? 0).toFixed(2))).toBe(0.03);
  });

  it('单元数必须是正整数', () => {
    expect(() => fitFolds(TARGETS.sine, 0)).toThrow();
    expect(() => fitFolds(TARGETS.sine, 1.5)).toThrow();
  });
});
