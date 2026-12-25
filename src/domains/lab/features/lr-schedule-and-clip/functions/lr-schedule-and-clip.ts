import {
  buildLrScheduleComparison,
  buildWsdBranchCurve,
  compareGradientClipping,
  type GradientClipComparison,
  type LrSchedulePoint,
} from '../../../shared/math/pretraining';

export type OptLabTab = 'schedule' | 'clip';

export const OPT_LAB_TABS = [
  { key: 'schedule', label: '1. 余弦衰减 vs. WSD 分叉续训' },
  { key: 'clip', label: '2. 全局裁剪 vs. 逐分量截断' },
] as const;

export const HORIZON_CHOICES = [
  { key: '1.0', label: '按原计划 100% 结束' },
  { key: '1.5', label: '主干继续巡航，并追加 150% 分叉' },
] as const;

export interface GradientPreset {
  readonly key: string;
  readonly label: string;
  readonly gx: number;
  readonly gy: number;
  readonly threshold: number;
}

export const GRADIENT_PRESETS = [
  { key: '3-4', label: '手算例 [3, 4]', gx: 3.0, gy: 4.0, threshold: 1.0 },
  { key: '1-4', label: '偏斜尖峰 [1, 4]', gx: 1.0, gy: 4.0, threshold: 1.0 },
  { key: 'normal', label: '正常梯度 [0.4, 0.5]', gx: 0.4, gy: 0.5, threshold: 1.0 },
] as const satisfies readonly GradientPreset[];

export function isOptLabTab(key: string): key is OptLabTab {
  return key === 'schedule' || key === 'clip';
}

export function buildSchedulePlot(
  horizon: number,
  wsdDecayPct: number,
): readonly LrSchedulePoint[] {
  return buildLrScheduleComparison(horizon, wsdDecayPct / 100);
}

/** 原 100% 存盘点分叉出去的 WSD 退火曲线，展示追加预算时并不修改历史学习率。 */
export function buildOriginalWsdBranch(
  wsdDecayPct: number,
): readonly { readonly progress: number; readonly lr: number }[] {
  return buildWsdBranchCurve(1.0, wsdDecayPct / 100);
}

export function evaluateClip(gx: number, gy: number, threshold: number): GradientClipComparison {
  return compareGradientClipping(gx, gy, threshold);
}
