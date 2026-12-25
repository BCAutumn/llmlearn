import { describe, expect, it } from 'vitest';
import {
  buildTpWalkthroughSteps,
  CLUSTER_PRESETS,
  clusterModelByKey,
  COLLECTIVE_COMM_STEPS,
  evaluateClusterPlan,
} from './parallelism-explorer';

describe('parallelism-explorer 逻辑', () => {
  it('8 卡跑 8B 从基线 DP 切到 ZeRO-3 后静态显存精确缩小 8 倍', () => {
    const dpPreset = CLUSTER_PRESETS[0];
    const z3Preset = CLUSTER_PRESETS[1];
    const dpRes = evaluateClusterPlan(
      clusterModelByKey(dpPreset.modelKey),
      dpPreset.zeroStage,
      dpPreset.tp,
      dpPreset.cp,
      dpPreset.pp,
      dpPreset.dp,
    );
    const z3Res = evaluateClusterPlan(
      clusterModelByKey(z3Preset.modelKey),
      z3Preset.zeroStage,
      z3Preset.tp,
      z3Preset.cp,
      z3Preset.pp,
      z3Preset.dp,
    );

    expect(dpRes.totalStaticGiB).toBeGreaterThan(80);
    expect(z3Res.totalStaticGiB).toBeCloseTo(dpRes.totalStaticGiB / 8, 2);
    expect(z3Res.dpCommMultiplier).toBe(3);

    // 回归校验：70b-3d 预设的文案数值与实时计算结果严格一致（22.6 GiB）
    const p70 = CLUSTER_PRESETS.find((p) => p.key === '70b-3d');
    expect(p70).toBeDefined();
    if (p70) {
      const r70 = evaluateClusterPlan(
        clusterModelByKey(p70.modelKey),
        p70.zeroStage,
        p70.tp,
        p70.cp,
        p70.pp,
        p70.dp,
      );
      expect(r70.totalStaticGiB).toBeCloseTo(22.59, 1);
      expect(p70.note).toContain('22.6 GiB');
    }
  });

  it('Llama 3 405B 预设总 GPU 数均为 16,384 且 TP 不跨节点', () => {
    for (const key of ['405b-8k', '405b-128k']) {
      const preset = CLUSTER_PRESETS.find((p) => p.key === key);
      expect(preset).toBeDefined();
      if (!preset) continue;
      const res = evaluateClusterPlan(
        clusterModelByKey(preset.modelKey),
        preset.zeroStage,
        preset.tp,
        preset.cp,
        preset.pp,
        preset.dp,
      );
      expect(res.totalGpus).toBe(16_384);
      expect(res.tpExceedsNode).toBe(false);
      expect(res.totalStaticGiB).toBeLessThan(10);
    }
  });

  it('张量并行 4 步手算演示末步输出 [5, 4]', () => {
    const steps = buildTpWalkthroughSteps();
    expect(steps).toHaveLength(4);
    expect(steps[3].summary).toContain('[5, 4]');
  });

  it('4 卡集合通信 3 步手算演示包含 All-Reduce [2,4,6,8]→5 与 Reduce-Scatter / All-Gather', () => {
    expect(COLLECTIVE_COMM_STEPS).toHaveLength(3);
    expect(COLLECTIVE_COMM_STEPS[0]?.summary).toContain('[2, 4, 6, 8]');
    expect(COLLECTIVE_COMM_STEPS[1]?.summary).toContain('[5, 4, 2, 4]');
  });
});
