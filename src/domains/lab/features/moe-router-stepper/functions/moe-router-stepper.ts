import {
  computeRouterStep,
  TOY_FOUR_EXPERTS,
  type RouterGatingMode,
  type RouterStepResult,
} from '../../../shared/math/moe';

export interface ToyTokenPreset {
  readonly key: string;
  readonly label: string;
  readonly vector: readonly [number, number];
  readonly desc: string;
}

export const ROUTER_TOKEN_PRESETS: readonly ToyTokenPreset[] = [
  {
    key: 'syntax',
    label: '例 1：手算基准 [1.0, 0.5]',
    vector: [1.0, 0.5],
    desc: '与正文手算一致：打分精确为 [1.60, 0.95, −0.50, 0.40]，专家 1 与专家 2 分列前两位。',
  },
  {
    key: 'math',
    label: '例 2：数值词元 [0.3, 1.2]',
    vector: [0.3, 1.2],
    desc: '第二维特征偏高：专家 2 与专家 3 得分居前，展示不同词元唤醒不同专家组合。',
  },
  {
    key: 'punct',
    label: '例 3：代码缩进 [−0.9, 0.8]',
    vector: [-0.9, 0.8],
    desc: '首维为负、次维为正：专家 3 占据绝对优势，对应 Mixtral 观测到的标点/缩进集中路由现象。',
  },
  {
    key: 'boundary',
    label: '例 4：边界样本 [0.9, −0.7]',
    vector: [0.9, -0.7],
    desc: '专家 4 与专家 1 得分接近，观察 Top-1 与 Top-2 的输出差异。',
  },
] as const;

export const TOP_K_OPTIONS = [
  { key: '1', label: 'Top-1（Switch）' },
  { key: '2', label: 'Top-2（Mixtral）' },
  { key: '4', label: 'Top-4（稠密全活）' },
] as const;

export const GATING_MODE_OPTIONS = [
  { key: 'softmax-all', label: '全专家 Softmax 不重归一（Switch/OLMoE）' },
  { key: 'softmax-topk', label: 'Top-K 内重归一 Softmax（Mixtral/Qwen3）' },
  { key: 'sigmoid', label: '独立 Sigmoid 归一化（DeepSeek 风格简化版）' },
] as const;

export const GATE_MULTIPLY_OPTIONS = [
  { key: 'on', label: '输出乘回门控 gᵢ（音量旋钮）' },
  { key: 'off', label: '仅硬挑专家等权输出（电灯开关）' },
] as const;

export const EXPERT_DIVERSITY_OPTIONS = [
  { key: 'differentiated', label: '已分化专家（默认）' },
  { key: 'identical', label: '对称相同专家（全输出 [2, 3]）' },
] as const;

export function parseTopK(key: string): 1 | 2 | 4 {
  if (key === '1') return 1;
  if (key === '4') return 4;
  return 2;
}

export function isGatingMode(key: string): key is RouterGatingMode {
  return key === 'softmax-all' || key === 'softmax-topk' || key === 'sigmoid';
}

export function runRouterDemo(
  x0: number,
  x1: number,
  topK: 1 | 2 | 4,
  mode: RouterGatingMode,
  multiplyGate: boolean,
  identicalExperts = false,
): RouterStepResult {
  const base = computeRouterStep([x0, x1], topK, mode, multiplyGate);
  if (!identicalExperts) return base;

  // 复现 6.2 陷阱二与 6.7 稀疏升级第 0 步：全部专家输出完全相同的 [2, 3]
  const identicalOutputs: readonly (readonly [number, number])[] = [
    [2, 3],
    [2, 3],
    [2, 3],
    [2, 3],
  ];
  let sumWeight = 0;
  for (const idx of base.selectedIndices) {
    sumWeight += multiplyGate ? (base.gateWeights[idx] ?? 0) : 1 / topK;
  }
  const combinedOutput: readonly [number, number] = [2 * sumWeight, 3 * sumWeight];

  if (!multiplyGate) {
    return {
      ...base,
      expertOutputs: identicalOutputs,
      combinedOutput,
    };
  }

  // 当选中门控系数之和恒为 1（Top-K 内重归一 / Sigmoid 归一 / 全选 Softmax）时，
  // y = (∑gᵢ)·[2, 3] = [2, 3] 与门控权重完全无关，主任务对路由器梯度对称归零
  const weightSumConstantOne = mode === 'softmax-topk' || mode === 'sigmoid' || topK === 4;

  if (weightSumConstantOne) {
    return {
      ...base,
      expertOutputs: identicalOutputs,
      combinedOutput: [2, 3],
      hasRouterGradient: false,
      gradientReason:
        '陷阱二（对称死锁）：所有专家均输出完全相同的 [2, 3] 且选中门控之和恒为 1，无论怎么拖动输入改变各专家打分，合成输出永远焊死在 [2.000, 3.000]——旋钮虽可求导但差值 E₁ − E₂ = 0，主任务对路由器梯度依然归零！',
    };
  }

  return {
    ...base,
    expertOutputs: identicalOutputs,
    combinedOutput,
    hasRouterGradient: true,
    gradientReason: `不二次归一化时选中概率之和为 ${sumWeight.toFixed(3)} < 1，合成输出缩水为 [${combinedOutput[0].toFixed(3)}, ${combinedOutput[1].toFixed(3)}]（不再等于 [2, 3]）。这既保留了尺度变化梯度，也正好演示了第 6.7 节稀疏升级若不重归一为何第 0 步不等价。`,
  };
}

export { TOY_FOUR_EXPERTS };
