import {
  estimateTrainingCompute,
  H100_BF16_DENSE_TFLOPS,
  type ComputeBudgetResult,
} from '../../../shared/math/pretraining';

export interface ComputeModelPreset {
  readonly key: string;
  readonly label: string;
  readonly paramsB: number;
  readonly defaultTokensT: number;
  readonly layers: number;
  readonly dModel: number;
  readonly defaultSeqLen: number;
  readonly defaultGpus: number;
  readonly defaultMfuPct: number;
  readonly note: string;
}

export const COMPUTE_MODEL_PRESETS = [
  {
    key: 'llama3-8b',
    label: 'Llama 3 8B',
    paramsB: 8.03,
    defaultTokensT: 15.0,
    layers: 32,
    dModel: 4096,
    defaultSeqLen: 8192,
    defaultGpus: 1024,
    defaultMfuPct: 43,
    note: '虽然只有 80 亿参数，但因为喂了 15 万亿词元，总算力仍高达约 7.2×10²³ FLOPs——甚至超过当年的 Chinchilla 70B。',
  },
  {
    key: 'chinchilla-70b',
    label: 'Chinchilla 70B',
    paramsB: 70.0,
    defaultTokensT: 1.4,
    layers: 80,
    dModel: 8192,
    defaultSeqLen: 2048,
    defaultGpus: 1024,
    defaultMfuPct: 45,
    note: 'Hoffmann 等（2022）的经典标杆：70B 参数配 1.4T 词元，6ND 约 5.88×10²³ FLOPs（原论文在 TPU 上训练，此处按同等算力折算为 H100 集群估算工期）。',
  },
  {
    key: 'llama3-70b',
    label: 'Llama 3 70B',
    paramsB: 70.55,
    defaultTokensT: 15.0,
    layers: 80,
    dModel: 8192,
    defaultSeqLen: 8192,
    defaultGpus: 4096,
    defaultMfuPct: 42,
    note: '70B 参数配合 15 万亿词元，6ND 约 6.35×10²⁴ FLOPs，是 Chinchilla 的十倍以上。',
  },
  {
    key: 'llama3-405b',
    label: 'Llama 3 405B',
    paramsB: 405.85,
    defaultTokensT: 15.6,
    layers: 126,
    dModel: 16_384,
    defaultSeqLen: 8192,
    defaultGpus: 16_384,
    defaultMfuPct: 41,
    note: 'Meta 论文表 4 实测：16,384 张 H100 在 8K 序列下取得约 41% MFU（单卡有效约 400 TFLOP/s），6ND 约 3.8×10²⁵ FLOPs。',
  },
] as const satisfies readonly ComputeModelPreset[];

export const SEQ_LEN_CHOICES = [
  { key: '2048', label: '2K', value: 2048 },
  { key: '8192', label: '8K', value: 8192 },
  { key: '32768', label: '32K', value: 32_768 },
  { key: '131072', label: '128K', value: 131_072 },
] as const;

export const GPU_COUNT_CHOICES = [
  { key: '64', label: '64 卡', value: 64 },
  { key: '512', label: '512 卡', value: 512 },
  { key: '1024', label: '1,024 卡', value: 1024 },
  { key: '4096', label: '4,096 卡', value: 4096 },
  { key: '16384', label: '16,384 卡', value: 16_384 },
] as const;

export function presetForCompute(key: string): ComputeModelPreset {
  return COMPUTE_MODEL_PRESETS.find((p) => p.key === key) ?? COMPUTE_MODEL_PRESETS[3];
}

export function formatSciFlops(flops: number): string {
  if (flops <= 0) return '0';
  const exp = Math.floor(Math.log10(flops));
  const mantissa = flops / Math.pow(10, exp);
  return `${mantissa.toFixed(2)} × 10^${exp}`;
}

export function formatDays(days: number): string {
  if (days >= 365) return `${(days / 365).toFixed(1)} 年（${Math.round(days)} 天）`;
  if (days >= 10) return `${days.toFixed(1)} 天`;
  return `${days.toFixed(2)} 天`;
}

export function runComputeEstimate(
  preset: ComputeModelPreset,
  seqLen: number,
  numGpus: number,
  mfuPct: number,
): ComputeBudgetResult {
  return estimateTrainingCompute({
    params: preset.paramsB * 1e9,
    tokens: preset.defaultTokensT * 1e12,
    layers: preset.layers,
    dModel: preset.dModel,
    seqLen,
    numGpus,
    mfu: mfuPct / 100,
    peakTflopsPerGpu: H100_BF16_DENSE_TFLOPS,
  });
}
