import { formatNumber, formatPercent } from '../../../../../design-system/viz/format';
import {
  countDenseParams,
  REAL_MODELS,
  weightsGiB,
  type DenseModelSpec,
  type ParamBreakdown,
} from '../../../shared/model-specs/dense-models';

export const isRealModelKey = (key: string): boolean => REAL_MODELS.some((m) => m.key === key);

/** 用中文习惯写出参数个数（万 / 亿），兼顾手算与手机窄屏读数列宽。 */
export function formatParamsZh(count: number): string {
  if (count >= 1e8) {
    const yi = count / 1e8;
    const digits = yi >= 100 ? 0 : 1;
    return `${formatNumber(yi, digits)} 亿`;
  }
  if (count >= 1e4) {
    const wan = count / 1e4;
    const digits = wan >= 100 ? 0 : 1;
    return `${formatNumber(wan, digits)} 万`;
  }
  return `${Math.round(count)}`;
}

export function formatGiBCompact(gib: number): string {
  if (gib >= 100) return `${formatNumber(gib, 0)} GiB`;
  if (gib >= 10) return `${formatNumber(gib, 1)} GiB`;
  return `${formatNumber(gib, 2)} GiB`;
}

export function describeModelBreakdown(spec: DenseModelSpec, parts: ParamBreakdown): string {
  const exactTotal = parts.total.toLocaleString('en-US');
  const bf16 = formatGiBCompact(weightsGiB(parts.total, 2));
  const ffnShare = formatPercent(parts.ffn / parts.total, 1);
  const attnShare = formatPercent(parts.attention / parts.total, 1);
  const embShare = formatPercent(parts.embedding / parts.total, 1);
  const normShare =
    parts.normAndBias / parts.total < 0.0005
      ? '不到 0.05%'
      : formatPercent(parts.normAndBias / parts.total, 2);
  return `${spec.label} 精确合计 ${exactTotal} 个参数（约 ${formatParamsZh(parts.total)}），纯 BF16 权重占显存约 ${bf16}。其中前馈网络占 ${ffnShare}、注意力占 ${attnShare}、词表矩阵占 ${embShare}、归一化与偏置占 ${normShare}。${spec.note}`;
}

export function breakdownFor(key: string): {
  readonly spec: DenseModelSpec;
  readonly parts: ParamBreakdown;
} {
  const spec = REAL_MODELS.find((m) => m.key === key) ?? REAL_MODELS[1];
  return { spec, parts: countDenseParams(spec) };
}
