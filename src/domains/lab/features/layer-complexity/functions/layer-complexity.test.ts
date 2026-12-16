import { describe, expect, it } from 'vitest';
import {
  attentionToRecurrentRatio,
  layerCost,
  longestPath,
  sequentialSteps,
} from './layer-complexity';

describe('论文表 1 的式子（正文和图里引用的数）', () => {
  it('投影：n × d 乘 d × d 的矩阵乘法要 n·d² 次乘法，四次和循环层同一量级', () => {
    const n = 64;
    const d = 512;
    expect(4 * n * d * d).toBe(4 * layerCost('recurrent', n, d));
  });

  it('n = 64、d = 512：自注意力约 2.1 × 10⁶，循环层约 1.7 × 10⁷，卷积层约 5.0 × 10⁷', () => {
    expect(layerCost('self-attention', 64, 512)).toBe(2_097_152);
    expect(layerCost('recurrent', 64, 512)).toBe(16_777_216);
    expect(layerCost('convolutional', 64, 512)).toBe(50_331_648);
  });

  it('自注意力 ÷ 循环层 = n/d：n = 64、d = 512 时是 1/8，n = d 时相等，n = 4096 时是 8 倍', () => {
    expect(attentionToRecurrentRatio(64, 512)).toBe(1 / 8);
    expect(attentionToRecurrentRatio(512, 512)).toBe(1);
    expect(attentionToRecurrentRatio(4096, 512)).toBe(8);
    // 自测题：n = 2048、d = 512
    expect(attentionToRecurrentRatio(2048, 512)).toBe(4);
  });

  it('卷积层是循环层的 k 倍', () => {
    expect(layerCost('convolutional', 100, 256) / layerCost('recurrent', 100, 256)).toBe(3);
  });

  it('依次完成的步数：循环层 n 步，其余 1 步', () => {
    expect(sequentialSteps('recurrent', 64)).toBe(64);
    expect(sequentialSteps('self-attention', 64)).toBe(1);
    expect(sequentialSteps('convolutional', 64)).toBe(1);
  });

  it('最长路径：自注意力 1；循环层 n − 1；k = 3 的扩张卷积 ⌈log₃ n⌉', () => {
    expect(longestPath('self-attention', 4096)).toBe(1);
    expect(longestPath('recurrent', 64)).toBe(63);
    expect(longestPath('convolutional', 64)).toBe(4);
    expect(longestPath('convolutional', 81)).toBe(4);
    expect(longestPath('convolutional', 82)).toBe(5);
    expect(longestPath('convolutional', 9)).toBe(2);
  });
});
