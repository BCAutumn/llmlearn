import { describe, expect, it } from 'vitest';
import { softmax } from './softmax';

// 教材正文里的表格是手写的数字，这里用代码重算一遍，保证书里印的数和公式一致。
const percents = (values: number[]) => values.map((v) => Number((v * 100).toFixed(1)));

describe('softmax 与教材表格一致', () => {
  it('z = (2, 1, 0) 时权重为 66.5%、24.5%、9.0%', () => {
    expect(percents(softmax([2, 1, 0]))).toEqual([66.5, 24.5, 9.0]);
  });

  it('温度表：τ = 0.5、1、2 三行', () => {
    expect(percents(softmax([2, 1, 0], 0.5))).toEqual([86.7, 11.7, 1.6]);
    expect(percents(softmax([2, 1, 0], 1))).toEqual([66.5, 24.5, 9.0]);
    expect(percents(softmax([2, 1, 0], 2))).toEqual([50.6, 30.7, 18.6]);
  });

  it('所有分数加上同一个数，权重不变（“只看差距”）', () => {
    const base = softmax([2, -1, 0.5]);
    softmax([7, 4, 5.5]).forEach((w, i) => expect(w).toBeCloseTo(base[i] ?? Number.NaN, 12));
  });

  it('分数很大时不会溢出成 NaN', () => {
    const weights = softmax([1000, 999]);
    expect(weights.every(Number.isFinite)).toBe(true);
    expect(weights.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
  });
});
