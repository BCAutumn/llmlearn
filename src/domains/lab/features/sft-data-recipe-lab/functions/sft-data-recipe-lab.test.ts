import { describe, expect, it } from 'vitest';
import {
  buildPassAtKCurve,
  evaluateRejectionDemo,
  formatSampleCount,
  getRecipeByKey,
} from './sft-data-recipe-lab';

describe('sft-data-recipe-lab 逻辑测试', () => {
  it('里程碑配方读数准确，包含 Tülu 3 的 939,344 条', () => {
    const tulu = getRecipeByKey('tulu3');
    expect(tulu.sampleCount).toBe(939_344);
    expect(formatSampleCount(1_000)).toBe('1K 条');
    expect(formatSampleCount(1_500_000)).toBe('1.5M 条');
  });

  it('拒绝采样 pass@K 随 K 单调递增，且有验证筛选在低噪声下明显优于纯模仿推理分', () => {
    const curve = buildPassAtKCurve(0.2);
    expect(curve).toHaveLength(32);
    expect(curve[0]?.y).toBeCloseTo(20, 1);
    expect(curve[15]?.y).toBeCloseTo((1 - 0.8 ** 16) * 100, 1);

    const res = evaluateRejectionDemo(20, 16, 10);
    expect(res.unverifiedStyleScore).toBeGreaterThan(res.unverifiedReasoningScore + 25);
    expect(res.verifiedReasoningScore).toBeGreaterThan(res.unverifiedReasoningScore + 30);
  });
});
