import { describe, expect, it } from 'vitest';
import { INITIAL_PROBABILITIES, summarizeLoss } from './loss-curve';

const round = (value: number, digits: number) => Number(value.toFixed(digits));

describe('一句话的损失（正文表格和图里的数）', () => {
  const summary = summarizeLoss(INITIAL_PROBABILITIES);

  it('5 个位置的损失 −ln p', () => {
    expect(summary.positions.map((p) => round(p.loss, 2))).toEqual([0.69, 0.51, 1.61, 0.36, 0.22]);
    expect(summary.positions.map((p) => `${p.input}→${p.answer}`)).toEqual([
      '<s>→我',
      '我→爱',
      '爱→吃',
      '吃→苹果',
      '苹果→</s>',
    ]);
  });

  it('总损失 3.39，平均 0.68，困惑度 1.97', () => {
    expect(round(summary.total, 2)).toBe(3.39);
    expect(round(summary.mean, 2)).toBe(0.68);
    expect(round(summary.perplexity, 2)).toBe(1.97);
  });

  it('总损失等于整句概率的 −ln：乘法变成了加法', () => {
    const sentence = INITIAL_PROBABILITIES.reduce((product, p) => product * p, 1);
    expect(round(sentence * 100, 2)).toBe(3.36);
    expect(-Math.log(sentence)).toBeCloseTo(summary.total, 12);
  });

  it('困惑度是几何平均概率的倒数', () => {
    const geometric = INITIAL_PROBABILITIES.reduce((product, p) => product * p, 1) ** (1 / 5);
    expect(summary.perplexity).toBeCloseTo(1 / geometric, 12);
  });

  it('第 3 个位置的 p 从 20% 提到 50%，平均损失降到 0.50', () => {
    const better = summarizeLoss([0.5, 0.6, 0.5, 0.7, 0.8]);
    expect(round(better.mean, 2)).toBe(0.5);
  });

  it('长度不对时报错', () => {
    expect(() => summarizeLoss([0.5])).toThrow();
  });
});
