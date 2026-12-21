import { describe, expect, it } from 'vitest';
import { countDenseParams, REAL_MODELS, weightsGiB } from './dense-models';

describe('真实稠密大模型精确参数计数', () => {
  const byKey = (key: string) => {
    const found = REAL_MODELS.find((m) => m.key === key);
    if (!found) throw new Error(`找不到模型 ${key}`);
    return found;
  };

  it('精确复现 Llama 3.2 1B 与 Llama 3 8B / 70B / 405B 官方参数量', () => {
    const p1 = countDenseParams(byKey('llama32-1b'));
    expect(p1.total).toBe(1_235_814_400);
    expect(p1.embedding / p1.total).toBeCloseTo(0.2125, 3);

    const p8 = countDenseParams(byKey('llama3-8b'));
    expect(p8.total).toBe(8_030_261_248);
    expect(p8.ffn / p8.total).toBeCloseTo(0.702, 3);
    expect(p8.attention / p8.total).toBeCloseTo(0.167, 3);
    expect(p8.embedding / p8.total).toBeCloseTo(0.1308, 3);

    const p70 = countDenseParams(byKey('llama3-70b'));
    expect(p70.total).toBe(70_553_706_496);
    expect(p70.ffn / p70.total).toBeCloseTo(0.799, 3);
    expect(p70.embedding / p70.total).toBeCloseTo(0.0298, 3);

    const p405 = countDenseParams(byKey('llama3-405b'));
    expect(p405.total).toBe(405_853_388_800);
    expect(p405.ffn / p405.total).toBeCloseTo(0.8125, 3);
    expect(p405.embedding / p405.total).toBeCloseTo(0.0104, 3);
  });

  it('复现 GPT-3 175B 的 1 : 2 注意力与前馈比例以及 12 L d² 近似', () => {
    const g = countDenseParams(byKey('gpt3-175b'));
    expect(g.total).toBe(174_604_259_328);
    // 12 L d² 非常接近 GPT-3 的非嵌入参数（173.95B）
    expect(g.approx12Ld2).toBe(173_946_175_488);
    expect(g.ffn / g.attention).toBe(2);
    expect(g.normAndBias / g.total).toBeLessThan(0.001);
  });

  it('BF16 与 INT4 权重显存换算正确', () => {
    const p70 = countDenseParams(byKey('llama3-70b'));
    expect(weightsGiB(p70.total, 2)).toBeCloseTo(131.42, 1);
    expect(weightsGiB(p70.total, 0.5)).toBeCloseTo(32.85, 1);
  });
});
