import {
  computeLoraAccounting,
  computeToyLoraMatrix,
  type LoraInitMode,
  type LoraModelKey,
  type LoraParamAccounting,
  type LoraTargetScope,
  type ToyLoraMatrixResult,
} from '../../../shared/math/sft';

export type LoraLabTab = 'toy-matrix' | 'real-models';

export const LORA_TAB_OPTIONS = [
  { key: 'toy-matrix', label: '1. 4×4 低秩分解手算与梯度检验' },
  { key: 'real-models', label: '2. 真实大模型参数与适配器体积账单' },
] as const;

export const TOY_RANK_OPTIONS = [
  { key: '1', label: 'r = 1（8 参数）' },
  { key: '2', label: 'r = 2（16 参数）' },
  { key: '4', label: 'r = 4（满秩 32 参数）' },
] as const;

export const TOY_INIT_OPTIONS = [
  { key: 'b-zero-a-gauss', label: '第 0 步：B=0, A~N（标准）' },
  { key: 'both-zero', label: '错误：A=0 且 B=0（死锁）' },
  { key: 'trained-step', label: '微调后：合并 W₀+ΔW 零延迟' },
] as const;

export const REAL_MODEL_OPTIONS = [
  { key: 'llama3-8b', label: 'Llama 3 8B' },
  { key: 'llama1-65b', label: 'LLaMA 65B' },
  { key: 'llama3-70b', label: 'Llama 3 70B' },
  { key: 'gpt3-175b', label: 'GPT-3 175B' },
] as const;

export const SCOPE_OPTIONS = [
  { key: 'qv', label: '仅 Q / V（Hu 2021）' },
  { key: 'attn', label: '全注意力（Q/K/V/O）' },
  { key: 'all-linear', label: '全线性层含 MLP（推荐）' },
] as const;

export const REAL_RANK_OPTIONS = [
  { key: '1', label: 'r = 1' },
  { key: '4', label: 'r = 4' },
  { key: '8', label: 'r = 8' },
  { key: '16', label: 'r = 16' },
  { key: '64', label: 'r = 64' },
  { key: '256', label: 'r = 256' },
] as const;

export function isLoraLabTab(key: string): key is LoraLabTab {
  return key === 'toy-matrix' || key === 'real-models';
}

export function isLoraInitMode(key: string): key is LoraInitMode {
  return key === 'b-zero-a-gauss' || key === 'both-zero' || key === 'trained-step';
}

export function isLoraModelKey(key: string): key is LoraModelKey {
  return key === 'llama3-8b' || key === 'llama1-65b' || key === 'llama3-70b' || key === 'gpt3-175b';
}

export function isLoraTargetScope(key: string): key is LoraTargetScope {
  return key === 'qv' || key === 'attn' || key === 'all-linear';
}

export function parseToyRank(key: string): 1 | 2 | 4 {
  if (key === '1') return 1;
  if (key === '4') return 4;
  return 2;
}

export function formatParamsShort(n: number): string {
  if (n >= 1e9) return `${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(2)}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
  return String(n);
}

export function runToyLoraDemo(
  rank: 1 | 2 | 4,
  initMode: LoraInitMode,
  alpha: number = rank * 2,
): ToyLoraMatrixResult {
  // 允许读者独立调节缩放超参 α 与秩 r，直观体验“固定 α 求平均”与“同步设 α = 2r”两种做法
  return computeToyLoraMatrix(rank, alpha, initMode);
}

export function runRealLoraComparison(
  modelKey: LoraModelKey,
  rank: number,
  scope: LoraTargetScope,
): {
  readonly active: LoraParamAccounting;
  readonly byScope: readonly {
    readonly scope: LoraTargetScope;
    readonly shortLabel: string;
    readonly stats: LoraParamAccounting;
  }[];
} {
  const qv = computeLoraAccounting(modelKey, rank, 'qv');
  const attn = computeLoraAccounting(modelKey, rank, 'attn');
  const all = computeLoraAccounting(modelKey, rank, 'all-linear');
  const active = scope === 'qv' ? qv : scope === 'attn' ? attn : all;
  return {
    active,
    byScope: [
      { scope: 'qv', shortLabel: '仅 Q / V', stats: qv },
      { scope: 'attn', shortLabel: '全注意力', stats: attn },
      { scope: 'all-linear', shortLabel: '全线性层', stats: all },
    ],
  };
}
