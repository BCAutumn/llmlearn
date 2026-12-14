/**
 * softmax 及带温度的版本，与教材公式 softmax(z/τ)_i = e^{z_i/τ} / Σ_j e^{z_j/τ} 对应。
 *
 * 实现上先减去最大值再取指数：结果在数学上完全相同（分子分母同乘 e^{−max}），
 * 但能避免分数很大时 e^z 溢出成无穷大。这正是教材里“只看差距”性质的一个应用。
 */
export function softmax(scores: readonly number[], temperature = 1): number[] {
  if (scores.length === 0) return [];
  if (!(temperature > 0)) throw new Error(`温度必须大于 0，收到 ${temperature}`);
  const scaled = scores.map((z) => z / temperature);
  const max = Math.max(...scaled);
  const exps = scaled.map((z) => Math.exp(z - max));
  const total = exps.reduce((sum, e) => sum + e, 0);
  return exps.map((e) => e / total);
}

/** 对矩阵的每一行单独做 softmax，和注意力公式里的写法一致：每个词的那一行权重之和为 1。 */
export function rowSoftmax(scores: readonly (readonly number[])[]): number[][] {
  return scores.map((row) => softmax(row));
}
