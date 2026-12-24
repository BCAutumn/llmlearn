import { describe, expect, it } from 'vitest';
import { CLUSTER_SCENARIO_PRESETS, evaluateClusterScenario } from './cluster-fault-sim';

describe('cluster-fault-sim 逻辑', () => {
  it('16,384 卡下自动恢复保持约 90% 有效训练时间，人工慢恢复跌破 50%', () => {
    const auto = CLUSTER_SCENARIO_PRESETS[2];
    const manual = CLUSTER_SCENARIO_PRESETS[3];
    const autoRes = evaluateClusterScenario(
      auto.gpuPower,
      auto.checkpointIntervalMin,
      auto.recoveryTimeMin,
    );
    const manualRes = evaluateClusterScenario(
      manual.gpuPower,
      manual.checkpointIntervalMin,
      manual.recoveryTimeMin,
    );

    expect(autoRes.numGpus).toBe(16_384);
    expect(autoRes.result.mtbfHours).toBeCloseTo(3.1, 1);
    expect(autoRes.result.effectiveShare).toBeGreaterThan(0.88);
    expect(manualRes.result.effectiveShare).toBeLessThan(0.5);
  });
});
