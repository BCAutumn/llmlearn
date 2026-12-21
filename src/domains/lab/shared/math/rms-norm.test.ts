import { describe, expect, it } from 'vitest';
import { rmsNorm, rmsNormSteps, rootMeanSquare } from './rms-norm';

describe('RMSNorm', () => {
  it('与正文手算例子一致：x = (1, 2, 3, 6)', () => {
    // 平方平均 = (1 + 4 + 9 + 36) / 4 = 12.5，RMS = √12.5 ≈ 3.5355
    const steps = rmsNormSteps([1, 2, 3, 6]);
    expect(steps.rms).toBeCloseTo(Math.sqrt(12.5), 10);
    expect(steps.normalized[0]).toBeCloseTo(1 / Math.sqrt(12.5), 10);
    expect(steps.normalized[3]).toBeCloseTo(6 / Math.sqrt(12.5), 10);
    // 归一化后自身的 RMS 必为 1
    expect(rootMeanSquare(steps.normalized)).toBeCloseTo(1, 10);
  });

  it('满足正倍数的缩放不变性', () => {
    const base = [1, -2, 3, 4];
    const scaled = base.map((v) => v * 7.5);
    const a = rmsNorm(base);
    const b = rmsNorm(scaled);
    a.forEach((v, i) => expect(b[i]).toBeCloseTo(v, 10));
  });

  it('不满足平移不变性：每个分量同加常数后输出会变', () => {
    const base = [1, 2, 3, 6];
    const shifted = base.map((v) => v + 10);
    const a = rmsNorm(base);
    const b = rmsNorm(shifted);
    expect(Math.abs((a[0] ?? 0) - (b[0] ?? 0))).toBeGreaterThan(0.5);
  });

  it('全 0 向量不产生 NaN，输出全 0', () => {
    const steps = rmsNormSteps([0, 0, 0, 0]);
    expect(steps.rms).toBe(0);
    expect(steps.output).toEqual([0, 0, 0, 0]);
  });

  it('支持逐维缩放参数 γ', () => {
    const out = rmsNorm([3, 4], [2, 0.5]);
    const r = Math.sqrt(12.5);
    expect(out[0]).toBeCloseTo((2 * 3) / r, 10);
    expect(out[1]).toBeCloseTo((0.5 * 4) / r, 10);
  });
});
