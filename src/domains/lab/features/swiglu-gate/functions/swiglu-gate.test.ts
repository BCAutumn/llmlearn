import { describe, expect, it } from 'vitest';
import { activationCurves, describeGate, evaluateGate, FFN_BUDGET_ROWS } from './swiglu-gate';

describe('SwiGLU 门控与参数预算', () => {
  it('Swish 与 ReLU 曲线覆盖 [-4, 4] 且点数匹配', () => {
    const { swishPoints, reluPoints } = activationCurves(41);
    expect(swishPoints.length).toBe(41);
    expect(reluPoints.length).toBe(41);
    expect(swishPoints[0]?.x).toBe(-4);
    expect(swishPoints[40]?.x).toBe(4);
  });

  it('门控乘积等于 Swish(gateInput) × valueInput', () => {
    const s = evaluateGate(1.5, 2.0);
    expect(s.gatedOutput).toBeCloseTo(s.swishVal * 2.0, 10);
    expect(s.reluVal).toBe(1.5);
    expect(describeGate(s)).toContain('门打开到');
  });

  it('负门控输入时 Swish 仍平滑且给出对应读数', () => {
    const nearNeg = evaluateGate(-1.0, 2.0);
    expect(nearNeg.reluVal).toBe(0);
    expect(nearNeg.swishVal).toBeLessThan(0);
    expect(describeGate(nearNeg)).toContain('ReLU 直接截成 0');

    const farNeg = evaluateGate(-3.5, 2.0);
    expect(Math.abs(farNeg.swishVal)).toBeLessThan(0.15);
    expect(describeGate(farNeg)).toContain('几乎完全关掉');
  });

  it('3 矩阵缩宽 2/3 与 2 矩阵 4d 参数量完全对齐（8d²）', () => {
    const relu = FFN_BUDGET_ROWS.find((r) => r.key === 'relu-4d');
    const swigluMatched = FFN_BUDGET_ROWS.find((r) => r.key === 'swiglu-83d');
    expect(relu?.coeff).toBe(8);
    expect(swigluMatched?.coeff).toBe(8);
  });
});
