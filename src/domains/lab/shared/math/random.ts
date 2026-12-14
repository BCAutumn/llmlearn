/**
 * 可复现的随机数。实验图在构建期先渲染一遍、到浏览器里再接管，
 * 两边必须画出同一张图，所以不能用 Math.random，而要用固定种子的伪随机数。
 */

/** mulberry32：32 位状态的小型伪随机数生成器，返回 [0, 1) 之间的数。质量足够教学演示。 */
export function seededUniform(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 均值 0、方差 1 的正态随机数（Box–Muller 变换）。 */
export function seededNormal(seed: number): () => number {
  const uniform = seededUniform(seed);
  return () => {
    // 1 − u 落在 (0, 1]，避免对 0 取对数
    const u = 1 - uniform();
    const v = uniform();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  };
}

export function mean(values: readonly number[]): number {
  if (values.length === 0) throw new Error('空数组没有平均值');
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}

/** 总体标准差：与平均值之差的平方的平均，再开方。 */
export function standardDeviation(values: readonly number[]): number {
  const m = mean(values);
  return Math.sqrt(values.reduce((sum, v) => sum + (v - m) ** 2, 0) / values.length);
}
