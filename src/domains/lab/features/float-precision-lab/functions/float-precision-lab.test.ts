import { describe, expect, it } from 'vitest';
import {
  evaluateAllFormats,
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
});
