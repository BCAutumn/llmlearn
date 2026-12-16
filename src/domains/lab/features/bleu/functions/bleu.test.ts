import { describe, expect, it } from 'vitest';
import {
  bestMatchLength,
  bleu,
  matchingPreset,
  PRESETS,
  WORD_BANK,
  brevityPenalty,
  modifiedPrecision,
  ngrams,
  PAPER_REFERENCES,
  unigramMatches,
} from './bleu';

const words = (sentence: string) => sentence.toLowerCase().split(' ');
const round = (value: number, digits: number) => Number(value.toFixed(digits));

// 原论文 §2.1 例 1 的两句机器译文和三句参考译文（去掉句号、统一小写），只用来核对算法
const EXAMPLE1_REFERENCES = [
  words('It is a guide to action that ensures that the military will forever heed Party commands'),
  words(
    'It is the guiding principle which guarantees the military forces always being under the command of the Party',
  ),
  words('It is the practical guide for the army always to heed the directions of the party'),
];
const EXAMPLE1_GOOD = words(
  'It is a guide to action which ensures that the military always obeys the commands of the party',
);
const EXAMPLE1_BAD = words(
  'It is to insure the troops forever hearing the activity guidebook that party direct',
);

describe('BLEU 的算法和原论文的例子对得上', () => {
  it('n 元组是连续的片段', () => {
    expect(ngrams(words('the cat is on'), 2)).toEqual(['the cat', 'cat is', 'is on']);
    expect(ngrams(words('the cat'), 3)).toEqual([]);
  });

  it('例 1：好译文的 1 元组精确率 17/18、2 元组 10/17；差译文 8/14、1/13', () => {
    expect(modifiedPrecision(EXAMPLE1_GOOD, EXAMPLE1_REFERENCES, 1)).toEqual({
      n: 1,
      matched: 17,
      total: 18,
    });
    expect(modifiedPrecision(EXAMPLE1_GOOD, EXAMPLE1_REFERENCES, 2)).toEqual({
      n: 2,
      matched: 10,
      total: 17,
    });
    expect(modifiedPrecision(EXAMPLE1_BAD, EXAMPLE1_REFERENCES, 1)).toEqual({
      n: 1,
      matched: 8,
      total: 14,
    });
    expect(modifiedPrecision(EXAMPLE1_BAD, EXAMPLE1_REFERENCES, 2)).toEqual({
      n: 2,
      matched: 1,
      total: 13,
    });
  });

  it('例 2：七个 the，修正的 1 元组精确率是 2/7，2 元组是 0', () => {
    const candidate = words('the the the the the the the');
    expect(modifiedPrecision(candidate, PAPER_REFERENCES, 1)).toEqual({
      n: 1,
      matched: 2,
      total: 7,
    });
    expect(modifiedPrecision(candidate, PAPER_REFERENCES, 2).matched).toBe(0);
    expect(bleu(candidate, PAPER_REFERENCES).score).toBe(0);
    expect(unigramMatches(candidate, PAPER_REFERENCES)).toEqual([
      true,
      true,
      false,
      false,
      false,
      false,
      false,
    ]);
  });

  it('例 3：只有“of the”两个词，精确率虚高到 2/2、1/1', () => {
    const candidate = words('of the');
    expect(modifiedPrecision(candidate, EXAMPLE1_REFERENCES, 1)).toEqual({
      n: 1,
      matched: 2,
      total: 2,
    });
    expect(modifiedPrecision(candidate, EXAMPLE1_REFERENCES, 2)).toEqual({
      n: 2,
      matched: 1,
      total: 1,
    });
  });

  it('简短惩罚：最接近的参考长度；不短于它就是 1', () => {
    // 论文 §2.2.2 的例子：参考译文 12、15、17 个词，12 个词的译文不受罚
    expect(bestMatchLength(12, [12, 15, 17])).toBe(12);
    expect(brevityPenalty(12, 12)).toBe(1);
    expect(brevityPenalty(8, 6)).toBe(1);
    expect(round(brevityPenalty(5, 6), 4)).toBe(0.8187);
    expect(brevityPenalty(0, 6)).toBe(0);
    expect(bestMatchLength(4, [6, 7])).toBe(6);
    expect(bestMatchLength(9, [6, 7])).toBe(7);
  });
});

const preset = (key: string) => {
  const found = PRESETS.find((p) => p.key === key);
  if (found === undefined) throw new Error(key);
  return found.tokens;
};

describe('图里五个预设译文（正文引用的数）', () => {
  it('自测题：四个 cat，cat 在每条参考译文里只出现一次，修正的 1 元组精确率是 1/4', () => {
    expect(modifiedPrecision(words('cat cat cat cat'), PAPER_REFERENCES, 1)).toEqual({
      n: 1,
      matched: 1,
      total: 4,
    });
  });

  it('预设的写法和下面核对的句子一致', () => {
    expect(preset('copy')).toEqual(words('the cat is on the mat'));
    expect(preset('drop')).toEqual(words('the cat is on mat'));
    expect(preset('half')).toEqual(words('the cat is on'));
    expect(preset('shuffle')).toEqual(words('on the mat is the cat'));
    expect(preset('repeat')).toEqual(words('the the the the the the the'));
    expect(matchingPreset(words('the cat is on mat'))).toBe('drop');
    expect(matchingPreset(words('the cat is on the'))).toBe('');
  });

  it('词库里有参考译文的全部词', () => {
    for (const reference of PAPER_REFERENCES) {
      for (const word of reference) expect(WORD_BANK).toContain(word);
    }
  });

  it('和参考译文 1 一样：BLEU = 1，也就是 100', () => {
    expect(bleu(words('the cat is on the mat'), PAPER_REFERENCES).score).toBe(1);
  });

  it('漏了一个 the：四种精确率 5/5、3/4、2/3、1/2，BP 约 0.82，BLEU 约 57.9', () => {
    const result = bleu(words('the cat is on mat'), PAPER_REFERENCES);
    expect(result.parts.map((p) => `${p.matched}/${p.total}`)).toEqual([
      '5/5',
      '3/4',
      '2/3',
      '1/2',
    ]);
    expect(result.referenceLength).toBe(6);
    expect(round(result.penalty, 2)).toBe(0.82);
    expect(round(result.geometricMean, 3)).toBe(0.707);
    expect(round(result.score * 100, 1)).toBe(57.9);
  });

  it('只译了前四个词：精确率全是 100%，只被简短惩罚扣到约 60.7', () => {
    const result = bleu(words('the cat is on'), PAPER_REFERENCES);
    expect(result.parts.every((p) => p.matched === p.total)).toBe(true);
    expect(result.geometricMean).toBe(1);
    expect(round(result.penalty, 3)).toBe(0.607);
    expect(round(result.score * 100, 1)).toBe(60.7);
  });

  it('词序打乱：每个词都对，2 元组 3/5、3 元组 1/4、4 元组 0/3，BLEU 是 0', () => {
    const result = bleu(words('on the mat is the cat'), PAPER_REFERENCES);
    expect(result.parts.map((p) => `${p.matched}/${p.total}`)).toEqual([
      '6/6',
      '3/5',
      '1/4',
      '0/3',
    ]);
    expect(result.score).toBe(0);
  });

  it('不到 4 个词的译文没有 4 元组，BLEU 也是 0', () => {
    expect(bleu(words('the cat'), PAPER_REFERENCES).score).toBe(0);
    expect(bleu([], PAPER_REFERENCES).score).toBe(0);
  });
});
