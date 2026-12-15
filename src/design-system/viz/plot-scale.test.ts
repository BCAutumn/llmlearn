import { describe, expect, it } from 'vitest';
import { linearScale, linePath, sampleFunction } from './plot-scale';

const box = { left: 0, top: 0, width: 100, height: 100 };
const toSvg = (p: { x: number; y: number }) => ({ x: p.x * 10, y: 100 - p.y * 10 });

describe('折线图的坐标换算', () => {
  it('线性映射：端点对端点，纵轴可以反向', () => {
    const y = linearScale([0, 5], [200, 0]);
    expect(y(0)).toBe(200);
    expect(y(5)).toBe(0);
    expect(y(2.5)).toBe(100);
  });

  it('范围是一个点时报错', () => {
    expect(() => linearScale([1, 1], [0, 10])).toThrow();
  });

  it('遇到无穷大断开路径，下一段重新起笔', () => {
    const path = linePath(
      [
        { x: 0, y: 1 },
        { x: 1, y: Number.POSITIVE_INFINITY },
        { x: 2, y: 1 },
        { x: 3, y: 2 },
      ],
      toSvg,
      box,
    );
    expect(path).toBe('M0.0,90.0M20.0,90.0L30.0,80.0');
  });

  it('极大的有限值夹到画布外不远处', () => {
    const path = linePath([{ x: 0, y: 1e9 }], toSvg, box);
    expect(path).toBe('M0.0,-100.0');
  });

  it('等距取样包含两个端点', () => {
    const points = sampleFunction((x) => x * x, 0, 2, 4);
    expect(points.map((p) => p.x)).toEqual([0, 0.5, 1, 1.5, 2]);
    expect(points[4]?.y).toBe(4);
  });
});
