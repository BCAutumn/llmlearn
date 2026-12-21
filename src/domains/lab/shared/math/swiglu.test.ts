import { describe, expect, it } from 'vitest';
import { llamaSwigluWidth, sigmoid, swigluSteps, swish } from './swiglu';

describe('SwiGLU 数学函数', () => {
  it('Swish 在 0 点为 0、正数趋近 y = x、负半轴在约 −1.28 处有微小负谷', () => {
    expect(sigmoid(0)).toBeCloseTo(0.5, 10);
    expect(swish(0)).toBeCloseTo(0, 10);
    expect(swish(10)).toBeCloseTo(10, 3);
    expect(swish(-10)).toBeCloseTo(0, 3);
    // Swish 在 z ≈ -1.2785 处取最小值约 -0.2785
    expect(swish(-1.2785)).toBeCloseTo(-0.2785, 3);
    expect(swish(-1.2785)).toBeLessThan(swish(-0.5));
    expect(swish(-1.2785)).toBeLessThan(swish(-2.5));
  });

  it('单步前向与手算一致', () => {
    const steps = swigluSteps([1, 2], {
      wGate: [
        [1, 0],
        [0, -1],
      ],
      wUp: [
        [2, 1],
        [0, 1],
      ],
      wDown: [[1], [1]],
    });
    expect(steps.gateLinear).toEqual([1, -2]);
    expect(steps.upLinear).toEqual([2, 3]);
    expect(steps.gateActivated[0]).toBeCloseTo(swish(1), 10);
    expect(steps.gateActivated[1]).toBeCloseTo(swish(-2), 10);
    expect(steps.gated[0]).toBeCloseTo(swish(1) * 2, 10);
    expect(steps.gated[1]).toBeCloseTo(swish(-2) * 3, 10);
    expect(steps.output[0]).toBeCloseTo(swish(1) * 2 + swish(-2) * 3, 10);
  });

  it('能复现 LLaMA 7B 与 Llama 3 8B/70B 的 SwiGLU 中间层宽度', () => {
    // LLaMA 7B: d=4096, 8/3*4096 = 10922 -> 向上取整到 256 倍数 = 11008
    expect(llamaSwigluWidth(4096, 256, 1)).toBe(11008);
    // Llama 3 8B: d=4096, multiplier=1.3, multipleOf=1024 -> 14336
    expect(llamaSwigluWidth(4096, 1024, 1.3)).toBe(14336);
    // Llama 3 70B: d=8192, multiplier=1.3, multipleOf=1024 -> 28672
    expect(llamaSwigluWidth(8192, 1024, 1.3)).toBe(28672);
  });
});
