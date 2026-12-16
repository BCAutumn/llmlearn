import { describe, expect, it } from 'vitest';
import { formatNumber, formatScientific, superscript } from './format';

describe('数字格式', () => {
  it('负号用真正的减号，−0 显示为 0', () => {
    expect(formatNumber(-1.234, 2)).toBe('−1.23');
    expect(formatNumber(-0.001, 2)).toBe('0.00');
  });

  it('上标数字', () => {
    expect(superscript(18)).toBe('¹⁸');
    expect(superscript(-4)).toBe('⁻⁴');
    expect(superscript(0)).toBe('⁰');
  });

  it('科学记数法', () => {
    expect(formatScientific(3.3e18)).toBe('3.3 × 10¹⁸');
    expect(formatScientific(2_097_152)).toBe('2.1 × 10⁶');
    expect(formatScientific(1.4e-4)).toBe('1.4 × 10⁻⁴');
    expect(formatScientific(-2.5e9, 2)).toBe('−2.50 × 10⁹');
    expect(formatScientific(0)).toBe('0');
  });

  it('尾数进位到 10 时指数加一', () => {
    expect(formatScientific(9.96e18)).toBe('1.0 × 10¹⁹');
    expect(formatScientific(999)).toBe('1.0 × 10³');
  });
});
