import { describe, expect, it } from 'vitest';
import { REAL_MODELS } from '../../../shared/model-specs/dense-models';
import { breakdownFor, describeModelBreakdown, formatParamsZh } from './param-breakdown';

describe('真实模型参数拆解展示', () => {
  it('中文参数格式化清晰合理', () => {
    expect(formatParamsZh(8_030_261_248)).toBe('80.3 亿');
    expect(formatParamsZh(70_553_706_496)).toBe('706 亿');
    expect(formatParamsZh(266_240)).toBe('26.6 万');
  });

  it('每个预设模型的四块占比之和严格等于 100%', () => {
    for (const model of REAL_MODELS) {
      const { spec, parts } = breakdownFor(model.key);
      expect(parts.embedding + parts.attention + parts.ffn + parts.normAndBias).toBe(parts.total);
      expect(describeModelBreakdown(spec, parts)).toContain(spec.label);
    }
  });
});
