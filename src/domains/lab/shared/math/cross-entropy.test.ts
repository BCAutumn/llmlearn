import { describe, expect, it } from 'vitest';
import {
  crossEntropy,
  meanLoss,
  negativeLogLikelihood,
  perplexity,
  scoreGradient,
  smoothedTarget,
} from './cross-entropy';

const round = (value: number, digits: number) => Number(value.toFixed(digits));

describe('交叉熵（正文引用的数）', () => {
  it('−ln p：p = 1 时为 0，p = 0 时为 +∞，p 从 50% 到 90% 损失从 0.69 降到 0.11', () => {
    expect(negativeLogLikelihood(1)).toBe(-0);
    expect(negativeLogLikelihood(0)).toBe(Number.POSITIVE_INFINITY);
    expect(round(negativeLogLikelihood(0.5), 2)).toBe(0.69);
    expect(round(negativeLogLikelihood(0.9), 2)).toBe(0.11);
    expect(round(negativeLogLikelihood(0.01), 2)).toBe(4.61);
    expect(() => negativeLogLikelihood(1.2)).toThrow();
  });

  it('答案是独热向量时，交叉熵就是 −ln p_y', () => {
    expect(crossEntropy([0, 1, 0], [0.2, 0.7, 0.1])).toBeCloseTo(-Math.log(0.7), 12);
    // 答案之外的词概率为 0 也不会算出 NaN
    expect(crossEntropy([0, 1], [0, 1])).toBe(0);
  });

  it('论文 base 模型困惑度 4.92 → 平均损失约 1.59，几何平均概率约 20.3%', () => {
    expect(round(Math.log(4.92), 2)).toBe(1.59);
    expect(round(100 / 4.92, 1)).toBe(20.3);
    expect(perplexity(Math.log(4.92))).toBeCloseTo(4.92, 12);
  });

  it('对 37000 个词元一视同仁：每步损失 ln 37000 ≈ 10.5，困惑度 37000', () => {
    const p = 1 / 37000;
    expect(round(meanLoss([p, p, p]), 1)).toBe(10.5);
    expect(round(perplexity(meanLoss([p, p])), 6)).toBe(37000);
  });

  it('标签平滑：K = 10、ε = 0.1，正确的词 0.91，其余每个 0.01，加起来是 1', () => {
    const q = smoothedTarget(10, 3, 0.1);
    expect(round(q[3] ?? 0, 10)).toBe(0.91);
    expect(round(q[0] ?? 0, 10)).toBe(0.01);
    expect(q.reduce((s, v) => s + v, 0)).toBeCloseTo(1, 12);
    expect(() => smoothedTarget(10, 10, 0.1)).toThrow();
    expect(() => smoothedTarget(10, 0, 1)).toThrow();
  });

  it('对分数的梯度是 p − q：正确的词为负，其余的词就是它们的概率', () => {
    const g = scoreGradient([0, 1, 0], [0.5, 0.2, 0.3]);
    expect(g.map((v) => round(v, 10))).toEqual([0.5, -0.8, 0.3]);
  });
});
