import {
  evaluateContextParallelBalance,
  type CpBalanceResult,
  type CpPartitionMode,
} from '../../../shared/math/pretraining';

export const CP_PARTITION_MODES = [
  { key: 'contiguous', label: '1. 顺序连续切分（严重失衡）' },
  { key: 'zigzag', label: '2. 首尾配对 Zig-Zag（均衡）' },
] as const;

export const CP_DEGREE_CHOICES = [2, 4, 8] as const;

export function isCpPartitionMode(key: string): key is CpPartitionMode {
  return key === 'contiguous' || key === 'zigzag';
}

export function analyzeCpBalance(cp: number, mode: CpPartitionMode): CpBalanceResult {
  return evaluateContextParallelBalance(cp, mode);
}
