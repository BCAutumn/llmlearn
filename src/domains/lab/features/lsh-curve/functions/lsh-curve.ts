import { formatNumber, formatPercent } from '../../../../../design-system/viz/format';
import {
  lshApproxThreshold,
  lshExactInflection,
  lshHitProbability,
} from '../../../shared/math/minhash-lsh';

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
  const threshold = lshApproxThreshold(bands, rows);
  const exactInflection = lshExactInflection(bands, rows);
  const pAtThreshold = lshHitProbability(threshold, bands, rows);
  const pCurrent = lshHitProbability(sim, bands, rows);
  const pLow = lshHitProbability(0.3, bands, rows);
  const pHigh = lshHitProbability(0.8, bands, rows);

  const lowPart =
    pLow < 0.05
      ? `低相似文档（0.30）仅有 ${formatPercent(pLow, 2)} 误撞`
      : pLow <= 0.2
        ? `低相似文档（0.30）约有 ${formatPercent(pLow, 1)} 误撞`
        : `低相似文档（0.30）有 ${formatPercent(pLow, 1)} 误撞（筛选偏宽，候选池会混入较多无关文档）`;

  const highPart =
    pHigh >= 0.8
      ? `高相似文档（0.80）有 ${formatPercent(pHigh, 1)} 被捞出`
      : pHigh >= 0.3
        ? `高相似文档（0.80）约有 ${formatPercent(pHigh, 1)} 被捞出`
        : `高相似文档（0.80）仅有 ${formatPercent(pHigh, 1)} 被捞出（筛选偏严，许多近似重复会漏检）`;

  const inflectionNote =
    exactInflection !== null && Math.abs(exactInflection - threshold) >= 0.02
      ? `（精确数学拐点在 s* ≈ ${formatNumber(exactInflection, 3)}）`
      : '';

  return `当前共 ${totalHashes} 个哈希（${bands} 条带 × ${rows} 行），经验阈值 t = (1/b)^(1/r) ≈ ${formatNumber(threshold, 3)}（此处实时命中率为 ${formatPercent(pAtThreshold, 1)}）${inflectionNote}。相似度 s = ${formatNumber(sim, 2)} 时撞桶概率为 ${formatPercent(pCurrent, 1)}；对照来看，${lowPart}，${highPart}。`;
}
