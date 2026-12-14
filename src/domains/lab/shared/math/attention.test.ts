import { describe, expect, it } from 'vitest';
import { attend, hardWeights, scoreAll, weightedSum } from './attention';

describe('注意力的三步', () => {
  it('打分：查询和每个键各做一次点积', () => {
    expect(
      scoreAll(
        [0, 2, 0],
        [
          [0, 0, 2],
          [2, 0, 0.3],
          [2, 0.5, 0],
          [0, 2, 0],
        ],
      ),
    ).toEqual([0, 0, 1, 4]);
  });

  it('加权求和：Σ w_j v_j', () => {
    expect(
      weightedSum(
        [0.25, 0.75],
        [
          [4, 0],
          [0, 8],
        ],
      ),
    ).toEqual([1, 6]);
    expect(() => weightedSum([1], [[1], [2]])).toThrow();
    expect(() => weightedSum([0.5, 0.5], [[1, 2], [3]])).toThrow();
  });

  it('硬查找：最高分得 1，并列取第一个', () => {
    expect(hardWeights([1, 3, 3, 0])).toEqual([0, 1, 0, 0]);
    expect(hardWeights([])).toEqual([]);
  });

  it('放大倍数乘在分数上，等价于把温度设成它的倒数', () => {
    const keys = [
      [1, 0],
      [0, 1],
    ];
    const values = [
      [1, 0],
      [0, 1],
    ];
    const a = attend([2, 1], keys, values, { scale: 2 });
    const b = attend([4, 2], keys, values);
    a.weights.forEach((w, i) => expect(w).toBeCloseTo(b.weights[i] ?? NaN, 12));
    expect(a.scores).toEqual([2, 1]);
  });
});
