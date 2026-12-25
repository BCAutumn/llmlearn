import { describe, expect, it } from 'vitest';
import {
  budgetPresetByKey,
  evaluateAllocation,
  evaluateFixedModelData,
  fixedModelByKey,
  sampleFixedModelCurve,
  sampleIsoflopCurve,
} from './scaling-law-explorer';

describe('scaling-law-explorer IsoFLOP 与固定模型曲线验证', () => {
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

  it('固定 8B 模型时，验证损失随训练词元量 D 严格单调下降（160B 不是停训点）', () => {
    const m8b = fixedModelByKey('8b');
    const curve = sampleFixedModelCurve(m8b, 40);
    for (let i = 1; i < curve.length; i++) {
      const prev = curve[i - 1];
      const curr = curve[i];
      if (prev && curr) expect(curr.y).toBeLessThan(prev.y);
    }
    const at160b = evaluateFixedModelData(m8b, Math.log10(160e9));
    const at15t = evaluateFixedModelData(m8b, Math.log10(15e12));
    expect(at160b.gainVs20x).toBeCloseTo(0, 5);
    expect(at15t.loss).toBeLessThan(at160b.loss);
    expect(at15t.gainVs20x).toBeGreaterThan(0.1);
  });
});
