import { describe, expect, it } from 'vitest';
import { evaluateBaselineUpdates, evaluatePpoSnapshot, getVramBills } from './ppo-policy-lab';

describe('ppo-policy-lab functions', () => {
  it('shows raw positive reward pushes bad reply upward, while baseline & RLOO invert it', () => {
    const raw = evaluateBaselineUpdates('raw');
    expect(raw.map((r) => r.direction)).toEqual(['up', 'up', 'up']);

    const mean = evaluateBaselineUpdates('mean');
    expect(mean.map((r) => r.weight)).toEqual([3, 0, -3]);
    expect(mean.map((r) => r.direction)).toEqual(['up', 'hold', 'down']);

    const rloo = evaluateBaselineUpdates('rloo');
    expect(rloo.map((r) => r.weight)).toEqual([4.5, 0, -4.5]);
    expect(rloo.map((r) => r.direction)).toEqual(['up', 'hold', 'down']);
  });

  it('activates PPO clipping and increases KL penalty as ratio drifts from 1', () => {
    const safe = evaluatePpoSnapshot(1.1, 2.0, 0.2, 0.02);
    expect(safe.clip.isClipped).toBe(false);
    expect(safe.clip.effectiveSlope).toBe(2.0);

    const clipped = evaluatePpoSnapshot(1.5, 2.0, 0.2, 0.02);
    expect(clipped.clip.isClipped).toBe(true);
    expect(clipped.clip.effectiveSlope).toBe(0);
    expect(clipped.klPenalty).toBeGreaterThan(safe.klPenalty);
  });

  it('computes 70B PPO vs RLOO vs DPO vs SimPO VRAM savings accurately', () => {
    const bills = getVramBills('70B', 'same');
    const ppo = bills.find((b) => b.key === 'ppo');
    const rloo = bills.find((b) => b.key === 'rloo');
    expect(ppo?.minH100Cards).toBe(30);
    expect(rloo?.minH100Cards).toBe(17);

    // InstructGPT 配置（6B RM + 由 6B RM 初始化的 6B Critic）：
    // 70B 相比同尺寸（2346.93 GiB）共省去 64B*16B（Critic 953.67 GiB）+ 64B*2B（RM 119.21 GiB）≈ 1072.88 GiB
    const smallRmPpo = getVramBills('70B', 'small-6b').find((b) => b.key === 'ppo');
    expect((ppo?.totalGiB ?? 0) - (smallRmPpo?.totalGiB ?? 0)).toBeCloseTo(1072.883, 1);
    expect(smallRmPpo?.totalGiB).toBeCloseTo(1274.05, 1);
  });
});
