/**
 * 小表盘的几何：角度按数学习惯，0 指向右边，逆时针为正，和 RoFormer 论文的旋转方向一致。
 * 屏幕坐标的 y 向下，所以纵坐标要取负。
 */
import type { Point } from '../../../../design-system/viz/geometry';

const TURN = 2 * Math.PI;

/** 圆周上角度为 angle 的点。 */
export function polar(center: Point, radius: number, angle: number): Point {
  return { x: center.x + radius * Math.cos(angle), y: center.y - radius * Math.sin(angle) };
}

/**
 * 从角度 from 逆时针扫到 to 的扇形。扫过一整圈或更多时返回 undefined，调用方改画整个圆：
 * SVG 的圆弧命令画不出首尾重合的整圆。
 */
export function sectorPath(
  center: Point,
  radius: number,
  from: number,
  to: number,
): string | undefined {
  const sweep = to - from;
  if (sweep >= TURN - 1e-9) return undefined;
  if (sweep <= 0) return '';
  const start = polar(center, radius, from);
  const end = polar(center, radius, to);
  const large = sweep > Math.PI ? 1 : 0;
  const f = (v: number) => v.toFixed(2);
  return `M${f(center.x)},${f(center.y)} L${f(start.x)},${f(start.y)} A${radius},${radius} 0 ${large} 0 ${f(end.x)},${f(end.y)} Z`;
}
