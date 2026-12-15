import { describe, expect, it } from 'vitest';
import {
  bestConfidence,
  lowestLoss,
  PAPER_EPSILON,
  PAPER_VOCABULARY_SIZE,
  smoothedLoss,
} from './label-smoothing';

const round = (value: number, digits: number) => Number(value.toFixed(digits));

describe('标签平滑（正文和图里引用的数）', () => {
  it('不平滑时就是 −ln p：p 越接近 1，损失越接近 0', () => {
    expect(smoothedLoss(0.9, 0)).toBeCloseTo(-Math.log(0.9), 12);
    expect(round(smoothedLoss(0.999, 0), 3)).toBe(0.001);
  });

  it('K = 10、ε = 0.1：给答案 91% 时损失最低，为 0.50', () => {
    expect(round(bestConfidence(0.1), 10)).toBe(0.91);
    expect(round(lowestLoss(0.1), 2)).toBe(0.5);
    expect(smoothedLoss(0.91, 0.1)).toBeCloseTo(lowestLoss(0.1), 12);
  });

  it('最低点两侧损失都更高：再往 100% 推，损失反而上升', () => {
    const best = smoothedLoss(0.91, 0.1);
    expect(smoothedLoss(0.85, 0.1)).toBeGreaterThan(best);
    expect(smoothedLoss(0.97, 0.1)).toBeGreaterThan(best);
    expect(round(smoothedLoss(0.999, 0.1), 2)).toBe(0.82);
  });

  it('论文的词表约 37000 个词元，ε = 0.1 时最低点约在 90%', () => {
    expect(round(bestConfidence(PAPER_EPSILON, PAPER_VOCABULARY_SIZE) * 100, 1)).toBe(90);
  });

  it('ε 最大取到 0.3 时，p = 50% 处的损失约 1.29，纵轴画到 1.5 就够', () => {
    expect(round(smoothedLoss(0.5, 0.3), 2)).toBe(1.29);
  });
});
