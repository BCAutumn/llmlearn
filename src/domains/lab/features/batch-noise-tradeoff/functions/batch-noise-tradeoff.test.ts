import { describe, expect, it } from 'vitest';
import { evaluateStageBatch, TRAINING_STAGES } from './batch-noise-tradeoff';

describe('batch-noise-tradeoff 逻辑', () => {
  it('初期 B_crit=2M 时用 16M 批次浪费 9× 算力，后期 B_crit=16M 时 16M 恰好落在 2× 拐点', () => {
    const early = evaluateStageBatch(TRAINING_STAGES[0], 16);
    const late = evaluateStageBatch(TRAINING_STAGES[2], 16);

    expect(early.computeRatio).toBeCloseTo(9, 4);
    expect(early.regime).toBe('curvature');

    expect(late.computeRatio).toBeCloseTo(2, 4);
    expect(late.stepRatio).toBeCloseTo(2, 4);
    expect(late.regime).toBe('knee');
  });
});
