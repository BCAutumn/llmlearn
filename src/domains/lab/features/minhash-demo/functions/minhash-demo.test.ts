import { describe, expect, it } from 'vitest';
import {
  buildConvergenceSeries,
  MANUAL_PERMUTATIONS,
  SET_A,
  SET_B,
  TRUE_JACCARD,
} from './minhash-demo';

describe('minhash-demo 手算示例与收敛实验', () => {
  it('4 次手算示例里最靠前元素与匹配结果完全自洽', () => {
    const setA = new Set<string>(SET_A);
    const setB = new Set<string>(SET_B);
    let matches = 0;
    for (const row of MANUAL_PERMUTATIONS) {
      const firstA = row.order.find((x) => setA.has(x));
      const firstB = row.order.find((x) => setB.has(x));
      expect(row.firstA).toBe(firstA);
      expect(row.firstB).toBe(firstB);
      expect(row.matched).toBe(firstA === firstB);
      if (row.matched) matches++;
    }
    expect(matches / MANUAL_PERMUTATIONS.length).toBe(TRUE_JACCARD);
  });

  it('1,000 次随机排列后，估计值接近真实杰卡德相似度 0.50', () => {
    const { finalPoint } = buildConvergenceSeries(1000, 20240403);
    expect(finalPoint.trial).toBe(1000);
    expect(Math.abs(finalPoint.estimate - TRUE_JACCARD)).toBeLessThan(0.05);
  });
});
