import { dot } from '../../../shared/math/linear-algebra';
import { seededNormal } from '../../../shared/math/random';
import { softmax } from '../../../shared/math/softmax';

const randomVector = (normal: () => number, dk: number) => Array.from({ length: dk }, normal);
const scaleFactor = (dk: number, scaled: boolean) => (scaled ? 1 / Math.sqrt(dk) : 1);

/** count 对独立随机的 q、k 的点积；scaled 为真时每个都除以 √dₖ。 */
export function sampleDotProducts(
  dk: number,
  count: number,
  seed: number,
  scaled: boolean,
): number[] {
  const normal = seededNormal(seed);
  const factor = scaleFactor(dk, scaled);
  return Array.from(
    { length: count },
    () => dot(randomVector(normal, dk), randomVector(normal, dk)) * factor,
  );
}

/** 一个随机查询对 keyCount 个随机键的分数。种子与上面错开，两张图用不同的随机数。 */
export function sampleOneQuery(
  dk: number,
  keyCount: number,
  seed: number,
  scaled: boolean,
): number[] {
  const normal = seededNormal(seed + 1);
  const query = randomVector(normal, dk);
  const factor = scaleFactor(dk, scaled);
  return Array.from({ length: keyCount }, () => dot(query, randomVector(normal, dk)) * factor);
}

/**
 * trials 个随机查询各自对 keyCount 个随机键做 softmax，最大的那个权重的平均值。
 * 单个查询运气成分很大（两个键的分数恰好接近时，最大权重就不高），平均之后趋势才清楚。
 */
export function averageTopWeight(
  dk: number,
  keyCount: number,
  trials: number,
  seed: number,
  scaled: boolean,
): number {
  const normal = seededNormal(seed + 2);
  const factor = scaleFactor(dk, scaled);
  let sum = 0;
  for (let t = 0; t < trials; t++) {
    const query = randomVector(normal, dk);
    const scores = Array.from(
      { length: keyCount },
      () => dot(query, randomVector(normal, dk)) * factor,
    );
    sum += Math.max(...softmax(scores));
  }
  return sum / trials;
}

export interface Histogram {
  /** 从 −range 起每 binWidth 一格的计数。 */
  readonly counts: number[];
  /** 落在 [−range, range) 之外、没画进图里的个数。 */
  readonly outside: number;
}

/** 等宽直方图。范围之外的值单独计数而不是堆进两端的柱子，免得两端冒出假的尖峰。 */
export function histogram(values: readonly number[], range: number, binWidth: number): Histogram {
  const bins = Math.round((2 * range) / binWidth);
  const counts = Array.from({ length: bins }, () => 0);
  let outside = 0;
  for (const v of values) {
    const index = Math.floor((v + range) / binWidth);
    if (index < 0 || index >= bins) outside += 1;
    else counts[index] = (counts[index] ?? 0) + 1;
  }
  return { counts, outside };
}
