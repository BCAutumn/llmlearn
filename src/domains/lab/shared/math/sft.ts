/**
 * 第 7 章《指令微调（SFT）》共用纯数学与定量模型库。
 *
 * 覆盖：
 * 1. 7.1 损失掩码（Prompt Masking）与全序列损失（Instruction Modelling，Shi 等 2024）精确手算；
 * 2. 7.2 对话模板（Llama 3 / Qwen3 ChatML / 工具调用）一维词元流、逐轮掩码与模板故障模拟；
 * 3. 7.3 五套真实 SFT 数据配方对照与拒绝采样（Best-of-K）通过率/成本模型；
 * 4. 7.4 4×4 低秩矩阵手算与真实大模型（Llama 3 8B/70B、LLaMA 65B、GPT-3 175B）LoRA 精确算账；
 * 5. 7.5 QLoRA NF4 正态分位量化、双重量化（0.500 -> 0.127 bit/param）与单卡显存水位线拆解；
 * 6. 7.6 拟合—遗忘—幻觉动力学示意模型（Gekhman 2024 / Biderman 2024）与业务落地选型评估。
 *
 * 所有真实模型规格直接复用 dense-models.ts（并补充 LLaMA 65B 官方配置），
 * 确保正文表格、交互实验与 Vitest 快照单测严格同源。
 */

import {
  countDenseParams,
  GIB,
  REAL_MODELS,
  type DenseModelSpec,
} from '../model-specs/dense-models';

export const TIB = 1024 ** 4;
export const MIB = 1024 ** 2;

// ============================================================================
// 1. 7.1 损失掩码 vs 全序列损失（Prompt Masking vs Instruction Modelling）
// ============================================================================

export type TokenRole = 'system' | 'user' | 'header' | 'assistant' | 'tool' | 'special';

export interface LossTokenStep {
  readonly index: number;
  readonly token: string;
  readonly role: TokenRole;
  /** 模型预测该词元（基于上文）的概率 p_t，首位起始词元无前文，设为 null */
  readonly prob: number | null;
  /** 标准 SFT 是否对该位置计算交叉熵损失（仅助手回复及对应停机符为 true） */
  readonly isAssistantTarget: boolean;
}

export interface LossMaskSummary {
  readonly maskedLoss: number;
  readonly fullLoss: number;
  readonly maskedTokenCount: number;
  readonly totalPredictedCount: number;
  readonly supervisedSharePct: number;
  /** 全序列损失中来自“非助手部分（提示词/模板头）”的损失占比 */
  readonly promptLossSharePct: number;
  readonly instructionToResponseRatio: number;
  readonly perTokenNll: readonly (number | null)[];
}

/** 7.1 正文手算基准：7 词元微型问答，方便读者用心算器核对每个 −ln(p) */
export const TOY_QA_STEPS: readonly LossTokenStep[] = [
  { index: 0, token: '用户:', role: 'header', prob: null, isAssistantTarget: false },
  { index: 1, token: '地球', role: 'user', prob: 0.1, isAssistantTarget: false },
  { index: 2, token: '卫星', role: 'user', prob: 0.2, isAssistantTarget: false },
  { index: 3, token: '是?', role: 'user', prob: 0.25, isAssistantTarget: false },
  { index: 4, token: '助手:', role: 'header', prob: 0.5, isAssistantTarget: false },
  { index: 5, token: '月球', role: 'assistant', prob: 0.6, isAssistantTarget: true },
  { index: 6, token: '<eot>', role: 'special', prob: 0.8, isAssistantTarget: true },
] as const;

export function computeLossMaskSummary(steps: readonly LossTokenStep[]): LossMaskSummary {
  const perTokenNll: (number | null)[] = [];
  let maskedSum = 0;
  let maskedCount = 0;
  let fullSum = 0;
  let fullCount = 0;
  let promptSum = 0;

  for (const step of steps) {
    if (step.prob === null) {
      perTokenNll.push(null);
      continue;
    }
    const clamped = Math.max(1e-9, Math.min(1, step.prob));
    const nll = -Math.log(clamped);
    perTokenNll.push(nll);
    fullSum += nll;
    fullCount += 1;
    if (step.isAssistantTarget) {
      maskedSum += nll;
      maskedCount += 1;
    } else {
      promptSum += nll;
    }
  }

  const promptCount = Math.max(0, fullCount - maskedCount);
  return {
    maskedLoss: maskedCount > 0 ? maskedSum / maskedCount : 0,
    fullLoss: fullCount > 0 ? fullSum / fullCount : 0,
    maskedTokenCount: maskedCount,
    totalPredictedCount: fullCount,
    supervisedSharePct: fullCount > 0 ? (maskedCount / fullCount) * 100 : 0,
    promptLossSharePct: fullSum > 0 ? (promptSum / fullSum) * 100 : 0,
    instructionToResponseRatio: maskedCount > 0 ? promptCount / maskedCount : 0,
    perTokenNll,
  };
}

export interface LengthRatioRegime {
  readonly key: 'short-qa' | 'long-answer' | 'long-inst-short-ans';
  readonly label: string;
  readonly promptTokens: number;
  readonly responseTokens: number;
  readonly sampleCount: string;
  readonly promptMaskNote: string;
  readonly instructionModelNote: string;
}

/** 对应 Shi 等（2024）关于指令/回复长度比与小数据集过拟合的对照情景 */
export const LENGTH_RATIO_REGIMES: readonly LengthRatioRegime[] = [
  {
    key: 'long-answer',
    label: '常规长回复（如科普解释，1:4）',
    promptTokens: 20,
    responseTokens: 80,
    sampleCount: '100K+ 条样本',
    promptMaskNote: '80% 词元直接监督回复质量，损失信号充足，是现代主流 SFT 的默认稳健配置。',
    instructionModelNote:
      '对指令也算损失仅增加少量额外梯度，可能让模型分心去背诵用户提问措辞，收益有限。',
  },
  {
    key: 'short-qa',
    label: '7.1 手算短问答（比例 2:1）',
    promptTokens: 4,
    responseTokens: 2,
    sampleCount: '正文手算例',
    promptMaskNote: '仅 2 个助手词元（月球、<eot>）产生梯度，损失为 0.367 nats，完全不背用户提问。',
    instructionModelNote:
      '全序列 6 个词元均算损失（1.121 nats），高达 89.1% 的损失来自预测用户问题与前缀。',
  },
  {
    key: 'long-inst-short-ans',
    label: '长指令极短回复（如分类/选型，20:1）',
    promptTokens: 80,
    responseTokens: 4,
    sampleCount: '少量样本（~1K 级）',
    promptMaskNote:
      '仅 4.8% 词元参与反向传播！每轮梯度高度集中在极短答案上，极易背诵捷径并迅速过拟合（Shi 等，2024）。',
    instructionModelNote:
      '全序列算损失（Instruction Modelling）迫使模型理解长提示结构，起到强正则化作用，降低测试损失。',
  },
] as const;

// ============================================================================
// 2. 7.2 对话模板、特殊词元与多轮掩码
// ============================================================================

export type ChatTemplateStyle = 'llama3' | 'qwen3-chatml' | 'qwen3-tool-think';
export type TemplateFailureMode = 'normal' | 'missing-eot' | 'mismatch';

export interface TemplateSegment {
  readonly id: string;
  readonly text: string;
  readonly kind: 'control' | 'role' | 'content';
  readonly speaker: 'system' | 'user' | 'assistant' | 'tool';
  /** 1 表示该片段参与交叉熵损失，0 表示被掩码屏蔽 */
  readonly lossMask: 0 | 1;
  /** 特殊控制词元的真实词表编号（仅标明官方已确认 ID，其余留空） */
  readonly tokenId?: string | undefined;
  readonly note: string;
}

export interface ChatTemplateView {
  readonly style: ChatTemplateStyle;
  readonly title: string;
  readonly source: string;
  readonly segments: readonly TemplateSegment[];
  readonly totalSegments: number;
  readonly supervisedSegments: number;
  readonly simulatedOutput: string;
  readonly failureDiagnosis: string;
}

export function buildChatTemplateView(
  style: ChatTemplateStyle,
  failure: TemplateFailureMode,
): ChatTemplateView {
  const stopMasked: 0 | 1 = failure === 'missing-eot' ? 0 : 1;

  if (style === 'llama3') {
    const segments: TemplateSegment[] = [
      {
        id: 'bos',
        text: '<|begin_of_text|>',
        kind: 'control',
        speaker: 'system',
        lossMask: 0,
        tokenId: '128000',
        note: '整条对话序列的起始标记，告诉模型一段全新上下文开始了。',
      },
      {
        id: 'sys-open',
        text: '<|start_header_id|>system<|end_header_id|>\n\n',
        kind: 'role',
        speaker: 'system',
        lossMask: 0,
        tokenId: '128006 / 128007',
        note: '角色声明头（含末尾两个换行 \\n\\n）：下面进入系统提示区域。',
      },
      {
        id: 'sys-body',
        text: '你是一位严谨的中文科普编辑，回答简洁准确。',
        kind: 'content',
        speaker: 'system',
        lossMask: 0,
        note: '系统提示正文：只作为条件上文读入，不对其算损失。',
      },
      {
        id: 'sys-eot',
        text: '<|eot_id|>',
        kind: 'control',
        speaker: 'system',
        lossMask: 0,
        tokenId: '128009',
        note: '系统轮次结束符。',
      },
      {
        id: 'u1-open',
        text: '<|start_header_id|>user<|end_header_id|>\n\n',
        kind: 'role',
        speaker: 'user',
        lossMask: 0,
        tokenId: '128006 / 128007',
        note: '第 1 轮用户角色头（含协议规定的两个换行 \\n\\n）。',
      },
      {
        id: 'u1-body',
        text: '为什么冰能浮在水面上？',
        kind: 'content',
        speaker: 'user',
        lossMask: 0,
        note: '第 1 轮用户提问：掩码为 0，模型无需学会替用户提问。',
      },
      {
        id: 'u1-eot',
        text: '<|eot_id|>',
        kind: 'control',
        speaker: 'user',
        lossMask: 0,
        tokenId: '128009',
        note: '用户发言结束，交棒给助手。',
      },
      {
        id: 'a1-open',
        text: '<|start_header_id|>assistant<|end_header_id|>\n\n',
        kind: 'role',
        speaker: 'assistant',
        lossMask: 0,
        tokenId: '128006 / 128007',
        note: '助手角色头（含 \\n\\n）由推理框架自动拼在末尾触发回答，训练时掩码为 0。',
      },
      {
        id: 'a1-body',
        text: '水结冰时氢键排成疏松晶格，体积膨胀约 9%，密度小于液态水。',
        kind: 'content',
        speaker: 'assistant',
        lossMask: 1,
        note: '第 1 轮助手正文：掩码为 1，全部词元计算交叉熵并反传梯度。',
      },
      {
        id: 'a1-eot',
        text: '<|eot_id|>',
        kind: 'control',
        speaker: 'assistant',
        lossMask: stopMasked,
        tokenId: '128009',
        note:
          stopMasked === 1
            ? '关键停机符：掩码必须为 1，否则模型学不会在答完时主动停嘴。'
            : '已模拟故障：漏掉对停机符算损失，模型无法学会在此结束发言。',
      },
      {
        id: 'u2-open',
        text: '<|start_header_id|>user<|end_header_id|>\n\n',
        kind: 'role',
        speaker: 'user',
        lossMask: 0,
        tokenId: '128006 / 128007',
        note: '第 2 轮用户角色头（含 \\n\\n，历史第 1 轮完整保留在上文）。',
      },
      {
        id: 'u2-body',
        text: '用 10 个字以内概括。',
        kind: 'content',
        speaker: 'user',
        lossMask: 0,
        note: '第 2 轮追问：掩码为 0，但在因果注意力下第 2 轮助手能看见全部前文。',
      },
      {
        id: 'u2-eot',
        text: '<|eot_id|>',
        kind: 'control',
        speaker: 'user',
        lossMask: 0,
        tokenId: '128009',
        note: '第 2 轮用户结束符。',
      },
      {
        id: 'a2-open',
        text: '<|start_header_id|>assistant<|end_header_id|>\n\n',
        kind: 'role',
        speaker: 'assistant',
        lossMask: 0,
        tokenId: '128006 / 128007',
        note: '第 2 轮助手角色头（含 \\n\\n）。',
      },
      {
        id: 'a2-body',
        text: '结冰膨胀，密度变小。',
        kind: 'content',
        speaker: 'assistant',
        lossMask: 1,
        note: '第 2 轮助手正文：掩码为 1，一次前向同时监督两轮助手回复。',
      },
      {
        id: 'a2-eot',
        text: '<|eot_id|>',
        kind: 'control',
        speaker: 'assistant',
        lossMask: stopMasked,
        tokenId: '128009',
        note:
          stopMasked === 1
            ? '第 2 轮停机符：掩码为 1。'
            : '已模拟故障：停机符未计入损失，解码会冲破轮次边界。',
      },
    ];
    return {
      style,
      title: 'Llama 3 多轮对话模板（官方特殊词元协议）',
      source: 'Llama 3 Technical Report（arXiv:2407.21783 §4.1.1）',
      segments,
      totalSegments: segments.length,
      supervisedSegments: segments.filter((s) => s.lossMask === 1).length,
      simulatedOutput:
        failure === 'normal'
          ? '结冰膨胀，密度变小。<|eot_id|>（解码器捕获停机符，干净交还控制权）'
          : failure === 'missing-eot'
            ? '结冰膨胀，密度变小。用户：那铁块为什么会沉下去？助手：因为铁的密度大于水……（未学会输出 <|eot_id|>，自问自答直到撞上最大长度）'
            : '（推理端误用 <|im_start|> 包装输入）模型未见到熟悉的 <|start_header_id|>，退回预训练续写模式，接着续写“请再举三个生活中的密度例子……”',
      failureDiagnosis:
        failure === 'normal'
          ? '多轮对话一次前向即可并行计算全部助手轮次损失：用户与系统段掩码为 0，每轮助手正文及其 <|eot_id|> 掩码为 1。'
          : failure === 'missing-eot'
            ? '工程高频坑：若数据脚本把特殊词元一股脑全置为 −100（忽略损失），模型根本没学过何时输出 <|eot_id|>，上线后会滔滔不绝地自己扮演用户接着聊。'
            : '训练与推理模板必须字节级一致（含空行与特殊词元 ID）：哪怕只是换了另一家模型的标签或漏了两个换行，就可能让模型偏离 SFT 分布、指令遵循率骤降。',
    };
  }

  if (style === 'qwen3-chatml') {
    const segments: TemplateSegment[] = [
      {
        id: 'q-sys-open',
        text: '<|im_start|>system\n',
        kind: 'role',
        speaker: 'system',
        lossMask: 0,
        note: 'ChatML 角色起始符，用单个控制词元标出一段消息开头。',
      },
      {
        id: 'q-sys-body',
        text: '你是一个乐于助人的中文助手。',
        kind: 'content',
        speaker: 'system',
        lossMask: 0,
        note: '系统指令内容（掩码为 0）。',
      },
      {
        id: 'q-sys-end',
        text: '<|im_end|>\n',
        kind: 'control',
        speaker: 'system',
        lossMask: 0,
        note: 'ChatML 轮次结束符。',
      },
      {
        id: 'q-u-open',
        text: '<|im_start|>user\n',
        kind: 'role',
        speaker: 'user',
        lossMask: 0,
        note: '用户轮次起始。',
      },
      {
        id: 'q-u-body',
        text: '17 × 24 等于多少？',
        kind: 'content',
        speaker: 'user',
        lossMask: 0,
        note: '用户提问（掩码为 0）。',
      },
      {
        id: 'q-u-end',
        text: '<|im_end|>\n',
        kind: 'control',
        speaker: 'user',
        lossMask: 0,
        note: '用户轮次结束。',
      },
      {
        id: 'q-a-open',
        text: '<|im_start|>assistant\n',
        kind: 'role',
        speaker: 'assistant',
        lossMask: 0,
        note: '助手轮次起始（不计入损失）。',
      },
      {
        id: 'q-think',
        text: '<think>\n17 × 20 = 340，17 × 4 = 68，340 + 68 = 408。\n</think>\n',
        kind: 'content',
        speaker: 'assistant',
        lossMask: 1,
        note: 'Qwen3 思考区：由模型在助手轮内自主生成，训练时同样计入损失（非思考模式则直接置空跳过）。',
      },
      {
        id: 'q-ans',
        text: '17 × 24 = 408。',
        kind: 'content',
        speaker: 'assistant',
        lossMask: 1,
        note: '展示给用户的最终回答（掩码为 1）。',
      },
      {
        id: 'q-a-end',
        text: '<|im_end|>',
        kind: 'control',
        speaker: 'assistant',
        lossMask: stopMasked,
        note:
          stopMasked === 1
            ? '助手结束符（掩码为 1），触发推理停机。'
            : '已模拟故障：停机符未计入损失，回答完后继续乱吐。',
      },
    ];
    return {
      style,
      title: 'Qwen3 ChatML 模板（含原生思考区 <think>）',
      source: 'Qwen3 Technical Report（arXiv:2505.09388 §4）',
      segments,
      totalSegments: segments.length,
      supervisedSegments: segments.filter((s) => s.lossMask === 1).length,
      simulatedOutput:
        failure === 'normal'
          ? '<think>17×20=340, 17×4=68, 340+68=408</think>\n17 × 24 = 408。<|im_end|>（前端可折叠思考区，仅呈现最终答案）'
          : failure === 'missing-eot'
            ? '17 × 24 = 408。\n<|im_start|>user\n那 18 × 24 呢？……（停机符概率偏低，模型开始续写下一轮）'
            : '（推理端未插入 <|im_start|>assistant 换行前缀）模型直接输出残缺标签或跳过 </think>，导致解析器把思考草稿误当作正式回复。',
      failureDiagnosis:
        failure === 'normal'
          ? 'Qwen3 用同一套权重同时支持思考与非思考模式，靠的正是模板里的 <think>...</think> 协议标签，而非两套割裂的网络结构。'
          : failure === 'missing-eot'
            ? '一旦忽略 <|im_end|> 的交叉熵损失，模型既可能忘记闭合 </think>，也可能在答完后不断续编虚假用户提问。'
            : '模板里哪怕少了 assistant 后面的那个换行符 \\n，就会把词元切分边界错开，直接影响思考标签触发与评测得分。',
    };
  }

  // 工具调用（Tool Calling）完整闭环
  const segments: TemplateSegment[] = [
    {
      id: 't-sys',
      text: '<|im_start|>system\n可用工具：<tools>{"name":"get_weather","params":["city"]}</tools><|im_end|>\n',
      kind: 'role',
      speaker: 'system',
      lossMask: 0,
      note: '把工具说明书塞进系统提示里（掩码 0）：工具调用并非魔法，只是结构化文本协议。',
    },
    {
      id: 't-u',
      text: '<|im_start|>user\n今天杭州需要带伞吗？<|im_end|>\n',
      kind: 'content',
      speaker: 'user',
      lossMask: 0,
      note: '用户提问（掩码 0）。',
    },
    {
      id: 't-a1-open',
      text: '<|im_start|>assistant\n',
      kind: 'role',
      speaker: 'assistant',
      lossMask: 0,
      note: '助手第 1 步开始（掩码 0）。',
    },
    {
      id: 't-call',
      text: '<tool_call>\n{"name":"get_weather","arguments":{"city":"杭州"}}\n</tool_call>',
      kind: 'content',
      speaker: 'assistant',
      lossMask: 1,
      note: '助手输出结构化调用指令（掩码 1）：训练模型学会输出合法 JSON 而不是直接瞎猜天气。',
    },
    {
      id: 't-a1-end',
      text: '<|im_end|>\n',
      kind: 'control',
      speaker: 'assistant',
      lossMask: stopMasked,
      note:
        stopMasked === 1
          ? '暂停生成交由外部程序查接口（Llama 3 用专用的 <|eom_id|> 表示“消息暂告一段落，等待工具返回”）。'
          : '已模拟故障：停机符缺失，模型来不及等接口返回就开始自己编造温度与降水。',
    },
    {
      id: 't-resp',
      text: '<|im_start|>user\n<tool_response>{"city":"杭州","rain_prob":0.85,"temp_c":19}</tool_response><|im_end|>\n',
      kind: 'content',
      speaker: 'tool',
      lossMask: 0,
      note: '外部环境回传的真实查询结果：掩码必须为 0！绝不能训练模型去“预测”外部环境返回值。',
    },
    {
      id: 't-a2-open',
      text: '<|im_start|>assistant\n',
      kind: 'role',
      speaker: 'assistant',
      lossMask: 0,
      note: '拿回工具结果后，再次轮到助手（掩码 0）。',
    },
    {
      id: 't-a2-body',
      text: '今天杭州降雨概率 85%、气温 19°C，建议随身带伞。',
      kind: 'content',
      speaker: 'assistant',
      lossMask: 1,
      note: '基于工具结果整理自然语言回复（掩码 1）。',
    },
    {
      id: 't-a2-end',
      text: '<|im_end|>',
      kind: 'control',
      speaker: 'assistant',
      lossMask: stopMasked,
      note:
        stopMasked === 1
          ? '本轮对话彻底结束（掩码 1）。'
          : '已模拟故障：缺乏停机监督，结束后继续冗长续写。',
    },
  ];
  return {
    style,
    title: '工具调用（Tool Calling）一维词元流与双掩码隔离',
    source: 'Qwen3（§4）与 Llama 3（§4.1.1 <|eom_id|>）工具协议综合示意',
    segments,
    totalSegments: segments.length,
    supervisedSegments: segments.filter((s) => s.lossMask === 1).length,
    simulatedOutput:
      failure === 'normal'
        ? '步骤 1：输出 <tool_call> 并停机 → 外部运行库执行 API → 回填 <tool_response> → 步骤 2：基于实时数据回答“建议带伞”。'
        : failure === 'missing-eot'
          ? '<tool_call>{"name":"get_weather",...}</tool_call>\n<tool_response>{"rain_prob":0.1}</tool_response>今天晴天！——模型没停机，顺手把假工具结果也自己编了出来。'
          : '（系统提示未按训练格式注入 <tools> 标签）模型看不懂接口说明，或者输出无法被 JSON 解析器识别的自由文本，工具调用静默失败。',
    failureDiagnosis:
      failure === 'normal'
        ? '注意看中间那段 <tool_response> 的掩码为 0：模型只负责学会“发起调用”和“解读结果”，外部世界返回的事实绝不能当成模型自己的生成目标去背诵。'
        : failure === 'missing-eot'
          ? '工具调用极其依赖停机控制词元：如果模型在 </tool_call> 后不立刻停手，就会顺着续写本能直接伪造出 <tool_response> 幻觉。'
          : '所谓“函数调用能力”高度依赖 SFT 阶段的特殊标签契约：推理端 JSON Schema 与标签格式一旦和训练期错配，调用成功率会断崖式下跌。',
  };
}

// ============================================================================
// 3. 7.3 指令数据配方与拒绝采样（Best-of-K）模型
// ============================================================================

export interface SftDataRecipe {
  readonly key: string;
  readonly name: string;
  readonly year: number;
  readonly sampleCount: number;
  readonly log10Count: number;
  readonly sourceType: string;
  readonly headlineResult: string;
  readonly roleInHistory: string;
}

/** 五套里程碑 SFT 配方（数量与出处均对照原论文核验） */
export const SFT_DATA_RECIPES: readonly SftDataRecipe[] = [
  {
    key: 'lima',
    name: 'LIMA（Meta 等）',
    year: 2023,
    sampleCount: 1_000,
    log10Count: Math.log10(1_000),
    sourceType: '750 社区精选 + 250 作者手写',
    headlineResult: '65B 基座微调，人类评比 43% 持平或胜 GPT-4',
    roleInHistory: '证明极少量极致干净数据就能激活通用对话风格（浅层对齐假说）',
  },
  {
    key: 'instructgpt',
    name: 'InstructGPT SFT',
    year: 2022,
    sampleCount: 13_000,
    log10Count: Math.log10(13_000),
    sourceType: 'API 真实提示 + 标注员示范',
    headlineResult: '1.3B 经后训练在人类偏好上胜过 175B 原始 GPT-3',
    roleInHistory: '奠定现代“SFT + 偏好对齐”三阶段范式，训 16 轮且第 1 轮后验证损失即过拟合',
  },
  {
    key: 'alpaca',
    name: 'Stanford Alpaca',
    year: 2023,
    sampleCount: 52_000,
    log10Count: Math.log10(52_000),
    sourceType: '175 人工种子 → 模型自举合成',
    headlineResult: '总成本低于 $600（API <$500 + 训练 <$100）',
    roleInHistory: '掀起开源自举合成潮，但随后被 Gudibande（2023）指出模仿语气难补真实能力缺口',
  },
  {
    key: 'tulu3',
    name: 'Tülu 3 SFT（AI2）',
    year: 2024,
    sampleCount: 939_344,
    log10Count: Math.log10(939_344),
    sourceType: '角色驱动合成 + FLAN v2 / WildChat / Aya 等多源混合',
    headlineResult: '全开源后训练配方，系统覆盖数学、代码、精准指令遵循与安全',
    roleInHistory: '揭示现代全能助手单靠 1,000 条远不够，需要百万级有针对性的技能配比（训 2 轮）',
  },
  {
    key: 'deepseek-v3',
    name: 'DeepSeek-V3 SFT',
    year: 2024,
    sampleCount: 1_500_000,
    log10Count: Math.log10(1_500_000),
    sourceType: '多域拒绝采样 + R1 管线蒸馏与通用指令',
    headlineResult: '150 万条多域样本仅训 2 轮，LR 5e-6 → 1e-6',
    roleInHistory: '前沿旗舰标配：用强校验/奖励筛选的高质量合成轨迹支撑广域与复杂推理底座',
  },
] as const;

export interface RejectionSamplingResult {
  readonly k: number;
  readonly basePassRate: number;
  /** 至少采出 1 条正确/高质量候选的精确概率：1 − (1 − p)^K */
  readonly passAtK: number;
  /** 筛选产出 1 条可用样本所需的相对推理生成成本倍率（近似 K / pass@K，含失败丢弃） */
  readonly effectiveCostMultiplier: number;
  /** 教学示意：经过可验证筛选后的真实推理增益 vs 无校验纯模仿的风格分剪刀差 */
  readonly verifiedReasoningScore: number;
  readonly unverifiedStyleScore: number;
  readonly unverifiedReasoningScore: number;
}

export function computeRejectionSampling(
  basePassRate: number,
  k: number,
  imitationNoiseShare: number,
): RejectionSamplingResult {
  const p = Math.max(0.05, Math.min(0.95, basePassRate));
  const safeK = Math.max(1, Math.min(32, Math.round(k)));
  const noise = Math.max(0, Math.min(0.8, imitationNoiseShare));

  const passAtK = 1 - (1 - p) ** safeK;
  // 每道题生成 K 条候选，成功留存的概率为 passAtK，故平均每收获 1 条合格样本耗费 K / passAtK 倍单次生成
  const effectiveCostMultiplier = safeK / Math.max(0.01, passAtK);

  // 教学示意分数（0–100）：严格区分“有验证/奖励筛选的拒绝采样”与“无验证单路纯模仿”
  const verifiedReasoningScore = Math.min(94, 38 + 46 * passAtK - 18 * noise);
  // 纯模仿（Gudibande 2023 观察）：每题只采单路外部模型回复、不随 Best-of-K 变化；
  // 表面风格分很快涨到高位，但真实推理分仍停在基座附近并受噪声拖累
  const unverifiedStyleScore = Math.max(68, 82 - 6 * noise);
  const unverifiedReasoningScore = Math.max(28, 38 + 12 * p - 16 * noise);

  return {
    k: safeK,
    basePassRate: p,
    passAtK,
    effectiveCostMultiplier,
    verifiedReasoningScore,
    unverifiedStyleScore,
    unverifiedReasoningScore,
  };
}

// ============================================================================
// 4. 7.4 LoRA 低秩矩阵手算与真实模型精确参数/显存账单
// ============================================================================

/** 补充 LLaMA 65B 官方配置（Touvron 等，2023；QLoRA 论文核心测试基准） */
export const LLAMA_65B_SPEC: DenseModelSpec = {
  key: 'llama1-65b',
  label: 'LLaMA 65B（QLoRA 基准）',
  shortLabel: 'LLaMA 65B',
  year: 2023,
  layers: 80,
  dModel: 8192,
  dFf: 22_016,
  queryHeads: 64,
  kvHeads: 64,
  headDim: 128,
  vocabSize: 32_000,
  tiedEmbeddings: false,
  ffnMatrices: 3,
  normParamsPerNorm: 1,
  hasLinearBias: false,
  learnedPosMaxLen: 0,
  note: 'MHA 64 头 + SwiGLU 三矩阵，总参约 65.29B，是 QLoRA 论文单张 48GB 卡微调的经典标杆。',
};

export type LoraModelKey = 'llama3-8b' | 'llama1-65b' | 'llama3-70b' | 'gpt3-175b';
export type LoraTargetScope = 'qv' | 'attn' | 'all-linear';

export function getLoraModelSpec(key: LoraModelKey): DenseModelSpec {
  if (key === 'llama1-65b') return LLAMA_65B_SPEC;
  const found = REAL_MODELS.find((m) => m.key === key);
  if (!found) {
    // 兜底返回 Llama 3 8B，避免非空断言
    return LLAMA_65B_SPEC;
  }
  return found;
}

export interface LoraParamAccounting {
  readonly modelKey: LoraModelKey;
  readonly modelLabel: string;
  readonly rank: number;
  readonly scope: LoraTargetScope;
  readonly totalBaseParams: number;
  readonly trainableParams: number;
  readonly trainableSharePct: number;
  readonly compressionFactor: number;
  /** LoRA 适配器以 BF16/FP16（2 字节/参数）保存的精确二进制 MiB */
  readonly adapterMiB: number;
  /** LoRA 适配器十进制 MB（用于与 Hu 2021 论文“~35 MB”直接对照） */
  readonly adapterDecimalMB: number;
  /** 全模型 BF16 权重精确 GiB */
  readonly fullWeightsGiB: number;
  /** 单层挂载的矩阵数量 */
  readonly adaptedMatricesPerLayer: number;
}

export function computeLoraAccounting(
  modelKey: LoraModelKey,
  rank: number,
  scope: LoraTargetScope,
): LoraParamAccounting {
  const spec = getLoraModelSpec(modelKey);
  const breakdown = countDenseParams(spec);
  const r = Math.max(1, Math.round(rank));

  const d = spec.dModel;
  const qDim = spec.queryHeads * spec.headDim;
  const kvDim = spec.kvHeads * spec.headDim;

  // 每个线性矩阵 W (out × in) 挂一对低秩矩阵 B (out × r) 与 A (r × in)，共 (out + in) × r 参数
  const qParams = (qDim + d) * r;
  const kParams = (kvDim + d) * r;
  const vParams = (kvDim + d) * r;
  const oParams = (d + qDim) * r;
  // SwiGLU 有 3 个矩阵（W_gate, W_up, W_down），传统 FFN 有 2 个矩阵（W1, W2），每矩阵都是 (d + dFf) * r
  const ffnParams = spec.ffnMatrices * (d + spec.dFf) * r;

  let perLayer = 0;
  let adaptedMatricesPerLayer = 0;
  if (scope === 'qv') {
    perLayer = qParams + vParams;
    adaptedMatricesPerLayer = 2;
  } else if (scope === 'attn') {
    perLayer = qParams + kParams + vParams + oParams;
    adaptedMatricesPerLayer = 4;
  } else {
    perLayer = qParams + kParams + vParams + oParams + ffnParams;
    adaptedMatricesPerLayer = 4 + spec.ffnMatrices;
  }

  const trainableParams = spec.layers * perLayer;
  const trainableSharePct = (trainableParams / breakdown.total) * 100;
  const compressionFactor = breakdown.total / trainableParams;
  const adapterBytes = trainableParams * 2;

  return {
    modelKey,
    modelLabel: spec.label,
    rank: r,
    scope,
    totalBaseParams: breakdown.total,
    trainableParams,
    trainableSharePct,
    compressionFactor,
    adapterMiB: adapterBytes / MIB,
    adapterDecimalMB: adapterBytes / 1e6,
    fullWeightsGiB: (breakdown.total * 2) / GIB,
    adaptedMatricesPerLayer,
  };
}

/** 7.4 节 4×4 低秩矩阵手算与初始化梯度检验 */
export type LoraInitMode = 'b-zero-a-gauss' | 'both-zero' | 'trained-step';

export interface ToyLoraMatrixResult {
  readonly rank: 1 | 2 | 4;
  readonly alpha: number;
  readonly scale: number;
  readonly baseParams: number;
  readonly loraParams: number;
  readonly paramRatioPct: number;
  readonly w0: readonly (readonly number[])[];
  readonly deltaW: readonly (readonly number[])[];
  readonly mergedW: readonly (readonly number[])[];
  readonly x: readonly number[];
  readonly yBase: readonly number[];
  readonly yMerged: readonly number[];
  readonly gradNormA: number;
  readonly gradNormB: number;
  readonly gradientAlive: boolean;
}

const TOY_W0: readonly (readonly number[])[] = [
  [1.0, 0.2, -0.3, 0.4],
  [0.1, 0.9, 0.2, -0.2],
  [-0.2, 0.3, 1.1, 0.1],
  [0.3, -0.1, 0.2, 0.8],
] as const;

const TOY_X: readonly number[] = [1.0, 0.5, -0.5, 1.0] as const;
// 上游损失对输出 y 的假定梯度向量 g_y = ∂L/∂y，用于验证第 1 步反向传播是否存活
const TOY_GRAD_Y: readonly number[] = [0.6, -0.4, 0.3, -0.5] as const;

const TOY_A_FULL: readonly (readonly number[])[] = [
  [0.5, -0.4, 0.3, 0.2],
  [-0.3, 0.6, 0.4, -0.2],
  [0.2, 0.3, -0.5, 0.4],
  [0.4, 0.1, 0.2, -0.3],
] as const;

const TOY_B_TRAINED: readonly (readonly number[])[] = [
  [0.4, -0.2, 0.1, 0.2],
  [-0.3, 0.5, 0.2, -0.1],
  [0.2, 0.3, -0.4, 0.1],
  [0.5, 0.1, 0.3, -0.2],
] as const;

export function computeToyLoraMatrix(
  rank: 1 | 2 | 4,
  alpha: number,
  initMode: LoraInitMode,
): ToyLoraMatrixResult {
  const scale = alpha / rank;

  // 截取前 r 行 A (r × 4) 与前 r 列 B (4 × r)
  const matA: number[][] = Array.from({ length: rank }, (_, row) => {
    const srcRow = TOY_A_FULL[row] ?? [0, 0, 0, 0];
    return srcRow.map((v) => (initMode === 'both-zero' ? 0 : v));
  });
  const matB: number[][] = Array.from({ length: 4 }, (_, row) => {
    const srcRow = TOY_B_TRAINED[row] ?? [0, 0, 0, 0];
    return Array.from({ length: rank }, (__, col) =>
      initMode === 'trained-step' ? (srcRow[col] ?? 0) : 0,
    );
  });

  // ΔW = (α / r) · B · A
  const deltaW: number[][] = Array.from({ length: 4 }, (_, i) =>
    Array.from({ length: 4 }, (__, j) => {
      let acc = 0;
      for (let k = 0; k < rank; k++) {
        acc += (matB[i]?.[k] ?? 0) * (matA[k]?.[j] ?? 0);
      }
      return scale * acc;
    }),
  );

  const mergedW: number[][] = TOY_W0.map((row, i) => row.map((w, j) => w + (deltaW[i]?.[j] ?? 0)));

  const matVec = (m: readonly (readonly number[])[], v: readonly number[]): number[] =>
    m.map((row) => row.reduce((acc, val, j) => acc + val * (v[j] ?? 0), 0));

  const yBase = matVec(TOY_W0, TOY_X);
  const yMerged = matVec(mergedW, TOY_X);

  // 反向传播梯度：
  // ∂L/∂B = scale · g_y · (A x)^T；∂L/∂A = scale · (B^T g_y) · x^T
  const ax: number[] = matA.map((row) =>
    row.reduce((acc, val, j) => acc + val * (TOY_X[j] ?? 0), 0),
  );
  const btGy: number[] = Array.from({ length: rank }, (_, k) =>
    TOY_GRAD_Y.reduce((acc, gy, i) => acc + (matB[i]?.[k] ?? 0) * gy, 0),
  );

  let normBSq = 0;
  for (let i = 0; i < 4; i++) {
    for (let k = 0; k < rank; k++) {
      const g = scale * (TOY_GRAD_Y[i] ?? 0) * (ax[k] ?? 0);
      normBSq += g * g;
    }
  }
  let normASq = 0;
  for (let k = 0; k < rank; k++) {
    for (let j = 0; j < 4; j++) {
      const g = scale * (btGy[k] ?? 0) * (TOY_X[j] ?? 0);
      normASq += g * g;
    }
  }

  const gradNormA = Math.sqrt(normASq);
  const gradNormB = Math.sqrt(normBSq);
  const loraParams = 2 * 4 * rank;

  return {
    rank,
    alpha,
    scale,
    baseParams: 16,
    loraParams,
    paramRatioPct: (loraParams / 16) * 100,
    w0: TOY_W0,
    deltaW,
    mergedW,
    x: TOY_X,
    yBase,
    yMerged,
    gradNormA,
    gradNormB,
    gradientAlive: gradNormB > 1e-6 || gradNormA > 1e-6,
  };
}

// ============================================================================
// 5. 7.5 QLoRA NF4 正态分位、双重量化与单卡显存水位线
// ============================================================================

/** Dettmers 等（2023）QLoRA 附录 E 公布的精确 16 档 NF4 分位格点（保留精确 0.0） */
export const NF4_QUANT_LEVELS: readonly number[] = [
  -1.0, -0.6961928009986877, -0.5250730514526367, -0.39491748809814453, -0.28444138169288635,
  -0.18477343022823334, -0.09105003625154495, 0.0, 0.07958029955625534, 0.16093020141124725,
  0.24611230194568634, 0.33791524171829224, 0.44070982933044434, 0.5626170039176941,
  0.7229568362236023, 1.0,
] as const;

/** 16 档等距均匀量化（均匀切分 [-1, 1] 为 15 段，步距 2/15 ≈ 0.1333，不含精确 0） */
export const UNIFORM_INT4_LEVELS: readonly number[] = Array.from(
  { length: 16 },
  (_, i) => -1 + (2 * i) / 15,
);

export interface QuantErrorComparison {
  readonly nf4Mse: number;
  readonly int4Mse: number;
  readonly mseReductionPct: number;
  readonly nf4MaxNearZeroStep: number;
  readonly int4Step: number;
}

/**
 * 对比 NF4 与等距 INT4 对截断标准正态分布 N(0, 1) 权重（缩放到 [-1, 1]，令 ±3σ 映射到 ±1）的期望均方误差。
 * 采用 1,200 点高斯密度加权黎曼求积，完全确定性、无随机噪声波动。
 */
export function compareNf4VsUniformInt4(): QuantErrorComparison {
  const steps = 1200;
  const sigmaInUnit = 1 / 3; // 权重块 absmax ≈ 3σ，归一化到 [-1, 1] 后标准差约 1/3
  const dx = 2 / steps;

  const nearestDistSq = (val: number, levels: readonly number[]): number => {
    let best = Number.POSITIVE_INFINITY;
    for (const lv of levels) {
      const d = val - lv;
      if (d * d < best) best = d * d;
    }
    return best;
  };

  let weightSum = 0;
  let nf4Err = 0;
  let int4Err = 0;

  for (let i = 0; i < steps; i++) {
    const x = -1 + (i + 0.5) * dx;
    const z = x / sigmaInUnit;
    const density = Math.exp(-0.5 * z * z);
    weightSum += density;
    nf4Err += density * nearestDistSq(x, NF4_QUANT_LEVELS);
    int4Err += density * nearestDistSq(x, UNIFORM_INT4_LEVELS);
  }

  const nf4Mse = nf4Err / weightSum;
  const int4Mse = int4Err / weightSum;

  return {
    nf4Mse,
    int4Mse,
    mseReductionPct: ((int4Mse - nf4Mse) / int4Mse) * 100,
    nf4MaxNearZeroStep: 0.09105003625154495,
    int4Step: 2 / 15,
  };
}

export interface DoubleQuantStats {
  readonly blockSize1: number;
  readonly blockSize2: number;
  readonly singleQuantBitsPerParam: number;
  readonly doubleQuantBitsPerParam: number;
  readonly savedBitsPerParam: number;
  readonly totalBitsPerParamWithDq: number;
}

/** QLoRA 双重量化精确每参数比特开销（Dettmers 等，2023 §2） */
export function computeDoubleQuantBits(blockSize1 = 64, blockSize2 = 256): DoubleQuantStats {
  const singleQuantBitsPerParam = 32 / blockSize1;
  const doubleQuantBitsPerParam = 8 / blockSize1 + 32 / (blockSize1 * blockSize2);
  const savedBitsPerParam = singleQuantBitsPerParam - doubleQuantBitsPerParam;
  return {
    blockSize1,
    blockSize2,
    singleQuantBitsPerParam,
    doubleQuantBitsPerParam,
    savedBitsPerParam,
    totalBitsPerParamWithDq: 4 + doubleQuantBitsPerParam,
  };
}

export type SftMethodKey = 'full-bf16' | 'lora-bf16' | 'qlora-nf4';

export interface SftMemoryBreakdown {
  readonly method: SftMethodKey;
  readonly label: string;
  readonly modelKey: LoraModelKey;
  /** 线性层（注意力 + FFN）冻结/工作权重显存；QLoRA 下为 NF4（0.5 B/参），其余为 BF16 */
  readonly frozenWeightsGiB: number;
  /** 未量化的词表嵌入、输出头与归一化层 BF16 权重（QLoRA 真实实现仅量化线性层） */
  readonly unquantizedEmbedGiB: number;
  readonly quantConstantsGiB: number;
  readonly adapterWeightsGiB: number;
  readonly gradientsGiB: number;
  readonly optimizerStatesGiB: number;
  readonly activationEstimateGiB: number;
  readonly totalGiB: number;
  readonly fits24GiB: boolean;
  readonly fits48GiB: boolean;
  readonly fits80GiB: boolean;
  /** 仅用于 QLoRA 双重量化节余换算的量化线性层参数数 */
  readonly quantizedLinearParams: number;
}

/**
 * 严格按二进制 GiB 估算全参 BF16、LoRA BF16、QLoRA（NF4 + 双重量化 + 分页 8-bit AdamW）总显存。
 * - 全参沿用第 5.4 节标准混合精度 AdamW 口径：权重 2B + 梯度 2B + FP32 主权重/一阶/二阶 12B = 16 B/参。
 * - 16 位 LoRA 冻结全部 BF16 底座，仅对可训练适配器存 BF16 权重/梯度与 FP32 AdamW 状态（16 B/可训练参）。
 * - QLoRA 对齐 Dettmers 等（2023）与 bitsandbytes 真实实现：仅将 Transformer 线性层（注意力 + FFN）
 *   量化为 NF4（0.5 B/参）+ 双重量化常数（0.127 bit/参），词表嵌入/输出头/归一化保留 BF16（2 B/参），
 *   优化器采用 Paged 8-bit AdamW（每可训练参约 2 B 状态，峰值可分页至主机内存），使 LLaMA 65B 在论文
 *   默认 r = 64 下稳定低于 48 GiB。
 */
export function computeSftMemoryBreakdown(
  modelKey: LoraModelKey,
  method: SftMethodKey,
  rank: number,
  scope: LoraTargetScope,
): SftMemoryBreakdown {
  const spec = getLoraModelSpec(modelKey);
  const breakdown = countDenseParams(spec);
  const acc = computeLoraAccounting(modelKey, rank, scope);
  const N = breakdown.total;
  const linearN = breakdown.attention + breakdown.ffn;
  const nonLinearN = breakdown.embedding + breakdown.normAndBias;
  const Nt = acc.trainableParams;
  const dq = computeDoubleQuantBits(64, 256);

  // 激活检查点下，中等批量 + 2K 上下文的激活值教学估算（与 L/d 规模成正比）
  const actScale = (spec.layers * spec.dModel) / (80 * 8192);
  const activationEstimateGiB = method === 'full-bf16' ? 12.0 * actScale : 5.5 * actScale;

  if (method === 'full-bf16') {
    const weights = (linearN * 2) / GIB;
    const unquantizedEmbedGiB = (nonLinearN * 2) / GIB;
    const grads = (N * 2) / GIB;
    const opt = (N * 12) / GIB;
    const total = weights + unquantizedEmbedGiB + grads + opt + activationEstimateGiB;
    return {
      method,
      label: '全参数微调（BF16 + AdamW）',
      modelKey,
      frozenWeightsGiB: weights,
      unquantizedEmbedGiB,
      quantConstantsGiB: 0,
      adapterWeightsGiB: 0,
      gradientsGiB: grads,
      optimizerStatesGiB: opt,
      activationEstimateGiB,
      totalGiB: total,
      fits24GiB: total <= 24,
      fits48GiB: total <= 48,
      fits80GiB: total <= 80,
      quantizedLinearParams: 0,
    };
  }

  if (method === 'lora-bf16') {
    const frozenWeightsGiB = (linearN * 2) / GIB;
    const unquantizedEmbedGiB = (nonLinearN * 2) / GIB;
    const adapterWeightsGiB = (Nt * 2) / GIB;
    const gradientsGiB = (Nt * 2) / GIB;
    const optimizerStatesGiB = (Nt * 12) / GIB;
    const total =
      frozenWeightsGiB +
      unquantizedEmbedGiB +
      adapterWeightsGiB +
      gradientsGiB +
      optimizerStatesGiB +
      activationEstimateGiB;
    return {
      method,
      label: '16 位 LoRA（冻结 BF16 底座）',
      modelKey,
      frozenWeightsGiB,
      unquantizedEmbedGiB,
      quantConstantsGiB: 0,
      adapterWeightsGiB,
      gradientsGiB,
      optimizerStatesGiB,
      activationEstimateGiB,
      totalGiB: total,
      fits24GiB: total <= 24,
      fits48GiB: total <= 48,
      fits80GiB: total <= 80,
      quantizedLinearParams: 0,
    };
  }

  // QLoRA：线性层 NF4 + 双重量化常数，词表嵌入/输出头/归一化保留 BF16，优化器采用 Paged 8-bit AdamW（2 B/可训练参）
  const frozenWeightsGiB = (linearN * 0.5) / GIB;
  const unquantizedEmbedGiB = (nonLinearN * 2) / GIB;
  const quantConstantsGiB = (linearN * (dq.doubleQuantBitsPerParam / 8)) / GIB;
  const adapterWeightsGiB = (Nt * 2) / GIB;
  const gradientsGiB = (Nt * 2) / GIB;
  const optimizerStatesGiB = (Nt * 2) / GIB;
  const total =
    frozenWeightsGiB +
    unquantizedEmbedGiB +
    quantConstantsGiB +
    adapterWeightsGiB +
    gradientsGiB +
    optimizerStatesGiB +
    activationEstimateGiB;

  return {
    method,
    label: 'QLoRA（NF4 + 双重量化 + 分页 8-bit 优化器）',
    modelKey,
    frozenWeightsGiB,
    unquantizedEmbedGiB,
    quantConstantsGiB,
    adapterWeightsGiB,
    gradientsGiB,
    optimizerStatesGiB,
    activationEstimateGiB,
    totalGiB: total,
    fits24GiB: total <= 24,
    fits48GiB: total <= 48,
    fits80GiB: total <= 80,
    quantizedLinearParams: linearN,
  };
}

// ============================================================================
// 6. 7.6 拟合—遗忘—幻觉动力学（教学示意）与业务策略选型工作台
// ============================================================================

export type SftDynamicsMode = 'full-ft' | 'lora-low-rank' | 'lora-high-rank' | 'full-ft-replay';

export interface SftDynamicsPoint {
  readonly epoch: number;
  readonly targetSkill: number;
  readonly generalRetention: number;
  readonly hallucinationRate: number;
}

export interface SftDynamicsResult {
  readonly mode: SftDynamicsMode;
  readonly epochs: number;
  readonly unknownFactShare: number;
  readonly series: readonly SftDynamicsPoint[];
  readonly finalTargetSkill: number;
  readonly finalGeneralRetention: number;
  readonly finalHallucinationRate: number;
  readonly recommendedStopEpoch: number;
}

/**
 * 基于 Gekhman 等（2024，新知识线性抬升幻觉）与 Biderman 等（2024，LoRA 学得更少、忘得更少）
 * 机理构造的教学示意曲线，用于直觉演示最优早停点与不同微调策略的拉锯。
 */
export function simulateSftDynamics(
  mode: SftDynamicsMode,
  epochs: number,
  unknownFactShare: number,
): SftDynamicsResult {
  const maxEpoch = Math.max(1, Math.min(8, Math.round(epochs)));
  const u = Math.max(0, Math.min(0.8, unknownFactShare));

  const modeCfg: Record<
    SftDynamicsMode,
    { learnCap: number; learnSpeed: number; forgetRate: number; hallScale: number }
  > = {
    'full-ft': { learnCap: 92, learnSpeed: 0.72, forgetRate: 5.2, hallScale: 1.0 },
    'lora-low-rank': { learnCap: 79, learnSpeed: 0.56, forgetRate: 1.4, hallScale: 0.58 },
    'lora-high-rank': { learnCap: 88, learnSpeed: 0.66, forgetRate: 2.8, hallScale: 0.8 },
    'full-ft-replay': { learnCap: 89, learnSpeed: 0.65, forgetRate: 1.8, hallScale: 0.75 },
  };
  const cfg = modeCfg[mode];

  const series: SftDynamicsPoint[] = [];
  let bestScore = Number.NEGATIVE_INFINITY;
  let recommendedStopEpoch = 1;

  for (let e = 0; e <= 8; e++) {
    // 已知技能较快拟合，未知新事实拟合更慢且推动幻觉率近似线性抬高（Gekhman 2024）
    const knownFit = 1 - Math.exp(-cfg.learnSpeed * e);
    const unknownFit = 1 - Math.exp(-0.28 * cfg.learnSpeed * e);
    const targetSkill = Math.min(
      96,
      46 + (cfg.learnCap - 46) * ((1 - u) * knownFit + u * unknownFit),
    );
    const generalRetention = Math.max(
      45,
      86 - cfg.forgetRate * Math.pow(e, 1.15) * (0.7 + 0.6 * u),
    );
    const hallucinationRate = Math.min(62, 8 + cfg.hallScale * (2.2 * e + 42 * u * unknownFit));

    series.push({
      epoch: e,
      targetSkill,
      generalRetention,
      hallucinationRate,
    });

    if (e >= 1) {
      const composite = targetSkill + 0.7 * generalRetention - 1.4 * hallucinationRate;
      if (composite > bestScore) {
        bestScore = composite;
        recommendedStopEpoch = e;
      }
    }
  }

  const atEpoch = series[maxEpoch] ?? series[0];
  return {
    mode,
    epochs: maxEpoch,
    unknownFactShare: u,
    series,
    finalTargetSkill: atEpoch ? atEpoch.targetSkill : 46,
    finalGeneralRetention: atEpoch ? atEpoch.generalRetention : 86,
    finalHallucinationRate: atEpoch ? atEpoch.hallucinationRate : 8,
    recommendedStopEpoch,
  };
}
