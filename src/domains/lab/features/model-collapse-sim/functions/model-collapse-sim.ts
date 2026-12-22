import {
  simulateCollapseEnsemble,
  type CollapseGeneration,
  type CollapseRegime,
} from '../../../shared/math/model-collapse';

export const COLLAPSE_REGIMES = [
  { key: 'replace', label: '纯替代递归（Shumailov 2024）' },
  { key: 'accumulate', label: '保留真实数据累积（Gerstgrasser 2024）' },
] as const;

export const MAX_COLLAPSE_GEN = 15;

export function isCollapseRegime(key: string): key is CollapseRegime {
  return key === 'replace' || key === 'accumulate';
}

export function buildCollapseComparison(sampleSize: number): {
  readonly replace: readonly CollapseGeneration[];
  readonly accumulate: readonly CollapseGeneration[];
} {
  return {
    replace: simulateCollapseEnsemble('replace', sampleSize, MAX_COLLAPSE_GEN),
    accumulate: simulateCollapseEnsemble('accumulate', sampleSize, MAX_COLLAPSE_GEN),
  };
}
