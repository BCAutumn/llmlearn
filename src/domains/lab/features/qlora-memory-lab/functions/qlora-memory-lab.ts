import {
  compareNf4VsUniformInt4,
  computeDoubleQuantBits,
  computeSftMemoryBreakdown,
  NF4_QUANT_LEVELS,
  UNIFORM_INT4_LEVELS,
  type DoubleQuantStats,
  type LoraModelKey,
  type QuantErrorComparison,
  type SftMemoryBreakdown,
} from '../../../shared/math/sft';

export type QloraTab = 'memory' | 'nf4';
export type QloraModelChoice = 'llama3-8b' | 'llama1-65b' | 'llama3-70b';

export const QLORA_TAB_OPTIONS = [
  { key: 'memory', label: '1. 单卡显存水位线（全参 vs LoRA vs QLoRA）' },
  { key: 'nf4', label: '2. NF4 正态分位 vs 均匀 INT4 误差对比' },
] as const;

export const QLORA_MODEL_OPTIONS = [
  { key: 'llama3-8b', label: 'Llama 3 8B' },
  { key: 'llama1-65b', label: 'LLaMA 65B（QLoRA 标杆）' },
  { key: 'llama3-70b', label: 'Llama 3 70B' },
] as const;

export const QLORA_RANK_OPTIONS = [
  { key: '8', label: 'r = 8' },
  { key: '16', label: 'r = 16（轻量默认）' },
  { key: '64', label: 'r = 64（QLoRA 论文）' },
] as const;

export function isQloraTab(key: string): key is QloraTab {
  return key === 'memory' || key === 'nf4';
}

export function isQloraModelChoice(key: string): key is QloraModelChoice {
  return key === 'llama3-8b' || key === 'llama1-65b' || key === 'llama3-70b';
}

export function getQloraComparison(
  modelKey: QloraModelChoice,
  rank: number,
): {
  readonly full: SftMemoryBreakdown;
  readonly lora: SftMemoryBreakdown;
  readonly qlora: SftMemoryBreakdown;
  readonly dq: DoubleQuantStats;
  readonly dqSavedGiB: number;
} {
  const full = computeSftMemoryBreakdown(modelKey, 'full-bf16', rank, 'all-linear');
  const lora = computeSftMemoryBreakdown(modelKey, 'lora-bf16', rank, 'all-linear');
  const qlora = computeSftMemoryBreakdown(modelKey, 'qlora-nf4', rank, 'all-linear');
  const dq = computeDoubleQuantBits(64, 256);
  // 双重量化仅作用于 NF4 量化后的线性层参数，严格按 quantizedLinearParams 核算节余 GiB
  const dqSavedGiB = (qlora.quantizedLinearParams * (dq.savedBitsPerParam / 8)) / 1024 ** 3;
  return { full, lora, qlora, dq, dqSavedGiB };
}

export function findNearestLevel(
  val: number,
  levels: readonly number[],
): { readonly snapped: number; readonly absErr: number } {
  let best = levels[0] ?? 0;
  let bestDist = Math.abs(val - best);
  for (const lv of levels) {
    const d = Math.abs(val - lv);
    if (d < bestDist) {
      bestDist = d;
      best = lv;
    }
  }
  return { snapped: best, absErr: bestDist };
}

export function getNf4Benchmark(): QuantErrorComparison {
  return compareNf4VsUniformInt4();
}

export function formatFitBadge(m: SftMemoryBreakdown): {
  readonly text: string;
  readonly tone: 'ok' | 'mid' | 'warn';
} {
  if (m.fits24GiB) return { text: '单张 24 GiB 卡可装', tone: 'ok' };
  if (m.fits48GiB) return { text: '单张 48 GiB 卡可装', tone: 'ok' };
  if (m.fits80GiB) return { text: '单张 80 GiB 卡可装', tone: 'mid' };
  const cards80 = Math.ceil(m.totalGiB / 80);
  return { text: `需 ≥ ${cards80} 张 80 GiB 卡`, tone: 'warn' };
}

export { NF4_QUANT_LEVELS, UNIFORM_INT4_LEVELS };
export type { LoraModelKey };
