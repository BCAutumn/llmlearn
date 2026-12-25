import {
  estimateDistributedStaticMemory,
  verifyTensorParallelMlp,
  type DistributedStaticResult,
  type ZeroStage,
} from '../../../shared/math/pretraining';

export type ParallelismMode = 'all' | 'dp' | 'mp';
export type ParallelismTab = 'comm-math' | 'zero-4d' | 'tp-math';

export const PARALLELISM_TABS_ALL = [
  { key: 'zero-4d', label: '1. ZeRO 与 4D 并行显存' },
  { key: 'comm-math', label: '2. 4 卡集合通信手算' },
  { key: 'tp-math', label: '3. 张量并行分块手算' },
] as const;

export const PARALLELISM_TABS_DP = [
  { key: 'comm-math', label: '1. 4 卡集合通信手算（All-Reduce / Reduce-Scatter）' },
  { key: 'zero-4d', label: '2. 数据并行与 ZeRO-1/2/3 显存拆解' },
] as const;

export const PARALLELISM_TABS_MP = [
  { key: 'tp-math', label: '1. 张量并行分块手算' },
  { key: 'zero-4d', label: '2. 4D 并行集群显存账单' },
] as const;

export interface CollectiveStep {
  readonly key: string;
  readonly label: string;
  readonly opName: string;
  readonly gpuRows: readonly {
    readonly gpu: string;
    readonly values: string;
    readonly role: string;
  }[];
  readonly summary: string;
}

/**
 * 4 卡集合通信教学手算：先演示 1 个参数的 All-Reduce（[2, 4, 6, 8] → 和 20 → 均值 5），
 * 再扩展到 4 个参数演示 ZeRO 的 Reduce-Scatter 与 All-Gather。
 */
export const COLLECTIVE_COMM_STEPS: readonly CollectiveStep[] = [
  {
    key: 'all-reduce',
    label: '1. 单参数 All-Reduce',
    opName: '基线 DP：所有卡拿相同平均梯度',
    gpuRows: [
      { gpu: 'GPU 0', values: '本地梯度 = 2  →  All-Reduce 平均 = 5', role: '更新完整副本 w' },
      { gpu: 'GPU 1', values: '本地梯度 = 4  →  All-Reduce 平均 = 5', role: '更新完整副本 w' },
      { gpu: 'GPU 2', values: '本地梯度 = 6  →  All-Reduce 平均 = 5', role: '更新完整副本 w' },
      { gpu: 'GPU 3', values: '本地梯度 = 8  →  All-Reduce 平均 = 5', role: '更新完整副本 w' },
    ],
    summary:
      '四张卡各自算得单参数梯度 [2, 4, 6, 8]；All-Reduce 求和得 20、除以 4 得 5，再发回全部四张卡，于是每张卡用完全相同的平均梯度 5 同步更新各自那份权重副本。',
  },
  {
    key: 'reduce-scatter',
    label: '2. 四参数 Reduce-Scatter（ZeRO 前半步）',
    opName: 'ZeRO-1/2：各卡只收自己保管的那 1/4 平均梯度',
    gpuRows: [
      {
        gpu: 'GPU 0',
        values: '本地 [2, 1, 4, 3] → 只收 w₁ 平均 = 5',
        role: '只存 w₁ 优化器并更新 w₁',
      },
      {
        gpu: 'GPU 1',
        values: '本地 [4, 3, 2, 1] → 只收 w₂ 平均 = 4',
        role: '只存 w₂ 优化器并更新 w₂',
      },
      {
        gpu: 'GPU 2',
        values: '本地 [6, 5, 0, 5] → 只收 w₃ 平均 = 2',
        role: '只存 w₃ 优化器并更新 w₃',
      },
      {
        gpu: 'GPU 3',
        values: '本地 [8, 7, 2, 7] → 只收 w₄ 平均 = 4',
        role: '只存 w₄ 优化器并更新 w₄',
      },
    ],
    summary:
      '把参数扩展到 4 个 [w₁, w₂, w₃, w₄]：Reduce-Scatter 对各列分别求平均（[5, 4, 2, 4]），但只把第 k 列结果交给负责保管 w_k 的第 k 张卡，每张卡的优化器状态和梯度显存瞬间缩到 1/4。',
  },
  {
    key: 'all-gather',
    label: '3. 更新后 All-Gather（ZeRO 后半步）',
    opName: '各卡拼齐最新完整权重，总通信仍为 2Ψ',
    gpuRows: [
      { gpu: 'GPU 0', values: '广播新 w₁′ → 收齐 [w₁′, w₂′, w₃′, w₄′]', role: '准备下一步前向' },
      { gpu: 'GPU 1', values: '广播新 w₂′ → 收齐 [w₁′, w₂′, w₃′, w₄′]', role: '准备下一步前向' },
      { gpu: 'GPU 2', values: '广播新 w₃′ → 收齐 [w₁′, w₂′, w₃′, w₄′]', role: '准备下一步前向' },
      { gpu: 'GPU 3', values: '广播新 w₄′ → 收齐 [w₁′, w₂′, w₃′, w₄′]', role: '准备下一步前向' },
    ],
    summary:
      '每张卡用自己那 1/4 优化器更新完对应的权重分片后，做一次 All-Gather 拼回完整新权重（ZeRO-3 则等到前向算到该层时再现借现还）。由于环形 All-Reduce 本身就是 Reduce-Scatter + All-Gather，ZeRO-1/2 几乎不增加任何总通信量。',
  },
] as const;

export interface ClusterModelSpec {
  readonly key: string;
  readonly label: string;
  readonly params: number;
  readonly layers: number;
}

/** 复用第 3.6 节精确参数口径，保持全书数字严格一致。 */
export const CLUSTER_MODELS = [
  { key: 'llama3-8b', label: 'Llama 3 8B', params: 8.03e9, layers: 32 },
  { key: 'llama3-70b', label: 'Llama 3 70B', params: 70.55e9, layers: 80 },
  { key: 'llama3-405b', label: 'Llama 3 405B', params: 405.85e9, layers: 126 },
] as const satisfies readonly ClusterModelSpec[];

export const ZERO_STAGE_OPTIONS = [
  { key: '0', label: '基线 DP（全复制）' },
  { key: '1', label: 'ZeRO-1（切优化器）' },
  { key: '2', label: 'ZeRO-2（+切梯度）' },
  { key: '3', label: 'ZeRO-3 / FSDP（全切）' },
] as const;

export const TP_CHOICES = [1, 2, 4, 8, 16] as const;
export const PP_CHOICES = [1, 2, 4, 8, 16] as const;
export const DP_CHOICES = [1, 4, 8, 64, 128] as const;
export const CP_CHOICES = [1, 4, 16] as const;

export interface ClusterPreset {
  readonly key: string;
  readonly label: string;
  readonly modelKey: string;
  readonly zeroStage: ZeroStage;
  readonly tp: number;
  readonly cp: number;
  readonly pp: number;
  readonly dp: number;
  readonly note: string;
}

export const CLUSTER_PRESETS = [
  {
    key: '8b-dp',
    label: '8 卡跑 8B（基线 DP）',
    modelKey: 'llama3-8b',
    zeroStage: 0,
    tp: 1,
    cp: 1,
    pp: 1,
    dp: 8,
    note: '8 张卡各自完整复制 119.7 GiB 静态状态，尽管总显存 640 GiB，每张 80 GiB H100 依然显存溢出。',
  },
  {
    key: '8b-zero3',
    label: '8 卡跑 8B（ZeRO-3）',
    modelKey: 'llama3-8b',
    zeroStage: 3,
    tp: 1,
    cp: 1,
    pp: 1,
    dp: 8,
    note: '仅靠 ZeRO-3 / FSDP 把权重、梯度、优化器状态平摊到 8 张卡，单卡静态显存直降 8 倍至 15.0 GiB。',
  },
  {
    key: '70b-3d',
    label: '64 卡跑 70B（3D + ZeRO-2）',
    modelKey: 'llama3-70b',
    zeroStage: 2,
    tp: 8,
    cp: 1,
    pp: 2,
    dp: 4,
    note: '单机 8 卡跑 TP=8 走 900 GB/s NVLink，跨机做 PP=2 和 DP=4（ZeRO-2），单卡静态状态约 22.6 GiB。',
  },
  {
    key: '405b-8k',
    label: 'Llama 3 405B · 8K（16,384 卡）',
    modelKey: 'llama3-405b',
    zeroStage: 3,
    tp: 8,
    cp: 1,
    pp: 16,
    dp: 128,
    note: 'Meta 论文表 4 短上下文配置（8×1×16×128 = 16,384 卡，41% MFU）：纯 ZeRO-3 理论静态仅 0.37 GiB；Meta 实操中前向后不重分片权重以省去反向 All-Gather（实际每卡保留约 6.2 GiB）。',
  },
  {
    key: '405b-128k',
    label: 'Llama 3 405B · 128K（16,384 卡）',
    modelKey: 'llama3-405b',
    zeroStage: 3,
    tp: 8,
    cp: 16,
    pp: 16,
    dp: 8,
    note: 'Meta 论文表 4 长上下文配置（8×16×16×8 = 16,384 卡，38% MFU）：调出 CP=16 切分 128K 长序列激活，纯 ZeRO-3 静态约 5.91 GiB（前向后不重分片权重时约 11.1 GiB）。',
  },
] as const satisfies readonly ClusterPreset[];

export interface TpWalkthroughStep {
  readonly key: string;
  readonly label: string;
  readonly commBadge: string;
  readonly gpu0Text: string;
  readonly gpu1Text: string;
  readonly summary: string;
}

export function buildTpWalkthroughSteps(): readonly [
  TpWalkthroughStep,
  TpWalkthroughStep,
  TpWalkthroughStep,
  TpWalkthroughStep,
] {
  const v = verifyTensorParallelMlp();
  return [
    {
      key: 'step1',
      label: '1. 列切 A 投影',
      commBadge: '无需通信',
      gpu0Text: `x · A₁ = [2, −1] · [[1, 0], [0, 2]] = [${v.z1[0]}, ${v.z1[1]}]`,
      gpu1Text: `x · A₂ = [2, −1] · [[−1, 2], [1, 1]] = [${v.z2[0]}, ${v.z2[1]}]`,
      summary:
        '输入向量 x = [2, −1] 复制给两张卡；第一层权重矩阵 A 按列对半切开，各自独立做小矩阵乘法。',
    },
    {
      key: 'step2',
      label: '2. 本地 ReLU',
      commBadge: '无需通信',
      gpu0Text: `ReLU([${v.z1[0]}, ${v.z1[1]}]) = [${v.h1[0]}, ${v.h1[1]}]`,
      gpu1Text: `ReLU([${v.z2[0]}, ${v.z2[1]}]) = [${v.h2[0]}, ${v.h2[1]}]`,
      summary:
        '因为 ReLU / GeLU / SiLU 是逐元素运算，每一列互不干扰，两张卡直接本地激活，省下一次昂贵的跨卡同步。',
    },
    {
      key: 'step3',
      label: '3. 行切 B 算部分和',
      commBadge: '无需通信',
      gpu0Text: `h₁ · B₁ = [${v.h1[0]}, ${v.h1[1]}] · [[1, 2], [0, 1]] = [${v.y1Partial[0]}, ${v.y1Partial[1]}]`,
      gpu1Text: `h₂ · B₂ = [${v.h2[0]}, ${v.h2[1]}] · [[2, −1], [1, 0]] = [${v.y2Partial[0]}, ${v.y2Partial[1]}]`,
      summary:
        '第二层权重矩阵 B 按行对半切开，两张卡各自用自己的半截激活乘以半截矩阵，得到各自的部分和。',
    },
    {
      key: 'step4',
      label: '4. 单次 All-Reduce',
      commBadge: '1 次 All-Reduce 求和',
      gpu0Text: `收齐部分和：[${v.y1Partial[0]}, ${v.y1Partial[1]}] + [${v.y2Partial[0]}, ${v.y2Partial[1]}] = [${v.tpOutput[0]}, ${v.tpOutput[1]}]`,
      gpu1Text: `收齐部分和：[${v.y1Partial[0]}, ${v.y1Partial[1]}] + [${v.y2Partial[0]}, ${v.y2Partial[1]}] = [${v.tpOutput[0]}, ${v.tpOutput[1]}]`,
      summary: `整块前馈层只需末尾 1 次 All-Reduce 相加，结果 [${v.tpOutput[0]}, ${v.tpOutput[1]}] 与单卡全量计算 [${v.singleGpuOutput[0]}, ${v.singleGpuOutput[1]}] 完全一致。`,
    },
  ];
}

export function isParallelismTab(key: string): key is ParallelismTab {
  return key === 'zero-4d' || key === 'comm-math' || key === 'tp-math';
}

export function parseZeroStage(key: string): ZeroStage {
  if (key === '1') return 1;
  if (key === '2') return 2;
  if (key === '3') return 3;
  return 0;
}

export function clusterModelByKey(key: string): ClusterModelSpec {
  return CLUSTER_MODELS.find((m) => m.key === key) ?? CLUSTER_MODELS[0];
}

export function evaluateClusterPlan(
  model: ClusterModelSpec,
  zeroStage: ZeroStage,
  tp: number,
  cp: number,
  pp: number,
  dp: number,
): DistributedStaticResult {
  return estimateDistributedStaticMemory({
    params: model.params,
    tp,
    cp,
    pp,
    dp,
    zeroStage,
  });
}

export function formatStaticGiB(gib: number): string {
  if (gib >= 100) return `${gib.toFixed(0)} GiB`;
  if (gib >= 10) return `${gib.toFixed(1)} GiB`;
  return `${gib.toFixed(2)} GiB`;
}
