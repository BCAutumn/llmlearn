import { describe, expect, it } from 'vitest';
import {
  buildDisplacementTrajectory,
  compareLengthNormalization,
  DPO_PRESETS,
  evaluateDpoCalc,
} from './dpo-dynamics-lab';

describe('dpo-dynamics-lab functions', () => {
  it('shows identical margin and loss for normal separation vs likelihood displacement trap', () => {
    const normal = evaluateDpoCalc(DPO_PRESETS.normal.deltaW, DPO_PRESETS.normal.deltaL, 0.1);
    const disp = evaluateDpoCalc(
      DPO_PRESETS.displacement.deltaW,
      DPO_PRESETS.displacement.deltaL,
      0.1,
    );
    expect(normal.step.rewardMargin).toBeCloseTo(0.4, 6);
    expect(disp.step.rewardMargin).toBeCloseTo(0.4, 6);
    expect(disp.step.loss).toBeCloseTo(normal.step.loss, 8);
    expect(disp.isBothDropping).toBe(true);
    expect(normal.isBothDropping).toBe(false);

    const reversed = evaluateDpoCalc(DPO_PRESETS.reversed.deltaW, DPO_PRESETS.reversed.deltaL, 0.1);
    expect(reversed.step.gradientWeight).toBeGreaterThan(normal.step.gradientWeight);
  });

  it('contrasts plain DPO downward drift against Llama 3 NLL anchoring', () => {
    const plain = buildDisplacementTrajectory('plain-dpo');
    const anchored = buildDisplacementTrajectory('llama3-nll');
    const plainEnd = plain[plain.length - 1];
    const anchoredEnd = anchored[anchored.length - 1];
    expect(plainEnd).toBeDefined();
    expect(anchoredEnd).toBeDefined();
    if (!plainEnd || !anchoredEnd) return;
    expect(plainEnd.logProbChosen).toBeLessThan(-13);
    expect(anchoredEnd.logProbChosen).toBeGreaterThan(-9.5);
  });

  it('proves sum-based DPO lets lower-density verbose reply beat concise reply while length-norm restores truth', () => {
    const res = compareLengthNormalization(30, 120, 0.08, 0.04, 0.1);
    expect(res.sumDpoConcise).toBeCloseTo(0.24, 6);
    expect(res.sumDpoVerbose).toBeCloseTo(0.48, 6);
    expect(res.normConcise).toBeCloseTo(0.008, 6);
    expect(res.normVerbose).toBeCloseTo(0.004, 6);
    expect(res.sumWinner).toBe('verbose');
    expect(res.normWinner).toBe('concise');
  });
});
