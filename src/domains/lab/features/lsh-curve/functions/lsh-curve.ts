import { formatNumber, formatPercent } from '../../../../../design-system/viz/format';
import { lshHitProbability, lshInflectionThreshold } from '../../../shared/math/minhash-lsh';

export interface LshPreset {
  readonly key: string;
  readonly label: string;
  readonly bands: number;
  readonly rows: number;
}

export const LSH_PRESETS = [
  { key: 'fineweb', label: 'FineWeb 实战（14 带 × 8 行）', bands: 14, rows: 8 },
  { key: 'loose', label: '更宽松（20 带 × 5 行）', bands: 20, rows: 5 },
  { key: 'strict', label: '更严格（8 带 × 14 行）', bands: 8, rows: 14 },
] as const satisfies readonly LshPreset[];

export function activePresetKey(bands: number, rows: number): string {
  const found = LSH_PRESETS.find((p) => p.bands === bands && p.rows === rows);
  return found === undefined ? 'custom' : found.key;
}

export function describeLshState(bands: number, rows: number, sim: number): string {
  const totalHashes = bands * rows;
  const threshold = lshInflectionThreshold(bands, rows);
  const pCurrent = lshHitProbability(sim, bands, rows);
  const pLow = lshHitProbability(0.3, bands, rows);
  const pHigh = lshHitProbability(0.8, bands, rows);
  return `当前共 ${totalHashes} 个哈希（${bands} 条带 × ${rows} 行），曲线拐点在 s ≈ ${formatNumber(threshold, 2)}。相似度 s = ${formatNumber(sim, 2)} 时撞进同一桶的概率为 ${formatPercent(pCurrent, 1)}；对照来看，低相似文档（0.30）只有 ${formatPercent(pLow, 2)} 误撞，高相似文档（0.80）有 ${formatPercent(pHigh, 1)} 被成功捞出。`;
}
