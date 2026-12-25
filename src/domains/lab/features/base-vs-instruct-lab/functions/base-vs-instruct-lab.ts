import {
  computeLossMaskSummary,
  LENGTH_RATIO_REGIMES,
  TOY_QA_STEPS,
  type LengthRatioRegime,
  type LossMaskSummary,
} from '../../../shared/math/sft';

export type BaseVsInstructTab = 'behavior' | 'loss-mask';
export type PromptCaseKey = 'qa' | 'json' | 'refusal';
export type LossModeKey = 'prompt-masked' | 'instruction-modelling';

export interface BehaviorComparisonCase {
  readonly key: PromptCaseKey;
  readonly label: string;
  readonly prompt: string;
  readonly baseContinuation: string;
  readonly baseWhy: string;
  readonly instructAnswer: string;
  readonly instructWhy: string;
}

export const TAB_OPTIONS = [
  { key: 'behavior', label: '1. 基座续写 vs. 指令回答' },
  { key: 'loss-mask', label: '2. 损失掩码 vs. 全序列损失' },
] as const;

export const LOSS_MODE_OPTIONS = [
  { key: 'prompt-masked', label: '标准 SFT：仅助手回复算损失（遮盖指令）' },
  { key: 'instruction-modelling', label: '全序列算损失（Instruction Modelling）' },
] as const;

export const BEHAVIOR_CASES: readonly BehaviorComparisonCase[] = [
  {
    key: 'qa',
    label: '直接问答',
    prompt: '请用两句话解释为什么天空通常是蓝色的。',
    baseContinuation:
      '请用两句话解释为什么日落时天空会变红。请用两句话解释为什么云朵大多是白色的。参考答案：1. ……',
    baseWhy:
      '在互联网习题册和试卷语料里，一道题后面最常出现的往往是“下一道类似的题”，而不是直接给出的答案。',
    instructAnswer:
      '太阳光里的蓝紫光波长较短，穿过大气层时更容易被空气分子向四面八方散射（瑞利散射）。我们抬头看到的是被散射到眼中的蓝光，因此晴朗的天空呈蓝色。',
    instructWhy:
      'SFT 用大量“问题 → 回答 + 停机符”示范调整了条件概率分布，让模型把输入识别为待完成指令并在两句话后主动停笔。',
  },
  {
    key: 'json',
    label: '格式约束',
    prompt: '提取下句中的城市与日期，只输出 JSON：“会议定于 10 月 12 日在成都召开。”',
    baseContinuation:
      '提示：可以使用 Python 的正则表达式或 jieba 分词来实现实体提取，下面给出示例代码：import re ...',
    baseWhy:
      '预训练语料里“提取实体 + JSON”高频出现在技术博客与编程教程中，基座顺着最可能的网页续写成了教程正文。',
    instructAnswer: '{"city": "成都", "date": "10 月 12 日"}',
    instructWhy:
      '指令微调强化了“只输出 JSON”的格式遵循约束，把输出概率集中到合法结构化字段与结束符上。',
  },
  {
    key: 'refusal',
    label: '信息不足',
    prompt: '请根据上面的合同正文，告诉我违约金比例是多少？（注：用户忘记粘贴合同）',
    baseContinuation:
      '根据本合同第七条规定，如一方未能按期履约，应向守约方支付合同总额 5% 的违约金，并承担由此产生的……',
    baseWhy:
      '基座的核心训练目标是“顺滑续写”，在网页语料里“违约金比例是”后面几乎总跟着一段煞有介事的条款，于是它自然编出 5%。',
    instructAnswer:
      '你还没有粘贴合同正文，我无法查看其中的违约金条款。请把相关段落发给我，我再帮你核对具体比例。',
    instructWhy:
      '通过包含“缺信息追问/拒答”示例的 SFT 语料，模型学会在前提缺失时触发澄清行为，而不是盲目补全条款。',
  },
] as const;

export function isBaseVsInstructTab(key: string): key is BaseVsInstructTab {
  return key === 'behavior' || key === 'loss-mask';
}

export function isPromptCaseKey(key: string): key is PromptCaseKey {
  return key === 'qa' || key === 'json' || key === 'refusal';
}

export function isLossModeKey(key: string): key is LossModeKey {
  return key === 'prompt-masked' || key === 'instruction-modelling';
}

export function getBehaviorCase(key: PromptCaseKey): BehaviorComparisonCase {
  const found = BEHAVIOR_CASES.find((c) => c.key === key);
  if (found) return found;
  const first = BEHAVIOR_CASES[0];
  if (!first) throw new Error('BEHAVIOR_CASES 不能为空');
  return first;
}

export function getRegimeStats(key: LengthRatioRegime['key']): {
  readonly regime: LengthRatioRegime;
  readonly supervisedSharePct: number;
  readonly instToRespRatio: number;
} {
  const regime =
    LENGTH_RATIO_REGIMES.find((r) => r.key === key) ??
    LENGTH_RATIO_REGIMES[1] ??
    LENGTH_RATIO_REGIMES[0];
  if (!regime) throw new Error('LENGTH_RATIO_REGIMES 不能为空');
  const total = regime.promptTokens + regime.responseTokens;
  return {
    regime,
    supervisedSharePct: (regime.responseTokens / total) * 100,
    instToRespRatio: regime.promptTokens / regime.responseTokens,
  };
}

export function getToyLossSummary(): LossMaskSummary {
  return computeLossMaskSummary(TOY_QA_STEPS);
}

export { LENGTH_RATIO_REGIMES, TOY_QA_STEPS };
