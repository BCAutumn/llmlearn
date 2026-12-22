import {
  simulateMinHashConvergence,
  type MinHashTracePoint,
} from '../../../shared/math/minhash-lsh';

export type MinHashTab = 'manual' | 'converge';

export const MINHASH_TABS = [
  { key: 'manual', label: '1. 四次排列手算示意' },
  { key: 'converge', label: '2. 多次随机排列收敛' },
] as const;

export const TRIAL_COUNTS = [
  { key: '10', label: '10 次排列', count: 10 },
  { key: '100', label: '100 次排列', count: 100 },
  { key: '1000', label: '1,000 次排列', count: 1000 },
] as const;

export const MINHASH_SEEDS = [
  { key: 's1', label: '实验组 #1', seed: 20240403 },
  { key: 's2', label: '实验组 #2', seed: 20240819 },
  { key: 's3', label: '实验组 #3', seed: 20241127 },
] as const;

export const SET_A = ['苹果', '香蕉', '葡萄'] as const;
export const SET_B = ['香蕉', '葡萄', '西瓜'] as const;
export const TRUE_JACCARD = 0.5;

export interface ManualPermutationRow {
  readonly order: readonly string[];
  readonly firstA: string;
  readonly firstB: string;
  readonly matched: boolean;
}

/** 刻意选取的 4 次教学排列示例（2 次相同、2 次不同，直观对应真实杰卡德相似度 2/4 = 0.5）。 */
export const MANUAL_PERMUTATIONS: readonly ManualPermutationRow[] = [
  { order: ['香蕉', '苹果', '西瓜', '葡萄'], firstA: '香蕉', firstB: '香蕉', matched: true },
  { order: ['苹果', '葡萄', '香蕉', '西瓜'], firstA: '苹果', firstB: '葡萄', matched: false },
  { order: ['葡萄', '西瓜', '苹果', '香蕉'], firstA: '葡萄', firstB: '葡萄', matched: true },
  { order: ['西瓜', '香蕉', '苹果', '葡萄'], firstA: '香蕉', firstB: '西瓜', matched: false },
];

export function isMinHashTab(key: string): key is MinHashTab {
  return key === 'manual' || key === 'converge';
}

/** 生成收敛曲线点（对 1,000 次做均匀抽样以保持 SVG 轻量清晰，始终保留起点与终点）。 */
export function buildConvergenceSeries(
  numTrials: number,
  seed: number,
): {
  readonly points: readonly { readonly x: number; readonly y: number }[];
  readonly finalPoint: MinHashTracePoint;
} {
  const trace = simulateMinHashConvergence(SET_A, SET_B, numTrials, seed);
  const stride = numTrials <= 100 ? 1 : 5;
  const points: { readonly x: number; readonly y: number }[] = [];
  for (let i = 0; i < trace.length; i++) {
    const pt = trace[i];
    if (pt === undefined) continue;
    if (i === 0 || i === trace.length - 1 || pt.trial % stride === 0) {
      points.push({ x: pt.trial, y: pt.estimate });
    }
  }
  const finalPoint = trace[trace.length - 1] ?? { trial: numTrials, matches: 0, estimate: 0 };
  return { points, finalPoint };
}
