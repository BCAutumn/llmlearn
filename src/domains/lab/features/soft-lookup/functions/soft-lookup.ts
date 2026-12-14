import type { Point } from '../../../../../design-system/viz/geometry';
import { attend } from '../../../shared/math/attention';
import type { ColorValue, Rgb } from '../definitions/palette';

export interface LookupResult {
  readonly scores: readonly number[];
  readonly weights: readonly number[];
  readonly output: Rgb;
}

const asVector = (p: Point) => [p.x, p.y];

/** 一次查找：查询和每个键打分，乘上放大倍数，归一化成权重，再按权重混合颜色。 */
export function lookUpColor(
  query: Point,
  keys: readonly Point[],
  values: readonly ColorValue[],
  options: { readonly scale: number; readonly hard: boolean },
): LookupResult {
  const { scores, weights, output } = attend(
    asVector(query),
    keys.map(asVector),
    values.map((v) => [...v.rgb]),
    options,
  );
  const [r = 0, g = 0, b = 0] = output;
  return { scores, weights, output: [r, g, b] };
}

/** 颜色写成 CSS：先四舍五入并截到 0 到 255，避免浮点误差产生非法值。 */
export function rgbToCss([r, g, b]: Rgb): string {
  const channel = (c: number) => Math.min(255, Math.max(0, Math.round(c)));
  return `rgb(${channel(r)} ${channel(g)} ${channel(b)})`;
}
