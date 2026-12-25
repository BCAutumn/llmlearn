import { describe, expect, it } from 'vitest';
import { formatParamsShort, runRealLoraComparison, runToyLoraDemo } from './lora-rank-lab';

describe('lora-rank-lab 逻辑测试', () => {
  it('4×4 手算：标准 B=0 初始化保证第 0 步 ΔW=0 且梯度存活，双零初始化死锁', () => {
    const ok = runToyLoraDemo(1, 'b-zero-a-gauss');
    const dead = runToyLoraDemo(1, 'both-zero');
    expect(ok.loraParams).toBe(8);
    expect(ok.gradientAlive).toBe(true);
    expect(ok.yMerged).toEqual(ok.yBase);
    expect(dead.gradientAlive).toBe(false);
    expect(dead.gradNormA).toBe(0);
    expect(dead.gradNormB).toBe(0);
  });

  it('真实大模型 LoRA 账单与 GPT-3 175B / Llama 3 8B 精确吻合', () => {
    const gpt3 = runRealLoraComparison('gpt3-175b', 4, 'qv');
    expect(formatParamsShort(gpt3.active.trainableParams)).toBe('18.87M');
    expect(gpt3.active.adapterMiB).toBeCloseTo(36.0, 1);

    const llama8b = runRealLoraComparison('llama3-8b', 16, 'all-linear');
    expect(formatParamsShort(llama8b.active.trainableParams)).toBe('41.94M');
    expect(llama8b.active.trainableSharePct).toBeCloseTo(0.522, 2);
  });
});
