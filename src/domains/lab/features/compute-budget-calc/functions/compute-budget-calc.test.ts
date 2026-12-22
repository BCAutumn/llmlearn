import { describe, expect, it } from 'vitest';
import { presetForCompute, runComputeEstimate } from './compute-budget-calc';

describe('compute-budget-calc 算力与训练天数核算', () => {
  it('Llama 3 405B 在 8K 序列长度下 6ND 约 3.8e25，拉长到 128K 时注意力占比飙升过半', () => {
    const p405 = presetForCompute('llama3-405b');
    const at8k = runComputeEstimate(p405, 8192, 16_384, 41);
    const at128k = runComputeEstimate(p405, 131_072, 16_384, 38);
    expect(at8k.projectionFlops).toBeCloseTo(3.8e25, -23);
    expect(at8k.attentionShare).toBeLessThan(0.15);
    expect(at128k.attentionShare).toBeGreaterThan(0.5);
    expect(at128k.wallClockDays).toBeGreaterThan(at8k.wallClockDays * 2);
  });
});
