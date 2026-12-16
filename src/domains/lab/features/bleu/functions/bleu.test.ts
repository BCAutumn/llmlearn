import { describe, expect, it } from 'vitest';
import {
  bestMatchLength,
  bleu,
  corpusBleu,
  describeBleu,
  geometricMean,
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

// 原论文 §2 例 1 的两句机器译文和三句参考译文（去掉句号、统一小写），只用来核对算法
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

  it('§2.2 例 3：只有“of the”两个词，精确率虚高到 2/2、1/1', () => {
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

  it('两条参考译文一样近时取短的那条，和 sacreBLEU、NLTK 一致', () => {
    expect(bestMatchLength(5, [4, 6])).toBe(4);
    expect(bestMatchLength(5, [6, 4])).toBe(4);
  });

  it('上限取单独一条参考译文里的最多次数，不是各条加起来：the 在两条里出现 2 次和 1 次，上限是 2', () => {
    expect(modifiedPrecision(words('the the the'), PAPER_REFERENCES, 1).matched).toBe(2);
  });

  it('只在参考译文 2 里出现的词也算对上', () => {
    expect(unigramMatches(words('there is a cat'), PAPER_REFERENCES)).toEqual([
      true,
      true,
      true,
      true,
    ]);
    expect(unigramMatches(words('a a dog'), PAPER_REFERENCES)).toEqual([true, false, false]);
  });
});

describe('正文：为什么取几何平均', () => {
  const precisions = [0.8, 0.4, 0.2, 0.1] as const;
  const doubled = [0.8, 0.4, 0.2, 0.2];
  const arithmetic = (values: readonly number[]) =>
    values.reduce((sum, value) => sum + value, 0) / values.length;

  it('0.8、0.4、0.2、0.1：算术平均 0.375，p₁ 占了一半多；p₄ 翻倍只变成 0.4', () => {
    expect(round(arithmetic(precisions), 3)).toBe(0.375);
    expect(precisions[0] / 4 / arithmetic(precisions)).toBeGreaterThan(0.5);
    expect(round(arithmetic(doubled), 3)).toBe(0.4);
  });

  it('几何平均 0.283，p₄ 翻倍变成 0.336，乘了 2^(1/4) ≈ 1.19；哪一个翻倍都一样', () => {
    expect(round(geometricMean(precisions), 3)).toBe(0.283);
    expect(round(geometricMean(doubled), 3)).toBe(0.336);
    expect(round(geometricMean(doubled) / geometricMean(precisions), 2)).toBe(1.19);
    const p1Doubled = [1.6, 0.4, 0.2, 0.1];
    expect(geometricMean(p1Doubled) / geometricMean(precisions)).toBeCloseTo(2 ** 0.25, 12);
  });

  it('有一个是 0，几何平均就是 0', () => {
    expect(geometricMean([1, 0.5, 0.25, 0])).toBe(0);
    expect(geometricMean([])).toBe(0);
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
    expect(preset('prefix')).toEqual(words('the cat is on'));
    expect(preset('inverted')).toEqual(words('on the mat is the cat'));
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

  it('换成倒装句：每个词都对，2 元组 3/5、3 元组 1/4、4 元组 0/3，BLEU 是 0', () => {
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

describe('正文：把两句合成一个测试集再算', () => {
  const dropped = { candidate: words('the cat is on mat'), references: PAPER_REFERENCES };
  const inverted = { candidate: words('on the mat is the cat'), references: PAPER_REFERENCES };
  const segments = [dropped, inverted];

  it('“漏了一个词”加“换成倒装句”：4 元组 (1 + 0)/(2 + 3) = 1/5；四个精确率 11/11、6/9、3/7、1/5', () => {
    const result = corpusBleu(segments);
    expect(result.parts.map((p) => `${p.matched}/${p.total}`)).toEqual([
      '11/11',
      '6/9',
      '3/7',
      '1/5',
    ]);
    expect(round(result.geometricMean, 3)).toBe(0.489);
  });

  it('c = 11、r = 6 + 6 = 12，BP = e^(1 − 12/11) ≈ 0.91，BLEU ≈ 44.6', () => {
    const result = corpusBleu(segments);
    expect(result.candidateLength).toBe(11);
    expect(result.referenceLength).toBe(12);
    expect(round(result.penalty, 2)).toBe(0.91);
    expect(round(result.score * 100, 1)).toBe(44.6);
  });

  it('一句一句算完再平均：(57.9 + 0)/2，约 29', () => {
    const average =
      segments.reduce((sum, { candidate }) => sum + bleu(candidate, PAPER_REFERENCES).score, 0) /
      segments.length;
    expect(Math.round(average * 100)).toBe(29);
  });

  it('只有一句时和逐句算一样', () => {
    expect(corpusBleu([dropped])).toEqual(bleu(dropped.candidate, PAPER_REFERENCES));
  });
});

describe('读数', () => {
  const read = (sentence: string) =>
    describeBleu(bleu(sentence === '' ? [] : words(sentence), PAPER_REFERENCES)).replaceAll(
      '\u00a0',
      ' ',
    );

  it('漏了一个词：依次说出几何平均、简短惩罚和 BLEU', () => {
    expect(read('the cat is on mat')).toBe(
      '四种精确率的几何平均是 0.707。译文 5 个词，比最接近的参考译文（6 个词）短，BP = exp(1 − 6/5) ≈ 0.82。两者相乘再乘以 100，BLEU ≈ 57.9。',
    );
  });

  it('公式不在中间折行', () => {
    const text = describeBleu(bleu(words('the cat is on mat'), PAPER_REFERENCES));
    expect(text).toContain('BP\u00a0=\u00a0exp(1\u00a0−\u00a06/5)\u00a0≈\u00a00.82');
    expect(text).toContain('BLEU\u00a0≈\u00a057.9');
  });

  it('和参考译文 1 一模一样：写 BLEU = 100，不写约等于', () => {
    const text = read('the cat is on the mat');
    expect(text).toContain('一样长（6 个词），不罚，BP = 1');
    expect(text).toContain('BLEU = 100。');
    expect(text).not.toContain('≈ 100');
  });

  it('比参考译文长：不罚', () => {
    expect(read('there is a cat on the mat the')).toContain(
      '译文 8 个词，比最接近的参考译文（7 个词）长，不罚，BP = 1',
    );
  });

  it('只有 4 元组没对上时，才提示单句常这样', () => {
    expect(read('on the mat is the cat')).toBe(
      '4 个词的片段一个也没对上，几何平均里乘进了一个 0，BLEU 就是 0。单独一句话常常这样，所以 BLEU 要在整个测试集上合起来算，见正文。',
    );
    expect(read('the the the the the the the')).toBe(
      '2 个词的片段一个也没对上，几何平均里乘进了一个 0，BLEU 就是 0。',
    );
  });

  it('不到 4 个词：缺几种片段就说几项', () => {
    expect(read('the cat is')).toBe(
      '译文只有 3 个词，没有 4 个词的片段，这一项精确率算不出来，BLEU 记为 0。',
    );
    expect(read('the cat')).toBe(
      '译文只有 2 个词，没有 3 个和 4 个词的片段，这两项精确率算不出来，BLEU 记为 0。',
    );
    expect(read('cat')).toBe(
      '译文只有 1 个词，没有 2 到 4 个词的片段，这三项精确率算不出来，BLEU 记为 0。',
    );
    expect(read('')).toBe('译文是空的，BLEU 是 0。点下面的词拼一句。');
  });
});
