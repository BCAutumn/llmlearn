import { describe, expect, it } from 'vitest';
import { evaluateDoc, SAMPLE_WEB_DOCS, summarizeDecisions } from './quality-filter-playground';

describe('quality-filter-playground 筛选规则验证', () => {
  it('C4 规则会误杀代码与现代诗，但放过语法工整的 SEO 水文', () => {
    const s = summarizeDecisions('c4', 3.0);
    expect(s.falseDrops).toBe(2);
    expect(s.leakedNoise).toBe(1);
    const seo = SAMPLE_WEB_DOCS.find((d) => d.key === 'seo-spam');
    expect(seo !== undefined && evaluateDoc(seo, 'c4', 3.0).kept).toBe(true);
  });

  it('Gopher 规则保住 4 篇好样本，但仍漏过 SEO 水文', () => {
    const s = summarizeDecisions('gopher', 3.0);
    expect(s.falseDrops).toBe(0);
    expect(s.leakedNoise).toBe(1);
  });

  it('教育分类器阈值 3.0 时拦住全部噪声，但也淘汰非教材类的现代诗', () => {
    const s = summarizeDecisions('edu', 3.0);
    expect(s.leakedNoise).toBe(0);
    expect(s.keptValuable).toBe(3);
    expect(s.falseDrops).toBe(1);
  });
});
