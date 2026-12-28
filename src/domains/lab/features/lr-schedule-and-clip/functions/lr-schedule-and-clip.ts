import {
  buildLrScheduleComparison,
  buildWsdBranchCurve,
  compareGradientClipping,
  type GradientClipComparison,
  type LrSchedulePoint,
} from '../../../shared/math/pretraining';

export type OptLabTab = 'schedule' | 'clip' | 'adamw';

export const OPT_LAB_TABS = [
  { key: 'schedule', label: '1. 余弦衰减 vs. WSD 分叉续训' },
  { key: 'clip', label: '2. 全局裁剪 vs. 逐分量截断' },
  { key: 'adamw', label: '3. Adam+L2 vs. AdamW 衰减对比' },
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
  return key === 'schedule' || key === 'clip' || key === 'adamw';
}

export interface AdamWDecayPreset {
  readonly key: string;
  readonly label: string;
  readonly lr: number;
  readonly decayLambda: number;
  readonly taskGradAmp: number;
}

export const ADAMW_PRESETS = [
  {
    key: 'zero-task',
    label: '正文手算例（任务梯度 = 0）',
    lr: 0.01,
    decayLambda: 0.1,
    taskGradAmp: 0,
  },
  {
    key: 'small-task',
    label: '小波动任务梯度（±0.2）',
    lr: 0.01,
    decayLambda: 0.1,
    taskGradAmp: 0.2,
  },
  {
    key: 'large-task',
    label: '大波动任务梯度（±2.0）',
    lr: 0.01,
    decayLambda: 0.1,
    taskGradAmp: 2.0,
  },
] as const satisfies readonly AdamWDecayPreset[];

export interface AdamWStepPoint {
  readonly step: number;
  readonly adamL2: number;
  readonly adamW: number;
  readonly pureTarget: number;
}

export interface AdamWComparisonResult {
  readonly points: readonly AdamWStepPoint[];
  readonly step1L2: number;
  readonly step1AdamW: number;
  readonly finalL2: number;
  readonly finalAdamW: number;
  readonly finalTarget: number;
}

/**
 * 对比 Adam+L2 正则与解耦权重衰减 AdamW 在 25 步内的单参数轨迹（初值 w₀ = 1.0）。
 * taskGradAmp = 0 时严格复现正文第 1 步手算表；taskGradAmp > 0 时注入零均值正负交替梯度，
 * 剥离净任务漂移，纯粹观察二阶矩分母如何让 Adam+L2 的实际衰减强度随梯度大小剧烈失真。
 */
export function simulateAdamWVsL2(
  lr: number,
  decayLambda: number,
  taskGradAmp: number,
  totalSteps = 25,
): AdamWComparisonResult {
  const beta1 = 0.9;
  const beta2 = 0.95;
  const eps = 1e-8;

  let wL2 = 1.0;
  let mL2 = 0;
  let vL2 = 0;

  let wW = 1.0;
  let mW = 0;
  let vW = 0;

  const initialPoint: AdamWStepPoint = { step: 0, adamL2: 1.0, adamW: 1.0, pureTarget: 1.0 };
  const points: AdamWStepPoint[] = [initialPoint];

  for (let t = 1; t <= totalSteps; t += 1) {
    const gTask = taskGradAmp === 0 ? 0 : t % 2 === 1 ? taskGradAmp : -taskGradAmp;

    // 1. 旧版 Adam + L2：正则梯度 λw 混进一阶矩和二阶矩
    const gL2 = gTask + decayLambda * wL2;
    mL2 = beta1 * mL2 + (1 - beta1) * gL2;
    vL2 = beta2 * vL2 + (1 - beta2) * gL2 * gL2;
    const mHatL2 = mL2 / (1 - Math.pow(beta1, t));
    const vHatL2 = vL2 / (1 - Math.pow(beta2, t));
    wL2 -= lr * (mHatL2 / (Math.sqrt(vHatL2) + eps));

    // 2. AdamW：权重衰减独立于自适应除法之外
    mW = beta1 * mW + (1 - beta1) * gTask;
    vW = beta2 * vW + (1 - beta2) * gTask * gTask;
    const mHatW = mW / (1 - Math.pow(beta1, t));
    const vHatW = vW / (1 - Math.pow(beta2, t));
    wW = (1 - lr * decayLambda) * wW - lr * (mHatW / (Math.sqrt(vHatW) + eps));

    const pureTarget = Math.pow(1 - lr * decayLambda, t);
    points.push({ step: t, adamL2: wL2, adamW: wW, pureTarget });
  }

  const step1 = points[1] ?? initialPoint;
  const last = points[points.length - 1] ?? initialPoint;
  return {
    points,
    step1L2: step1.adamL2,
    step1AdamW: step1.adamW,
    finalL2: last.adamL2,
    finalAdamW: last.adamW,
    finalTarget: last.pureTarget,
  };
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
