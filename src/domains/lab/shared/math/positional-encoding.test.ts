import { describe, expect, it } from 'vitest';
import { norm } from './linear-algebra';
import { angularSpeed, positionalEncoding, wavelength } from './positional-encoding';

// 2.6 节正文里的数字都由这里复算
const round2 = (values: readonly number[]) => values.map((v) => Number(v.toFixed(2)) + 0);
const distance = (a: readonly number[], b: readonly number[]) =>
  norm(a.map((v, i) => v - (b[i] ?? NaN)));

describe('d_model = 8 的小例子：4 根指针', () => {
  it('转速依次是 1、0.1、0.01、0.001 弧度每步', () => {
    [1, 0.1, 0.01, 0.001].forEach((omega, i) => expect(angularSpeed(i, 8)).toBeCloseTo(omega, 12));
  });

  it('正文表格里位置 0、1、2、44 的编码', () => {
    expect(round2(positionalEncoding(0, 8))).toEqual([0, 1, 0, 1, 0, 1, 0, 1]);
    expect(round2(positionalEncoding(1, 8))).toEqual([0.84, 0.54, 0.1, 1, 0.01, 1, 0, 1]);
    expect(round2(positionalEncoding(2, 8))).toEqual([0.91, -0.42, 0.2, 0.98, 0.02, 1, 0, 1]);
    expect(round2(positionalEncoding(44, 8))).toEqual([0.02, 1, -0.95, -0.31, 0.43, 0.9, 0.04, 1]);
  });

  it('第 0 根指针走 44 步约转 7 圈，几乎回到原处', () => {
    expect(Number((44 / (2 * Math.PI)).toFixed(2))).toBe(7);
  });

  it('每个位置的编码长度都是 2（4 根指针，每根长度为 1）', () => {
    for (let pos = 0; pos < 200; pos += 7) {
      expect(norm(positionalEncoding(pos, 8))).toBeCloseTo(2, 12);
    }
  });

  it('相邻两个位置的距离处处相同，约 0.96', () => {
    const first = distance(positionalEncoding(0, 8), positionalEncoding(1, 8));
    expect(Number(first.toFixed(2))).toBe(0.96);
    for (const pos of [5, 37, 500, 5000]) {
      expect(distance(positionalEncoding(pos, 8), positionalEncoding(pos + 1, 8))).toBeCloseTo(
        first,
        9,
      );
    }
  });

  it('两个位置相距多远只取决于隔了几步，和从哪里开始无关', () => {
    for (const k of [2, 5, 17]) {
      const first = distance(positionalEncoding(0, 8), positionalEncoding(k, 8));
      for (const pos of [3, 41, 999]) {
        expect(distance(positionalEncoding(pos, 8), positionalEncoding(pos + k, 8))).toBeCloseTo(
          first,
          9,
        );
      }
    }
  });

  it('d_model = 512 时每个位置的编码长度都是 16', () => {
    for (const pos of [0, 7, 300]) expect(norm(positionalEncoding(pos, 512))).toBeCloseTo(16, 9);
  });
});

describe('往后挪 k 步，就是每根指针转 k·ω 的角度', () => {
  it('(sin, cos) 乘以只和 k 有关的旋转矩阵，得到 pos + k 的那一对', () => {
    for (const [pos, k] of [
      [0, 3],
      [5, 3],
      [40, 7],
      [123, 1],
    ] as const) {
      for (let i = 0; i < 4; i++) {
        const b = k * angularSpeed(i, 8);
        const [s, c] = positionalEncoding(pos, 8).slice(2 * i, 2 * i + 2);
        const [s2, c2] = positionalEncoding(pos + k, 8).slice(2 * i, 2 * i + 2);
        // 行向量 (s, c) 右乘 [[cos b, −sin b], [sin b, cos b]]
        expect((s ?? NaN) * Math.cos(b) + (c ?? NaN) * Math.sin(b)).toBeCloseTo(s2 ?? NaN, 12);
        expect(-(s ?? NaN) * Math.sin(b) + (c ?? NaN) * Math.cos(b)).toBeCloseTo(c2 ?? NaN, 12);
      }
    }
  });
});

describe('论文的设置', () => {
  it('d_model = 512：最快的指针转一圈 2π 步，最慢的约 6 万步，不超过 10000 × 2π', () => {
    expect(wavelength(0, 512)).toBeCloseTo(2 * Math.PI, 12);
    const slowest = wavelength(255, 512);
    expect(slowest).toBeGreaterThan(60000);
    expect(slowest).toBeLessThan(61000);
    expect(slowest).toBeLessThan(10000 * 2 * Math.PI);
    // 正文：10000 × 2π ≈ 62832
    expect(Math.round(10000 * 2 * Math.PI)).toBe(62832);
  });

  it('d_model = 64 时，第 0、8、16、24 根指针的转速是 1、0.1、0.01、0.001', () => {
    [0, 8, 16, 24].forEach((i, n) => expect(angularSpeed(i, 64)).toBeCloseTo(10 ** -n, 12));
  });

  it('d_model 必须是正偶数，指针编号不能越界', () => {
    expect(() => positionalEncoding(0, 7)).toThrow();
    expect(() => angularSpeed(4, 8)).toThrow();
  });
});
