import { describe, expect, it } from 'vitest';
import {
  buildCountsFromExpert0,
  evaluateCapacityScenario,
  LOAD_PRESETS,
  runStrategyComparison,
} from './load-balance-lab';

describe('6.4 负载均衡与容量因子交互逻辑', () => {
  it('buildCountsFromExpert0 始终保持总词元数为 100', () => {
    for (const c0 of [25, 40, 65, 88]) {
      const counts = buildCountsFromExpert0(c0);
      expect(counts[0] + counts[1] + counts[2] + counts[3]).toBe(100);
    }
  });

  it('严重坍缩在 CF=1.25 下丢弃 56 个词元且含平滑不均衡度约 2.91', () => {
    const res = evaluateCapacityScenario([88, 6, 4, 2], 0.01, 1.25);
    expect(res.expertCapacity).toBe(32);
    expect(res.totalDropped).toBe(56);
    expect(res.imbalanceIndex).toBeCloseTo(2.91, 2);
  });

  it('f ≠ P 手算反例（2 专家 4 词元）算出 E·ΣfᵢPᵢ = 0.885 < 1.00', () => {
    const preset = LOAD_PRESETS.find((p) => p.key === 'mismatch-counterexample');
    expect(preset).toBeDefined();
    if (!preset) return;
    const res = evaluateCapacityScenario(preset.counts, 0.01, 1.0, preset.explicitMeanProbs);
    expect(res.fractions).toEqual([0.75, 0.25]);
    expect(res.meanProbs[0]).toBeCloseTo(0.385, 6);
    expect(res.meanProbs[1]).toBeCloseTo(0.615, 6);
    expect(res.imbalanceIndex).toBeCloseTo(0.885, 6);
    expect(res.imbalanceIndex).toBeLessThan(1.0);
  });

  it('机制示意仿真中无均衡发生明显坍缩，而均衡策略可将最大负载压回 25% 附近', () => {
    const { allFinal } = runStrategyComparison('bias-free');
    const none = allFinal.find((s) => s.key === 'none');
    const balanced = allFinal.find((s) => s.key === 'aux-balanced');
    const bias = allFinal.find((s) => s.key === 'bias-free');
    expect(none && balanced && bias).toBeTruthy();
    if (!none || !balanced || !bias) return;
    expect(none.finalMaxLoad).toBeGreaterThan(0.7);
    expect(balanced.finalMaxLoad).toBeLessThan(0.4);
    expect(bias.finalMaxLoad).toBeLessThan(0.32);
  });
});
