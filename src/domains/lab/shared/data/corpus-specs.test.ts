import { describe, expect, it } from 'vitest';
import {
  C4_BLOCKLIST_REMOVAL_RATES,
  CORPUS_COMPOSITIONS,
  EPOCH_AI_HUMAN_TEXT_STOCK_T,
  FINEWEB_FUNNEL_STAGES,
  GPT3_MIX_TABLE,
  PRETRAINING_SCALE_HISTORY,
  RUNNING_CASE_LEDGER,
  humanReadingYears,
} from './corpus-specs';

describe('corpus-specs 真实语料数据校验', () => {
  it('各语料构成的占比之和应约等于 1', () => {
    for (const spec of CORPUS_COMPOSITIONS) {
      const sum = spec.slices.reduce((acc, s) => acc + s.share, 0);
      expect(sum).toBeCloseTo(1, 2);
    }
  });

  it('规模演变区分训练消费量与开源语料库存，FineWeb 漏斗逐级递减', () => {
    const trainingEntries = PRETRAINING_SCALE_HISTORY.filter((e) => e.kind === 'training');
    const datasetEntries = PRETRAINING_SCALE_HISTORY.filter((e) => e.kind === 'dataset');
    expect(trainingEntries.length).toBeGreaterThanOrEqual(7);
    expect(datasetEntries.map((d) => d.key)).toEqual(['dolma', 'fineweb']);
    expect(EPOCH_AI_HUMAN_TEXT_STOCK_T.effectiveMedian).toBe(320);
    expect(EPOCH_AI_HUMAN_TEXT_STOCK_T.low95).toBe(65);
    expect(EPOCH_AI_HUMAN_TEXT_STOCK_T.high95).toBe(1700);
    for (let i = 1; i < FINEWEB_FUNNEL_STAGES.length; i++) {
      const prev = FINEWEB_FUNNEL_STAGES[i - 1];
      const curr = FINEWEB_FUNNEL_STAGES[i];
      expect(prev !== undefined && curr !== undefined && curr.tokensT < prev.tokensT).toBe(true);
    }
  });

  it('全章贯穿教学账单总词元为 1,000 万，采样权重和精确为 1', () => {
    const totalM = RUNNING_CASE_LEDGER.reduce((acc, row) => acc + row.cleanTokensM, 0);
    const totalW = RUNNING_CASE_LEDGER.reduce((acc, row) => acc + row.weight, 0);
    expect(totalM).toBeCloseTo(10, 6);
    expect(totalW).toBeCloseTo(1, 6);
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
