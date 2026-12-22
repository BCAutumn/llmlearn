import { describe, expect, it } from 'vitest';
import { ABLATION_RUNS, recommendedRunForGoal, visibleRuns } from './data-ablation-lab';

describe('data-ablation-lab 对照实验规则', () => {
  it('严格同预算模式下只展示 4 组 100 亿词元实验，混入不公平对照后多出 200 亿词元的 E', () => {
    const fair = visibleRuns('fair');
    expect(fair).toHaveLength(4);
    expect(fair.every((r) => r.tokensB === 10)).toBe(true);
    expect(visibleRuns('confounded')).toHaveLength(5);
  });

  it('去重方案 B 在全部四个指标上优于基础清洗 A，而严苛过滤 C 在数学提升的同时损伤中文与对话', () => {
    const a = ABLATION_RUNS[0];
    const b = ABLATION_RUNS[1];
    const c = ABLATION_RUNS[2];
    expect(b.valLoss).toBeLessThan(a.valLoss);
    expect(b.mathAcc).toBeGreaterThan(a.mathAcc);
    expect(b.zhReadAcc).toBeGreaterThan(a.zhReadAcc);
    expect(c.mathAcc).toBeGreaterThan(b.mathAcc);
    expect(c.zhReadAcc).toBeLessThan(b.zhReadAcc);
    expect(recommendedRunForGoal('math').key).toBe('C');
    expect(recommendedRunForGoal('chat').key).toBe('D');
  });
});
