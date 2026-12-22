import { describe, expect, it } from 'vitest';
import { budgetPresetByKey, evaluateAllocation, sampleIsoflopCurve } from './scaling-law-explorer';

describe('scaling-law-explorer IsoFLOP 曲线验证', () => {
  it('Chinchilla 预算下的 IsoFLOP 曲线呈先降后升的 U 形，最优点位于中间区间', () => {
    const preset = budgetPresetByKey('chinchilla');
    const pts = sampleIsoflopCurve(preset, 60);
    const first = pts[0];
    const last = pts[pts.length - 1];
    const optEval = evaluateAllocation(preset.computeFlops, Math.log10(72.2e9));
    expect(first !== undefined && last !== undefined).toBe(true);
    if (first !== undefined && last !== undefined) {
      expect(first.y).toBeGreaterThan(optEval.loss);
      expect(last.y).toBeGreaterThan(optEval.loss);
    }
    expect(optEval.deltaLoss).toBeLessThan(0.001);
  });
});
