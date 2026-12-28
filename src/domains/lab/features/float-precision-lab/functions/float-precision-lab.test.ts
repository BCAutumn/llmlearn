import { describe, expect, it } from 'vitest';
import {
  evaluateAllFormats,
  evaluateLossScaling,
  FLOAT_TEST_CASES,
  runSwampingComparison,
  statusLabel,
} from './float-precision-lab';

describe('float-precision-lab 逻辑', () => {
  it('70,000 时 FP16 上溢而 BF16 正常，1.002 时 BF16 标记为增量被吞噬', () => {
    const res70k = evaluateAllFormats(70_000);
    const bf16 = res70k.find((r) => r.format.key === 'bf16');
    const fp16 = res70k.find((r) => r.format.key === 'fp16');
    expect(bf16?.status).toBe('normal');
    expect(fp16?.status).toBe('overflow');

    const res1002 = evaluateAllFormats(FLOAT_TEST_CASES[0].value);
    const bf16Small = res1002.find((r) => r.format.key === 'bf16');
    expect(bf16Small).toBeDefined();
    if (bf16Small) expect(statusLabel(bf16Small, 1.002)).toBe('增量被吞噬');
  });

  it('步长低于 0.0039 时纯 BF16 停滞，步长 0.005 时恢复更新', () => {
    expect(runSwampingComparison(0.002).bf16Stalled).toBe(true);
    expect(runSwampingComparison(0.005).bf16Stalled).toBe(false);
  });

  it('FP16 损失缩放：S=1 下溢归零，S=8192 命中安全窗口，S=32768 大梯度爆表溢出', () => {
    const underflow = evaluateLossScaling(-8, 0);
    expect(underflow.verdict).toBe('underflow');
    expect(underflow.recoveredTiny).toBe(0);

    const sweet = evaluateLossScaling(-8, 13);
    expect(sweet.verdict).toBe('sweet-spot');
    expect(sweet.relativeErrorPct).not.toBeNull();
    expect(sweet.relativeErrorPct ?? 100).toBeLessThan(0.1);

    const overflow = evaluateLossScaling(-8, 15);
    expect(overflow.verdict).toBe('overflow');
    expect(overflow.recoveredTiny).toBeNull();
  });
});
