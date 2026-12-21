import { describe, expect, it } from 'vitest';
import { describeGqa, GQA_OPTIONS, gqaMetrics, kvGroupOf, QUERY_HEADS } from './gqa-grouping';

describe('MHA / GQA / MQA 分组计算', () => {
  it('8 个查询头下，KV 缓存与投影参数比例计算正确', () => {
    expect(gqaMetrics(8).kvCacheRatio).toBe(1);
    expect(gqaMetrics(8).attnParamRatio).toBe(1);

    expect(gqaMetrics(4).kvCacheRatio).toBe(0.5);
    expect(gqaMetrics(4).attnParamRatio).toBe(0.75);

    expect(gqaMetrics(2).kvCacheRatio).toBe(0.25);
    expect(gqaMetrics(2).attnParamRatio).toBe(0.625);

    expect(gqaMetrics(1).kvCacheRatio).toBe(0.125);
    expect(gqaMetrics(1).attnParamRatio).toBe(0.5625);
  });

  it('每个查询头正确映射到对应的 KV 组', () => {
    // GQA-2：0..3 -> 0，4..7 -> 1
    const groups = Array.from({ length: QUERY_HEADS }, (_, i) => kvGroupOf(i, 2));
    expect(groups).toEqual([0, 0, 0, 0, 1, 1, 1, 1]);
  });

  it('每种模式的读数都清晰可读', () => {
    for (const option of GQA_OPTIONS) {
      expect(describeGqa(option).length).toBeGreaterThan(20);
    }
  });
});
