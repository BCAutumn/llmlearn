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

/**
 * 独热向量：长度为 size，第 position 位（从 1 数起，和教材里“第几行”的说法一致）是 1，其余是 0。
 * 用它左乘嵌入矩阵，结果正好是嵌入矩阵的第 position 行，这就是“查表也是矩阵乘法”。
 */
export function oneHot(position: number, size: number): number[] {
  if (!Number.isInteger(position) || position < 1 || position > size) {
    throw new Error(`独热向量的位置必须在 1 到 ${size} 之间：${position}`);
  }
  return Array.from({ length: size }, (_, i) => (i + 1 === position ? 1 : 0));
}

/** 把几个行数相同的矩阵左右拼在一起，对应多头注意力里的 Concat。 */
export function concatColumns(...matrices: readonly Matrix[]): number[][] {
  const rows = matrices[0]?.length ?? 0;
  if (matrices.some((m) => m.length !== rows)) throw new Error('左右拼接要求每个矩阵行数相同');
  return Array.from({ length: rows }, (_, i) => matrices.flatMap((m) => [...(m[i] ?? [])]));
}
