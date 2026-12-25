import { describe, expect, it } from 'vitest';
import { buildMoeAnatomyView, formatParamsB } from './moe-param-anatomy';

describe('6.1 MoE 参数解剖交互逻辑', () => {
  it('Mixtral 8x7B 清晰展示 46.7B 总参 vs 12.9B 激活参', () => {
    const view = buildMoeAnatomyView('mixtral-8x7b');
    expect(formatParamsB(view.stats.totalParamsB)).toBe('46.70B');
    expect(formatParamsB(view.stats.activeParamsB)).toBe('12.88B');
    expect(view.computeSavingsFactor).toBeCloseTo(46.7 / 12.88, 1);
  });

  it('MiniMax-M4 展示 2.74T 总参、66B 激活与 >40× 算力稀疏比', () => {
    const view = buildMoeAnatomyView('minimax-m4');
    expect(formatParamsB(view.stats.totalParamsB)).toBe('2.74T');
    expect(view.computeSavingsFactor).toBeGreaterThan(41);
  });
});
