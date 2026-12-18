/**
 * 旋转位置编码（RoPE），RoFormer 论文（Su 等，2021）§3.2：
 * 把查询和键的第 2i、2i+1 维看成平面上的一个向量，位置 m 的查询、键都逆时针转 m·θ_i 弧度，
 * θ_i = base^(−2i/d)。这和正弦位置编码第 i 根指针的转速 ω_i 是同一个数，
 * 所以教材沿用 2.6 节的说法，把每一对维度叫作一根“指针”，转速直接复用 positional-encoding.ts。
 */
import { dot, type Vector } from './linear-algebra';
import { angularSpeed, PAPER_BASE } from './positional-encoding';

/** 平面向量写成 [横坐标, 纵坐标]。 */
export type Pair = readonly [number, number];

/** 把平面向量逆时针转 angle 弧度，即左乘旋转矩阵 [[cos, −sin], [sin, cos]]。 */
export function rotatePair([x, y]: Pair, angle: number): [number, number] {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return [x * c - y * s, x * s + y * c];
}

/** d 维向量的每一对维度各自的转速 θ_i，i = 0, 1, …, d/2 − 1。 */
export function rotarySpeeds(d: number, base = PAPER_BASE): number[] {
  if (!Number.isInteger(d) || d <= 0 || d % 2 !== 0) {
    throw new Error(`维数必须是正偶数：${d}`);
  }
  return Array.from({ length: d / 2 }, (_, i) => angularSpeed(i, d, base));
}

/**
 * 位置 pos 的旋转：第 i 对维度 (2i, 2i+1) 逆时针转 pos·θ_i。
 * 论文 §3.4.2 说明了实际实现也是这样逐对做，不必真的乘一个 d × d 的大矩阵。
 */
export function applyRotary(vector: Vector, pos: number, speeds: readonly number[]): number[] {
  if (vector.length !== 2 * speeds.length) {
    throw new Error(`向量有 ${vector.length} 维，转速却有 ${speeds.length} 个`);
  }
  return speeds.flatMap((theta, i) =>
    rotatePair([vector[2 * i] ?? NaN, vector[2 * i + 1] ?? NaN], pos * theta),
  );
}

/** 位置 m 的查询和位置 n 的键都转过之后的点积，也就是注意力打分（还没除以 √d）。 */
export function rotaryScore(
  query: Vector,
  m: number,
  key: Vector,
  n: number,
  speeds: readonly number[],
): number {
  return dot(applyRotary(query, m, speeds), applyRotary(key, n, speeds));
}

/** 相隔 distance 步时，每对维度上查询比键多转的角度 distance·θ_i。 */
export function relativeAngles(distance: number, speeds: readonly number[]): number[] {
  return speeds.map((theta) => distance * theta);
}

/**
 * 查询和键每一对维度方向都相同时（例如都是全 1 向量），相隔 distance 步的分数
 * 是相隔 0 步时的几倍：每对维度贡献 cos(distance·θ_i)，取平均。
 * Xiong 等（2023）的图 `fig:pe_decay` 画的就是这种情形，只是没有除以相隔 0 步的分数。
 */
export function alignedScoreRatio(distance: number, speeds: readonly number[]): number {
  const angles = relativeAngles(distance, speeds);
  return angles.reduce((sum, a) => sum + Math.cos(a), 0) / angles.length;
}

/** 角度化到 [0, 2π)，指针画在表盘上时用。 */
export function normalizeAngle(angle: number): number {
  const turn = 2 * Math.PI;
  return ((angle % turn) + turn) % turn;
}
