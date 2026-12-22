import { formatNumber } from '../../../../../design-system/viz/format';
import { layerNormSteps, type LayerNormSteps } from '../../../shared/math/layer-norm';
import { rmsNormSteps, type RmsNormSteps } from '../../../shared/math/rms-norm';

export interface NormPreset {
  readonly key: 'mixed' | 'positive' | 'spiky';
  readonly label: string;
  readonly values: readonly number[];
}

export const NORM_PRESETS = [
  { key: 'mixed', label: '正负都有', values: [-1.5, -0.5, 0.5, 1.0, 2.0, 3.0] },
  { key: 'positive', label: '全为正数', values: [1.0, 2.0, 3.0, 4.0, 5.0, 6.0] },
  { key: 'spiky', label: '有一个大值', values: [0.2, 0.4, 0.5, 0.6, 0.8, 5.0] },
] as const satisfies readonly NormPreset[];

export type NormPresetKey = NormPreset['key'];

export const isNormPreset = (key: string): key is NormPresetKey =>
  NORM_PRESETS.some((p) => p.key === key);

export interface NormComparison {
  readonly input: number[];
  readonly ln: LayerNormSteps;
  readonly rms: RmsNormSteps;
  /** 与未缩放、未平移的基准相比，LayerNorm 输出的最大绝对变化 */
  readonly lnMaxDiff: number;
  /** 与未缩放、未平移的基准相比，RMSNorm 输出的最大绝对变化 */
  readonly rmsMaxDiff: number;
  /** 基准 RMSNorm 输出极差（最大值减最小值） */
  readonly rmsBaseSpan: number;
  /** 变换后 RMSNorm 输出极差 */
  readonly rmsSpan: number;
}

function valueSpan(values: readonly number[]): number {
  if (values.length === 0) return 0;
  return Math.max(...values) - Math.min(...values);
}

function maxAbsDiff(a: readonly number[], b: readonly number[]): number {
  let worst = 0;
  for (let i = 0; i < a.length; i++) {
    const diff = Math.abs((a[i] ?? 0) - (b[i] ?? 0));
    if (diff > worst) worst = diff;
  }
  return worst;
}

export function compareNorms(
  base: readonly number[],
  scale: number,
  shift: number,
): NormComparison {
  const input = base.map((v) => v * scale + shift);
  const lnBase = layerNormSteps(base);
  const rmsBase = rmsNormSteps(base);
  const ln = layerNormSteps(input);
  const rms = rmsNormSteps(input);
  return {
    input,
    ln,
    rms,
    lnMaxDiff: maxAbsDiff(ln.normalized, lnBase.normalized),
    rmsMaxDiff: maxAbsDiff(rms.normalized, rmsBase.normalized),
    rmsBaseSpan: valueSpan(rmsBase.normalized),
    rmsSpan: valueSpan(rms.normalized),
  };
}

export function describeNormComparison(
  scale: number,
  shift: number,
  comparison: NormComparison,
): string {
  const scaled = Math.abs(scale - 1) > 1e-6;
  const shifted = Math.abs(shift) > 1e-6;
  if (!scaled && !shifted) {
    return `当前未放大、未平移：LayerNorm 先减平均值 μ = ${formatNumber(comparison.ln.mean, 2)} 再除以标准差 σ = ${formatNumber(comparison.ln.std, 2)}；RMSNorm 直接除以均方根 RMS = ${formatNumber(comparison.rms.rms, 2)}。试着分别拖动“整体放大”和“整体平移”。`;
  }
  if (scaled && !shifted) {
    const scaleText = formatNumber(scale, scale < 1 ? 2 : scale >= 10 ? 0 : 1);
    return `整体放大 × ${scaleText}、未平移：LayerNorm 和 RMSNorm 的输出都一动不动（最大变化均为 0.00）。两者都满足缩放不变性。`;
  }
  if (!scaled && shifted) {
    const sign = shift > 0 ? '+' : '−';
    const spreadText =
      comparison.rmsSpan < comparison.rmsBaseSpan - 0.05
        ? `输出跨度从 ${formatNumber(comparison.rmsBaseSpan, 2)} 缩窄到 ${formatNumber(comparison.rmsSpan, 2)}（分量被拉得更接近）`
        : comparison.rmsSpan > comparison.rmsBaseSpan + 0.05
          ? `向原点靠近后，输出跨度反而从 ${formatNumber(comparison.rmsBaseSpan, 2)} 拉大到 ${formatNumber(comparison.rmsSpan, 2)}`
          : `输出跨度基本不变（约 ${formatNumber(comparison.rmsSpan, 2)}）`;
    return `整体平移 ${sign}${formatNumber(Math.abs(shift), 1)}：LayerNorm 的输出一动不动（先减去了平均值）；RMSNorm 没有减平均值，输出跟着变了（相对原输出最大变化 ${formatNumber(comparison.rmsMaxDiff, 2)}，${spreadText}）。`;
  }
  const sign = shift > 0 ? '+' : '−';
  const scaleText = formatNumber(scale, scale < 1 ? 2 : scale >= 10 ? 0 : 1);
  return `放大 × ${scaleText} 并平移 ${sign}${formatNumber(Math.abs(shift), 1)}：LayerNorm 输出仍保持不变；RMSNorm 抵消了放大，但受平移影响，最大变化 ${formatNumber(comparison.rmsMaxDiff, 2)}。`;
}
