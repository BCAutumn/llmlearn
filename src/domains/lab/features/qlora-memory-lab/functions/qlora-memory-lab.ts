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

export type QloraTab = 'memory' | 'nf4' | 'outlier';
export type QloraModelChoice = 'llama3-8b' | 'llama1-65b' | 'llama3-70b';

export const QLORA_TAB_OPTIONS = [
  { key: 'memory', label: '1. 单卡显存水位线' },
  { key: 'nf4', label: '2. NF4 正态分位 vs INT4' },
  { key: 'outlier', label: '3. 为何分块？离群首富挤压' },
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
  return key === 'memory' || key === 'nf4' || key === 'outlier';
}

export const OUTLIER_PRESETS = [
  { key: 'none', label: '无离群值（最大 0.5）', magnitude: 0.5 },
  { key: 'mild', label: '轻度离群（首富 3.0）', magnitude: 3.0 },
  { key: 'extreme', label: '极端离群（首富 10.0）', magnitude: 10.0 },
] as const;

export const ORDINARY_BLOCK_WEIGHTS = [-0.45, -0.25, -0.08, 0.12, 0.25, 0.42] as const;
const ORDINARY_BLOCK_SCALE = 0.5;

export interface OutlierWeightRow {
  readonly original: number;
  readonly wholeDequant: number;
  readonly wholeErr: number;
  readonly blockDequant: number;
  readonly blockErr: number;
}

export interface OutlierCrushResult {
  readonly outlierMag: number;
  readonly wholeScale: number;
  readonly blockScale: number;
  readonly rows: readonly OutlierWeightRow[];
  readonly wholeMeanAbsErr: number;
  readonly blockMeanAbsErr: number;
  readonly errorInflationRatio: number;
  readonly wholeCrushedToZero: number;
  readonly wholeUniqueBuckets: number;
  readonly blockUniqueBuckets: number;
}

/**
 * 对比“整张矩阵共用 1 把缩放尺子”与“每 B₁ = 64 个权重分块发尺子”：
 * 当矩阵某处混入一个离群大权重（首富）时，整矩阵统一缩放会把所有普通权重压进 0 附近 1–2 个档位，
 * 而分块缩放把污染隔绝在含首富的那一小块里，其余普通块精度纹丝不动。
 */
export function simulateOutlierCrushing(outlierMag: number): OutlierCrushResult {
  const wholeScale = Math.max(ORDINARY_BLOCK_SCALE, outlierMag);
  const blockScale = ORDINARY_BLOCK_SCALE;
  const wholeBucketSet = new Set<number>();
  const blockBucketSet = new Set<number>();
  let wholeErrSum = 0;
  let blockErrSum = 0;
  let wholeCrushedToZero = 0;

  const rows: OutlierWeightRow[] = ORDINARY_BLOCK_WEIGHTS.map((w) => {
    const wholeSnap = findNearestLevel(w / wholeScale, NF4_QUANT_LEVELS).snapped;
    const blockSnap = findNearestLevel(w / blockScale, NF4_QUANT_LEVELS).snapped;
    wholeBucketSet.add(wholeSnap);
    blockBucketSet.add(blockSnap);
    if (wholeSnap === 0) wholeCrushedToZero += 1;

    const wholeDequant = wholeSnap * wholeScale;
    const blockDequant = blockSnap * blockScale;
    const wholeErr = Math.abs(wholeDequant - w);
    const blockErr = Math.abs(blockDequant - w);
    wholeErrSum += wholeErr;
    blockErrSum += blockErr;

    return { original: w, wholeDequant, wholeErr, blockDequant, blockErr };
  });

  const wholeMeanAbsErr = wholeErrSum / rows.length;
  const blockMeanAbsErr = blockErrSum / rows.length;
  const errorInflationRatio = blockMeanAbsErr > 0 ? wholeMeanAbsErr / blockMeanAbsErr : 1;

  return {
    outlierMag,
    wholeScale,
    blockScale,
    rows,
    wholeMeanAbsErr,
    blockMeanAbsErr,
    errorInflationRatio,
    wholeCrushedToZero,
    wholeUniqueBuckets: wholeBucketSet.size,
    blockUniqueBuckets: blockBucketSet.size,
  };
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
