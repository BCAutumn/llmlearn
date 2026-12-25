import { describe, expect, it } from 'vitest';
import { evaluatePackedSample, simulateTwoWordUpdates } from './training-step-walkthrough';

describe('5.2 单样本前向损失与一步参数更新逻辑', () => {
  it('开启跨文档屏蔽时：8 个输入词元产生 6 个有效目标，总损失 9 比特、均值 1.5 比特、困惑度约 2.83', () => {
    const res = evaluatePackedSample(true);
    expect(res.validTargets).toBe(6);
    expect(res.totalBits).toBeCloseTo(9, 6);
    expect(res.avgBits).toBeCloseTo(1.5, 6);
    expect(res.perplexity).toBeCloseTo(Math.SQRT2 * 2, 6);
    expect(res.perplexity).toBeCloseTo(2.8284, 3);
    // 位置 4（<eos> → 今天）和位置 8 被忽略
    expect(res.rows[3]?.active).toBe(false);
    expect(res.rows[7]?.active).toBe(false);
    // 文档 2 的位置 5（今天）开启文档隔离后只看得到“今天”，看不到文档 1 的“苹果”
    expect(res.rows[4]?.visibleTokens).toEqual(['今天']);
  });

  it('关闭跨文档屏蔽时：位置 4 产生额外 4 比特噪声损失，有效目标增至 7 个且困惑度上升', () => {
    const masked = evaluatePackedSample(true);
    const unmasked = evaluatePackedSample(false);
    expect(unmasked.validTargets).toBe(7);
    expect(unmasked.totalBits).toBeCloseTo(13, 6);
    expect(unmasked.avgBits).toBeGreaterThan(masked.avgBits);
    expect(unmasked.perplexity).toBeGreaterThan(masked.perplexity);
  });

  it('位置 2 两词输出层初始概率 0.25、梯度精确为 −0.75，一步梯度下降后正确词概率单调上升', () => {
    const hist = simulateTwoWordUpdates(0.5, 3);
    const s0 = hist[0];
    const s1 = hist[1];
    const s3 = hist[3];
    expect(s0 && s1 && s3).toBeTruthy();
    if (!s0 || !s1 || !s3) return;

    expect(s0.pTarget).toBeCloseTo(0.25, 6);
    expect(s0.lossBits).toBeCloseTo(2.0, 6);
    expect(s0.gradTarget).toBeCloseTo(-0.75, 6);
    expect(s0.gradOther).toBeCloseTo(0.75, 6);

    // 学习率 0.5 下更新一步：zTarget = 0 - 0.5*(-0.75) = 0.375，正确概率升至约 0.4137
    expect(s1.zTarget).toBeCloseTo(0.375, 6);
    expect(s1.pTarget).toBeCloseTo(0.4137, 3);
    expect(s1.lossBits).toBeLessThan(s0.lossBits);
    expect(s3.pTarget).toBeGreaterThan(s1.pTarget);
  });
});
