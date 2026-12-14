import { matmul } from '../../../shared/math/linear-algebra';
import { FFN_PARAMS } from '../definitions/params';

/** 去掉 ReLU 后两层合成的一个矩阵 W₁W₂（3 × 3）。 */
export const MERGED_WEIGHT = matmul(FFN_PARAMS.w1, FFN_PARAMS.w2);

/** 合成后的偏置 b₁W₂ + b₂。 */
export const MERGED_BIAS = (matmul([FFN_PARAMS.b1], FFN_PARAMS.w2)[0] ?? []).map(
  (v, j) => v + (FFN_PARAMS.b2[j] ?? Number.NaN),
);

/** 被 ReLU 变成 0 的中间单元，返回下标（从 0 数）。 */
export function zeroedUnits(hidden: readonly number[]): number[] {
  return hidden.flatMap((v, j) => (v < 0 ? [j] : []));
}
