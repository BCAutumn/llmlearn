import {
  chinchillaLoss,
  chinchillaOptimalAllocation,
  REAL_SCALING_MODELS,
} from '../../../shared/math/pretraining';

export type ScalingTab = 'isoflop' | 'fixed-n' | 'overtrain';
export type CostPerspective = 'train-only' | 'lifecycle';

export const SCALING_TABS = [
  { key: 'isoflop', label: '1. 固定算力 C（U 型曲线）' },
  { key: 'fixed-n', label: '2. 固定模型 N（持续增数据）' },
  { key: 'overtrain', label: '3. 真实模型 D/N 演进' },
] as const;

export const COST_PERSPECTIVES = [
  { key: 'train-only', label: '只看单次训练算力最优（Chinchilla）' },
  { key: 'lifecycle', label: '计入大规模推理部署（Sardana 2024）' },
] as const;

export interface ComputeBudgetPreset {
  readonly key: string;
  readonly label: string;
  readonly computeFlops: number;
  readonly minLogN: number;
  readonly maxLogN: number;
  readonly note: string;
}

export const COMPUTE_PRESETS = [
  {
    key: 'small',
    label: '10²² FLOPs（研究级）',
    computeFlops: 1e22,
    minLogN: 8.2,
    maxLogN: 10.6,
    note: '对应中等研究规模预算，最优参数量约 9.1B、词元约 184B。',
  },
  {
    key: 'chinchilla',
    label: '5.76×10²³（Chinchilla / Gopher 预算）',
    computeFlops: 5.76e23,
    minLogN: 9.8,
    maxLogN: 11.7,
    note: '同一算力预算下，280B 只能配约 343B 词元，70B 可配约 1.37T，8B 可配 12T（Besiroglu 2024 精确拟合最优点在 ~72.3B × 1.33T，约 18.4 词元/参数）。',
  },
  {
    key: 'llama3',
    label: '3.8×10²⁵（Llama 3 405B 预算）',
    computeFlops: 3.8e25,
    minLogN: 10.7,
    maxLogN: 12.6,
    note: '超大规模前沿预算：纯训练算力最优约 ~619B × 10.2T；Llama 3 选择 405B × 15.6T，兼顾后续推理部署效率。',
  },
] as const satisfies readonly ComputeBudgetPreset[];

export interface FixedModelPreset {
  readonly key: string;
  readonly label: string;
  readonly params: number;
  readonly minLogD: number;
  readonly maxLogD: number;
  readonly defaultLogD: number;
  readonly realTokensD: number;
  readonly realName: string;
}

/** 固定模型大小 N 时继续扩大数据量 D：展示 Chinchilla 20× 参考点不是停止点，损失仍单调下降。 */
export const FIXED_MODEL_PRESETS = [
  {
    key: '8b',
    label: '固定 8B 模型（参考 Llama 3 8B）',
    params: 8e9,
    minLogD: 10.5, // ~31.6B
    maxLogD: 13.2, // ~15.8T
    defaultLogD: Math.log10(15e12),
    realTokensD: 15e12,
    realName: 'Llama 3 8B（15T）',
  },
  {
    key: '70b',
    label: '固定 70B 模型（参考 Chinchilla / Llama 3 70B）',
    params: 70e9,
    minLogD: 11.0, // 100B
    maxLogD: 13.3, // ~20T
    defaultLogD: Math.log10(1.4e12),
    realTokensD: 15e12,
    realName: 'Llama 3 70B（15T）',
  },
] as const satisfies readonly FixedModelPreset[];

export function isScalingTab(key: string): key is ScalingTab {
  return key === 'isoflop' || key === 'fixed-n' || key === 'overtrain';
}

export function isCostPerspective(key: string): key is CostPerspective {
  return key === 'train-only' || key === 'lifecycle';
}

export function budgetPresetByKey(key: string): ComputeBudgetPreset {
  return COMPUTE_PRESETS.find((p) => p.key === key) ?? COMPUTE_PRESETS[1];
}

export function fixedModelByKey(key: string): FixedModelPreset {
  return FIXED_MODEL_PRESETS.find((p) => p.key === key) ?? FIXED_MODEL_PRESETS[0];
}

export function sampleIsoflopCurve(
  preset: ComputeBudgetPreset,
  steps = 80,
): readonly { readonly x: number; readonly y: number }[] {
  const pts: { readonly x: number; readonly y: number }[] = [];
  for (let i = 0; i <= steps; i++) {
    const logN = preset.minLogN + ((preset.maxLogN - preset.minLogN) * i) / steps;
    const n = Math.pow(10, logN);
    const d = preset.computeFlops / (6 * n);
    pts.push({ x: logN, y: chinchillaLoss(n, d) });
  }
  return pts;
}

/** 固定模型参数量 N，沿对数数据量 log10(D) 采样拟合损失曲线（严格单调递减，边际收益递减）。 */
export function sampleFixedModelCurve(
  preset: FixedModelPreset,
  steps = 80,
): readonly { readonly x: number; readonly y: number }[] {
  const pts: { readonly x: number; readonly y: number }[] = [];
  for (let i = 0; i <= steps; i++) {
    const logD = preset.minLogD + ((preset.maxLogD - preset.minLogD) * i) / steps;
    const d = Math.pow(10, logD);
    pts.push({ x: logD, y: chinchillaLoss(preset.params, d) });
  }
  return pts;
}

export function evaluateFixedModelData(preset: FixedModelPreset, logD: number) {
  const tokens = Math.pow(10, logD);
  const ratio = tokens / preset.params;
  const computeFlops = 6 * preset.params * tokens;
  const loss = chinchillaLoss(preset.params, tokens);
  const ref20Tokens = 20 * preset.params;
  const ref20Loss = chinchillaLoss(preset.params, ref20Tokens);
  const gainVs20x = ref20Loss - loss;

  return {
    params: preset.params,
    tokens,
    ratio,
    computeFlops,
    loss,
    ref20Tokens,
    ref20Loss,
    gainVs20x,
  };
}

export function formatParamCompact(n: number): string {
  if (n >= 1e12) return `${(n / 1e12).toFixed(2)}T`;
  if (n >= 1e9) return `${(n / 1e9).toFixed(n >= 100e9 ? 0 : 1)}B`;
  return `${Math.round(n / 1e6)}M`;
}

export function formatTokenCompact(d: number): string {
  if (d >= 1e12) return `${(d / 1e12).toFixed(2)}T`;
  if (d >= 1e9) return `${Math.round(d / 1e9)}B`;
  return `${Math.round(d / 1e6)}M`;
}

export function evaluateAllocation(computeFlops: number, logN: number) {
  const params = Math.pow(10, logN);
  const tokens = computeFlops / (6 * params);
  const loss = chinchillaLoss(params, tokens);
  const opt = chinchillaOptimalAllocation(computeFlops);
  const ratio = tokens / params;
  const deltaLoss = loss - opt.loss;
  const diagnosis =
    params > opt.params * 1.45
      ? '偏向“模型过大、数据欠训练”（类似早期 GPT-3 / Gopher）'
      : params < opt.params * 0.65
        ? '偏向“模型偏小、数据过训练”（类似现代推理导向的 Llama 3 8B）'
        : '贴近训练算力最优点附近（谷底较宽，微调参数量对训练损失影响平缓）';

  return { params, tokens, loss, opt, ratio, deltaLoss, diagnosis };
}

export function realModelRatioBars() {
  const maxLogRatio = Math.log10(2500);
  return REAL_SCALING_MODELS.map((m) => {
    const ratio = m.tokensB / m.paramsB;
    return {
      key: m.key,
      label: `${m.label}（${m.year}）`,
      ratio: Math.max(0.04, Math.log10(Math.max(1, ratio)) / maxLogRatio),
      valueText: `${ratio >= 100 ? Math.round(ratio) : ratio.toFixed(1)} 词元/参数`,
    };
  });
}
