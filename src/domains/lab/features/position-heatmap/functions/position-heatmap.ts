import {
  angularSpeed,
  positionalEncodingTable,
  wavelength,
} from '../../../shared/math/positional-encoding';

// 热力图的尺寸：64 维、前 50 个位置。比论文的 512 小得多，但左快右慢的规律一样
export const D_MODEL = 64;
export const POSITIONS = 50;
export const TABLE = positionalEncodingTable(POSITIONS, D_MODEL);

/** 下方小图跟踪的 4 根指针：d_model = 64 时，它们的转速正好是 1、0.1、0.01、0.001。 */
export const TRACKED_POINTERS = [0, 8, 16, 24] as const;

export interface CellInfo {
  /** 第几根指针，也就是公式里的 i。 */
  readonly pointer: number;
  readonly kind: 'sin' | 'cos';
  /** 这根指针每一步转的弧度 ω_i。 */
  readonly speed: number;
  /** 这根指针转一圈要走多少个位置。 */
  readonly wavelength: number;
  readonly value: number;
}

/** 第 pos 行、第 dim 列那一格的来历。 */
export function cellInfo(pos: number, dim: number): CellInfo {
  const pointer = Math.floor(dim / 2);
  return {
    pointer,
    kind: dim % 2 === 0 ? 'sin' : 'cos',
    speed: angularSpeed(pointer, D_MODEL),
    wavelength: wavelength(pointer, D_MODEL),
    value: TABLE[pos]?.[dim] ?? Number.NaN,
  };
}
