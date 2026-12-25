import { describe, expect, it } from 'vitest';
import {
  buildCountsFromExpert0,
  evaluateCapacityScenario,
  runStrategyComparison,
} from './load-balance-lab';

describe('6.3 负载均衡与容量因子交互逻辑', () => {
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

  it('动态偏置策略在仿真终点同时实现低最大负载与最低主损失', () => {
    const { allFinal } = runStrategyComparison('bias-free');
    const none = allFinal.find((s) => s.key === 'none');
    const strong = allFinal.find((s) => s.key === 'aux-too-strong');
    const bias = allFinal.find((s) => s.key === 'bias-free');
    expect(none && strong && bias).toBeTruthy();
    if (!none || !strong || !bias) return;
    expect(none.finalMaxLoad).toBeGreaterThan(0.7);
    expect(bias.finalMaxLoad).toBeLessThan(0.32);
    expect(bias.finalLmLoss).toBeLessThan(strong.finalLmLoss);
  });
});
