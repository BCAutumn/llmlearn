import type { Point } from '../../../../../design-system/viz/geometry';
import { dot, norm } from '../../../shared/math/linear-algebra';

export interface Alignment {
  readonly dot: number;
  readonly normA: number;
  readonly normB: number;
  /** 两个向量都非零时才有夹角。 */
  readonly cosine: number | undefined;
  readonly angleDegrees: number | undefined;
  /** b 在 a 方向上的投影点；a 为零向量时不存在。 */
  readonly projection: Point | undefined;
  readonly verdict: string;
}

/**
 * 计算两个二维向量的点积及其几何解读。
 * 判语的阈值按余弦划分，和正文“同方向最大、垂直为 0、反方向为负”的叙述一一对应。
 */
export function describeAlignment(a: Point, b: Point): Alignment {
  const va = [a.x, a.y];
  const vb = [b.x, b.y];
  const d = dot(va, vb);
  const normA = norm(va);
  const normB = norm(vb);
  const projection =
    normA === 0 ? undefined : { x: (a.x * d) / normA ** 2, y: (a.y * d) / normA ** 2 };

  if (normA === 0 || normB === 0) {
    return {
      dot: d,
      normA,
      normB,
      cosine: undefined,
      angleDegrees: undefined,
      projection,
      verdict: '有一个向量长度为 0，点积为 0',
    };
  }
  const cosine = Math.min(1, Math.max(-1, d / (normA * normB)));
  return {
    dot: d,
    normA,
    normB,
    cosine,
    angleDegrees: (Math.acos(cosine) * 180) / Math.PI,
    projection,
    verdict: verdictFor(cosine),
  };
}

function verdictFor(cosine: number): string {
  if (cosine > 0.95) return '几乎同方向：点积接近最大值 |a||b|';
  if (cosine > 0.2) return '方向相近：点积为正';
  if (cosine >= -0.2) return '接近垂直：点积接近 0';
  if (cosine >= -0.95) return '方向相反：点积为负';
  return '几乎反方向：点积接近最小值 −|a||b|';
}
