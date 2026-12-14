/** 二维插图用的几何计算：纯函数，和渲染无关，方便单独验证。 */

export interface Point {
  readonly x: number;
  readonly y: number;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** 把坐标吸附到 step 的整数倍，并限制在 [-range, range] 内。 */
export function snapPoint(point: Point, step: number, range: number): Point {
  const snap = (v: number) => clamp(Math.round(v / step) * step, -range, range);
  return { x: snap(point.x), y: snap(point.y) };
}

/**
 * 箭头：返回去掉箭头长度后的线段终点，以及三角形箭头的三个顶点。
 * 线段太短时不画箭头。
 */
export function arrowGeometry(
  from: Point,
  to: Point,
  headSize: number,
): { lineEnd: Point; head: readonly [Point, Point, Point] } | undefined {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy);
  if (length < headSize * 0.6) return undefined;
  const ux = dx / length;
  const uy = dy / length;
  const base = { x: to.x - ux * headSize, y: to.y - uy * headSize };
  const half = headSize * 0.5;
  return {
    lineEnd: { x: to.x - ux * headSize * 0.7, y: to.y - uy * headSize * 0.7 },
    head: [
      to,
      { x: base.x - uy * half, y: base.y + ux * half },
      { x: base.x + uy * half, y: base.y - ux * half },
    ],
  };
}

/** 屏幕坐标系里（y 向下）从角 a0 转到 a1 的圆弧路径，角度按数学习惯（逆时针为正）。 */
export function arcPath(center: Point, radius: number, a0: number, a1: number): string {
  let delta = a1 - a0;
  while (delta > Math.PI) delta -= 2 * Math.PI;
  while (delta <= -Math.PI) delta += 2 * Math.PI;
  const start = { x: center.x + radius * Math.cos(a0), y: center.y - radius * Math.sin(a0) };
  const end = {
    x: center.x + radius * Math.cos(a0 + delta),
    y: center.y - radius * Math.sin(a0 + delta),
  };
  const sweep = delta > 0 ? 0 : 1;
  return `M${start.x.toFixed(1)},${start.y.toFixed(1)} A${radius},${radius} 0 0 ${sweep} ${end.x.toFixed(1)},${end.y.toFixed(1)}`;
}
