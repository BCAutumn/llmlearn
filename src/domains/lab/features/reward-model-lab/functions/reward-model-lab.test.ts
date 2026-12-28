import { describe, expect, it } from 'vitest';
import { computeShiftedBtView, INITIAL_TOY_PAIRS, stepToyRewardPairs } from './reward-model-lab';

describe('reward-model-lab functions', () => {
  it('verifies shift invariance under arbitrary constant shift', () => {
    const base = computeShiftedBtView(2.0, 0.0, 0, 0);
    const shifted = computeShiftedBtView(2.0, 0.0, 5.0, 0);
    expect(shifted.displayedChosen).toBeCloseTo(7.0, 6);
    expect(shifted.displayedRejected).toBeCloseTo(5.0, 6);
    expect(shifted.diff).toBeCloseTo(base.diff, 10);
    expect(shifted.winProb).toBeCloseTo(base.winProb, 10);
    expect(shifted.loss).toBeCloseTo(base.loss, 10);
    expect(shifted.gradChosen).toBeCloseTo(base.gradChosen, 10);
  });

  it('demonstrates four distinct regimes: clean, reversed recovery, 75% bounded gap, and 50% ln(2) lock', () => {
    let pairs = INITIAL_TOY_PAIRS;
    for (let i = 0; i < 6; i += 1) {
      pairs = stepToyRewardPairs(pairs, 0.6);
    }
    const [clean, reversed, mildSplit, conflict] = pairs;
    expect(clean && reversed && mildSplit && conflict).toBeTruthy();
    if (!clean || !reversed || !mildSplit || !conflict) return;

    // 1. 全票清晰对稳步拉开
    expect(clean.scoreChosen - clean.scoreRejected).toBeGreaterThan(1.9);
    // 2. 初始判反对（−1.6）强力纠错翻转为正分差
    expect(reversed.scoreChosen - reversed.scoreRejected).toBeGreaterThan(1.0);
    // 3. 75/25 轻微分歧对停在 ln(3) ≈ 1.099 附近，损失受限于约 0.562
    expect(mildSplit.scoreChosen - mildSplit.scoreRejected).toBeLessThan(1.15);
    expect(mildSplit.loss).toBeGreaterThan(0.55);
    // 4. 50/50 矛盾噪声对锁死在 0 分差、ln(2) ≈ 0.693
    expect(conflict.scoreChosen - conflict.scoreRejected).toBeCloseTo(0, 8);
    expect(conflict.loss).toBeCloseTo(Math.LN2, 8);
  });
});
