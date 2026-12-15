/**
 * 缩放点积注意力的矩阵写法：softmax(QKᵀ / √d_k) V，保留每一步的中间结果，
 * 方便插图逐步展示。2.5 节的四步图、2.6 节的“顺序盲”实验和 2.8 节的掩码实验都用它。
 */
import { matmul, transpose, type Matrix } from './linear-algebra';
import { rowSoftmax } from './softmax';

/** 掩码矩阵：allowed[i][j] 为 true 表示第 i 行的查询可以看第 j 列的键。 */
export type Mask = readonly (readonly boolean[])[];

export interface AttentionSteps {
  readonly dk: number;
  readonly queries: Matrix;
  readonly keys: Matrix;
  readonly values: Matrix;
  /** ① S = QKᵀ */
  readonly scores: Matrix;
  /** ② S / √d_k */
  readonly scaled: Matrix;
  /** 加掩码：不允许看的位置换成 −∞；不加掩码时和 scaled 相同 */
  readonly masked: Matrix;
  /** ③ 按行 softmax，得到权重矩阵 A */
  readonly weights: Matrix;
  /** ④ A V */
  readonly output: Matrix;
}

/**
 * 因果掩码：第 i 个位置只能看第 0 到第 i 个位置（自己和前面的词）。
 * 论文 §3.2.3 的说法是把“非法连接”在 softmax 之前设成 −∞。
 */
export function causalMask(n: number): boolean[][] {
  return Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => j <= i));
}

/**
 * 查询和键值来自不同的序列：xq 提供查询，xkv 提供键和值。
 * 自注意力是 xq = xkv 的特例；交叉注意力里 xq 来自解码器，xkv 来自编码器的输出。
 */
export function crossAttentionSteps(
  xq: Matrix,
  xkv: Matrix,
  wq: Matrix,
  wk: Matrix,
  wv: Matrix,
  mask?: Mask,
): AttentionSteps {
  const queries = matmul(xq, wq);
  const keys = matmul(xkv, wk);
  const values = matmul(xkv, wv);
  const dk = keys[0]?.length ?? 0;
  if (dk === 0) throw new Error('键向量的维度不能是 0');
  const scores = matmul(queries, transpose(keys));
  const scaled = scores.map((row) => row.map((s) => s / Math.sqrt(dk)));
  const masked = applyMask(scaled, mask);
  const weights = rowSoftmax(masked);
  return {
    dk,
    queries,
    keys,
    values,
    scores,
    scaled,
    masked,
    weights,
    output: matmul(weights, values),
  };
}

export function attentionSteps(
  x: Matrix,
  wq: Matrix,
  wk: Matrix,
  wv: Matrix,
  mask?: Mask,
): AttentionSteps {
  return crossAttentionSteps(x, x, wq, wk, wv, mask);
}

/** 不允许看的位置换成 −∞：softmax 里 e^(−∞) = 0，这些位置的权重正好是 0。 */
function applyMask(scaled: Matrix, mask: Mask | undefined): Matrix {
  if (mask === undefined) return scaled;
  return scaled.map((row, i) => {
    const allowed = mask[i];
    if (allowed?.length !== row.length) throw new Error(`掩码第 ${i + 1} 行的长度和分数矩阵不一致`);
    // 整行都被遮住时 softmax 没有定义（0/0），提前报错，避免悄悄算出 NaN
    if (!allowed.includes(true)) throw new Error(`掩码第 ${i + 1} 行至少要允许看一个位置`);
    return row.map((s, j) => (allowed[j] === true ? s : Number.NEGATIVE_INFINITY));
  });
}
