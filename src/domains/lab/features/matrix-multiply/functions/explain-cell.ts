import { dot, type Matrix } from '../../../shared/math/linear-algebra';

export interface CellExplanation {
  readonly row: number;
  readonly col: number;
  /** 参与点积的两组数：左矩阵第 row 行、右矩阵第 col 列（即 K 的第 col 行）。 */
  readonly pairs: readonly (readonly [number, number])[];
  readonly value: number;
}

/**
 * 解释 S = Q Kᵀ 里第 (row, col) 个数是怎么来的：它就是 q_row 与 k_col 的点积。
 * 直接用 K 的行而不是 Kᵀ 的列，是因为教材正是这样讲的：转置只是为了让行“竖起来”。
 */
export function explainCell(q: Matrix, k: Matrix, row: number, col: number): CellExplanation {
  const qi = q[row];
  const kj = k[col];
  if (qi === undefined || kj === undefined) throw new Error(`格子 (${row}, ${col}) 超出矩阵范围`);
  return {
    row,
    col,
    pairs: qi.map((value, d) => [value, kj[d] ?? 0] as const),
    value: dot(qi, kj),
  };
}

/** 自动演示时依次走过每个格子：按行优先的顺序循环。 */
export function nextCell(
  rows: number,
  cols: number,
  current: readonly [number, number],
): [number, number] {
  const index = (current[0] * cols + current[1] + 1) % (rows * cols);
  return [Math.floor(index / cols), index % cols];
}
