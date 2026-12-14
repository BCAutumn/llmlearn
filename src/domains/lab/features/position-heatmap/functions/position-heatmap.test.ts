import { describe, expect, it } from 'vitest';
import { cellInfo, D_MODEL, POSITIONS, TABLE, TRACKED_POINTERS } from './position-heatmap';

describe('位置编码热力图', () => {
  it('表的尺寸是 50 个位置 × 64 维', () => {
    expect(TABLE).toHaveLength(POSITIONS);
    expect(TABLE.every((row) => row.length === D_MODEL)).toBe(true);
  });

  it('跟踪的 4 根指针转速是 1、0.1、0.01、0.001', () => {
    expect(TRACKED_POINTERS.map((i) => cellInfo(0, 2 * i).speed)).toEqual([
      1,
      expect.closeTo(0.1, 12),
      expect.closeTo(0.01, 12),
      expect.closeTo(0.001, 12),
    ]);
  });

  it('偶数列是 sin，奇数列是 cos，同属一根指针', () => {
    const sin = cellInfo(12, 4);
    const cos = cellInfo(12, 5);
    expect(sin.kind).toBe('sin');
    expect(cos.kind).toBe('cos');
    expect(sin.pointer).toBe(2);
    expect(cos.pointer).toBe(2);
    expect(sin.value).toBeCloseTo(Math.sin(12 * sin.speed), 12);
    expect(cos.value).toBeCloseTo(Math.cos(12 * cos.speed), 12);
  });

  it('最右边的指针在 50 个位置里几乎不动：sin 列接近 0，cos 列接近 1', () => {
    const last = cellInfo(POSITIONS - 1, D_MODEL - 2);
    expect(Math.abs(last.value)).toBeLessThan(0.01);
    expect(cellInfo(POSITIONS - 1, D_MODEL - 1).value).toBeGreaterThan(0.9999);
  });

  it('最左边的指针转一圈约 6.28 个位置，50 个位置里转了将近 8 圈', () => {
    expect(cellInfo(0, 0).wavelength).toBeCloseTo(2 * Math.PI, 12);
    expect((POSITIONS - 1) / cellInfo(0, 0).wavelength).toBeCloseTo(7.8, 1);
  });
});
