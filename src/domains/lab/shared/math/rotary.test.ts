import { describe, expect, it } from 'vitest';
import { dot, norm } from './linear-algebra';
import { angularSpeed } from './positional-encoding';
import { seededUniform } from './random';
import {
  alignedScoreRatio,
  applyRotary,
  normalizeAngle,
  rotaryScore,
  rotarySpeeds,
  rotatePair,
} from './rotary';

const randomVector = (next: () => number, d: number) =>
  Array.from({ length: d }, () => next() * 2 - 1);

describe('平面上的旋转', () => {
  it('逆时针转：(1, 0) 转 90° 到 (0, 1)', () => {
    const [x, y] = rotatePair([1, 0], Math.PI / 2);
    expect(x).toBeCloseTo(0, 12);
    expect(y).toBeCloseTo(1, 12);
  });

  it('转动不改变长度，两个向量一起转同样的角度，点积不变', () => {
    const a: [number, number] = [2, 1];
    const b: [number, number] = [-0.5, 1.5];
    for (const angle of [0.3, 1, 2.5, -4]) {
      expect(norm(rotatePair(a, angle))).toBeCloseTo(norm(a), 12);
      expect(dot(rotatePair(a, angle), rotatePair(b, angle))).toBeCloseTo(dot(a, b), 12);
    }
  });
});

describe('旋转位置编码', () => {
  it('每对维度的转速就是正弦位置编码里同一根指针的转速', () => {
    const speeds = rotarySpeeds(128);
    expect(speeds).toHaveLength(64);
    speeds.forEach((theta, i) => expect(theta).toBe(angularSpeed(i, 128)));
  });

  it('分数只取决于相隔几步：两个位置一起往后挪，分数不变', () => {
    const next = seededUniform(33);
    const speeds = rotarySpeeds(16);
    const q = randomVector(next, 16);
    const k = randomVector(next, 16);
    for (const [m, n] of [
      [7, 3],
      [12, 1],
      [40, 40],
    ] as const) {
      const base = rotaryScore(q, m, k, n, speeds);
      for (const shift of [1, 9, 500]) {
        expect(rotaryScore(q, m + shift, k, n + shift, speeds)).toBeCloseTo(base, 9);
      }
    }
  });

  it('只转不拉伸：转过之后向量长度不变', () => {
    const next = seededUniform(7);
    const speeds = rotarySpeeds(8);
    const v = randomVector(next, 8);
    expect(norm(applyRotary(v, 123, speeds))).toBeCloseTo(norm(v), 12);
  });

  it('位置 0 不转', () => {
    expect(applyRotary([1, 2, 3, 4], 0, rotarySpeeds(4))).toEqual([1, 2, 3, 4]);
  });

  it('维数和转速个数对不上时报错', () => {
    expect(() => applyRotary([1, 2, 3], 1, rotarySpeeds(4))).toThrow();
    expect(() => rotarySpeeds(7)).toThrow();
  });
});

describe('方向相同的查询和键，分数随距离变小', () => {
  const speeds = rotarySpeeds(128);

  it('相隔 0 步时是 1 倍；乘以 d / √d 就是 Xiong 等人图中的纵轴，最大值约 11.3', () => {
    expect(alignedScoreRatio(0, speeds)).toBe(1);
    expect(alignedScoreRatio(0, speeds) * Math.sqrt(128)).toBeCloseTo(11.31, 2);
  });

  it('和逐对算出来的点积一致', () => {
    const ones = Array.from({ length: 128 }, () => 1);
    for (const distance of [5, 300, 7000]) {
      expect(rotaryScore(ones, distance, ones, 0, speeds) / 128).toBeCloseTo(
        alignedScoreRatio(distance, speeds),
        9,
      );
    }
  });
});

describe('角度化到一圈之内', () => {
  it('落在 [0, 2π)', () => {
    expect(normalizeAngle(2 * Math.PI + 1)).toBeCloseTo(1, 12);
    expect(normalizeAngle(-1)).toBeCloseTo(2 * Math.PI - 1, 12);
    expect(normalizeAngle(0)).toBe(0);
  });
});
