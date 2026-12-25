import { describe, expect, it } from 'vitest';
import {
  evaluateMoeTradeoff,
  HARDWARE_OPTIONS,
  REGIME_OPTIONS,
  SERVING_OPTIONS,
} from './moe-tradeoff-workbench';

describe('6.7 稠密 vs MoE 工程可行性与瓶颈核对工作台逻辑', () => {
  it('多机集群海量从零预训练与高并发下，细粒度 MoE 标为优先可行', () => {
    const res = evaluateMoeTradeoff('cluster', 'api-b128', 'scratch-large');
    const fine = res.cards.find((c) => c.key === 'fine-moe');
    expect(fine?.feasibility).toBe('feasible-preferred');
    expect(fine?.badge).toBe('优先可行');
  });

  it('单张 24 GiB 或 80 GiB H100 上海量从零预训练时，大 MoE 必须标为物理不可行（修复旧版 96 分误导）', () => {
    for (const hw of ['single-24g', 'single-80g'] as const) {
      for (const sv of SERVING_OPTIONS) {
        const res = evaluateMoeTradeoff(hw, sv.key, 'scratch-large');
        const coarse = res.cards.find((c) => c.key === 'coarse-moe');
        const fine = res.cards.find((c) => c.key === 'fine-moe');
        expect(coarse?.feasibility).toBe('infeasible');
        expect(fine?.feasibility).toBe('infeasible');
        expect(res.summary).toContain('物理');
      }
    }
  });

  it('单机 8 卡（640 GiB）从零训练时明确标注受显存限制，不把旗舰 671B MoE 标为优先可行', () => {
    const res = evaluateMoeTradeoff('node-8x80g', 'api-b128', 'scratch-large');
    const fine = res.cards.find((c) => c.key === 'fine-moe');
    expect(fine?.feasibility).toBe('constrained');
    expect(fine?.constraint).toContain('9.77 TiB');
  });

  it('极小领域集微调下无论何种硬件，稠密模型为优先可行、细粒度 MoE 为不建议', () => {
    for (const hw of HARDWARE_OPTIONS) {
      for (const sv of SERVING_OPTIONS) {
        const res = evaluateMoeTradeoff(hw.key, sv.key, 'small-finetune');
        const dense = res.cards.find((c) => c.key === 'dense');
        const fine = res.cards.find((c) => c.key === 'fine-moe');
        expect(dense?.feasibility).toBe('feasible-preferred');
        expect(fine?.feasibility).toBe('infeasible');
      }
    }
  });

  it('全部 36 组组合均返回 3 张完整评估卡且带明确约束与瓶颈说明', () => {
    for (const hw of HARDWARE_OPTIONS) {
      for (const sv of SERVING_OPTIONS) {
        for (const rg of REGIME_OPTIONS) {
          const res = evaluateMoeTradeoff(hw.key, sv.key, rg.key);
          expect(res.cards).toHaveLength(3);
          expect(res.summary.length).toBeGreaterThan(20);
          for (const card of res.cards) {
            expect(card.constraint.length).toBeGreaterThan(10);
            expect(card.bottleneck.length).toBeGreaterThan(10);
          }
        }
      }
    }
  });
});
