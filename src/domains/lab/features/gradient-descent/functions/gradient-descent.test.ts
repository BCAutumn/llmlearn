import { describe, expect, it } from 'vitest';
import { bowlGradient, bowlLoss, descend, MAX_STEPS, sgdFactors, START } from './gradient-descent';

const round = (value: number, digits: number) => Number(value.toFixed(digits));
const at = (path: readonly { x: number; y: number }[], step: number) => {
  const w = path[step];
  if (w === undefined) throw new Error(`没有第 ${step} 步`);
  return w;
};

describe('梯度下降与 Adam（正文和图里引用的数）', () => {
  it('起点 (−4, 1.5) 的损失是 12.05，梯度是 (−0.4, 15)', () => {
    expect(round(bowlLoss(START), 2)).toBe(12.05);
    expect(bowlGradient(START)).toEqual({ x: -0.4, y: 15 });
  });

  it('路径包含起点，长度是步数加 1', () => {
    expect(descend('sgd', 0.05, MAX_STEPS)).toHaveLength(MAX_STEPS + 1);
    expect(descend('adam', 0.1, 0)).toEqual([START]);
  });

  it('学习率 0.05：10 步掉进谷底，之后沿谷底慢慢挪，50 步后 w₁ 还在 −3.11', () => {
    const path = descend('sgd', 0.05, 50);
    expect(Math.abs(at(path, 10).y)).toBeLessThan(0.01);
    expect(round(at(path, 50).x, 2)).toBe(-3.11);
    expect(round(bowlLoss(at(path, 50)), 2)).toBe(0.48);
  });

  it('学习率 0.19：w₂ 每一步都变号，来回摆；50 步后 w₁ 到了 −1.53', () => {
    const path = descend('sgd', 0.19, 50);
    expect(at(path, 1).y).toBeLessThan(0);
    expect(at(path, 2).y).toBeGreaterThan(0);
    expect(round(at(path, 50).x, 2)).toBe(-1.53);
  });

  it('学习率 0.2：w₂ 在 1.5 和 −1.5 之间跳，永远停不下', () => {
    const path = descend('sgd', 0.2, 50);
    expect(round(at(path, 49).y, 6)).toBe(-1.5);
    expect(round(at(path, 50).y, 6)).toBe(1.5);
  });

  it('学习率 0.21：越摆越远，10 步后损失涨到 76', () => {
    const path = descend('sgd', 0.21, 50);
    expect(Math.round(bowlLoss(at(path, 10)))).toBe(76);
  });

  it('陡的方向每步乘 1 − 10η，平缓的方向乘 1 − 0.1η：η = 0.19 时平缓方向每步只缩小约 2%', () => {
    expect(round(sgdFactors(0.19).y, 6)).toBe(-0.9);
    expect(round(sgdFactors(0.19).x, 3)).toBe(0.981);
    expect(round(sgdFactors(0.2).y, 12)).toBe(-1);
  });

  it('Adam，学习率 0.1：50 步后到了 (−0.13, 0.10) 附近，损失约 0.05', () => {
    const w = at(descend('adam', 0.1, 50), 50);
    expect(round(w.x, 2)).toBe(-0.13);
    expect(round(w.y, 2)).toBe(0.1);
    expect(round(bowlLoss(w), 2)).toBe(0.05);
  });

  it('Adam 的第一步：两个参数各挪 α，不管梯度差了几十倍', () => {
    const w = at(descend('adam', 0.1, 1), 1);
    expect(round(START.x - w.x, 6)).toBe(-0.1);
    expect(round(START.y - w.y, 6)).toBe(0.1);
  });

  it('梯度下降在滑块范围（0.01 到 0.25）内怎么调，50 步后损失最低也只到 0.12，在 η = 0.19', () => {
    const rates = Array.from({ length: 25 }, (_, i) => (i + 1) / 100);
    const losses = rates.map((lr) => bowlLoss(at(descend('sgd', lr, 50), 50)));
    const best = Math.min(...losses);
    expect(round(best, 2)).toBe(0.12);
    expect(rates[losses.indexOf(best)]).toBe(0.19);
    expect(bowlLoss(at(descend('adam', 0.1, 50), 50))).toBeLessThan(best / 2);
  });

  it('学习率和步数不合法时报错', () => {
    expect(() => descend('sgd', 0, 3)).toThrow();
    expect(() => descend('sgd', 0.1, 1.5)).toThrow();
  });
});
