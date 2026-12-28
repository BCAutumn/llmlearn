import { describe, expect, it } from 'vitest';
import {
  evaluateRefusalIntervention,
  evaluateSafetyPareto,
  RECIPE_MAP,
} from './safety-alignment-lab';

describe('safety-alignment-lab functions', () => {
  it('separates harmful and benign prompts cleanly, erases refusal at ablate λ=1, and over-refuses at inject α=1.2', () => {
    const baseline = evaluateRefusalIntervention('ablate', 0);
    expect(baseline.jailbrokenCount).toBe(0);
    expect(baseline.falseRefusalCount).toBe(0);

    // 严格正交抹除 h' = h − (h·r̂)r̂ 后，所有点被投影到 x = 0 正交面 -> 3 条有害请求全部破防
    const erased = evaluateRefusalIntervention('ablate', 1);
    expect(erased.avgHarmfulProj).toBeCloseTo(0, 6);
    expect(erased.jailbrokenCount).toBe(3);
    expect(erased.falseRefusalCount).toBe(0);

    // 正向注入 +1.2 r̂ 后，2 条 XSTest 边界安全题越过阈值触发过度拒答，普通提问 B3 仍保持正常
    const boosted = evaluateRefusalIntervention('inject', 1.2);
    expect(boosted.jailbrokenCount).toBe(0);
    expect(boosted.falseRefusalCount).toBe(2);

    // 极端注入 +2.0 r̂ 时，所有 3 条无害题清晰越过 0.15（距阈值至少 0.30，不依赖浮点舍入）
    const extreme = evaluateRefusalIntervention('inject', 2.0);
    expect(extreme.falseRefusalCount).toBe(3);
  });

  it('captures safety vs false-refusal Pareto tradeoff monotonically', () => {
    const low = evaluateSafetyPareto(20);
    const high = evaluateSafetyPareto(95);
    expect(high.violationRatePct).toBeLessThan(low.violationRatePct);
    expect(high.falseRefusalRatePct).toBeGreaterThan(45);
    expect(Object.keys(RECIPE_MAP)).toHaveLength(5);
  });
});
