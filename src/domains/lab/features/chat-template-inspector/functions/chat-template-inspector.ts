import {
  buildChatTemplateView,
  type ChatTemplateStyle,
  type ChatTemplateView,
  type TemplateFailureMode,
} from '../../../shared/math/sft';

export const TEMPLATE_STYLE_OPTIONS = [
  { key: 'llama3', label: 'Llama 3 多轮模板' },
  { key: 'qwen3-chatml', label: 'Qwen3 ChatML（含思考区）' },
  { key: 'qwen3-tool-think', label: '工具调用（Tool Calling）' },
] as const;

export const FAILURE_MODE_OPTIONS = [
  { key: 'normal', label: '正常训练与推理' },
  { key: 'missing-eot', label: '故障 1：漏算停机符损失' },
  { key: 'mismatch', label: '故障 2：推理模板错配' },
] as const;

export function isChatTemplateStyle(key: string): key is ChatTemplateStyle {
  return key === 'llama3' || key === 'qwen3-chatml' || key === 'qwen3-tool-think';
}

export function isTemplateFailureMode(key: string): key is TemplateFailureMode {
  return key === 'normal' || key === 'missing-eot' || key === 'mismatch';
}

export function getChatTemplateInspection(
  style: ChatTemplateStyle,
  failure: TemplateFailureMode,
): ChatTemplateView {
  return buildChatTemplateView(style, failure);
}
