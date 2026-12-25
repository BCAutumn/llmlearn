export type HardwareTier = 'single-24g' | 'single-80g' | 'node-8x80g' | 'cluster';
export type ServingLoad = 'local-b1' | 'mid-b16' | 'api-b128';
export type TrainingRegime = 'scratch-large' | 'upcycling' | 'small-finetune';

export const HARDWARE_OPTIONS = [
  { key: 'single-24g', label: '消费级单卡（24 GiB）' },
  { key: 'single-80g', label: '单张 H100（80 GiB）' },
  { key: 'node-8x80g', label: '单机 8 卡（640 GiB）' },
  { key: 'cluster', label: '多机万卡级集群' },
] as const;

export const SERVING_OPTIONS = [
  { key: 'local-b1', label: '单用户本地推理（B = 1）' },
  { key: 'mid-b16', label: '中小并发服务（B = 16）' },
  { key: 'api-b128', label: '高并发云端 API（B = 128+）' },
] as const;

export const REGIME_OPTIONS = [
  { key: 'scratch-large', label: '海量语料从零预训练' },
  { key: 'upcycling', label: '已有稠密底座低成本扩参' },
  { key: 'small-finetune', label: '极小领域集垂直微调' },
] as const;

export function isHardwareTier(key: string): key is HardwareTier {
  return key === 'single-24g' || key === 'single-80g' || key === 'node-8x80g' || key === 'cluster';
}

export function isServingLoad(key: string): key is ServingLoad {
  return key === 'local-b1' || key === 'mid-b16' || key === 'api-b128';
}

export function isTrainingRegime(key: string): key is TrainingRegime {
  return key === 'scratch-large' || key === 'upcycling' || key === 'small-finetune';
}

export type FeasibilityLevel = 'feasible-preferred' | 'constrained' | 'infeasible';

export interface ArchAssessment {
  readonly key: 'dense' | 'coarse-moe' | 'fine-moe';
  readonly name: string;
  readonly realisticScale: string;
  readonly feasibility: FeasibilityLevel;
  readonly badge: '优先可行' | '受限可用' | '物理不可行 / 不建议';
  readonly constraint: string;
  readonly bottleneck: string;
}

export interface TradeoffEvaluation {
  readonly cards: readonly ArchAssessment[];
  readonly summary: string;
}

/**
 * 取消无物理依据的百分制打分，先核验硬件显存与任务硬约束（可行 / 受限 / 不可行），
 * 再指出每类架构在当前组合下的真实适用规模、前置条件与主要瓶颈。
 */
export function evaluateMoeTradeoff(
  hardware: HardwareTier,
  serving: ServingLoad,
  regime: TrainingRegime,
): TradeoffEvaluation {
  // 1. 极小领域集微调：总参庞大的 MoE 过拟合风险远高于硬件容量
  if (regime === 'small-finetune') {
    const denseScale =
      hardware === 'single-24g'
        ? '1B–8B 稠密（LoRA/QLoRA）'
        : hardware === 'single-80g'
          ? '7B–14B 稠密（全参或 LoRA）'
          : '8B–70B 稠密模型';
    return {
      cards: [
        {
          key: 'dense',
          name: '稠密模型（Dense）',
          realisticScale: denseScale,
          feasibility: 'feasible-preferred',
          badge: '优先可行',
          constraint: '全部参数每步共享微调样本，显存与训练流程简单可控。',
          bottleneck: '若目标任务需要极广跨学科知识，小稠密基座上限受限于总参数量。',
        },
        {
          key: 'coarse-moe',
          name: '粗粒度 MoE（8 选 2 类）',
          realisticScale:
            hardware === 'single-24g'
              ? '仅限深度量化后轻量 LoRA（无法装下 87 GiB BF16 全权重）'
              : '如 Mixtral 8×7B（需冻结路由或提高专家 Dropout）',
          feasibility: hardware === 'single-24g' ? 'infeasible' : 'constrained',
          badge: hardware === 'single-24g' ? '物理不可行 / 不建议' : '受限可用',
          constraint:
            hardware === 'single-24g'
              ? 'Mixtral BF16 权重即达 87 GiB，单卡 24 GiB 难以全参微调且过拟合风险高。'
              : '总参远大于单专家收到的样本量，需调高专家 Dropout（如 0.4）或仅做参数高效微调。',
          bottleneck: '小数据集上稀疏专家极易死记硬背过拟合，对超参与学习率更敏感。',
        },
        {
          key: 'fine-moe',
          name: '细粒度高稀疏 MoE',
          realisticScale:
            hardware === 'cluster' || hardware === 'node-8x80g'
              ? '如 OLMoE 7B / Qwen3-30B-A3B（须严格 LoRA 或冻结路由）'
              : '仅限极小研究 MoE（671B 级静态训练需 ~10 TiB，远超单卡）',
          feasibility: 'infeasible',
          badge: '物理不可行 / 不建议',
          constraint: '单层几十到数百个路由专家在极小样本上被严重稀释，全参微调极易冲坏路由均衡。',
          bottleneck: '严重过拟合风险叠加庞大总权重显存，一般不建议在小数据集上从头全参微调。',
        },
      ],
      summary:
        '当前处于“极小领域集垂直微调”场景：MoE 庞大的总参数量与稀疏梯度更新在小数据上极易过拟合。优先选择稠密基座（或仅对已有 MoE 采用冻结路由 + 轻量 LoRA / 高专家 Dropout）。',
    };
  }

  // 2. 海量语料从零预训练：先严格核验单卡/单机能否物理装下静态训练状态（16N）与算力规模
  if (regime === 'scratch-large') {
    if (hardware === 'single-24g' || hardware === 'single-80g') {
      const vram = hardware === 'single-24g' ? '24 GiB' : '80 GiB';
      const maxDense = hardware === 'single-24g' ? '≤ 1B 教学/实验小模型' : '≤ 3B 研究级小模型';
      return {
        cards: [
          {
            key: 'dense',
            name: '稠密模型（Dense）',
            realisticScale: maxDense,
            feasibility: 'constrained',
            badge: '受限可用',
            constraint: `仅能训练极小尺寸稠密模型（按 16 字节/参数计，8B 稠密静态状态即需 ~120 GiB，已超出 ${vram} 单卡上限）。`,
            bottleneck: '单卡显存容量墙与单卡算力上限（海量万亿语料从零训需要成百上千张卡）。',
          },
          {
            key: 'coarse-moe',
            name: '粗粒度 MoE（8 选 2 类）',
            realisticScale: '不可运行 Mixtral 级（696 GiB 训练静态状态）',
            feasibility: 'infeasible',
            badge: '物理不可行 / 不建议',
            constraint: `单张 ${vram} 显卡连 Mixtral 8×7B 的 BF16 纯权重（87 GiB）都装不下，标准训练静态状态更是高达 696 GiB。`,
            bottleneck: '显存容量硬门槛；单卡强行做微小玩具 MoE 也无法发挥分布式容量红利。',
          },
          {
            key: 'fine-moe',
            name: '细粒度高稀疏 MoE',
            realisticScale: '不可运行旗舰级（DeepSeek-V3 训练静态约 9.77 TiB）',
            feasibility: 'infeasible',
            badge: '物理不可行 / 不建议',
            constraint: `单张 ${vram} 显卡在物理上无法从零预训练 Qwen3-235B / DeepSeek-V3 / MiniMax-M4 等大型 MoE（需数千张卡与数 TiB 显存），也无法支撑高并发旗舰 API。`,
            bottleneck:
              '物理显存与集群算力硬约束：先满足多机显存门槛，才能讨论细粒度 MoE 的单位算力优势。',
          },
        ],
        summary: `先核对物理可行性：单张 ${vram} 显卡既装不下主流大模型 16N 静态训练状态，算力也远远撑不起万亿词元从零预训练。此硬件只适合小规模稠密教学实验或加载现成量化权重做本地推理，绝不应推荐大型 MoE 从零训练。`,
      };
    }

    if (hardware === 'node-8x80g') {
      return {
        cards: [
          {
            key: 'dense',
            name: '稠密模型（Dense）',
            realisticScale: '1B–14B 稠密（配合 ZeRO-3 / FSDP）',
            feasibility: 'feasible-preferred',
            badge: '优先可行',
            constraint:
              '单机 640 GiB 配合 ZeRO-3 可顺畅训练 8B–14B 级稠密模型，机内 900 GB/s NVLink 通信高效。',
            bottleneck: '单机 8 卡算力有限，训练万亿级词元仍需漫长工期（如 8B × 2T 需数月以上）。',
          },
          {
            key: 'coarse-moe',
            name: '粗粒度 MoE（8 选 2 类）',
            realisticScale: '中小规模 10B–30B 总参 MoE（装不下 47B 全精度静态 696 GiB）',
            feasibility: 'constrained',
            badge: '受限可用',
            constraint:
              '640 GiB 总显存仍略低于 Mixtral 46.7B 的 696 GiB 标准训练静态状态，必须缩减总参或使用低精度优化器。',
            bottleneck: '总显存吃紧，且粗粒度组合灵活性不如细粒度 MoE。',
          },
          {
            key: 'fine-moe',
            name: '细粒度高稀疏 MoE',
            realisticScale: '如 OLMoE 7B（静态 ~103 GiB）至 ~30B 轻量细粒度 MoE',
            feasibility: 'constrained',
            badge: '受限可用',
            constraint:
              '640 GiB 单机仅能承载 7B–30B 级轻量细粒度 MoE（如 OLMoE-1B-7B），远装不下 Qwen3-235B（3.42 TiB）或 DeepSeek-V3（9.77 TiB）。',
            bottleneck: '受单机总显存与 8 卡总算力限制；需注意中小规模下路由均衡与分组矩阵乘开销。',
          },
        ],
        summary:
          '单机 8 卡（640 GiB）可稳定训练 8B–14B 稠密模型或 OLMoE 7B–30B 级轻量细粒度 MoE，但物理上装不下百亿激活/数千亿总参旗舰（如 DeepSeek-V3 训练静态约 9.77 TiB）；实际选型须先按 16N 核对目标总参是否放得下。',
      };
    }

    // 多机万卡级集群 + 海量从零预训练
    const highConcurrency = serving === 'api-b128';
    return {
      cards: [
        {
          key: 'dense',
          name: '稠密模型（Dense）',
          realisticScale: '70B–405B 稠密（如 Llama 3 405B）',
          feasibility: 'constrained',
          badge: '受限可用',
          constraint: '万卡集群完全可行，且高并发算术强度天然随 B 线性增长、无需路由与 EP 调优。',
          bottleneck:
            '算力与容量按 6ND 绑死：要把总容量扩展到 600B–2T+ 时，训练和单用户推理算力代价极高。',
        },
        {
          key: 'coarse-moe',
          name: '粗粒度 MoE（8 选 2 类）',
          realisticScale: '如 Mixtral 8×7B / 8×22B 级',
          feasibility: 'constrained',
          badge: '受限可用',
          constraint: '集群显存充裕、实现简单，但在同等算力下单位效率已被细粒度规模定律超越。',
          bottleneck:
            '组合空间有限（如 8 选 2 仅 28 种），且较低并发（B = 16）即接近唤醒全部专家。',
        },
        {
          key: 'fine-moe',
          name: '细粒度高稀疏 MoE',
          realisticScale: '如 Qwen3-235B / DeepSeek-V3 671B / MiniMax-M4 2.74T',
          feasibility: 'feasible-preferred',
          badge: '优先可行',
          constraint:
            '多机集群满足数 TiB 至数十 TiB 显存与大规模 EP 需求，可充分释放细粒度 MoE 的单位 FLOPs 容量优势。',
          bottleneck: highConcurrency
            ? '高并发推理需大批量、大 EP、差异化量化（如 FP4/FP8）与 KV 优化以弥补相对同总参稠密偏低的算术强度；训练需做好跨机 All-to-All 与路由稳定护栏。'
            : '训练期需投入跨机 All-to-All（如节点受限 M=4 / UltraEP）、Router z-loss、FP32 路由与无辅助损失/全局均衡等系统工程。',
        },
      ],
      summary:
        '只有在多机大集群满足数 TiB 级总显存门槛与海量语料前提下，细粒度高稀疏 MoE（如 Qwen3-235B、DeepSeek-V3、MiniMax-M4）才能真正发挥“单位 FLOPs 扩展知识容量”的优势；同时需配套 EP 通信优化与高并发算术强度治理。',
    };
  }

  // 3. 已有稠密底座低成本扩参（Sparse Upcycling）
  if (hardware === 'single-24g' || hardware === 'single-80g') {
    const vram = hardware === 'single-24g' ? '24 GiB' : '80 GiB';
    return {
      cards: [
        {
          key: 'dense',
          name: '稠密模型（Dense）',
          realisticScale:
            hardware === 'single-24g' ? '1B–3B 继续预训练' : '3B–7B 继续预训练（配合卸载/低精）',
          feasibility: 'feasible-preferred',
          badge: '优先可行',
          constraint: `单张 ${vram} 显卡容量有限，直接继续训练或蒸馏小稠密模型比强行扩成多专家更务实。`,
          bottleneck: '受限于原模型固定参数容量上限。',
        },
        {
          key: 'coarse-moe',
          name: '粗粒度 MoE（8 选 2 类）',
          realisticScale: '仅极小底座（如 0.5B→2B）实验性稀疏升级',
          feasibility: hardware === 'single-24g' ? 'infeasible' : 'constrained',
          badge: hardware === 'single-24g' ? '物理不可行 / 不建议' : '受限可用',
          constraint: `复制 8 份 FFN 会把总参扩大约 6.5 倍（例如 7B 升级成 46.7B 需 696 GiB 训练静态状态），单卡 ${vram} 装不下常规 7B 底座的升级版本。`,
          bottleneck: '复制专家带来的显存膨胀远超单卡物理上限。',
        },
        {
          key: 'fine-moe',
          name: '细粒度高稀疏 MoE',
          realisticScale: '单卡仅能做极小玩具验证',
          feasibility: 'infeasible',
          badge: '物理不可行 / 不建议',
          constraint:
            '将稠密 FFN 切分扩充为几十到上百个细粒度专家需要多卡总显存与较长续训预算以打破同质化。',
          bottleneck: '显存墙与细粒度分化所需续训词元预算均超出单卡能力。',
        },
      ],
      summary: `复制专家会令总参数量与 16N 静态训练显存成倍膨胀（如 7B 扩为 8×7B 需 ~696 GiB），单张 ${vram} 显卡无法承载常规尺寸模型的稀疏升级，优先维持稠密路线或先扩充多卡集群。`,
    };
  }

  // 单机 8 卡或多机集群 + 已有稠密底座低成本扩参
  return {
    cards: [
      {
        key: 'dense',
        name: '稠密模型（Dense）',
        realisticScale: '继续训练原稠密底座（不扩参）',
        feasibility: 'constrained',
        badge: '受限可用',
        constraint: '无需改动结构，但难以在不大幅增加单词元推理算力的前提下扩充总参数容量。',
        bottleneck: '若改大稠密模型，需重新从零训练或付出成倍推理 FLOPs。',
      },
      {
        key: 'coarse-moe',
        name: '粗粒度 MoE（8 选 2 类）',
        realisticScale:
          hardware === 'node-8x80g'
            ? '3B–7B 底座升级（需低精优化器/ZeRO-3 控在 640 GiB 内）'
            : '7B–32B 稠密底座直接复制 FFN 升级',
        feasibility: 'feasible-preferred',
        badge: '优先可行',
        constraint:
          '满足门控权重之和为 1 等初始等价条件时，可直接继承原底座能力、跳过冷启动，中小续训预算性价比高。',
        bottleneck:
          '若后续预算扩到数万亿词元，早期复制专家的同质化惯性可能使最终上限弱于从零训练细粒度 MoE（参考 OLMoE 约 500B–600B 交叉点）。',
      },
      {
        key: 'fine-moe',
        name: '细粒度高稀疏 MoE',
        realisticScale:
          hardware === 'node-8x80g'
            ? '中小规模切分升级（注意总参须适配 640 GiB）'
            : '大规模切分升级或转入从零预训练',
        feasibility: 'constrained',
        badge: '受限可用',
        constraint: '需将原稠密 FFN 按神经元切分再复制，并配合足够续训步数才能完成专家分化。',
        bottleneck:
          '工程改造较粗粒度复杂；若总续训词元极其充裕，往往不如直接从零预训练细粒度 MoE。',
      },
    ],
    summary:
      '在具备多卡显存条件、且希望以中小续训预算复用已有稠密底座时，粗粒度稀疏升级（Sparse Upcycling）是最直接务实的路线——注意核对总参放大后的显存门槛与路由重归一化等价条件；若预算充足到多万亿词元，则建议直接评估从零训练细粒度 MoE。',
  };
}
