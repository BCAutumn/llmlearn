import {
  countDenseParams,
  REAL_MODELS,
  type DenseModelSpec,
} from '../../../shared/model-specs/dense-models';
import {
  estimateTrainingMemory,
  H100_VRAM_GIB,
  type CheckpointMode,
  type TrainingMemoryResult,
} from '../../../shared/math/pretraining';

export type WorkloadMode = 'inference' | 'training';

export const WORKLOAD_MODES = [
  { key: 'inference', label: '纯推理（仅 BF16 权重）' },
  { key: 'training', label: '混合精度 AdamW 训练' },
] as const;

export const CHECKPOINT_MODES = [
  { key: 'none', label: '不重计算（存全量激活）' },
  { key: 'selective', label: '选择性重计算 / FlashAttention' },
  { key: 'full', label: '全层激活检查点（+33% 算力）' },
] as const;

export const TRAIN_SEQ_CHOICES = [
  { key: '2048', label: '2K', value: 2048 },
  { key: '4096', label: '4K', value: 4096 },
  { key: '8192', label: '8K', value: 8192 },
] as const;

/** 仅取 Llama 3 家族四个尺度（1B/8B/70B/405B），与第 3.6 节参数账单完全无缝衔接。 */
export const MEMORY_MODELS: readonly DenseModelSpec[] = REAL_MODELS.filter((m) =>
  m.key.startsWith('llama3'),
);

export function isWorkloadMode(key: string): key is WorkloadMode {
  return key === 'inference' || key === 'training';
}

export function isCheckpointMode(key: string): key is CheckpointMode {
  return key === 'none' || key === 'selective' || key === 'full';
}

export function modelForMemory(key: string): DenseModelSpec {
  return MEMORY_MODELS.find((m) => m.key === key) ?? MEMORY_MODELS[1] ?? REAL_MODELS[0];
}

export function formatGiB(gib: number): string {
  if (gib >= 1000) return `${Math.round(gib).toLocaleString('en-US')} GiB`;
  if (gib >= 100) return `${gib.toFixed(0)} GiB`;
  return `${gib.toFixed(1)} GiB`;
}

export function analyzeTrainingMemory(
  spec: DenseModelSpec,
  microBatch: number,
  seqLen: number,
  checkpointMode: CheckpointMode,
): {
  readonly totalParams: number;
  readonly mem: TrainingMemoryResult;
  readonly fitsSingleH100: boolean;
} {
  const totalParams = countDenseParams(spec).total;
  const mem = estimateTrainingMemory({
    params: totalParams,
    layers: spec.layers,
    dModel: spec.dModel,
    queryHeads: spec.queryHeads,
    microBatch,
    seqLen,
    checkpointMode,
  });
  return {
    totalParams,
    mem,
    fitsSingleH100: mem.totalGiB <= H100_VRAM_GIB,
  };
}
