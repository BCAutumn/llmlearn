import {
  simulateCollapseEnsemble,
  type CollapseGeneration,
  type CollapseRegime,
} from '../../../shared/math/model-collapse';

export const COLLAPSE_REGIMES = [
  { key: 'replace', label: '纯替代递归（Shumailov 2024）' },
  { key: 'accumulate', label: '保留真实数据累积（Gerstgrasser 2024）' },
] as const;

/** 五组无偏随机种子（两种策略在每组里共享完全相同的第 0 代真实初始样本）。 */
export const TRIAL_PRESETS = [
  { key: '0', label: '对照样本 #1', index: 0 },
  { key: '1', label: '对照样本 #2', index: 1 },
  { key: '2', label: '对照样本 #3', index: 2 },
  { key: '3', label: '对照样本 #4', index: 3 },
  { key: '4', label: '对照样本 #5', index: 4 },
] as const;

export const MAX_COLLAPSE_GEN = 15;

export function isCollapseRegime(key: string): key is CollapseRegime {
  return key === 'replace' || key === 'accumulate';
}

export function buildCollapseComparison(
  sampleSize: number,
  trialIndex: number,
): {
  readonly replace: readonly CollapseGeneration[];
  readonly accumulate: readonly CollapseGeneration[];
} {
  return {
    replace: simulateCollapseEnsemble(
      'replace',
      sampleSize,
      MAX_COLLAPSE_GEN,
      200,
      20240719,
      trialIndex,
    ),
    accumulate: simulateCollapseEnsemble(
      'accumulate',
      sampleSize,
      MAX_COLLAPSE_GEN,
      200,
      20240719,
      trialIndex,
    ),
  };
}
