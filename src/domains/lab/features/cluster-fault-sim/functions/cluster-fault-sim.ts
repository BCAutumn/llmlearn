import {
  estimateClusterReliability,
  type ClusterReliabilityResult,
} from '../../../shared/math/pretraining';

export interface ClusterScenarioPreset {
  readonly key: string;
  readonly label: string;
  readonly gpuPower: number;
  readonly checkpointIntervalMin: number;
  readonly recoveryTimeMin: number;
  readonly note: string;
}

export const CLUSTER_SCENARIO_PRESETS = [
  {
    key: 'node8',
    label: '单机 8 卡',
    gpuPower: 3,
    checkpointIntervalMin: 60,
    recoveryTimeMin: 15,
    note: '只有 8 张卡时平均每隔 260 多天才撞上一次硬件故障，单次训练几乎感受不到机器会坏。',
  },
  {
    key: 'cluster1k',
    label: '千卡集群（1,024 卡）',
    gpuPower: 10,
    checkpointIntervalMin: 30,
    recoveryTimeMin: 15,
    note: '规模扩到 1,024 卡后大约每 2 天坏一次，需要定期异步存盘和自动化监控。',
  },
  {
    key: 'llama16k-auto',
    label: '万卡自动恢复（16,384 卡）',
    gpuPower: 14,
    checkpointIntervalMin: 20,
    recoveryTimeMin: 10,
    note: '对齐 Llama 3 405B 实测故障率（每 ~3.1 小时中断一次）：靠高频异步存盘与约 10 分钟级自动换机重拉，有效训练时间稳在 90% 左右。',
  },
  {
    key: 'llama16k-manual',
    label: '万卡人工慢恢复（16,384 卡）',
    gpuPower: 14,
    checkpointIntervalMin: 120,
    recoveryTimeMin: 90,
    note: '同样是 16,384 卡，如果 2 小时才存一次盘、每次故障靠人花 1.5 小时排查重拉，超过一半时间都会白白烧在回滚和等机上！',
  },
] as const satisfies readonly ClusterScenarioPreset[];

export function formatMtbf(hours: number): string {
  if (hours >= 24 * 365) return `${(hours / (24 * 365)).toFixed(1)} 年`;
  if (hours >= 48) return `${(hours / 24).toFixed(1)} 天`;
  if (hours >= 1) return `${hours.toFixed(1)} 小时`;
  return `${Math.round(hours * 60)} 分钟`;
}

export function formatZeroFaultProb(prob: number): string {
  if (prob < 0.0001) return '< 0.01%';
  if (prob < 0.01) return `${(prob * 100).toFixed(2)}%`;
  return `${(prob * 100).toFixed(1)}%`;
}

export function evaluateClusterScenario(
  gpuPower: number,
  checkpointIntervalMin: number,
  recoveryTimeMin: number,
): { readonly numGpus: number; readonly result: ClusterReliabilityResult } {
  const numGpus = Math.pow(2, Math.max(3, Math.min(15, Math.round(gpuPower))));
  return {
    numGpus,
    result: estimateClusterReliability({
      numGpus,
      checkpointIntervalMin,
      recoveryTimeMin,
    }),
  };
}
