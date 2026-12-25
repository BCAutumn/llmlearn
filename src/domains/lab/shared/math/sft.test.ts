import { describe, expect, it } from 'vitest';
import {
  buildChatTemplateView,
  compareNf4VsUniformInt4,
  computeDoubleQuantBits,
  computeLoraAccounting,
  computeLossMaskSummary,
  computeRejectionSampling,
  computeSftMemoryBreakdown,
  computeToyLoraMatrix,
  SFT_DATA_RECIPES,
  simulateSftDynamics,
  TOY_QA_STEPS,
} from './sft';

describe('第 7 章共用数学模块（sft.ts）', () => {
  it('7.1 手算短问答：掩码损失精确等于 0.367，全序列损失等于 1.121 且 89.1% 来自提示段', () => {
    const res = computeLossMaskSummary(TOY_QA_STEPS);
    expect(res.maskedTokenCount).toBe(2);
    expect(res.totalPredictedCount).toBe(6);
    expect(res.maskedLoss).toBeCloseTo(0.367, 3);
    expect(res.fullLoss).toBeCloseTo(1.121, 3);
    expect(res.promptLossSharePct).toBeCloseTo(89.1, 1);
    expect(res.instructionToResponseRatio).toBe(2);
  });

  it('7.2 对话模板：Llama 3 角色头严格含 \\n\\n，且漏停机符掩码计数严格变化', () => {
    const llamaNormal = buildChatTemplateView('llama3', 'normal');
    const llamaNoEot = buildChatTemplateView('llama3', 'missing-eot');
    // 2 轮助手正文 + 2 个 <|eot_id|> = 4 vs 漏掉 2 个 <|eot_id|> = 2
    expect(llamaNormal.supervisedSegments).toBe(4);
    expect(llamaNoEot.supervisedSegments).toBe(2);
    const headers = llamaNormal.segments.filter((s) => s.kind === 'role');
    expect(headers).toHaveLength(5);
    expect(headers.every((h) => h.text.endsWith('\n\n'))).toBe(true);

    const toolNormal = buildChatTemplateView('qwen3-tool-think', 'normal');
    // 工具返回段 <tool_response> 必须掩码为 0
    const toolResp = toolNormal.segments.find((s) => s.id === 't-resp');
    expect(toolResp?.lossMask).toBe(0);
    expect(toolNormal.supervisedSegments).toBe(4);
  });

  it('7.3 数据配方与拒绝采样：Tülu 3 精确 939,344 条，pass@K 单调收敛且纯模仿风格分与 K 解耦', () => {
    const tulu = SFT_DATA_RECIPES.find((r) => r.key === 'tulu3');
    expect(tulu?.sampleCount).toBe(939_344);

    const k1 = computeRejectionSampling(0.25, 1, 0.1);
    const k16 = computeRejectionSampling(0.25, 16, 0.1);
    expect(k1.passAtK).toBeCloseTo(0.25, 4);
    expect(k16.passAtK).toBeCloseTo(1 - 0.75 ** 16, 4);
    expect(k16.passAtK).toBeGreaterThan(0.98);
    expect(k16.verifiedReasoningScore).toBeGreaterThan(k16.unverifiedReasoningScore);
    // P0-6：无校验纯模仿不执行 Best-of-K 采样，风格分不应随 K 漂移
    expect(k1.unverifiedStyleScore).toBe(k16.unverifiedStyleScore);
  });

  it('7.4 LoRA 4×4 手算：B 零初始化保持第 0 步 ΔW=0 且梯度存活，双零初始化梯度死锁', () => {
    const bZero = computeToyLoraMatrix(2, 4, 'b-zero-a-gauss');
    const bothZero = computeToyLoraMatrix(2, 4, 'both-zero');
    const trained = computeToyLoraMatrix(2, 4, 'trained-step');

    expect(bZero.deltaW.flat().every((v) => Math.abs(v) < 1e-12)).toBe(true);
    expect(bZero.yMerged).toEqual(bZero.yBase);
    expect(bZero.gradNormB).toBeGreaterThan(0.1);
    expect(bZero.gradientAlive).toBe(true);

    expect(bothZero.gradNormA).toBe(0);
    expect(bothZero.gradNormB).toBe(0);
    expect(bothZero.gradientAlive).toBe(false);

    expect(trained.yMerged).not.toEqual(trained.yBase);
  });

  it('7.4 真实模型 LoRA 精确参数账单（锁死 GPT-3 174.60B 与 Llama 3 8B 表格数值）', () => {
    // GPT-3 精确 174.60B: L=96, d=12288, Q+V r=1 -> 4.72M (37,003×), r=4 -> 18.87M (9,251×, 36.0 MiB vs 325.2 GiB)
    const gpt3R1 = computeLoraAccounting('gpt3-175b', 1, 'qv');
    const gpt3R4 = computeLoraAccounting('gpt3-175b', 4, 'qv');
    expect(gpt3R1.trainableParams).toBe(4_718_592);
    expect(Math.round(gpt3R1.compressionFactor)).toBe(37_003);
    expect(gpt3R4.trainableParams).toBe(18_874_368);
    expect(Math.round(gpt3R4.compressionFactor)).toBe(9_251);
    expect(gpt3R4.adapterMiB).toBeCloseTo(36.0, 1);
    expect(gpt3R4.fullWeightsGiB).toBeCloseTo(325.2, 1);

    // Llama 3 8B（GQA 32/8 + SwiGLU 14336）在 r=16 下的三档挂载对比
    const llamaQv = computeLoraAccounting('llama3-8b', 16, 'qv');
    const llamaAttn = computeLoraAccounting('llama3-8b', 16, 'attn');
    const llamaAll = computeLoraAccounting('llama3-8b', 16, 'all-linear');
    expect(llamaQv.trainableParams).toBe(6_815_744);
    expect(llamaAttn.trainableParams).toBe(13_631_488);
    expect(llamaAll.trainableParams).toBe(41_943_040);
    expect(llamaAll.trainableSharePct).toBeCloseTo(0.522, 2);
  });

  it('7.5 QLoRA 双重量化、NF4 量化误差与 LLaMA 65B 在论文 r=64 下单张 48 GiB 水位线验证', () => {
    const dq = computeDoubleQuantBits(64, 256);
    expect(dq.singleQuantBitsPerParam).toBeCloseTo(0.5, 6);
    expect(dq.doubleQuantBitsPerParam).toBeCloseTo(0.126953, 5);
    expect(dq.savedBitsPerParam).toBeCloseTo(0.373047, 5);

    const quant = compareNf4VsUniformInt4();
    expect(quant.nf4Mse).toBeLessThan(quant.int4Mse);
    expect(quant.mseReductionPct).toBeCloseTo(28.1, 1);

    // P0-2：线性层 NF4 + 嵌入层保留 BF16 + 分页 8-bit AdamW，确保论文真实配置 r=64 稳定低于 48 GiB
    const full65 = computeSftMemoryBreakdown('llama1-65b', 'full-bf16', 64, 'all-linear');
    const lora65 = computeSftMemoryBreakdown('llama1-65b', 'lora-bf16', 64, 'all-linear');
    const qlora65R16 = computeSftMemoryBreakdown('llama1-65b', 'qlora-nf4', 16, 'all-linear');
    const qlora65R64 = computeSftMemoryBreakdown('llama1-65b', 'qlora-nf4', 64, 'all-linear');
    expect(full65.totalGiB).toBeGreaterThan(950);
    expect(lora65.fits48GiB).toBe(false);
    expect(qlora65R16.fits48GiB).toBe(true);
    expect(qlora65R64.fits48GiB).toBe(true);
    expect(qlora65R64.unquantizedEmbedGiB).toBeGreaterThan(0.9);
  });

  it('7.6 动力学仿真：低秩 LoRA 遗忘更少，高比例未知新知识抬高幻觉率', () => {
    const fullLowU = simulateSftDynamics('full-ft', 5, 0.1);
    const fullHighU = simulateSftDynamics('full-ft', 5, 0.6);
    const loraLowRank = simulateSftDynamics('lora-low-rank', 5, 0.1);

    expect(fullHighU.finalHallucinationRate).toBeGreaterThan(fullLowU.finalHallucinationRate + 10);
    expect(loraLowRank.finalGeneralRetention).toBeGreaterThan(fullLowU.finalGeneralRetention);
    expect(fullLowU.finalTargetSkill).toBeGreaterThan(loraLowRank.finalTargetSkill);
  });
});
