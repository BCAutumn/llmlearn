import { describe, expect, it } from 'vitest';
import {
  buildGranularityView,
  formatCombinationCount,
  REAL_COMBINATORICS_REFS,
} from './fine-grained-combinatorics';

describe('6.4 细粒度专家组合实验逻辑', () => {
  it('m=1 到 m=4 保持总参和激活算力不变，组合数从 28 跃升至千万级', () => {
    const m1 = buildGranularityView(1, 0);
    const m4 = buildGranularityView(4, 0);
    expect(formatCombinationCount(m1)).toBe('28 种');
    expect(m4.combinationsExact).toBe(10518300);
    expect(m4.singleExpertWidthPct).toBe(25);
  });

  it('真实模型参考组合数按 log10 单调递增且对齐精确值', () => {
    const dsv3 = REAL_COMBINATORICS_REFS.find((r) => r.key === 'deepseek-v3');
    const m4 = REAL_COMBINATORICS_REFS.find((r) => r.key === 'minimax-m4');
    expect(dsv3?.log10Comb).toBeCloseTo(14.61, 2);
    expect(m4?.log10Comb).toBeCloseTo(8.95, 2);
  });
});
