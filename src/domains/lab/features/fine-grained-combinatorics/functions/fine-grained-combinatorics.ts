import {
  computeGranularityConfig,
  log10Choose,
  type GranularityConfigResult,
} from '../../../shared/math/moe';

export const SPLIT_OPTIONS = [
  { key: '1', label: 'm = 1（粗粒度 8 选 2）' },
  { key: '2', label: 'm = 2（16 选 4）' },
  { key: '4', label: 'm = 4（32 选 8）' },
  { key: '8', label: 'm = 8（64 选 16）' },
] as const;

export const SHARED_OPTIONS = [
  { key: '0', label: '0 共享（Qwen3 风格）' },
  { key: '1', label: '1 共享（DeepSeek / MiniMax）' },
  { key: '2', label: '2 共享（DeepSeekMoE 16B）' },
] as const;

export function parseSplitFactor(key: string): 1 | 2 | 4 | 8 {
  if (key === '2') return 2;
  if (key === '4') return 4;
  if (key === '8') return 8;
  return 1;
}

export function parseSharedCount(key: string): 0 | 1 | 2 {
  if (key === '1') return 1;
  if (key === '2') return 2;
  return 0;
}

export function formatCombinationCount(res: GranularityConfigResult): string {
  if (res.combinationsExact !== null && res.combinationsExact < 1_000_000) {
    return `${res.combinationsExact.toLocaleString()} 种`;
  }
  const exp = Math.floor(res.combinationsLog10);
  const mantissa = Math.pow(10, res.combinationsLog10 - exp);
  return `${mantissa.toFixed(2)} × 10^${exp} 种`;
}

export interface RealCombinatoricsRef {
  readonly key: string;
  readonly label: string;
  readonly specText: string;
  readonly log10Comb: number;
  readonly formatted: string;
}

export const REAL_COMBINATORICS_REFS: readonly RealCombinatoricsRef[] = [
  {
    key: 'mixtral',
    label: 'Mixtral（8 选 2）',
    specText: '无共享',
    log10Comb: log10Choose(8, 2),
    formatted: '28 种',
  },
  {
    key: 'minimax-m4',
    label: 'MiniMax-M4（384 选 4）',
    specText: '+1 共享',
    log10Comb: log10Choose(384, 4),
    formatted: '8.92×10⁸',
  },
  {
    key: 'olmoe',
    label: 'OLMoE（64 选 8）',
    specText: '细粒度小模型',
    log10Comb: log10Choose(64, 8),
    formatted: '4.43×10⁹',
  },
  {
    key: 'qwen3',
    label: 'Qwen3（128 选 8）',
    specText: '无共享',
    log10Comb: log10Choose(128, 8),
    formatted: '1.43×10¹²',
  },
  {
    key: 'deepseek-v3',
    label: 'DeepSeek-V3（256 选 8）',
    specText: '+1 共享',
    log10Comb: log10Choose(256, 8),
    formatted: '4.10×10¹⁴',
  },
] as const;

export function buildGranularityView(
  split: 1 | 2 | 4 | 8,
  shared: 0 | 1 | 2,
): GranularityConfigResult {
  return computeGranularityConfig(split, shared);
}
