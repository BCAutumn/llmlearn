/** 折线图的坐标换算：纯函数，和渲染无关，方便单独验证。 */
import type { Point } from './geometry';

export interface PlotBox {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/** 把数据区间 [d0, d1] 线性映射到画布区间 [r0, r1]。 */
export function linearScale(
  domain: readonly [number, number],
  range: readonly [number, number],
): (value: number) => number {
  const [d0, d1] = domain;
  const [r0, r1] = range;
  if (d0 === d1) throw new Error('坐标轴的范围不能是一个点');
  return (value) => r0 + ((value - d0) / (d1 - d0)) * (r1 - r0);
}

/**
 * 把一串数据点连成 SVG 路径。
 *
 * 遇到 ±∞ 或 NaN 就断开，下一段重新起笔：例如 −ln p 在 p = 0 处是 +∞，曲线应当在那里断开，
 * 而不是连到一个画不出来的点上。有限但极大的值先夹到画布外不远处，路径坐标才不会大得离谱；
 * 超出画布的部分由图里的裁剪区域剪掉。
 */
export function linePath(
  points: readonly Point[],
  toSvg: (p: Point) => Point,
  box: PlotBox,
): string {
  const margin = Math.max(box.width, box.height);
  const clampTo = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
  let path = '';
  let penDown = false;
  for (const p of points) {
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) {
      penDown = false;
      continue;
    }
    const s = toSvg(p);
    const x = clampTo(s.x, box.left - margin, box.left + box.width + margin);
    const y = clampTo(s.y, box.top - margin, box.top + box.height + margin);
    path += `${penDown ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`;
    penDown = true;
  }
  return path;
}

/** 在 [a, b] 上等距取 n + 1 个点，画函数曲线用。 */
export function sampleFunction(f: (x: number) => number, a: number, b: number, n: number): Point[] {
  return Array.from({ length: n + 1 }, (_, i) => {
    const x = a + ((b - a) * i) / n;
    return { x, y: f(x) };
  });
}
