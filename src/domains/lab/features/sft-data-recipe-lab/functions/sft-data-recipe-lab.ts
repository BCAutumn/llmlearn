import {
  computeRejectionSampling,
  SFT_DATA_RECIPES,
  type RejectionSamplingResult,
  type SftDataRecipe,
} from '../../../shared/math/sft';
import type { Point } from '../../../../../design-system/viz/geometry';

export type DataRecipeTab = 'recipes' | 'rejection';

export const DATA_RECIPE_TABS = [
  { key: 'recipes', label: '1. 五套里程碑 SFT 数据配方（对数标尺）' },
  { key: 'rejection', label: '2. 拒绝采样（Best-of-K）与模仿剪刀差' },
] as const;

export function isDataRecipeTab(key: string): key is DataRecipeTab {
  return key === 'recipes' || key === 'rejection';
}

export function getRecipeByKey(key: string): SftDataRecipe {
  const found = SFT_DATA_RECIPES.find((r) => r.key === key);
  if (found) return found;
  const first = SFT_DATA_RECIPES[0];
  if (!first) throw new Error('SFT_DATA_RECIPES 不能为空');
  return first;
}

export function formatSampleCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2).replace(/\.?0+$/, '')}M 条`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(n % 1000 === 0 ? 0 : 1)}K 条`;
  return `${n} 条`;
}

export function buildPassAtKCurve(basePassRate: number): readonly Point[] {
  const pts: Point[] = [];
  for (let k = 1; k <= 32; k++) {
    const res = computeRejectionSampling(basePassRate, k, 0);
    pts.push({ x: k, y: res.passAtK * 100 });
  }
  return pts;
}

export function evaluateRejectionDemo(
  basePassRatePct: number,
  k: number,
  noisePct: number,
): RejectionSamplingResult {
  return computeRejectionSampling(basePassRatePct / 100, k, noisePct / 100);
}

export { SFT_DATA_RECIPES };
