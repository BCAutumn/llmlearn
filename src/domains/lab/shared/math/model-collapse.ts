import { seededUniform } from './random';

/**
 * 模型坍缩（Model Collapse）的确定性有限样本重采样仿真：
 * 对照“纯替代递归”（Shumailov 等，2024）与“保留真实数据累积”（Gerstgrasser 等，2024）。
 *
 * 设真实世界分布落在 11 个离散分箱（x = -2.5 到 +2.5，步长 0.5，近似标准正态），
 * 两侧 |x| >= 1.5 的分箱代表小众长尾事件（合计约占 20.2% 概率）。
 */

export const COLLAPSE_BINS = [-2.5, -2.0, -1.5, -1.0, -0.5, 0, 0.5, 1.0, 1.5, 2.0, 2.5] as const;

/** 原始离散钟形分布（11 个分箱，概率和精确等于 1）。 */
export const TRUE_BIN_PROBS: readonly number[] = (() => {
  const raw = COLLAPSE_BINS.map((x) => Math.exp(-0.5 * x * x));
  const sum = raw.reduce((acc, v) => acc + v, 0);
  return raw.map((v) => v / sum);
})();

export function isTailBin(index: number): boolean {
  const x = COLLAPSE_BINS[index];
  return x !== undefined && Math.abs(x) >= 1.5;
}

export interface DistributionSummary {
  readonly mean: number;
  readonly variance: number;
  readonly tailMass: number;
  readonly aliveBins: number;
}

export function distributionStats(probs: readonly number[]): DistributionSummary {
  let mean = 0;
  for (let i = 0; i < COLLAPSE_BINS.length; i++) {
    mean += (COLLAPSE_BINS[i] ?? 0) * (probs[i] ?? 0);
  }
  let variance = 0;
  let tailMass = 0;
  let aliveBins = 0;
  for (let i = 0; i < COLLAPSE_BINS.length; i++) {
    const p = probs[i] ?? 0;
    const x = COLLAPSE_BINS[i] ?? 0;
    variance += p * (x - mean) * (x - mean);
    if (isTailBin(i)) tailMass += p;
    if (p > 1e-9) aliveBins++;
  }
  return { mean, variance, tailMass, aliveBins };
}

export const TRUE_DIST_STATS: DistributionSummary = distributionStats(TRUE_BIN_PROBS);

function drawCounts(
  probs: readonly number[],
  sampleSize: number,
  rand: () => number,
): readonly number[] {
  const counts = new Array<number>(probs.length).fill(0);
  for (let s = 0; s < sampleSize; s++) {
    const u = rand();
    let acc = 0;
    let chosen = probs.length - 1;
    for (let i = 0; i < probs.length; i++) {
      acc += probs[i] ?? 0;
      if (u <= acc) {
        chosen = i;
        break;
      }
    }
    counts[chosen] = (counts[chosen] ?? 0) + 1;
  }
  return counts;
}

function normalizeCounts(counts: readonly number[]): readonly number[] {
  const total = counts.reduce((acc, c) => acc + c, 0);
  if (total === 0) return TRUE_BIN_PROBS;
  return counts.map((c) => c / total);
}

export type CollapseRegime = 'replace' | 'accumulate';

export interface CollapseGeneration {
  readonly gen: number;
  /** 单条代表轨迹在当前代的分箱概率（用于直方图观察长尾消失与尖峰塌缩）。 */
  readonly sampleProbs: readonly number[];
  /** 多条独立随机轨迹的平均相对方差（E[Var_g] / Var_true），光滑展现期望衰减趋势。 */
  readonly avgVarianceRatio: number;
  /** 多条轨迹的平均存活分箱数（最多 11）。 */
  readonly avgAliveBins: number;
  /** 多条轨迹中仍保留至少一个尾部事件（|x| >= 1.5）的试验比例（尾部存活率）。 */
  readonly tailSurvivalRate: number;
  /** 单条代表轨迹的尾部概率总和（|x| >= 1.5）。 */
  readonly sampleTailMass: number;
  /** 单条代表轨迹的存活分箱数。 */
  readonly sampleAliveBins: number;
}

function simulateSingleRun(
  regime: CollapseRegime,
  sampleSize: number,
  maxGen: number,
  seed: number,
): readonly (readonly number[])[] {
  const rand = seededUniform(seed);
  const realCounts = drawCounts(TRUE_BIN_PROBS, sampleSize, rand);
  const pooledCounts = [...realCounts];
  let currentProbs = normalizeCounts(realCounts);
  const probsByGen: (readonly number[])[] = [currentProbs];

  for (let g = 1; g <= maxGen; g++) {
    const synthCounts = drawCounts(currentProbs, sampleSize, rand);
    if (regime === 'replace') {
      currentProbs = normalizeCounts(synthCounts);
    } else {
      for (let i = 0; i < pooledCounts.length; i++) {
        pooledCounts[i] = (pooledCounts[i] ?? 0) + (synthCounts[i] ?? 0);
      }
      currentProbs = normalizeCounts(pooledCounts);
    }
    probsByGen.push(currentProbs);
  }
  return probsByGen;
}

/**
 * 运行 200 条确定性轨迹汇总平滑的期望衰减曲线与尾部存活率，
 * 同时挑选一条代表轨迹用于直方图展示单次演化的尖峰塌缩现象。
 */
export function simulateCollapseEnsemble(
  regime: CollapseRegime,
  sampleSize: number,
  maxGen: number,
  trials = 200,
  baseSeed = 20240719,
): readonly CollapseGeneration[] {
  const runs: (readonly (readonly number[])[])[] = [];
  for (let t = 0; t < trials; t++) {
    runs.push(simulateSingleRun(regime, sampleSize, maxGen, baseSeed + t * 997));
  }

  // 选择末代存活分箱最接近总体平均的代表轨迹，避免极端样本干扰直方图理解
  const lastAliveAvg =
    runs.reduce((acc, r) => acc + distributionStats(r[maxGen] ?? TRUE_BIN_PROBS).aliveBins, 0) /
    trials;
  let repIdx = 0;
  let bestDist = Number.POSITIVE_INFINITY;
  for (let t = 0; t < runs.length; t++) {
    const stats = distributionStats(runs[t]?.[maxGen] ?? TRUE_BIN_PROBS);
    const dist =
      Math.abs(stats.aliveBins - lastAliveAvg) +
      (stats.tailMass > TRUE_DIST_STATS.tailMass ? 2 : 0);
    if (dist < bestDist) {
      bestDist = dist;
      repIdx = t;
    }
  }

  const round6 = (v: number): number => Number(v.toFixed(6));
  const out: CollapseGeneration[] = [];
  for (let g = 0; g <= maxGen; g++) {
    let sumVar = 0;
    let sumAlive = 0;
    let tailAliveCount = 0;
    for (const run of runs) {
      const probs = run[g] ?? TRUE_BIN_PROBS;
      const stats = distributionStats(probs);
      sumVar += stats.variance;
      sumAlive += stats.aliveBins;
      if (stats.tailMass > 1e-9) tailAliveCount++;
    }
    const repProbs = runs[repIdx]?.[g] ?? TRUE_BIN_PROBS;
    const repStats = distributionStats(repProbs);
    out.push({
      gen: g,
      sampleProbs: repProbs,
      avgVarianceRatio: round6(sumVar / trials / TRUE_DIST_STATS.variance),
      avgAliveBins: round6(sumAlive / trials),
      tailSurvivalRate: round6(tailAliveCount / trials),
      sampleTailMass: round6(repStats.tailMass),
      sampleAliveBins: repStats.aliveBins,
    });
  }
  return out;
}
