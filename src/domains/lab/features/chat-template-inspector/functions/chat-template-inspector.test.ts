import { describe, expect, it } from 'vitest';
import { getChatTemplateInspection } from './chat-template-inspector';

describe('chat-template-inspector 逻辑测试', () => {
  it('Llama 3 正常模式包含 4 段监督片段，漏停机符时降至 2 段', () => {
    const ok = getChatTemplateInspection('llama3', 'normal');
    const broken = getChatTemplateInspection('llama3', 'missing-eot');
    expect(ok.supervisedSegments).toBe(4);
    expect(broken.supervisedSegments).toBe(2);
    expect(broken.simulatedOutput).toContain('自问自答');
  });

  it('工具调用模式下 <tool_response> 保持掩码为 0', () => {
    const tool = getChatTemplateInspection('qwen3-tool-think', 'normal');
    const resp = tool.segments.find((s) => s.speaker === 'tool');
    expect(resp?.lossMask).toBe(0);
    expect(tool.segments.some((s) => s.text.includes('<tool_call>') && s.lossMask === 1)).toBe(
      true,
    );
  });
});
