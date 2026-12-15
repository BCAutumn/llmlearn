/**
 * 论文 §5.3 的学习率公式：
 *   lrate = d_model^−0.5 · min(step^−0.5, step · warmup^−1.5)
 * 前 warmup 步，min 取到后一项，学习率随步数线性增加；之后取到前一项，按步数的平方根成反比下降。
 * 两项在 step = warmup 处相等，那里就是峰值 (d_model · warmup)^−0.5。
 */
export const PAPER_SCHEDULE = { dModel: 512, warmup: 4000 } as const;

/** base 模型一共训练 10 万步（§5.2）。 */
export const BASE_TRAINING_STEPS = 100_000;

function checkStep(step: number): void {
  // 公式里有 step^−0.5，第 0 步没有定义；论文的步数从 1 数起
  if (!(step >= 1)) throw new Error(`步数从 1 开始，收到 ${step}`);
}

export function learningRate(
  step: number,
  dModel: number = PAPER_SCHEDULE.dModel,
  warmup: number = PAPER_SCHEDULE.warmup,
): number {
  checkStep(step);
  return dModel ** -0.5 * Math.min(step ** -0.5, step * warmup ** -1.5);
}

/** 去掉预热、只保留“按平方根反比下降”那一项，用来对照预热削掉了什么。 */
export function learningRateWithoutWarmup(
  step: number,
  dModel: number = PAPER_SCHEDULE.dModel,
): number {
  checkStep(step);
  return dModel ** -0.5 * step ** -0.5;
}

export function peakLearningRate(
  dModel: number = PAPER_SCHEDULE.dModel,
  warmup: number = PAPER_SCHEDULE.warmup,
): number {
  return (dModel * warmup) ** -0.5;
}
