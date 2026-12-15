/**
 * 交叉熵损失和由它派生的几个量，与 2.9 节的公式对应。对数一律取自然对数 ln。
 *
 * 交叉熵 H(q, p) = −Σₖ qₖ ln pₖ：q 是“答案”的分布，p 是模型预测的分布（Szegedy 等 2015，§7）。
 * 答案只有一个词 y 时，q 是独热向量，交叉熵就化成 −ln p_y。
 */

/** 一个位置的损失：模型给正确答案的概率是 p，损失是 −ln p。p = 0 时是 +∞。 */
export function negativeLogLikelihood(p: number): number {
  if (!(p >= 0 && p <= 1)) throw new Error(`概率必须在 0 到 1 之间，收到 ${p}`);
  return -Math.log(p);
}

/**
 * 交叉熵 H(q, p) = −Σₖ qₖ ln pₖ。
 * qₖ = 0 的项按 0 计（0 · ln 0 取极限为 0），否则答案之外的词哪怕概率是 0 也会算出 NaN。
 */
export function crossEntropy(target: readonly number[], predicted: readonly number[]): number {
  if (target.length !== predicted.length) {
    throw new Error(`两个分布的长度不同：${target.length} 和 ${predicted.length}`);
  }
  return target.reduce((sum, q, k) => (q === 0 ? sum : sum - q * Math.log(predicted[k] ?? 0)), 0);
}

/** 平均损失。训练时报告的、困惑度依据的，都是按词元平均后的损失。 */
export function meanLoss(probabilities: readonly number[]): number {
  if (probabilities.length === 0) throw new Error('至少要有一个位置');
  return probabilities.reduce((sum, p) => sum + negativeLogLikelihood(p), 0) / probabilities.length;
}

/** 困惑度 = e^{平均损失}（Jozefowicz 等 2016，§4）。等于各位置概率的几何平均数的倒数。 */
export function perplexity(averageLoss: number): number {
  return Math.exp(averageLoss);
}

/**
 * 标签平滑后的答案分布：正确的词 (1 − ε) + ε/K，其余每个词 ε/K（Szegedy 等 2015，§7）。
 * 相当于从独热的答案里匀出 ε，平均分给全部 K 个词（包括正确的词自己）。
 */
export function smoothedTarget(vocabularySize: number, answer: number, epsilon: number): number[] {
  if (!Number.isInteger(vocabularySize) || vocabularySize < 2) {
    throw new Error(`词表至少要有 2 个词，收到 ${vocabularySize}`);
  }
  if (!(epsilon >= 0 && epsilon < 1)) throw new Error(`ε 必须在 [0, 1) 内，收到 ${epsilon}`);
  if (!Number.isInteger(answer) || answer < 0 || answer >= vocabularySize) {
    throw new Error(`答案的编号 ${answer} 不在词表里`);
  }
  return Array.from(
    { length: vocabularySize },
    (_, k) => (k === answer ? 1 - epsilon : 0) + epsilon / vocabularySize,
  );
}

/**
 * 交叉熵对 softmax 之前的分数 zₖ 求导，结果是 pₖ − qₖ（Szegedy 等 2015，§7）：
 * 预测减答案。正确的词这一项是负数，梯度下降就把它的分数往上推；其余的词往下压。
 */
export function scoreGradient(target: readonly number[], predicted: readonly number[]): number[] {
  if (target.length !== predicted.length) {
    throw new Error(`两个分布的长度不同：${target.length} 和 ${predicted.length}`);
  }
  return predicted.map((p, k) => p - (target[k] ?? 0));
}
