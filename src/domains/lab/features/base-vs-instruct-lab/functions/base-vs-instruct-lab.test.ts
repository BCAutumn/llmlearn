import { describe, expect, it } from 'vitest';
import { getBehaviorCase, getRegimeStats, getToyLossSummary } from './base-vs-instruct-lab';

describe('base-vs-instruct-lab 逻辑测试', () => {
  it('手算例损失掩码与全序列损失读数准确闭合', () => {
    const summary = getToyLossSummary();
    expect(summary.maskedLoss).toBeCloseTo(0.367, 3);
    expect(summary.fullLoss).toBeCloseTo(1.121, 3);
    expect(summary.promptLossSharePct).toBeCloseTo(89.1, 1);
  });

  it('长指令极短回复（20:1）在仅助手掩码下有效监督词元不足 5%', () => {
    const shortAns = getRegimeStats('long-inst-short-ans');
    expect(shortAns.instToRespRatio).toBe(20);
    expect(shortAns.supervisedSharePct).toBeCloseTo(4.76, 1);
    expect(getBehaviorCase('json').instructAnswer).toContain('成都');
  });
});
