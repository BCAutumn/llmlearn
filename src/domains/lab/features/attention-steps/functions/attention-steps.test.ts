import { describe, expect, it } from 'vitest';
import { softmax } from '../../../shared/math/softmax';
import { W_K, W_Q, W_V, WORDS, X } from '../../../shared/toy-sentence/toy-sentence';
import { attentionSteps } from '../../../shared/math/scaled-attention';
import { TOY_STEPS } from './attention-steps';

// 2.5 节正文“一行公式，四步算完”里的数字都来自这里
const round = (values: readonly number[], digits: number) =>
  values.map((v) => Number(v.toFixed(digits)));
const EAT = WORDS.indexOf('吃');

describe('缩放点积注意力的四步', () => {
  it('d_k = 3，“吃”这一行：分数 (0, 0, 1, 4)，除以 √3 后约 (0, 0, 0.58, 2.31)', () => {
    expect(TOY_STEPS.dk).toBe(3);
    expect(TOY_STEPS.scores[EAT]).toEqual([0, 0, 1, 4]);
    expect(round(TOY_STEPS.scaled[EAT] ?? [], 2)).toEqual([0, 0, 0.58, 2.31]);
  });

  it('“吃”这一行的权重约 7.2%、7.2%、12.9%、72.7%；不缩放时“苹果”是 92.0%', () => {
    expect(
      round(
        (TOY_STEPS.weights[EAT] ?? []).map((w) => w * 100),
        1,
      ),
    ).toEqual([7.2, 7.2, 12.9, 72.7]);
    const unscaled = softmax(TOY_STEPS.scores[EAT] ?? []);
    expect(
      round(
        unscaled.map((w) => w * 100),
        1,
      )[3],
    ).toBe(92.0);
  });

  it('“吃”的输出约 (0.40, 1.52, 0.17)：“食物”这一维从 0.5 变成 1.52', () => {
    expect(round(TOY_STEPS.output[EAT] ?? [], 2)).toEqual([0.4, 1.52, 0.17]);
    expect(TOY_STEPS.values[EAT]?.[1]).toBe(0.5);
  });

  it('权重矩阵每一行之和为 1；输出第 i 行等于第 i 行权重乘各个 v 再相加', () => {
    TOY_STEPS.weights.forEach((row, i) => {
      expect(row.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
      const manual = [0, 1, 2].map((d) =>
        row.reduce((sum, w, j) => sum + w * (TOY_STEPS.values[j]?.[d] ?? NaN), 0),
      );
      manual.forEach((v, d) => expect(TOY_STEPS.output[i]?.[d]).toBeCloseTo(v, 12));
    });
  });
});

describe('注意力不知道词的先后顺序', () => {
  it('把输入的词打乱，每个词的输出不变，只是跟着换了位置（正文末尾的说法）', () => {
    const order = [3, 0, 2, 1];
    const shuffled = attentionSteps(
      order.map((i) => X[i] ?? []),
      W_Q,
      W_K,
      W_V,
    );
    order.forEach((original, position) => {
      (shuffled.output[position] ?? []).forEach((v, d) =>
        expect(v).toBeCloseTo(TOY_STEPS.output[original]?.[d] ?? NaN, 12),
      );
    });
  });
});
