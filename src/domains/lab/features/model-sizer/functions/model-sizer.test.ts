import { describe, expect, it } from 'vitest';
import { describeEstimate, estimateModelSize } from './model-sizer';

describe('自定义稠密模型参数估算器', () => {
  it('经典 MHA + 4d 下非嵌入参数紧贴 12 L d²', () => {
    const res = estimateModelSize({
      layers: 32,
      dModel: 4096,
      vocabSize: 50_257,
      style: 'classic',
      tied: true,
      precision: 'bf16',
    });
    const nonEmbed = res.parts.attention + res.parts.ffn;
    expect(nonEmbed).toBe(res.parts.approx12Ld2);
  });

  it('宽度 d 翻倍带来的参数增幅远高于层数 L 翻倍', () => {
    const res = estimateModelSize({
      layers: 32,
      dModel: 4096,
      vocabSize: 128_256,
      style: 'modern',
      tied: false,
      precision: 'bf16',
    });
    const layerRatio = res.doubledLayersTotal / res.parts.total;
    const widthRatio = res.doubledWidthTotal / res.parts.total;
    expect(layerRatio).toBeGreaterThan(1.7);
    expect(layerRatio).toBeLessThan(2.0);
    expect(widthRatio).toBeGreaterThan(3.3);
    expect(widthRatio).toBeLessThan(4.0);
    expect(
      describeEstimate(
        {
          layers: 32,
          dModel: 4096,
          vocabSize: 128_256,
          style: 'modern',
          tied: false,
          precision: 'bf16',
        },
        res,
      ),
    ).toContain('翻倍');
  });

  it('INT4 显存正好是 BF16 的四分之一', () => {
    const bf16 = estimateModelSize({
      layers: 80,
      dModel: 8192,
      vocabSize: 128_256,
      style: 'modern',
      tied: false,
      precision: 'bf16',
    });
    const int4 = estimateModelSize({
      layers: 80,
      dModel: 8192,
      vocabSize: 128_256,
      style: 'modern',
      tied: false,
      precision: 'int4',
    });
    expect(int4.memoryGiB).toBeCloseTo(bf16.memoryGiB / 4, 10);
  });
});
