import {
  FLOAT_FORMATS,
  quantizeFloatFormat,
  simulateWeightSwamping,
  type FloatFormatKey,
  type FloatQuantizeResult,
} from '../../../shared/math/pretraining';

export type FloatLabTab = 'bits' | 'swamp' | 'loss-scale';

export const FLOAT_LAB_TABS = [
  { key: 'bits', label: '1. 比特分配与溢出/下溢' },
  { key: 'swamp', label: '2. 权重微调“吞噬”实验' },
  { key: 'loss-scale', label: '3. FP16 损失缩放安全窗口' },
] as const;

export const DISPLAY_FORMATS = [
  'fp32',
  'bf16',
  'fp16',
  'fp8-e4m3',
  'fp8-e5m2',
] as const satisfies readonly FloatFormatKey[];

export interface FloatTestCase {
  readonly key: string;
  readonly label: string;
  readonly value: number;
  readonly displayInput: string;
  readonly takeaway: string;
}

export const FLOAT_TEST_CASES = [
  {
    key: 'swamp-1002',
    label: '权重微调 1.002',
    value: 1.002,
    displayInput: '1.002',
    takeaway:
      'BF16 在 1.0 附近相邻刻度间距为 1/128 = 0.0078125，半刻度 0.0039 大于 0.002，所以 1.002 被直接吞噬回 1.0！这就是为何混合精度必须保留 FP32 主权重。',
  },
  {
    key: 'pi',
    label: '普通权重 3.14159',
    value: 3.14159,
    displayInput: '3.14159',
    takeaway:
      '对量级适中的普通数值，BF16（3.140625）和 FP16（3.140625）都很贴近真实值；FP8 E4M3 只有 3 位尾数，四舍五入到 3.25，误差升至约 3.5%。',
  },
  {
    key: 'act-500',
    label: '较大激活 500',
    value: 500,
    displayInput: '500',
    takeaway:
      'FP8 E4M3 最大有限值只有 448 且不设无穷大，遇到 500 直接变 NaN！因此 DeepSeek-V3 必须按 1×128 / 128×128 细粒度方块先缩放再塞进 E4M3。',
  },
  {
    key: 'act-70k',
    label: '极端激活 70,000',
    value: 70_000,
    displayInput: '70,000',
    takeaway:
      'FP16（以及 FP8 E5M2）最大只到 65,504 / 57,344，遇到 70,000 立刻上溢成 Infinity 炸毁后续矩阵乘；BF16 借用了 FP32 的 8 位指数，稳稳表示为 70,144。',
  },
  {
    key: 'grad-1e6',
    label: '微小梯度 1e-6',
    value: 1e-6,
    displayInput: '1 × 10⁻⁶',
    takeaway:
      'FP8 两种格式面对 10⁻⁶ 下溢归零；FP16 虽低于最小正规正数 6.10×10⁻⁵，但仍可借次正规数表示为约 1.013×10⁻⁶（有效精度缩水）；BF16 依靠 8 位指数保持在正规区。',
  },
  {
    key: 'grad-1e8',
    label: '极小梯度 1e-8',
    value: 1e-8,
    displayInput: '1 × 10⁻⁸',
    takeaway:
      '10⁻⁸ 跌破了 FP16 的最小次正规正数 5.96×10⁻⁸，此时 FP16 才会彻底下溢归零；BF16 与 FP32 依然稳稳落在正规区间。',
  },
] as const satisfies readonly FloatTestCase[];

export function isFloatLabTab(key: string): key is FloatLabTab {
  return key === 'bits' || key === 'swamp' || key === 'loss-scale';
}

export interface LossScalePreset {
  readonly key: string;
  readonly label: string;
  readonly tinyGradExp: number;
  readonly scalePow: number;
}

export const LOSS_SCALE_PRESETS = [
  { key: 'no-scale', label: '不缩放 S = 1×（下溢归零）', tinyGradExp: -8, scalePow: 0 },
  { key: 'sweet', label: '安全窗口 S = 8,192×（精准护送）', tinyGradExp: -8, scalePow: 13 },
  { key: 'overflow', label: '倍率过大 S = 32,768×（大梯度爆表）', tinyGradExp: -8, scalePow: 15 },
] as const satisfies readonly LossScalePreset[];

export type LossScaleVerdict = 'underflow' | 'subnormal' | 'sweet-spot' | 'overflow';

export interface LossScaleResult {
  readonly tinyGrad: number;
  readonly largeGrad: number;
  readonly scale: number;
  readonly rawTinyFp16: FloatQuantizeResult;
  readonly scaledTinyFp16: FloatQuantizeResult;
  readonly scaledLargeFp16: FloatQuantizeResult;
  /** 除以 S 还原回 FP32 后的小梯度；若大梯度上溢则该步被迫跳过（null）。 */
  readonly recoveredTiny: number | null;
  readonly relativeErrorPct: number | null;
  readonly verdict: LossScaleVerdict;
}

/**
 * 模拟 FP16 损失缩放的“双边约束”：
 * 缩放倍率 S 太小则微小梯度落入次正规区或下溢归零；
 * S 太大则同网络中原本较大的梯度（默认取 2.0）会超过 65,504 上溢为 Infinity，触发动态降倍率跳步。
 */
export function evaluateLossScaling(
  tinyGradExp: number,
  scalePow: number,
  largeGrad = 2.0,
): LossScaleResult {
  const tinyGrad = Math.pow(10, tinyGradExp);
  const scale = Math.pow(2, scalePow);
  const rawTinyFp16 = quantizeFloatFormat(tinyGrad, 'fp16');
  const scaledTinyFp16 = quantizeFloatFormat(tinyGrad * scale, 'fp16');
  const scaledLargeFp16 = quantizeFloatFormat(largeGrad * scale, 'fp16');

  if (scaledLargeFp16.status === 'overflow' || scaledTinyFp16.status === 'overflow') {
    return {
      tinyGrad,
      largeGrad,
      scale,
      rawTinyFp16,
      scaledTinyFp16,
      scaledLargeFp16,
      recoveredTiny: null,
      relativeErrorPct: null,
      verdict: 'overflow',
    };
  }

  const recoveredTiny = scaledTinyFp16.quantized / scale;
  const relativeErrorPct = (Math.abs(recoveredTiny - tinyGrad) / tinyGrad) * 100;
  const verdict: LossScaleVerdict =
    scaledTinyFp16.status === 'underflow'
      ? 'underflow'
      : scaledTinyFp16.status === 'subnormal'
        ? 'subnormal'
        : 'sweet-spot';

  return {
    tinyGrad,
    largeGrad,
    scale,
    rawTinyFp16,
    scaledTinyFp16,
    scaledLargeFp16,
    recoveredTiny,
    relativeErrorPct,
    verdict,
  };
}

export function floatCaseByKey(key: string): FloatTestCase {
  return FLOAT_TEST_CASES.find((c) => c.key === key) ?? FLOAT_TEST_CASES[0];
}

export function evaluateAllFormats(value: number): readonly FloatQuantizeResult[] {
  return DISPLAY_FORMATS.map((fmt) => quantizeFloatFormat(value, fmt));
}

export function formatQuantizedValue(res: FloatQuantizeResult): string {
  if (Number.isNaN(res.quantized)) return 'NaN（溢出）';
  if (!Number.isFinite(res.quantized)) return '∞（上溢）';
  if (res.status === 'underflow') return '0（下溢归零）';
  const abs = Math.abs(res.quantized);
  if (abs > 0 && abs < 1e-3) return res.quantized.toExponential(3);
  if (abs >= 1000) return res.quantized.toLocaleString('en-US', { maximumFractionDigits: 1 });
  return Number(res.quantized.toPrecision(6)).toString();
}

export function statusLabel(res: FloatQuantizeResult, original: number): string {
  if (res.status === 'overflow') return Number.isNaN(res.quantized) ? '溢出 NaN' : '上溢 ∞';
  if (res.status === 'underflow') return '下溢归零';
  if (res.status === 'subnormal') return '次正规降精';
  // 检测微小增量是否被直接舍入回整数（吞噬）
  if (original === 1.002 && res.quantized === 1) return '增量被吞噬';
  return '正常表示';
}

export function runSwampingComparison(stepDelta: number) {
  // 初值取 1.5、连跑 50 步：在 stepDelta ≤ 0.005 范围内全程停留在 [1.0, 1.5] 区间，
  // BF16 刻度间距严格保持 1/128 = 0.0078125（半刻度 0.00391），避免跨过 1.0 产生折点混淆
  return simulateWeightSwamping(1.5, stepDelta, 50);
}

export { FLOAT_FORMATS };
