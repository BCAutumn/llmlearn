/**
 * 实验用的线性代数。规模都很小（几行几列），追求的是和教材公式逐字对应、
 * 容易核对，而不是性能。
 */

export type Vector = readonly number[];
export type Matrix = readonly Vector[];

export function dot(a: Vector, b: Vector): number {
  if (a.length !== b.length) throw new Error(`点积要求两个向量维度相同：${a.length} ≠ ${b.length}`);
  return a.reduce((sum, value, i) => sum + value * (b[i] ?? 0), 0);
}

export function norm(a: Vector): number {
  return Math.sqrt(dot(a, a));
}

export function transpose(m: Matrix): number[][] {
  const cols = m[0]?.length ?? 0;
  return Array.from({ length: cols }, (_, j) => m.map((row) => row[j] ?? 0));
}

export function column(m: Matrix, j: number): number[] {
  return m.map((row) => row[j] ?? 0);
}

export function matmul(a: Matrix, b: Matrix): number[][] {
  const inner = a[0]?.length ?? 0;
  if (inner !== b.length) {
    throw new Error(`矩阵乘法要求左边的列数等于右边的行数：${inner} ≠ ${b.length}`);
  }
  const cols = b[0]?.length ?? 0;
  return a.map((row) => Array.from({ length: cols }, (_, j) => dot(row, column(b, j))));
}
