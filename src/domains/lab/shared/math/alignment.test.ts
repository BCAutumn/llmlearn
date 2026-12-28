import { describe, expect, it } from 'vitest';
import {
  bradleyTerryStep,
  computeAlignmentMemoryBills,
  computeGroupAdvantages,
  discreteCrossEntropy,
  discreteEntropy,
  discreteKlDivergence,
  dpoStep,
  goodhartGoldReward,
  goodhartPeakDistance,
  interveneAlongDirection,
  pairwiseCount,
  ppoClippedObjective,
  sigmoid,
} from './alignment';

describe('alignment math primitives', () => {
  it('computes pairwise counts accurately', () => {
    expect(pairwiseCount(2)).toBe(1);
    expect(pairwiseCount(4)).toBe(6);
    expect(pairwiseCount(9)).toBe(36);
  });

  it('verifies Bradley-Terry hand calculation and shift invariance', () => {
    const base = bradleyTerryStep(2.0, 0.0);
    expect(base.diff).toBeCloseTo(2.0, 6);
    expect(base.winProb).toBeCloseTo(0.880797, 5);
    expect(base.loss).toBeCloseTo(0.126928, 5);
    expect(base.gradChosen).toBeCloseTo(-0.119203, 5);
    expect(base.gradRejected).toBeCloseTo(0.119203, 5);

    // 整体加 +100 平移后，分差、胜率、损失与梯度必须纹丝不动
    const shifted = bradleyTerryStep(102.0, 100.0);
    expect(shifted.diff).toBeCloseTo(base.diff, 10);
    expect(shifted.winProb).toBeCloseTo(base.winProb, 10);
    expect(shifted.loss).toBeCloseTo(base.loss, 10);
    expect(shifted.gradChosen).toBeCloseTo(base.gradChosen, 10);

    // 裁判判反时（r_w = -1, r_l = +1），损失陡增到 ~2.127，梯度强力纠错
    const wrong = bradleyTerryStep(-1.0, 1.0);
    expect(wrong.winProb).toBeCloseTo(0.119203, 5);
    expect(wrong.loss).toBeCloseTo(2.126928, 5);
    expect(wrong.gradChosen).toBeCloseTo(-0.880797, 5);

    // Llama 2 边际项 m = 1.0 使有效分差从 2.0 降为 1.0
    const withMargin = bradleyTerryStep(2.0, 0.0, 1.0);
    expect(withMargin.effectiveDiff).toBeCloseTo(1.0, 6);
    expect(withMargin.winProb).toBeCloseTo(sigmoid(1.0), 6);
  });

  it('satisfies KL(P || Q) = H(P, Q) - H(P) identity', () => {
    const p = [0.7, 0.2, 0.1];
    const q = [0.4, 0.4, 0.2];
    const kl = discreteKlDivergence(p, q);
    const ce = discreteCrossEntropy(p, q);
    const ent = discreteEntropy(p);
    expect(kl).toBeCloseTo(ce - ent, 10);
    expect(kl).toBeCloseTo(0.183787, 5);
    expect(discreteKlDivergence(p, p)).toBeCloseTo(0, 10);
  });

  it('computes mean baseline, RLOO leave-one-out, and GRPO group advantages', () => {
    // 经典教学反例：三个全正分回答 [+9, +6, +3]
    const res = computeGroupAdvantages([9, 6, 3]);
    expect(res.baseline).toBeCloseTo(6, 6);
    expect(res.centeredAdvantages).toEqual([3, 0, -3]);
    // 留一法：R1=9 减 mean(6,3)=4.5 => +4.5；R2=6 减 mean(9,3)=6 => 0；R3=3 减 mean(9,6)=7.5 => -4.5
    expect(res.rlooAdvantages[0]).toBeCloseTo(4.5, 6);
    expect(res.rlooAdvantages[1]).toBeCloseTo(0, 6);
    expect(res.rlooAdvantages[2]).toBeCloseTo(-4.5, 6);
    // 组标准差 sqrt((9+0+9)/3) = sqrt(6) ≈ 2.4495
    expect(res.normalizedAdvantages[0]).toBeCloseTo(3 / Math.sqrt(6), 5);
  });

  it('verifies PPO asymmetric clipping behavior for positive and negative advantages', () => {
    // 正优势 A = +2，ε = 0.2：r = 1.5 超出 1.2，应被裁切并使斜率归零
    const posClipped = ppoClippedObjective(1.5, 2.0, 0.2);
    expect(posClipped.isClipped).toBe(true);
    expect(posClipped.objective).toBeCloseTo(2.4, 6);
    expect(posClipped.effectiveSlope).toBe(0);

    // 正优势 A = +2，r = 0.6 低于 0.8，但悲观下界 min(1.2, 1.6) = 1.2 未裁切（仍允许往回拉）
    const posUnclipped = ppoClippedObjective(0.6, 2.0, 0.2);
    expect(posUnclipped.isClipped).toBe(false);
    expect(posUnclipped.objective).toBeCloseTo(1.2, 6);
    expect(posUnclipped.effectiveSlope).toBe(2.0);

    // 负优势 A = -2，r = 0.6 低于 0.8，悲观下界 min(-1.2, -1.6) = -1.6 触发裁切
    const negClipped = ppoClippedObjective(0.6, -2.0, 0.2);
    expect(negClipped.isClipped).toBe(true);
    expect(negClipped.objective).toBeCloseTo(-1.6, 6);
    expect(negClipped.effectiveSlope).toBe(0);
  });

  it('computes 7B and 70B alignment static VRAM bills consistently with Ch 5.5', () => {
    const bills7B = computeAlignmentMemoryBills(7);
    const ppo7B = bills7B.find((b) => b.key === 'ppo');
    const rloo7B = bills7B.find((b) => b.key === 'rloo');
    const dpo7B = bills7B.find((b) => b.key === 'dpo');
    const simpo7B = bills7B.find((b) => b.key === 'simpo');

    // 7B: 16B/p = 104.31 GiB, 2B/p = 13.04 GiB -> PPO (36B/p) ≈ 234.69 GiB
    expect(ppo7B?.bytesPerParam).toBeCloseTo(36, 6);
    expect(ppo7B?.totalGiB).toBeCloseTo(234.693, 2);
    expect(rloo7B?.bytesPerParam).toBeCloseTo(20, 6);
    expect(rloo7B?.totalGiB).toBeCloseTo(130.385, 2);
    expect(dpo7B?.bytesPerParam).toBeCloseTo(18, 6);
    expect(dpo7B?.totalGiB).toBeCloseTo(117.347, 2);
    expect(simpo7B?.bytesPerParam).toBeCloseTo(16, 6);
    expect(simpo7B?.totalGiB).toBeCloseTo(104.308, 2);

    // 70B 完整 PPO 静态显存约 2,346.93 GiB（约需 30 张 80 GiB H100 才装得下静态权重与优化器状态）
    const ppo70B = computeAlignmentMemoryBills(70).find((b) => b.key === 'ppo');
    expect(ppo70B?.totalGiB).toBeCloseTo(2346.93, 1);

    // InstructGPT 配置（6B RM 且 Critic 由 6B RM 初始化）：70B Actor(1043.1) + 70B Ref(130.4) + 6B Critic(89.4) + 6B RM(11.2) ≈ 1274.05 GiB
    const ppoInstruct70B = computeAlignmentMemoryBills(70, 6, 6).find((b) => b.key === 'ppo');
    expect(ppoInstruct70B?.totalGiB).toBeCloseTo(1274.05, 1);
  });

  it('computes DPO implicit reward, loss, and dynamic weight', () => {
    const step = dpoStep(-10, -14, -12, -12, 0.1);
    // r_w = 0.1 * (-10 - (-12)) = +0.2; r_l = 0.1 * (-14 - (-12)) = -0.2; margin = 0.4
    expect(step.implicitRewardChosen).toBeCloseTo(0.2, 6);
    expect(step.implicitRewardRejected).toBeCloseTo(-0.2, 6);
    expect(step.rewardMargin).toBeCloseTo(0.4, 6);
    expect(step.winProb).toBeCloseTo(sigmoid(0.4), 6);
    expect(step.gradientWeight).toBeCloseTo(sigmoid(-0.4), 6);
  });

  it('matches Gao et al. (2023) peak distances for Goodhart overoptimization', () => {
    const bonPeak = goodhartPeakDistance(1.2, 0.15, 'bon');
    expect(bonPeak).toBeCloseTo(4.0, 6);
    expect(goodhartGoldReward(bonPeak, 1.2, 0.15, 'bon')).toBeCloseTo(2.4, 6);
    expect(goodhartGoldReward(bonPeak + 1, 1.2, 0.15, 'bon')).toBeLessThan(2.4);

    const rlPeak = goodhartPeakDistance(1.2, 0.4, 'rl');
    expect(rlPeak).toBeCloseTo(Math.exp(2), 6);
    const peakVal = goodhartGoldReward(rlPeak, 1.2, 0.4, 'rl');
    expect(goodhartGoldReward(rlPeak * 1.5, 1.2, 0.4, 'rl')).toBeLessThan(peakVal);
  });

  it('orthogonally projects out refusal direction in 2D', () => {
    const rHat = { x: 1, y: 0 };
    const { projection, result } = interveneAlongDirection({ x: 2.5, y: 1.2 }, rHat, -1);
    expect(projection).toBeCloseTo(2.5, 6);
    expect(result.x).toBeCloseTo(0, 6);
    expect(result.y).toBeCloseTo(1.2, 6);
  });
});
