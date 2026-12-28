import { describe, expect, it } from 'vitest';
import {
  CANDIDATE_REPLIES,
  computePairwiseScaleSummary,
  evaluateLengthBias,
  PREFERENCE_DATASETS,
} from './preference-annotation-lab';

describe('preference-annotation-lab functions', () => {
  it('shows absolute cross-rater trap where strict A ties lenient C while pairwise agrees 100%', () => {
    const summary = computePairwiseScaleSummary(4, 73);
    expect(summary.pairsPerPrompt).toBe(6);
    expect(summary.disagreePerThousand).toBe(270);
    expect(summary.crossRaterTrapGap).toBe(0);

    // 两位标注员绝对分尺度不同，但严格保序 A > B > C > D
    const strictOrder = [...CANDIDATE_REPLIES].sort((a, b) => b.strictScore - a.strictScore);
    const lenientOrder = [...CANDIDATE_REPLIES].sort((a, b) => b.lenientScore - a.lenientScore);
    expect(strictOrder.map((r) => r.id)).toEqual(['A', 'B', 'C', 'D']);
    expect(lenientOrder.map((r) => r.id)).toEqual(['A', 'B', 'C', 'D']);
  });

  it('starts at exact 50/50 when fluff is 0 and flips raw winner once fluff increases', () => {
    const zero = evaluateLengthBias(0);
    expect(zero.rawPaddedWinPct).toBe(50);
    expect(zero.controlledPaddedWinPct).toBe(50);
    expect(zero.lengthRatio).toBe(1);

    const high = evaluateLengthBias(80);
    expect(high.rawWinner).toBe('padded');
    expect(high.controlledWinner).toBe('concise');
    expect(high.lengthRatio).toBeGreaterThan(2.5);
  });

  it('keeps four verified benchmark preference datasets', () => {
    expect(PREFERENCE_DATASETS).toHaveLength(4);
    expect(computePairwiseScaleSummary(9, 73).pairsPerPrompt).toBe(36);
  });
});
