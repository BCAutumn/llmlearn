import { describe, expect, it } from 'vitest';
import {
  C4_BLOCKLIST_REMOVAL_RATES,
  CORPUS_COMPOSITIONS,
  FINEWEB_FUNNEL_STAGES,
  GPT3_MIX_TABLE,
  PRETRAINING_SCALE_HISTORY,
  humanReadingYears,
} from './corpus-specs';

describe('corpus-specs 真实语料数据校验', () => {
  it('各语料构成的占比之和应约等于 1', () => {
    for (const spec of CORPUS_COMPOSITIONS) {
      const sum = spec.slices.reduce((acc, s) => acc + s.share, 0);
      expect(sum).toBeCloseTo(1, 2);
    }
  });

  it('规模演变按词元规模整体递增，FineWeb 漏斗逐级递减', () => {
    expect(PRETRAINING_SCALE_HISTORY[0].tokensT).toBe(0.3);
    expect(PRETRAINING_SCALE_HISTORY[PRETRAINING_SCALE_HISTORY.length - 1]?.tokensT).toBe(18);
    for (let i = 1; i < FINEWEB_FUNNEL_STAGES.length; i++) {
      const prev = FINEWEB_FUNNEL_STAGES[i - 1];
      const curr = FINEWEB_FUNNEL_STAGES[i];
      expect(prev !== undefined && curr !== undefined && curr.tokensT < prev.tokensT).toBe(true);
    }
  });

  it('Dodge 等（2021）C4 黑名单删除率中非裔英语约为白人主流英语的 6.8 倍', () => {
    const aae = C4_BLOCKLIST_REMOVAL_RATES[0].removedRatio;
    const wae = C4_BLOCKLIST_REMOVAL_RATES[3].removedRatio;
    expect(aae / wae).toBeCloseTo(6.77, 2);
  });

  it('GPT-3 表 2.2 原始词元池与人类阅读年数估算正确', () => {
    const rawPoolB = GPT3_MIX_TABLE.reduce((acc, row) => acc + row.tokensB, 0);
    expect(rawPoolB).toBe(499);
    // 15T 词元，按每年读 500 万词元（约 50 本 10 万词元的书）算，约 300 万年
    expect(humanReadingYears(15)).toBe(3_000_000);
  });
});
