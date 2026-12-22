import { describe, expect, it } from 'vitest';
import { distributionStats, simulateCollapseEnsemble, TRUE_BIN_PROBS } from './model-collapse';

describe('model-collapse 有限样本重采样仿真', () => {
  it('真实钟形分布概率和为 1，且尾部占比约在 10%–20% 之间', () => {
    const sum = TRUE_BIN_PROBS.reduce((a, b) => a + b, 0);
    expect(sum).toBeCloseTo(1, 6);
    const stats = distributionStats(TRUE_BIN_PROBS);
    expect(stats.tailMass).toBeGreaterThan(0.1);
    expect(stats.tailMass).toBeLessThan(0.25);
    expect(stats.aliveBins).toBe(11);
  });

  it('同一实验编号下，纯替代与累积模式共享完全相同的第 0 代真实初始样本', () => {
    const replaced = simulateCollapseEnsemble('replace', 40, 12, 200, 20240719, 2);
    const accumulated = simulateCollapseEnsemble('accumulate', 40, 12, 200, 20240719, 2);
    expect(replaced[0]?.sampleProbs).toEqual(accumulated[0]?.sampleProbs);
  });

  it('200 次试验平均下：纯替代递归方差、存活分箱与尾部存活率显著衰减，累积模式保持稳定有界', () => {
    const replaced = simulateCollapseEnsemble('replace', 30, 12);
    const accumulated = simulateCollapseEnsemble('accumulate', 30, 12);
    const lastReplace = replaced[replaced.length - 1];
    const lastAccum = accumulated[accumulated.length - 1];
    expect(lastReplace !== undefined && lastAccum !== undefined).toBe(true);
    if (lastReplace !== undefined && lastAccum !== undefined) {
      expect(lastReplace.avgVarianceRatio).toBeLessThan(0.75);
      expect(lastAccum.avgVarianceRatio).toBeGreaterThan(0.85);
      expect(lastReplace.avgAliveBins).toBeLessThan(lastAccum.avgAliveBins - 2);
      expect(lastReplace.tailSurvivalRate).toBeLessThan(lastAccum.tailSurvivalRate);
    }
  });
});
