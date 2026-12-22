import { describe, expect, it } from 'vitest';
import {
  describeFilterSummary,
  evaluateDoc,
  SAMPLE_WEB_DOCS,
  summarizeDecisions,
} from './quality-filter-playground';

describe('quality-filter-playground 筛选规则与精确率/召回率验证', () => {
  it('C4 规则误杀代码与现代诗，漏进 SEO 水文与事实错误的教材腔页', () => {
    const s = summarizeDecisions('c4', 3.0);
    expect(s.falseDrops).toBe(2);
    expect(s.leakedNoise).toBe(2);
    expect(s.precision).toBeCloseTo(3 / 5, 6);
    expect(s.recall).toBeCloseTo(3 / 5, 6);
    const seo = SAMPLE_WEB_DOCS.find((d) => d.key === 'seo-spam');
    expect(seo !== undefined && evaluateDoc(seo, 'c4', 3.0).kept).toBe(true);
  });

  it('Gopher 规则召回率为 100%，但仍放过 2 篇格式工整的噪声/错误样本', () => {
    const s = summarizeDecisions('gopher', 3.0);
    expect(s.falseDrops).toBe(0);
    expect(s.recall).toBe(1);
    expect(s.leakedNoise).toBe(2);
    expect(s.precision).toBeCloseTo(5 / 7, 6);
  });

  it('教育分类器分数存在重叠：3.0 分时仍漏进 3.6 分的错误教材腔页，且淘汰了现代诗与排障帖', () => {
    const s = summarizeDecisions('edu', 3.0);
    expect(s.leakedNoise).toBe(1);
    expect(s.keptValuable).toBe(3);
    expect(s.falseDrops).toBe(2);
    const textAt4 = describeFilterSummary('edu', 4.0, summarizeDecisions('edu', 4.0));
    expect(textAt4).not.toContain('编程教程');
    expect(textAt4).toContain('科普问答');
  });
});
