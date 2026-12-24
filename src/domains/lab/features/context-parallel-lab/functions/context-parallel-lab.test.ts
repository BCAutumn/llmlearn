import { describe, expect, it } from 'vitest';
import { analyzeCpBalance } from './context-parallel-lab';

describe('context-parallel-lab 逻辑', () => {
  it('CP=4 顺序切分浪费约 42.9% 算力，Zig-Zag 降至 0%', () => {
    const contig = analyzeCpBalance(4, 'contiguous');
    const zigzag = analyzeCpBalance(4, 'zigzag');
    expect(contig.imbalanceRatio).toBeCloseTo(7, 4);
    expect(contig.idleWasteFraction).toBeCloseTo(3 / 7, 4);
    expect(zigzag.imbalanceRatio).toBeCloseTo(1, 4);
    expect(zigzag.idleWasteFraction).toBe(0);
  });
});
