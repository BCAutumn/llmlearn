import { describe, expect, it } from 'vitest';
import { feedForward, feedForwardSteps, relu } from './feed-forward';
import { matmul } from './linear-algebra';

const PARAMS = {
  w1: [
    [1, -1, 0.5],
    [0, 2, -1],
  ],
  b1: [0, -1, 0.2],
  w2: [
    [1, 0],
    [0.5, -1],
    [2, 1],
  ],
  b2: [0.1, -0.2],
};

describe('前馈网络', () => {
  it('ReLU 把负数变成 0，正数不变', () => {
    expect(relu([1.2, -0.5, 0.3, -2])).toEqual([1.2, 0, 0.3, 0]);
  });

  it('按公式 max(0, xW₁ + b₁)W₂ + b₂ 逐步计算', () => {
    const steps = feedForwardSteps([1, 1], PARAMS);
    expect(steps.hidden.map((v) => Number(v.toFixed(12)))).toEqual([1, 0, -0.3]);
    expect(steps.activated).toEqual([1, 0, 0]);
    expect(steps.output.map((v) => Number(v.toFixed(12)))).toEqual([1.1, -0.2]);
  });

  it('整句话逐行计算，交换两行只会交换输出的两行', () => {
    const a = feedForward(
      [
        [1, 1],
        [0.3, -2],
      ],
      PARAMS,
    );
    const b = feedForward(
      [
        [0.3, -2],
        [1, 1],
      ],
      PARAMS,
    );
    expect(b).toEqual([a[1], a[0]]);
  });

  it('去掉 ReLU，两层就合并成一层：x(W₁W₂) + (b₁W₂ + b₂)', () => {
    const x = [0.7, -1.3];
    const merged = matmul(PARAMS.w1, PARAMS.w2);
    const bias = (matmul([PARAMS.b1], PARAMS.w2)[0] ?? []).map((v, j) => v + (PARAMS.b2[j] ?? 0));
    const expected = (matmul([x], merged)[0] ?? []).map((v, j) => v + (bias[j] ?? 0));
    const got = feedForwardSteps(x, PARAMS, false).output;
    got.forEach((v, j) => expect(v).toBeCloseTo(expected[j] ?? Number.NaN, 12));
  });
});
