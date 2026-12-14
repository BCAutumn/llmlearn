import { describe, expect, it } from 'vitest';
import { INITIAL_KEYS, INITIAL_QUERY, VALUES } from '../definitions/palette';
import { lookUpColor, rgbToCss } from './soft-lookup';

const percents = (values: readonly number[]) => values.map((v) => Number((v * 100).toFixed(1)));

describe('用颜色理解软查找', () => {
  it('初始状态：分数 (2, 1, −2, −1)，权重约 69.6%、25.6%、1.3%、3.5%', () => {
    const result = lookUpColor(INITIAL_QUERY, INITIAL_KEYS, VALUES, { scale: 1, hard: false });
    expect(result.scores).toEqual([2, 1, -2, -1]);
    expect(percents(result.weights)).toEqual([69.6, 25.6, 1.3, 3.5]);
  });

  it('输出是值的加权平均，每个通道都落在各个值的范围之内', () => {
    const { output } = lookUpColor(INITIAL_QUERY, INITIAL_KEYS, VALUES, { scale: 1, hard: false });
    output.forEach((channel, c) => {
      const column = VALUES.map((v) => v.rgb[c] ?? 0);
      expect(channel).toBeGreaterThanOrEqual(Math.min(...column));
      expect(channel).toBeLessThanOrEqual(Math.max(...column));
    });
  });

  it('分数放大得越多，权重越集中到分数最高的键上，最后接近硬查找', () => {
    const top = (scale: number) =>
      lookUpColor(INITIAL_QUERY, INITIAL_KEYS, VALUES, { scale, hard: false }).weights[0] ?? 0;
    expect(top(0.25)).toBeLessThan(top(1));
    expect(top(1)).toBeLessThan(top(4));
    expect(top(4)).toBeGreaterThan(0.98);
  });

  it('硬查找只取分数最高的那个值', () => {
    const result = lookUpColor(INITIAL_QUERY, INITIAL_KEYS, VALUES, { scale: 1, hard: true });
    expect(result.weights).toEqual([1, 0, 0, 0]);
    expect(result.output).toEqual(VALUES[0]?.rgb);
  });

  it('查询是零向量时，四个权重相同，输出是四种颜色的平均', () => {
    const result = lookUpColor({ x: 0, y: 0 }, INITIAL_KEYS, VALUES, { scale: 1, hard: false });
    result.weights.forEach((w) => expect(w).toBeCloseTo(0.25, 12));
  });

  it('写成 CSS 时四舍五入并截断到 0 到 255', () => {
    expect(rgbToCss([12.4, 255.6, -3])).toBe('rgb(12 255 0)');
  });
});
