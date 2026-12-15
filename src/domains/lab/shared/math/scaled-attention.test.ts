import { describe, expect, it } from 'vitest';
import { attentionSteps, causalMask, crossAttentionSteps } from './scaled-attention';

const I2 = [
  [1, 0],
  [0, 1],
];

describe('causalMask', () => {
  it('下三角（含对角线）为 true：每个位置只能看自己和前面的位置', () => {
    expect(causalMask(3)).toEqual([
      [true, false, false],
      [true, true, false],
      [true, true, true],
    ]);
  });
});

describe('attentionSteps 加掩码', () => {
  const x = [
    [1, 0],
    [0, 1],
    [1, 1],
  ];
  const steps = attentionSteps(x, I2, I2, I2, causalMask(3));

  it('被遮住的分数是 −∞，权重是 0，每行仍然加起来是 1', () => {
    expect(steps.masked[0]?.[1]).toBe(Number.NEGATIVE_INFINITY);
    expect(steps.masked[1]?.[2]).toBe(Number.NEGATIVE_INFINITY);
    expect(steps.weights[0]).toEqual([1, 0, 0]);
    expect(steps.weights[1]?.[2]).toBe(0);
    for (const row of steps.weights) {
      expect(row.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
    }
  });

  it('不加掩码时 masked 就是 scaled', () => {
    const plain = attentionSteps(x, I2, I2, I2);
    expect(plain.masked).toEqual(plain.scaled);
  });

  it('整行都被遮住时报错，而不是算出 NaN', () => {
    expect(() =>
      attentionSteps(x, I2, I2, I2, [
        [false, false, false],
        [true, true, false],
        [true, true, true],
      ]),
    ).toThrow();
  });
});

describe('crossAttentionSteps', () => {
  it('查询来自一个序列、键值来自另一个序列，分数矩阵是“查询个数 × 键的个数”', () => {
    const decoder = [
      [1, 0],
      [0, 1],
      [1, 1],
    ];
    const encoder = [
      [1, 0],
      [0, 1],
    ];
    const steps = crossAttentionSteps(decoder, encoder, I2, I2, I2);
    expect(steps.scores.length).toBe(3);
    expect(steps.scores[0]?.length).toBe(2);
    expect(steps.output.length).toBe(3);
    expect(steps.output[0]?.length).toBe(2);
  });
});
