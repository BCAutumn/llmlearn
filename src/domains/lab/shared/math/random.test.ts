import { describe, expect, it } from 'vitest';
import { mean, seededNormal, seededUniform, standardDeviation } from './random';

describe('可复现的随机数', () => {
  it('同一个种子给出同一串数，不同种子不同', () => {
    const a = seededUniform(7);
    const b = seededUniform(7);
    const c = seededUniform(8);
    const first = [a(), a(), a()];
    expect([b(), b(), b()]).toEqual(first);
    expect([c(), c(), c()]).not.toEqual(first);
    first.forEach((u) => {
      expect(u).toBeGreaterThanOrEqual(0);
      expect(u).toBeLessThan(1);
    });
  });

  it('正态随机数的均值接近 0、标准差接近 1', () => {
    const normal = seededNormal(42);
    const samples = Array.from({ length: 20000 }, normal);
    expect(Math.abs(mean(samples))).toBeLessThan(0.03);
    expect(Math.abs(standardDeviation(samples) - 1)).toBeLessThan(0.03);
  });

  it('标准差按定义计算', () => {
    expect(standardDeviation([2, 4, 4, 4, 5, 5, 7, 9])).toBe(2);
    expect(() => mean([])).toThrow();
  });
});
