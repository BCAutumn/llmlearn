import { formatNumber, formatPercent } from '../../../../../design-system/viz/format';
import { llamaSwigluWidth } from '../../../shared/math/swiglu';
import {
  countDenseParams,
  weightsGiB,
  type DenseModelSpec,
  type ParamBreakdown,
} from '../../../shared/model-specs/dense-models';

export const WIDTH_CHOICES = [1024, 2048, 3072, 4096, 5120, 6144, 8192, 12288, 16384] as const;
export const VOCAB_CHOICES = [32_000, 50_257, 65_536, 100_000, 128_256, 152_064, 256_000] as const;

export const MIN_LAYERS = 8;
export const MAX_LAYERS = 128;

export type ArchStyle = 'modern' | 'classic';
export type PrecisionKey = 'fp32' | 'bf16' | 'int8' | 'int4';

export interface PrecisionOption {
  readonly key: PrecisionKey;
  readonly label: string;
  readonly bytes: number;
}

export const ARCH_STYLES: readonly { readonly key: ArchStyle; readonly label: string }[] = [
  { key: 'modern', label: '现代（SwiGLU + GQA-8）' },
  { key: 'classic', label: '经典（ReLU + MHA）' },
] as const;

export const TIE_OPTIONS = [
  { key: 'untied', label: '词表与输出独立' },
  { key: 'tied', label: '权重共享' },
] as const;

export const PRECISIONS = [
  { key: 'fp32', label: 'FP32（4 字节）', bytes: 4 },
  { key: 'bf16', label: 'BF16（2 字节）', bytes: 2 },
  { key: 'int8', label: 'INT8（1 字节）', bytes: 1 },
  { key: 'int4', label: 'INT4（0.5 字节）', bytes: 0.5 },
] as const satisfies readonly PrecisionOption[];

export const isArchStyle = (key: string): key is ArchStyle =>
  ARCH_STYLES.some((s) => s.key === key);

export const isPrecision = (key: string): key is PrecisionKey =>
  PRECISIONS.some((p) => p.key === key);

export interface SizerInput {
  readonly layers: number;
  readonly dModel: number;
  readonly vocabSize: number;
  readonly style: ArchStyle;
  readonly tied: boolean;
  readonly precision: PrecisionKey;
}

export interface SizerResult {
  readonly spec: DenseModelSpec;
  readonly parts: ParamBreakdown;
  readonly memoryGiB: number;
  /** 仅放权重需要多少张 80 GiB 显存的 GPU（向上取整） */
  readonly gpus80GiB: number;
  /** 仅把层数翻倍时的总参数 */
  readonly doubledLayersTotal: number;
  /** 仅把宽度翻倍时的总参数 */
  readonly doubledWidthTotal: number;
}

export function buildCustomSpec(input: Omit<SizerInput, 'precision'>): DenseModelSpec {
  const headDim = input.dModel >= 2048 ? 128 : 64;
  const queryHeads = Math.max(1, Math.floor(input.dModel / headDim));
  const isModern = input.style === 'modern';
  const kvHeads = isModern ? Math.min(8, queryHeads) : queryHeads;
  // 现代风格按标准 SwiGLU (8/3)d 取整到 256 的倍数，经典风格用 4d
  const dFf = isModern ? llamaSwigluWidth(input.dModel, 256, 1) : 4 * input.dModel;

  return {
    key: 'custom',
    label: '自定义模型',
    shortLabel: '自定义',
    year: 2024,
    layers: input.layers,
    dModel: input.dModel,
    dFf,
    queryHeads,
    kvHeads,
    headDim,
    vocabSize: input.vocabSize,
    tiedEmbeddings: input.tied,
    ffnMatrices: isModern ? 3 : 2,
    normParamsPerNorm: isModern ? 1 : 2,
    hasLinearBias: !isModern,
    learnedPosMaxLen: 0,
    note: '',
  };
}

export function estimateModelSize(input: SizerInput): SizerResult {
  const spec = buildCustomSpec(input);
  const parts = countDenseParams(spec);
  const prec = PRECISIONS.find((p) => p.key === input.precision) ?? PRECISIONS[1];
  const memoryGiB = weightsGiB(parts.total, prec.bytes);
  const gpus80GiB = Math.max(1, Math.ceil(memoryGiB / 80));

  const doubledLayersTotal = countDenseParams(
    buildCustomSpec({ ...input, layers: input.layers * 2 }),
  ).total;
  const doubledWidthTotal = countDenseParams(
    buildCustomSpec({ ...input, dModel: input.dModel * 2 }),
  ).total;

  return {
    spec,
    parts,
    memoryGiB,
    gpus80GiB,
    doubledLayersTotal,
    doubledWidthTotal,
  };
}

export function formatParamsShort(count: number): string {
  if (count >= 1e8) {
    const yi = count / 1e8;
    return `${formatNumber(yi, yi >= 100 ? 0 : 1)} 亿`;
  }
  if (count >= 1e4) {
    const wan = count / 1e4;
    return `${formatNumber(wan, wan >= 100 ? 0 : 1)} 万`;
  }
  return `${Math.round(count)}`;
}

export function formatMem(gib: number): string {
  if (gib >= 100) return `${formatNumber(gib, 0)} GiB`;
  if (gib >= 10) return `${formatNumber(gib, 1)} GiB`;
  return `${formatNumber(gib, 2)} GiB`;
}

export function describeEstimate(input: SizerInput, res: SizerResult): string {
  const prec = PRECISIONS.find((p) => p.key === input.precision) ?? PRECISIONS[1];
  const widthFactor = res.doubledWidthTotal / res.parts.total;
  const layerFactor = res.doubledLayersTotal / res.parts.total;
  const embPct = formatPercent(res.parts.embedding / res.parts.total, 1);
  return `当前配置共约 ${formatParamsShort(res.parts.total)} 参数（12Ld² 速算约 ${formatParamsShort(res.parts.approx12Ld2)}），其中词表占 ${embPct}。按 ${prec.label} 仅存权重需约 ${formatMem(res.memoryGiB)}（按单卡 80 GiB 计，至少需要 ${res.gpus80GiB} 张卡，未含 KV 缓存）。若把层数 L 翻倍，总参数变为 ${formatNumber(layerFactor, 2)} 倍；若把宽度 d 翻倍，总参数直接变为 ${formatNumber(widthFactor, 2)} 倍。`;
}
