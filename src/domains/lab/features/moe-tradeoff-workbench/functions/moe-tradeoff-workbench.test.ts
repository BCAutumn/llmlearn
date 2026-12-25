import { describe, expect, it } from 'vitest';
import {
  evaluateMoeTradeoff,
  HARDWARE_OPTIONS,
  REGIME_OPTIONS,
  SERVING_OPTIONS,
} from './moe-tradeoff-workbench';

describe('6.6 稠密 vs MoE 选型权衡工作台逻辑', () => {
  it('多机集群海量从零预训练与高并发下，细粒度 MoE 综合评分最高', () => {
    const res = evaluateMoeTradeoff('cluster', 'api-b128', 'scratch-large');
    const dense = res.cards.find((c) => c.key === 'dense');
    const fine = res.cards.find((c) => c.key === 'fine-moe');
    expect(dense && fine).toBeTruthy();
    if (!dense || !fine) return;
    expect(fine.score).toBeGreaterThan(dense.score);
    expect(fine.tag).toBe('推荐');
    expect(res.winnerKey).toBe('fine-moe');
  });

  it('极小领域集微调下即便在多机集群，稠密模型仍严格领先且卡片与结论一致（P0-9）', () => {
    const res = evaluateMoeTradeoff('cluster', 'api-b128', 'small-finetune');
    const dense = res.cards.find((c) => c.key === 'dense');
    const fine = res.cards.find((c) => c.key === 'fine-moe');
    expect(dense && fine).toBeTruthy();
    if (!dense || !fine) return;
    expect(dense.score).toBeGreaterThan(fine.score);
    expect(dense.tag).toBe('推荐');
    expect(fine.tag).not.toBe('推荐');
    expect(res.winnerKey).toBe('dense');
    expect(res.summary).toContain('优先选择稠密模型');
  });

  it('消费级 24 GiB 单卡在任意场景下都不会把细粒度旗舰 MoE 标为推荐（P0-9）', () => {
    for (const serving of SERVING_OPTIONS) {
      for (const regime of REGIME_OPTIONS) {
        const res = evaluateMoeTradeoff('single-24g', serving.key, regime.key);
        const fine = res.cards.find((c) => c.key === 'fine-moe');
        expect(fine?.tag).not.toBe('推荐');
        expect(res.winnerKey).toBe('dense');
      }
    }
  });

  it('全部 36 组组合中三类架构各有胜出场景，且最高分卡片与底部结论绝不矛盾', () => {
    const winners = new Set<string>();
    for (const hw of HARDWARE_OPTIONS) {
      for (const sv of SERVING_OPTIONS) {
        for (const rg of REGIME_OPTIONS) {
          const res = evaluateMoeTradeoff(hw.key, sv.key, rg.key);
          winners.add(res.winnerKey);
          const topCard = [...res.cards].sort((a, b) => b.score - a.score)[0];
          expect(topCard?.key).toBe(res.winnerKey);
        }
      }
    }
    expect(winners.has('dense')).toBe(true);
    expect(winners.has('coarse-moe')).toBe(true);
    expect(winners.has('fine-moe')).toBe(true);
  });
});
