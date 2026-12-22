import { describe, expect, it } from 'vitest';
import { compareNorms, describeNormComparison, NORM_PRESETS } from './norm-compare';

describe('LayerNorm 与 RMSNorm 对照', () => {
  const mixed = NORM_PRESETS[0].values;

  it('只放大不平移时，两种归一化输出变化都为 0', () => {
    const res = compareNorms(mixed, 10, 0);
    expect(res.lnMaxDiff).toBeLessThan(1e-10);
    expect(res.rmsMaxDiff).toBeLessThan(1e-10);
    expect(describeNormComparison(10, 0, res)).toContain('一动不动');
  });

  it('只平移不放大时，LayerNorm 不变，RMSNorm 改变', () => {
    const res = compareNorms(mixed, 1, 5);
    expect(res.lnMaxDiff).toBeLessThan(1e-10);
    expect(res.rmsMaxDiff).toBeGreaterThan(0.5);
    expect(describeNormComparison(1, 5, res)).toContain('没有减平均值');
  });

  it('全正向量向左平移到原点附近时，RMSNorm 输出跨度拉大且文案与事实一致', () => {
    const positive = NORM_PRESETS[1].values;
    const res = compareNorms(positive, 1, -3.5);
    expect(res.rmsSpan).toBeGreaterThan(res.rmsBaseSpan * 2);
    expect(describeNormComparison(1, -3.5, res)).toContain('拉大');
  });

  it('预设向量均非空且长度一致', () => {
    for (const preset of NORM_PRESETS) {
      expect(preset.values.length).toBe(6);
    }
  });
});
