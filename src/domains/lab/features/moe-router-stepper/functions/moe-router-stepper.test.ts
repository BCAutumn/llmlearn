import { describe, expect, it } from 'vitest';
import { runRouterDemo } from './moe-router-stepper';

describe('6.2 路由器步进手算逻辑', () => {
  it('默认输入 [1.0, 0.5] 在 Top-2 Mixtral 模式下选出专家 1 与 2 并保留梯度', () => {
    const res = runRouterDemo(1.0, 0.5, 2, 'softmax-topk', true);
    expect(res.selectedIndices).toEqual([0, 1]);
    expect(res.hasRouterGradient).toBe(true);
    expect(res.gateWeights[0]).toBeCloseTo(1 / (1 + Math.exp(-0.65)), 4);
  });

  it('Top-1 下区分 Switch（有梯度）与先截断再 Softmax（导数为 0）', () => {
    const switchRes = runRouterDemo(1.0, 0.5, 1, 'softmax-all', true);
    const trapRes = runRouterDemo(1.0, 0.5, 1, 'softmax-topk', true);
    expect(switchRes.hasRouterGradient).toBe(true);
    expect(trapRes.hasRouterGradient).toBe(false);
  });

  it('对称相同专家 [2, 3] 在 Top-2 重归一模式下触发对称死锁，输出恒定 [2, 3] 且梯度归零', () => {
    const resA = runRouterDemo(1.0, 0.5, 2, 'softmax-topk', true, true);
    const resB = runRouterDemo(-0.9, 0.8, 2, 'softmax-topk', true, true);
    expect(resA.combinedOutput).toEqual([2, 3]);
    expect(resB.combinedOutput).toEqual([2, 3]);
    expect(resA.hasRouterGradient).toBe(false);
    expect(resB.hasRouterGradient).toBe(false);

    // 不二次归一化的 softmax-all 则输出幅度缩水，不等于 [2, 3]
    const unnorm = runRouterDemo(1.0, 0.5, 2, 'softmax-all', true, true);
    expect(unnorm.combinedOutput[0]).toBeLessThan(2);
    expect(unnorm.hasRouterGradient).toBe(true);
  });
});
