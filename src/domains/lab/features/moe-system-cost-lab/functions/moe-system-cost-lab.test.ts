import { describe, expect, it } from 'vitest';
import { buildEpTrafficView, buildInferenceView } from './moe-system-cost-lab';

describe('6.5 MoE 系统账单与专家并行交互逻辑', () => {
  it('Mixtral 8x7B 在 B=16 时预期唤醒 99% 路由专家，MiniMax-M4 FP4/FP8 大幅压缩权重显存', () => {
    const mixB16 = buildInferenceView('mixtral-8x7b', 16, false);
    expect(mixB16.profile.expectedRoutedHitRatio).toBeCloseTo(0.99, 2);

    const m4Bf16 = buildInferenceView('minimax-m4', 1, false);
    const m4Mixed = buildInferenceView('minimax-m4', 1, true);
    expect(m4Mixed.profile.totalWeightGiB).toBeLessThan(m4Bf16.profile.totalWeightGiB * 0.3);
  });

  it('DeepSeek-V3 M=4 节点受限将最坏目标节点压至 4（最坏远端 4，精确期望 3.63），UltraEP 缓解热点长尾', () => {
    const free = buildEpTrafficView(8, 3.0, false);
    const capped = buildEpTrafficView(4, 3.0, false);
    const ultra = buildEpTrafficView(4, 3.0, true);
    expect(free.worstCaseRemoteNodes).toBe(7);
    expect(free.expectedNodesHit).toBeCloseTo(5.29, 2);
    expect(capped.worstCaseTargetNodes).toBe(4);
    expect(capped.worstCaseRemoteNodes).toBe(4);
    expect(capped.expectedNodesHit).toBeCloseTo(3.63, 2);
    expect(ultra.stragglerSlowdown).toBeLessThan(capped.stragglerSlowdown);
  });
});
