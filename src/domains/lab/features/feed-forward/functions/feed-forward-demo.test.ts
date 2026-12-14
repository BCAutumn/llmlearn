import { describe, expect, it } from 'vitest';
import { feedForward, feedForwardSteps } from '../../../shared/math/feed-forward';
import { matmul } from '../../../shared/math/linear-algebra';
import { WORDS, X } from '../../../shared/toy-sentence/toy-sentence';
import { FFN_PARAMS } from '../definitions/params';
import { MERGED_BIAS, MERGED_WEIGHT, zeroedUnits } from './feed-forward-demo';

const round = (v: readonly number[], d = 2) => v.map((x) => Number(x.toFixed(d)));

describe('前馈网络示例', () => {
  it('每个词都有中间值被 ReLU 变成 0，也有保留下来的', () => {
    X.forEach((x) => {
      const { hidden } = feedForwardSteps(x, FFN_PARAMS);
      const zeroed = zeroedUnits(hidden).length;
      expect(zeroed).toBeGreaterThanOrEqual(2);
      expect(hidden.length - zeroed).toBeGreaterThanOrEqual(2);
    });
  });

  it('“吃”的中间值：3 个负数（h₂、h₃、h₄）被变成 0', () => {
    const eat = X[WORDS.indexOf('吃')] ?? [];
    const steps = feedForwardSteps(eat, FFN_PARAMS);
    expect(round(steps.hidden, 1)).toEqual([2, -1.8, -1.2, -2.2, 0.4, 1]);
    expect(zeroedUnits(steps.hidden)).toEqual([1, 2, 3]);
    expect(round(steps.activated, 1)).toEqual([2, 0, 0, 0, 0.4, 1]);
  });

  it('换成“我”，被关掉的是另一批：h₁ 和 h₆', () => {
    const me = feedForwardSteps(X[WORDS.indexOf('我')] ?? [], FFN_PARAMS);
    expect(zeroedUnits(me.hidden)).toEqual([0, 5]);
  });

  it('去掉 ReLU：输出等于 x(W₁W₂) + (b₁W₂ + b₂)，且和保留 ReLU 时明显不同', () => {
    X.forEach((x) => {
      const linear = feedForwardSteps(x, FFN_PARAMS, false).output;
      const merged = (matmul([x], MERGED_WEIGHT)[0] ?? []).map((v, j) => v + (MERGED_BIAS[j] ?? 0));
      linear.forEach((v, j) => expect(v).toBeCloseTo(merged[j] ?? Number.NaN, 12));
    });
    const eat = X[WORDS.indexOf('吃')] ?? [];
    const withRelu = feedForwardSteps(eat, FFN_PARAMS).output;
    const without = feedForwardSteps(eat, FFN_PARAMS, false).output;
    expect(Math.hypot(...withRelu.map((v, j) => v - (without[j] ?? 0)))).toBeGreaterThan(3);
  });

  it('整句话逐行计算：第 i 行的输出只取决于第 i 个词', () => {
    const all = feedForward(X, FFN_PARAMS);
    X.forEach((x, i) => expect(all[i]).toEqual(feedForwardSteps(x, FFN_PARAMS).output));
  });
});
