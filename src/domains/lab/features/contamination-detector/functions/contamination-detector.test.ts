import { describe, expect, it } from 'vitest';
import { checkNgramOverlap, permutationSummary } from './contamination-detector';

describe('contamination-detector 去污盲区与置换检验', () => {
  it('原题照抄在 13-gram 下仍能命中，改人名数字在 13-gram 下漏网，同义改写在 5-gram 下也漏网', () => {
    expect(checkNgramOverlap('verbatim', 13).caught).toBe(true);
    expect(checkNgramOverlap('tweaked', 5).caught).toBe(true);
    expect(checkNgramOverlap('tweaked', 13).caught).toBe(false);
    expect(checkNgramOverlap('rephrased', 5).caught).toBe(false);
    expect(checkNgramOverlap('translated', 5).caught).toBe(false);
  });

  it('置换检验覆盖未污染、原序污染、假阳性（不可交换）与漏检（打散泄露）四种情景', () => {
    expect(permutationSummary('clean').pValue).toBeGreaterThan(0.2);
    expect(permutationSummary('contaminated').rank).toBe(1);
    expect(permutationSummary('contaminated').pValue).toBeLessThan(0.05);
    expect(permutationSummary('non-exchangeable').pValue).toBeLessThan(0.05);
    expect(permutationSummary('shuffled-leak').pValue).toBeGreaterThan(0.2);
  });
});
