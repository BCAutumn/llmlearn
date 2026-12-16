import { describe, expect, it } from 'vitest';
import {
  attentionToRecurrentRatio,
  describeComparison,
  KERNEL_WIDTH,
  layerCost,
  longestPath,
  sequentialSteps,
} from './layer-complexity';

describe('论文表 1 的式子（正文和图里引用的数）', () => {
  it('投影：n × d 乘 d × d，结果有 n·d 个数，每个是 d 项乘积之和；四次投影是循环层的 4 倍，表 1 没算这一项', () => {
    const n = 64;
    const d = 512;
    const oneProjection = n * d * d;
    expect((4 * oneProjection) / layerCost('recurrent', n, d)).toBe(4);
    // n = 64、d = 512 时，投影比表 1 里自注意力那一项（n²·d）还大 32 倍
    expect((4 * oneProjection) / layerCost('self-attention', n, d)).toBe(32);
  });

  it('自测题：d 不变，n 从 512 变成 2048，自注意力变成 16 倍，循环层变成 4 倍', () => {
    const d = 512;
    expect(layerCost('self-attention', 2048, d) / layerCost('self-attention', 512, d)).toBe(16);
    expect(layerCost('recurrent', 2048, d) / layerCost('recurrent', 512, d)).toBe(4);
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

  it('k = 3 的扩张卷积叠一到四层，每个位置能看到 3、9、27、81 个位置', () => {
    const reach = [1, 2, 3, 4].map((layers) => KERNEL_WIDTH ** layers);
    expect(reach).toEqual([3, 9, 27, 81]);
    // 能看到 3^L 个位置：这么长的句子叠 L 层就够，再多一个词就要多叠一层
    reach.forEach((positions, i) => {
      expect(longestPath('convolutional', positions)).toBe(i + 1);
      expect(longestPath('convolutional', positions + 1)).toBe(i + 2);
    });
  });
});

describe('读数', () => {
  it('n = 64、d = 512：自注意力只有循环层的 1/8', () => {
    expect(describeComparison(64, 512)).toContain(
      'n 比 d 小，自注意力这一项只有循环层的 n/d = 1/8',
    );
  });

  it('n = d 时一样大；n = 4096 时是 8 倍，循环层要传 4095 次', () => {
    expect(describeComparison(512, 512)).toContain('一样大');
    const long = describeComparison(4096, 512);
    expect(long).toContain('n/d = 8 倍');
    expect(long).toContain('传 4095 次');
  });
});
