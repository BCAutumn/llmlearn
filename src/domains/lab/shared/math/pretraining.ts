/**
 * 第 5 章《预训练》共用数学模块：
 * 1. 下一个词元预测、交叉熵（nats）、信息比特（bits）与困惑度（PPL）换算；
 * 2. Chinchilla 规模定律（Besiroglu 等 2024 表 1 复现拟合）与 IsoFLOP 曲线；
 * 3. 预训练算力（6ND + 长上下文注意力项）与 GPU 天数 / MFU 换算；
 * 4. 混合精度 AdamW 训练显存账单（ZeRO 16 字节/参数 + Korthikanti 等 2023 激活显存公式）。
 */

export const BYTES_PER_GIB = 1024 ** 3;

/** NVIDIA H100 SXM5 稠密 BF16 理论峰值算力（不开启 2:4 结构化稀疏），单位：TFLOP/s。 */
export const H100_BF16_DENSE_TFLOPS = 989;

/** 单张 H100 80GB 显存容量（以 GiB 近似口径对齐第 3.6 节：80 GiB）。 */
export const H100_VRAM_GIB = 80;

/** NVIDIA H100 SXM5 单卡 NVLink 4.0 双向带宽（机内 8 卡互联），单位：GB/s。 */
export const H100_NVLINK_BIDIR_GBPS = 900;

/** InfiniBand NDR 400 Gb/s 单端口单向带宽（跨节点网卡，400 ÷ 8 = 50），单位：GB/s。 */
export const IB_NDR_UNIDIR_GBPS = 50;

/* -------------------------------------------------------------------------- */
/* 5.1 预测与压缩                                                             */
/* -------------------------------------------------------------------------- */

export function crossEntropyNats(prob: number): number {
  const clamped = Math.max(1e-12, Math.min(1, prob));
  return -Math.log(clamped);
}

export function infoBits(prob: number): number {
  const clamped = Math.max(1e-12, Math.min(1, prob));
  return -Math.log2(clamped);
}

export interface SequenceCompressionStats {
  readonly totalNats: number;
  readonly avgNats: number;
  readonly perplexity: number;
  readonly totalBits: number;
  readonly avgBitsPerToken: number;
  /** 相对“对 V 个词元均匀乱猜”（每词元 log2(V) 比特）的压缩比（压缩后体积 / 原始均匀编码体积）。 */
  readonly compressionRatio: number;
}

export function sequenceCompressionStats(
  probs: readonly number[],
  vocabSize = 32_768,
): SequenceCompressionStats {
  const n = Math.max(1, probs.length);
  let totalNats = 0;
  let totalBits = 0;
  for (const p of probs) {
    totalNats += crossEntropyNats(p);
    totalBits += infoBits(p);
  }
  const avgNats = totalNats / n;
  const avgBitsPerToken = totalBits / n;
  const uniformBits = Math.log2(Math.max(2, vocabSize));
  return {
    totalNats,
    avgNats,
    perplexity: Math.exp(avgNats),
    totalBits,
    avgBitsPerToken,
    compressionRatio: avgBitsPerToken / uniformBits,
  };
}

/* -------------------------------------------------------------------------- */
/* 5.2 规模定律（Chinchilla / Besiroglu 2024 复现拟合）                         */
/* -------------------------------------------------------------------------- */

/**
 * Besiroglu 等（2024，arXiv:2404.10102 表 1）对 Hoffmann 等（2022）Chinchilla 数据集
 * 方法 3 的重新精确拟合参数，消除原论文印刷取整与优化未收敛造成的偏差，重新对齐方法 1/2（约 20 词元/参数）。
 */
export const CHINCHILLA_REFIT_PARAMS = {
  E: 1.8172,
  A: 482.01,
  B: 2085.43,
  alpha: 0.3478,
  beta: 0.3658,
} as const;

export function chinchillaLoss(params: number, tokens: number): number {
  const { E, A, B, alpha, beta } = CHINCHILLA_REFIT_PARAMS;
  return E + A * Math.pow(params, -alpha) + B * Math.pow(tokens, -beta);
}

export interface ScalingAllocation {
  readonly computeFlops: number;
  readonly params: number;
  readonly tokens: number;
  readonly tokensPerParam: number;
  readonly loss: number;
}

/**
 * 在固定训练算力 C = 6ND 下，求 Chinchilla 参数化损失函数 L(N, C/(6N)) 的精确解析最优点。
 */
export function chinchillaOptimalAllocation(computeFlops: number): ScalingAllocation {
  const { A, B, alpha, beta } = CHINCHILLA_REFIT_PARAMS;
  const params = Math.pow(
    (alpha * A) / (beta * B * Math.pow(6 / computeFlops, beta)),
    1 / (alpha + beta),
  );
  const tokens = computeFlops / (6 * params);
  return {
    computeFlops,
    params,
    tokens,
    tokensPerParam: tokens / params,
    loss: chinchillaLoss(params, tokens),
  };
}

export interface RealScalingModel {
  readonly key: string;
  readonly label: string;
  readonly year: number;
  /** 模型参数量（十亿 B）。 */
  readonly paramsB: number;
  /** 预训练词元消费量（十亿 B）。 */
  readonly tokensB: number;
  readonly regime: 'undertrained' | 'chinchilla' | 'overtrained';
  readonly source: string;
}

/** 2020–2024 年代表性稠密大模型的参数量、训练词元量与 D/N 比例演进（全部取自原论文）。 */
export const REAL_SCALING_MODELS = [
  {
    key: 'gpt3',
    label: 'GPT-3 175B',
    year: 2020,
    paramsB: 175,
    tokensB: 300,
    regime: 'undertrained',
    source: 'Brown 等（2020）：300B 词元，D/N ≈ 1.7（显著欠训练）',
  },
  {
    key: 'gopher',
    label: 'Gopher 280B',
    year: 2021,
    paramsB: 280,
    tokensB: 300,
    regime: 'undertrained',
    source: 'Rae 等（2021）：300B 词元，D/N ≈ 1.1（算力与 Chinchilla 相当）',
  },
  {
    key: 'chinchilla',
    label: 'Chinchilla 70B',
    year: 2022,
    paramsB: 70,
    tokensB: 1400,
    regime: 'chinchilla',
    source: 'Hoffmann 等（2022）：1.4T 词元，D/N = 20（训练算力最优标杆）',
  },
  {
    key: 'llama1-7b',
    label: 'LLaMA 1 7B',
    year: 2023,
    paramsB: 6.7,
    tokensB: 1000,
    regime: 'overtrained',
    source: 'Touvron 等（2023a）：1.0T 词元，D/N ≈ 149（开始为推理小模型刻意多训）',
  },
  {
    key: 'llama3-405b',
    label: 'Llama 3 405B',
    year: 2024,
    paramsB: 405,
    tokensB: 15_600,
    regime: 'overtrained',
    source: 'Llama Team（2024）：约 15.6T 词元，D/N ≈ 38.5（接近并略高于算力最优）',
  },
  {
    key: 'llama3-70b',
    label: 'Llama 3 70B',
    year: 2024,
    paramsB: 70.6,
    tokensB: 15_000,
    regime: 'overtrained',
    source: 'Llama Team（2024）：超 15T 词元，D/N ≈ 212（显著过训练以换取推理效率）',
  },
  {
    key: 'llama3-8b',
    label: 'Llama 3 8B',
    year: 2024,
    paramsB: 8.03,
    tokensB: 15_000,
    regime: 'overtrained',
    source: 'Llama Team（2024）：超 15T 词元，D/N ≈ 1,868（面向海量推理部署的深度过训练）',
  },
] as const satisfies readonly RealScalingModel[];

/* -------------------------------------------------------------------------- */
/* 5.3 算力账单（FLOPs、6ND、注意力二次项与 GPU 天数）                           */
/* -------------------------------------------------------------------------- */

/** 单次矩阵乘法 (m × k) · (k × n) 所需的浮点运算次数（每次内积含 1 乘 + 1 加 = 2 FLOPs）。 */
export function matmulFlops(m: number, k: number, n: number): number {
  return 2 * m * k * n;
}

export interface ComputeBudgetInput {
  /** 模型参数量 N（个）。 */
  readonly params: number;
  /** 总训练词元量 D（个）。 */
  readonly tokens: number;
  /** 层数 L。 */
  readonly layers: number;
  /** 隐藏维度 d。 */
  readonly dModel: number;
  /** 训练序列长度 S。 */
  readonly seqLen: number;
  /** 使用的 GPU 数量。 */
  readonly numGpus: number;
  /** 模型算力利用率 MFU（0 到 1，例如 0.41 表示 41%）。 */
  readonly mfu: number;
  /** 单卡理论峰值（默认 H100 SXM 稠密 BF16：989 TFLOP/s）。 */
  readonly peakTflopsPerGpu?: number;
}

export interface ComputeBudgetResult {
  /** 线性矩阵投影与嵌入的前向+反向算力：6ND。 */
  readonly projectionFlops: number;
  /**
   * 序列注意力核（QKᵀ 与 AV）的前向+反向算力：12 × L × S × d × D
   * （按 Narayanan 等 2021 / PaLM 附录 B 标准稠密公式计；采用因果半三角跳过时实际执行量为一半）。
   */
  readonly attentionFlops: number;
  readonly totalFlops: number;
  readonly attentionShare: number;
  readonly effectiveClusterFlopsPerSec: number;
  readonly wallClockDays: number;
  readonly gpuHours: number;
}

export function estimateTrainingCompute(input: ComputeBudgetInput): ComputeBudgetResult {
  const peakTflops = input.peakTflopsPerGpu ?? H100_BF16_DENSE_TFLOPS;
  const projectionFlops = 6 * input.params * input.tokens;
  const attentionFlops = 12 * input.layers * input.seqLen * input.dModel * input.tokens;
  const totalFlops = projectionFlops + attentionFlops;
  const effectiveClusterFlopsPerSec = input.numGpus * peakTflops * 1e12 * input.mfu;
  const wallClockSeconds = totalFlops / effectiveClusterFlopsPerSec;
  const wallClockDays = wallClockSeconds / 86_400;
  const gpuHours = (wallClockSeconds * input.numGpus) / 3600;

  return {
    projectionFlops,
    attentionFlops,
    totalFlops,
    attentionShare: totalFlops === 0 ? 0 : attentionFlops / totalFlops,
    effectiveClusterFlopsPerSec,
    wallClockDays,
    gpuHours,
  };
}

/* -------------------------------------------------------------------------- */
/* 5.4 训练显存账单（ZeRO 16 字节/参数 + Korthikanti 2023 激活公式）              */
/* -------------------------------------------------------------------------- */

export type CheckpointMode = 'none' | 'selective' | 'full';

export interface TrainingMemoryInput {
  readonly params: number;
  readonly layers: number;
  readonly dModel: number;
  readonly queryHeads: number;
  readonly microBatch: number;
  readonly seqLen: number;
  readonly checkpointMode: CheckpointMode;
}

export interface TrainingMemoryResult {
  /** BF16 工作权重：2 字节/参数。 */
  readonly weightsGiB: number;
  /** BF16 梯度：2 字节/参数。 */
  readonly gradsGiB: number;
  /** AdamW FP32 状态（4B 主权重 + 4B 一阶动量 m + 4B 二阶动量 v = 12 字节/参数）。 */
  readonly optimizerGiB: number;
  /** 静态训练状态合计（权重 + 梯度 + 优化器 = 16 字节/参数）。 */
  readonly staticStateGiB: number;
  /** 前向激活显存（依 Korthikanti 等 2023 §4.1 及不同重计算模式估算）。 */
  readonly activationsGiB: number;
  readonly totalGiB: number;
  /** 仅按 80 GiB 单卡总容量粗估所需最少卡数（未含框架开销与通信缓冲）。 */
  readonly minGpus80GiB: number;
  /** 相对不做重计算的额外计算开销比例（例如全层重计算约 +33%）。 */
  readonly recomputeOverheadPct: number;
}

export function estimateTrainingMemory(input: TrainingMemoryInput): TrainingMemoryResult {
  const weightsBytes = 2 * input.params;
  const gradsBytes = 2 * input.params;
  const optimizerBytes = 12 * input.params;
  const sbh = input.seqLen * input.microBatch * input.dModel;

  let activationBytes: number;
  let recomputeOverheadPct: number;
  if (input.checkpointMode === 'none') {
    // Korthikanti 等（2023 §4.1）：每层 sbh * (34 + 5 * n_q * s / d) 字节
    const perLayer = sbh * (34 + (5 * input.queryHeads * input.seqLen) / input.dModel);
    activationBytes = input.layers * perLayer;
    recomputeOverheadPct = 0;
  } else if (input.checkpointMode === 'selective') {
    // 选择性重计算 / FlashAttention：去掉二次项 5 * n_q * s / d，每层仅保留 34 * sbh
    activationBytes = input.layers * sbh * 34;
    recomputeOverheadPct = 6;
  } else {
    // 全层激活检查点（Chen 等 2016）：每层只存输入 2 * sbh（BF16），另留 1 层工作缓存 34 * sbh
    activationBytes = input.layers * sbh * 2 + sbh * 34;
    recomputeOverheadPct = 33;
  }

  const weightsGiB = weightsBytes / BYTES_PER_GIB;
  const gradsGiB = gradsBytes / BYTES_PER_GIB;
  const optimizerGiB = optimizerBytes / BYTES_PER_GIB;
  const staticStateGiB = weightsGiB + gradsGiB + optimizerGiB;
  const activationsGiB = activationBytes / BYTES_PER_GIB;
  const totalGiB = staticStateGiB + activationsGiB;

  return {
    weightsGiB,
    gradsGiB,
    optimizerGiB,
    staticStateGiB,
    activationsGiB,
    totalGiB,
    minGpus80GiB: Math.max(1, Math.ceil(totalGiB / H100_VRAM_GIB)),
    recomputeOverheadPct,
  };
}

/* -------------------------------------------------------------------------- */
/* 5.5 分布式训练：ZeRO / 4D 并行显存拆解、张量并行分块矩阵与流水线气泡模拟        */
/* -------------------------------------------------------------------------- */

export type ZeroStage = 0 | 1 | 2 | 3;

export interface DistributedStaticInput {
  /** 模型总参数量 Ψ（个）。 */
  readonly params: number;
  /** 张量并行度 TP（机内通常 ≤ 8）。 */
  readonly tp: number;
  /** 上下文并行度 CP（切分长序列激活，不切静态权重）。 */
  readonly cp: number;
  /** 流水线并行度 PP（按层切分模型）。 */
  readonly pp: number;
  /** 数据并行度 DP（也是 ZeRO / FSDP 分片组大小 N_d）。 */
  readonly dp: number;
  /** ZeRO 阶段：0 = 基线 DP，1 = 切优化器，2 = 切优化器+梯度，3 = 切优化器+梯度+权重（FSDP）。 */
  readonly zeroStage: ZeroStage;
}

export interface DistributedStaticResult {
  readonly totalGpus: number;
  /** 单卡分摊的模型参数分片（仅经 TP × PP 模型切分，不含 ZeRO-3 权重切分）。 */
  readonly localModelParams: number;
  readonly weightsGiB: number;
  readonly gradsGiB: number;
  readonly optimizerGiB: number;
  readonly totalStaticGiB: number;
  /** 不切分单卡原静态显存相对当前的缩减倍数。 */
  readonly reductionFactor: number;
  /** 每步数据并行通信量（以本地参数量 Ψ_local 为单位：DP=1 为 0；DP/ZeRO-1/2 为 2；ZeRO-3 为 3）。 */
  readonly dpCommMultiplier: number;
  /** TP > 8 通常意味着张量并行溢出单台 8 卡 NVLink 节点，被迫跨机走慢速 InfiniBand。 */
  readonly tpExceedsNode: boolean;
}

/**
 * 计算混合精度 AdamW（2B 权重 + 2B 梯度 + 12B 优化器状态 = 16B/参数）
 * 在 4D 并行 + ZeRO 分片下的单卡静态显存账单（Rajbhandari 等，2020 §3）。
 */
export function estimateDistributedStaticMemory(
  input: DistributedStaticInput,
): DistributedStaticResult {
  const tp = Math.max(1, Math.round(input.tp));
  const cp = Math.max(1, Math.round(input.cp));
  const pp = Math.max(1, Math.round(input.pp));
  const dp = Math.max(1, Math.round(input.dp));
  const totalGpus = tp * cp * pp * dp;

  // TP 和 PP 直接把模型权重切开，所以每张卡只负责 totalParams / (tp * pp) 这份子模型
  const localModelParams = input.params / (tp * pp);

  const weightsBytes = input.zeroStage === 3 ? (2 * localModelParams) / dp : 2 * localModelParams;
  const gradsBytes = input.zeroStage >= 2 ? (2 * localModelParams) / dp : 2 * localModelParams;
  const optimizerBytes =
    input.zeroStage >= 1 ? (12 * localModelParams) / dp : 12 * localModelParams;

  const weightsGiB = weightsBytes / BYTES_PER_GIB;
  const gradsGiB = gradsBytes / BYTES_PER_GIB;
  const optimizerGiB = optimizerBytes / BYTES_PER_GIB;
  const totalStaticGiB = weightsGiB + gradsGiB + optimizerGiB;
  const baselineGiB = (16 * input.params) / BYTES_PER_GIB;

  return {
    totalGpus,
    localModelParams,
    weightsGiB,
    gradsGiB,
    optimizerGiB,
    totalStaticGiB,
    reductionFactor: totalStaticGiB > 0 ? baselineGiB / totalStaticGiB : 1,
    dpCommMultiplier: dp === 1 ? 0 : input.zeroStage === 3 ? 3 : 2,
    tpExceedsNode: tp > 8,
  };
}

/** 5.5 张量并行手算示意矩阵：x (1×2) → 列切 A (2×4) → 逐元素 ReLU → 行切 B (4×2) → 单次 All-Reduce。 */
export const TP_MLP_EXAMPLE = {
  x: [2, -1],
  /** 列切给 GPU 0 的左半部分 A1 (2×2)。 */
  a1: [
    [1, 0],
    [0, 2],
  ],
  /** 列切给 GPU 1 的右半部分 A2 (2×2)。 */
  a2: [
    [-1, 2],
    [1, 1],
  ],
  /** 行切给 GPU 0 的上半部分 B1 (2×2)。 */
  b1: [
    [1, 2],
    [0, 1],
  ],
  /** 行切给 GPU 1 的下半部分 B2 (2×2)。 */
  b2: [
    [2, -1],
    [1, 0],
  ],
} as const;

function matVec1x2(
  v: readonly [number, number],
  m: readonly [readonly [number, number], readonly [number, number]],
): readonly [number, number] {
  return [v[0] * m[0][0] + v[1] * m[1][0], v[0] * m[0][1] + v[1] * m[1][1]];
}

function relu2(v: readonly [number, number]): readonly [number, number] {
  return [Math.max(0, v[0]), Math.max(0, v[1])];
}

export interface TpMlpVerification {
  readonly z1: readonly [number, number];
  readonly z2: readonly [number, number];
  readonly h1: readonly [number, number];
  readonly h2: readonly [number, number];
  readonly y1Partial: readonly [number, number];
  readonly y2Partial: readonly [number, number];
  readonly tpOutput: readonly [number, number];
  readonly singleGpuOutput: readonly [number, number];
}

/** 同时按“单卡全量乘法”和“2 卡列切+行切张量并行”计算 ReLU(xA)B，供正文与交互图共用。 */
export function verifyTensorParallelMlp(): TpMlpVerification {
  const { x, a1, a2, b1, b2 } = TP_MLP_EXAMPLE;
  const z1 = matVec1x2(x, a1);
  const z2 = matVec1x2(x, a2);
  const h1 = relu2(z1);
  const h2 = relu2(z2);
  const y1Partial = matVec1x2(h1, b1);
  const y2Partial = matVec1x2(h2, b2);
  const tpOutput: readonly [number, number] = [
    y1Partial[0] + y2Partial[0],
    y1Partial[1] + y2Partial[1],
  ];

  // 单卡全量对照：先拼出 2×4 的 A 与 4×2 的 B，直接一次算完
  const fullA0 = [a1[0][0], a1[0][1], a2[0][0], a2[0][1]] as const;
  const fullA1 = [a1[1][0], a1[1][1], a2[1][0], a2[1][1]] as const;
  const fullB = [b1[0], b1[1], b2[0], b2[1]] as const;
  const fullH = ([0, 1, 2, 3] as const).map((col) =>
    Math.max(0, x[0] * fullA0[col] + x[1] * fullA1[col]),
  );
  let out0 = 0;
  let out1 = 0;
  for (const idx of [0, 1, 2, 3] as const) {
    const hVal = fullH[idx] ?? 0;
    out0 += hVal * fullB[idx][0];
    out1 += hVal * fullB[idx][1];
  }
  const singleGpuOutput: readonly [number, number] = [out0, out1];

  return { z1, z2, h1, h2, y1Partial, y2Partial, tpOutput, singleGpuOutput };
}

export type PipelineMode = 'naive' | 'gpipe' | '1f1b' | 'interleaved';

export interface PipelineBlock {
  readonly gpu: number;
  readonly type: 'F' | 'B';
  readonly microBatch: number;
  /** 虚拟阶段块编号（0 或 1，仅交错 1F1B 有 2 块）。 */
  readonly chunk: number;
  readonly start: number;
  readonly end: number;
}

export interface PipelineScheduleResult {
  readonly mode: PipelineMode;
  readonly stages: number;
  readonly microBatches: number;
  readonly virtualChunks: number;
  readonly makespan: number;
  readonly usefulPerGpu: number;
  /** 实际模拟出的气泡占比（空闲时间 / 总耗时）。 */
  readonly bubbleFraction: number;
  /** 经典闭式参考值 (p - 1) / (v·m + p - 1)（当交错模式 m 为 p 的倍数时与模拟值精确重合）。 */
  readonly formulaBubbleFraction: number;
  /** 第 0 号 GPU 峰值需同时暂存的微批激活数量（以整段层等效计）。 */
  readonly peakStoredMicroBatches: number;
  readonly blocks: readonly PipelineBlock[];
}

function getNum(arr: readonly number[], index: number, fallback = 0): number {
  return arr[index] ?? fallback;
}

function getGrid(grid: readonly (readonly number[])[], row: number, col: number): number {
  return grid[row]?.[col] ?? -1;
}

function setGrid(grid: number[][], row: number, col: number, value: number): void {
  const target = grid[row];
  if (target !== undefined) target[col] = value;
}

/**
 * 离散时间模拟四种流水线并行调度（取反向耗时 t_b = 2·t_f，与 5.3 节反向 4ND vs 前向 2ND 一致）：
 * - naive：不切微批，每次仅 1 张卡在工作；
 * - gpipe：先做完全部 m 个微批前向，再倒序做全部反向；
 * - 1f1b：热身最多 p - g 个前向，随后一前一后交替，将峰值激活从 m 压到 p；
 * - interleaved：每卡持有 v = 2 段非连续层（Narayanan 等，2021 图 4），气泡率再减半。
 */
export function simulatePipelineSchedule(
  stages: number,
  microBatches: number,
  mode: PipelineMode,
): PipelineScheduleResult {
  const p = Math.max(2, Math.min(8, Math.round(stages)));
  const rawM = Math.max(1, Math.min(16, Math.round(microBatches)));
  const m = mode === 'naive' ? 1 : rawM;
  const v = mode === 'interleaved' ? 2 : 1;
  const totalVS = p * v;
  const fDur = 1;
  const bDur = 2;

  const blocks: PipelineBlock[] = [];
  const fDone: number[][] = Array.from({ length: m }, () => Array<number>(totalVS).fill(-1));
  const bDone: number[][] = Array.from({ length: m }, () => Array<number>(totalVS).fill(-1));

  if (mode === 'naive' || mode === 'gpipe') {
    const gpuFree = Array<number>(p).fill(0);
    for (let mb = 0; mb < m; mb++) {
      for (let g = 0; g < p; g++) {
        const dep = g === 0 ? 0 : getGrid(fDone, mb, g - 1);
        const start = Math.max(getNum(gpuFree, g), dep);
        const end = start + fDur;
        setGrid(fDone, mb, g, end);
        gpuFree[g] = end;
        blocks.push({ gpu: g, type: 'F', microBatch: mb, chunk: 0, start, end });
      }
    }
    for (let mb = 0; mb < m; mb++) {
      for (let g = p - 1; g >= 0; g--) {
        const dep = g === p - 1 ? getGrid(fDone, mb, g) : getGrid(bDone, mb, g + 1);
        const start = Math.max(getNum(gpuFree, g), dep);
        const end = start + bDur;
        setGrid(bDone, mb, g, end);
        gpuFree[g] = end;
        blocks.push({ gpu: g, type: 'B', microBatch: mb, chunk: 0, start, end });
      }
    }
  } else if (mode === '1f1b') {
    const nextF = Array<number>(p).fill(0);
    const nextB = Array<number>(p).fill(0);
    const busyUntil = Array<number>(p).fill(0);
    const inflight = Array<number>(p).fill(0);
    const totalTasks = m * p * 2;
    let completed = 0;

    for (let t = 0; completed < totalTasks && t < 5000; t++) {
      for (const blk of blocks) {
        if (blk.type === 'B' && blk.end === t) inflight[blk.gpu] = getNum(inflight, blk.gpu) - 1;
      }
      for (let g = 0; g < p; g++) {
        if (getNum(busyUntil, g) > t) continue;
        // 1F1B 峰值上限：第 g 号卡最多暂存 (p - g) 个尚未反向的微批激活
        const cap = p - g;
        const mbB = getNum(nextB, g);
        const bDep =
          mbB < m ? (g === p - 1 ? getGrid(fDone, mbB, g) : getGrid(bDone, mbB, g + 1)) : -1;
        const bReady = mbB < m && bDep !== -1 && bDep <= t;

        const mbF = getNum(nextF, g);
        const fDep = mbF < m ? (g === 0 ? 0 : getGrid(fDone, mbF, g - 1)) : -1;
        const fReady = mbF < m && fDep !== -1 && fDep <= t && getNum(inflight, g) < cap;

        if (bReady) {
          setGrid(bDone, mbB, g, t + bDur);
          busyUntil[g] = t + bDur;
          nextB[g] = mbB + 1;
          blocks.push({ gpu: g, type: 'B', microBatch: mbB, chunk: 0, start: t, end: t + bDur });
          completed++;
        } else if (fReady) {
          setGrid(fDone, mbF, g, t + fDur);
          busyUntil[g] = t + fDur;
          inflight[g] = getNum(inflight, g) + 1;
          nextF[g] = mbF + 1;
          blocks.push({ gpu: g, type: 'F', microBatch: mbF, chunk: 0, start: t, end: t + fDur });
          completed++;
        }
      }
    }
  } else {
    // 交错 1F1B（v = 2）：按每 p 个微批为一波交错经过 chunk 0 与 chunk 1
    interface QueueItem {
      readonly vs: number;
      readonly mb: number;
      readonly chunk: number;
    }
    const fQueue: QueueItem[][] = Array.from({ length: p }, () => []);
    const bQueue: QueueItem[][] = Array.from({ length: p }, () => []);
    for (let w = 0; w < m; w += p) {
      const end = Math.min(m, w + p);
      for (let c = 0; c < v; c++) {
        for (let mb = w; mb < end; mb++) {
          for (let g = 0; g < p; g++) fQueue[g]?.push({ vs: c * p + g, mb, chunk: c });
        }
      }
      for (let c = v - 1; c >= 0; c--) {
        for (let mb = w; mb < end; mb++) {
          for (let g = 0; g < p; g++) bQueue[g]?.push({ vs: c * p + g, mb, chunk: c });
        }
      }
    }

    const fIdx = Array<number>(p).fill(0);
    const bIdx = Array<number>(p).fill(0);
    const busyUntil = Array<number>(p).fill(0);
    const firstWave = Math.min(p, m);
    const warmup = Array.from({ length: p }, (_, g) =>
      Math.min(fQueue[g]?.length ?? 0, (p - g - 1) * 2 + (v - 1) * firstWave + 1),
    );
    const expectNext: ('F' | 'B')[] = Array<'F' | 'B'>(p).fill('F');
    const totalTasks = m * totalVS * 2;
    let completed = 0;

    for (let t = 0; completed < totalTasks && t < 5000; t++) {
      const anyActive = busyUntil.some((u) => u > t);
      const tryStep = (allowFallback: boolean): boolean => {
        let launched = false;
        for (let g = 0; g < p; g++) {
          if (getNum(busyUntil, g) > t) continue;
          const fi = getNum(fIdx, g);
          const bi = getNum(bIdx, g);
          const fItem = fQueue[g]?.[fi];
          const bItem = bQueue[g]?.[bi];
          const hasF = fItem !== undefined;
          const hasB = bItem !== undefined;
          const canF =
            fItem !== undefined &&
            (fItem.vs === 0 ||
              (getGrid(fDone, fItem.mb, fItem.vs - 1) !== -1 &&
                getGrid(fDone, fItem.mb, fItem.vs - 1) <= t));
          const canB =
            bItem !== undefined &&
            (() => {
              const dep =
                bItem.vs === totalVS - 1
                  ? getGrid(fDone, bItem.mb, bItem.vs)
                  : getGrid(bDone, bItem.mb, bItem.vs + 1);
              return dep !== -1 && dep <= t;
            })();

          let doType: 'F' | 'B' | null = null;
          if (fi < getNum(warmup, g)) {
            if (canF) doType = 'F';
            else if (allowFallback && canB) doType = 'B';
          } else if (hasF && hasB) {
            if (expectNext[g] === 'B') {
              if (canB) doType = 'B';
              else if (allowFallback && canF) doType = 'F';
            } else {
              if (canF) doType = 'F';
              else if (allowFallback && canB) doType = 'B';
            }
          } else if (hasB && canB) {
            doType = 'B';
          } else if (hasF && canF) {
            doType = 'F';
          }

          if (doType === 'F' && fItem !== undefined) {
            setGrid(fDone, fItem.mb, fItem.vs, t + fDur);
            busyUntil[g] = t + fDur;
            fIdx[g] = fi + 1;
            if (fi + 1 >= getNum(warmup, g)) expectNext[g] = 'B';
            blocks.push({
              gpu: g,
              type: 'F',
              microBatch: fItem.mb,
              chunk: fItem.chunk,
              start: t,
              end: t + fDur,
            });
            completed++;
            launched = true;
          } else if (doType === 'B' && bItem !== undefined) {
            setGrid(bDone, bItem.mb, bItem.vs, t + bDur);
            busyUntil[g] = t + bDur;
            bIdx[g] = bi + 1;
            expectNext[g] = 'F';
            blocks.push({
              gpu: g,
              type: 'B',
              microBatch: bItem.mb,
              chunk: bItem.chunk,
              start: t,
              end: t + bDur,
            });
            completed++;
            launched = true;
          }
        }
        return launched;
      };
      // m 非 p 的整数倍时，最后不足一波的边界允许回退，防止死锁
      const launched = tryStep(false);
      if (!launched && !anyActive) tryStep(true);
    }
  }

  const makespan = blocks.reduce((acc, blk) => Math.max(acc, blk.end), 0);
  const usefulPerGpu = m * v * (fDur + bDur);
  const bubbleFraction = makespan > 0 ? Math.max(0, 1 - usefulPerGpu / makespan) : 0;
  const formulaBubbleFraction = (p - 1) / (v * m + p - 1);

  // 计算 GPU 0 在整个步骤中同时暂存的激活峰值（每一虚拟块为 1/v 层）
  const events: [number, number][] = [];
  for (const blk of blocks) {
    if (blk.gpu !== 0) continue;
    events.push([blk.type === 'F' ? blk.start : blk.end, blk.type === 'F' ? 1 : -1]);
  }
  events.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  let peakChunks = 0;
  let current = 0;
  for (const [, delta] of events) {
    current += delta;
    if (current > peakChunks) peakChunks = current;
  }

  return {
    mode,
    stages: p,
    microBatches: m,
    virtualChunks: v,
    makespan,
    usefulPerGpu,
    bubbleFraction,
    formulaBubbleFraction,
    peakStoredMicroBatches: peakChunks / v,
    blocks,
  };
}
