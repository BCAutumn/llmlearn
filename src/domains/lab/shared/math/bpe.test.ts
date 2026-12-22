import { describe, expect, it } from 'vitest';
import { applyBpeMerges, inspectUtf8Chars, runBpeTraining, type WeightedWord } from './bpe';

/** Sennrich 等（2015）经典示例语料：low×5, lower×2, newest×6, widest×3。 */
const SENNRICH_CORPUS: readonly WeightedWord[] = [
  { word: 'low', freq: 5, initialSymbols: ['l', 'o', 'w', '</w>'] },
  { word: 'lower', freq: 2, initialSymbols: ['l', 'o', 'w', 'e', 'r', '</w>'] },
  { word: 'newest', freq: 6, initialSymbols: ['n', 'e', 'w', 'e', 's', 't', '</w>'] },
  { word: 'widest', freq: 3, initialSymbols: ['w', 'i', 'd', 'e', 's', 't', '</w>'] },
];

describe('bpe 确定性训练引擎、新词切分与 UTF-8 字节拆解', () => {
  it('Sennrich 经典语料前 3 步合并应依次为 (e, s) → (es, t) → (est, </w>)', () => {
    const snaps = runBpeTraining(SENNRICH_CORPUS, 8);
    expect(snaps[0]?.vocabSize).toBe(11);
    expect(snaps[0]?.totalTokens).toBe(5 * 4 + 2 * 6 + 6 * 7 + 3 * 7);
    expect(snaps[1]?.mergedThisStep?.merged).toBe('es');
    expect(snaps[1]?.mergedThisStep?.count).toBe(9);
    expect(snaps[2]?.mergedThisStep?.merged).toBe('est');
    expect(snaps[2]?.mergedThisStep?.count).toBe(9);
    expect(snaps[3]?.mergedThisStep?.merged).toBe('est</w>');
    expect(snaps[3]?.mergedThisStep?.count).toBe(9);
  });

  it('用已学规则切分未见过的新词 lowest，应依次合并为 ["low", "est</w>"]', () => {
    const snaps = runBpeTraining(SENNRICH_CORPUS, 6);
    const rules = snaps[5]?.learnedRules ?? [];
    const trace = applyBpeMerges(['l', 'o', 'w', 'e', 's', 't', '</w>'], rules);
    const finalStep = trace[trace.length - 1];
    expect(finalStep?.symbols).toEqual(['low', 'est</w>']);
  });

  it('每执行一步合并，词表大小恰好加 1，语料总词元数严格下降', () => {
    const snaps = runBpeTraining(SENNRICH_CORPUS, 6);
    for (let i = 1; i < snaps.length; i++) {
      const prev = snaps[i - 1];
      const curr = snaps[i];
      expect(prev !== undefined && curr !== undefined).toBe(true);
      if (prev !== undefined && curr !== undefined) {
        expect(curr.vocabSize).toBe(prev.vocabSize + 1);
        expect(curr.totalTokens).toBeLessThan(prev.totalTokens);
      }
    }
  });

  it('UTF-8 字节拆解：英文占 1 字节，常见汉字占 3 字节，emoji 占 4 字节', () => {
    const chars = inspectUtf8Chars('A中😀');
    expect(chars[0]?.hexBytes).toEqual(['41']);
    expect(chars[1]?.hexBytes).toEqual(['E4', 'B8', 'AD']);
    expect(chars[2]?.hexBytes).toHaveLength(4);
  });
});
