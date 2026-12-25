import { describe, expect, it } from 'vitest';
import {
  evaluateBusinessStrategy,
  GOAL_OPTIONS,
  RESOURCE_OPTIONS,
  runDynamicsDemo,
} from './sft-tradeoff-lab';

describe('sft-tradeoff-lab 逻辑测试', () => {
  it('穷举 12 种业务组合：唯一最高分卡片与底部结论严格自洽，无同分歧义与单卡文案穿帮', () => {
    for (const g of GOAL_OPTIONS) {
      for (const r of RESOURCE_OPTIONS) {
        const res = evaluateBusinessStrategy(g.key, r.key);
        const sorted = [...res.cards].sort((a, b) => b.score - a.score);
        const top = sorted[0];
        const second = sorted[1];
        expect(top?.key).toBe(res.winnerKey);
        expect(top?.tag).toBe('推荐');
        // P0-5：消除最高分并列却只给一个标“推荐”的歧义
        expect((top?.score ?? 0) - (second?.score ?? 0)).toBeGreaterThan(0);

        // P0-5：非单卡场景绝不能出现“单卡显存”穿帮文案
        if (r.key !== 'single-gpu-small') {
          expect(res.summary).not.toContain('单卡显存');
        }
        // 注入实时/私有新知识无论何种资源都应优先 RAG 而非纯 SFT（Gekhman 2024）
        if (g.key === 'fresh-knowledge') {
          expect(res.winnerKey).toBe('rag-prompt');
        }
        // 大集群 + 可验证环境攻克复杂推理应推荐 SFT + RL（Chu 2025）
        if (g.key === 'hard-reasoning' && r.key === 'cluster-verifier') {
          expect(res.winnerKey).toBe('sft-plus-rl');
        }
      }
    }
  });

  it('动力学曲线长度正确且低秩 LoRA 遗忘小于全参微调', () => {
    const full = runDynamicsDemo('full-ft', 5, 40);
    const lora = runDynamicsDemo('lora-low-rank', 5, 40);
    expect(full.targetCurve).toHaveLength(9);
    expect(lora.result.finalGeneralRetention).toBeGreaterThan(full.result.finalGeneralRetention);
  });
});
