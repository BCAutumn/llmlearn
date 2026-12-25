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
});
