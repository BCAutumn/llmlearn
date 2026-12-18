import { describe, expect, it } from 'vitest';
import {
  describeMethod,
  describePointer,
  METHODS,
  ntkBase,
  originalSpeed,
  pointerRange,
  POINTERS,
  speedRatio,
  speedRatios,
  TARGETS,
  trainedTurns,
  unseenCount,
  yarnRamp,
  yarnScoreFactor,
} from './context-extension';

const range = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => from + i);

describe('训练长度 2048 时，哪些指针没转满一圈', () => {
  it('第 41 到 63 根，一共 23 根', () => {
    const partial = range(0, POINTERS - 1).filter((i) => 2047 * originalSpeed(i) < 2 * Math.PI);
    expect(partial).toEqual(range(41, 63));
  });

  it('最慢的第 63 根每步约转 0.000115 弧度，转一圈约要 54410 步，训练时只转到约 13.5°', () => {
    expect(originalSpeed(63)).toBeCloseTo(1.1548e-4, 8);
    expect(Math.round((2 * Math.PI) / originalSpeed(63))).toBe(54410);
    expect(((2047 * originalSpeed(63) * 180) / Math.PI).toFixed(1)).toBe('13.5');
  });
});

describe('四种办法', () => {
  it('不改：没转满一圈的 23 根都会转到没见过的角度，目标多长都一样', () => {
    for (const target of TARGETS) expect(unseenCount('extrapolate', target)).toBe(23);
  });

  it('位置插值和 YaRN：没有指针超出', () => {
    for (const target of TARGETS) {
      expect(unseenCount('interpolate', target)).toBe(0);
      expect(unseenCount('yarn', target)).toBe(0);
    }
  });

  it('调大底数：最慢一根和位置插值一样，第 41 到 62 根仍会超出一些', () => {
    for (const target of TARGETS) {
      const scale = target / 2048;
      expect(speedRatio('base', scale, 63)).toBeCloseTo(1 / scale, 12);
      expect(speedRatio('base', scale, 0)).toBe(1);
      const out = range(0, POINTERS - 1).filter(
        (i) => pointerRange('base', target, i).unseen !== undefined,
      );
      expect(out).toEqual(range(41, 62));
    }
  });

  it('调大底数时换成的底数：2 倍约 20221，4 倍约 40890', () => {
    expect(Math.round(ntkBase(2))).toBe(20221);
    expect(Math.round(ntkBase(4))).toBe(40890);
  });

  it('YaRN：训练时转了 32 圈以上的第 0 到 16 根不动，转不满 1 圈的第 41 到 63 根全按位置插值', () => {
    expect(range(0, 16).every((i) => trainedTurns(i) > 32)).toBe(true);
    expect(trainedTurns(17)).toBeLessThan(32);
    expect(range(41, 63).every((i) => trainedTurns(i) < 1)).toBe(true);
    expect(trainedTurns(40)).toBeGreaterThan(1);
    for (const target of TARGETS) {
      const ratios = speedRatios('yarn', target);
      const scale = target / 2048;
      range(0, 16).forEach((i) => expect(ratios[i]).toBe(1));
      range(41, 63).forEach((i) => expect(ratios[i]).toBeCloseTo(1 / scale, 12));
      range(17, 40).forEach((i) => {
        expect(ratios[i]).toBeLessThan(1);
        expect(ratios[i]).toBeGreaterThan(1 / scale);
      });
    }
  });

  it('斜坡在 1 圈和 32 圈处接上', () => {
    expect(yarnRamp(0.5)).toBe(0);
    expect(yarnRamp(1)).toBe(0);
    expect(yarnRamp(16.5)).toBeCloseTo(0.5, 12);
    expect(yarnRamp(32)).toBe(1);
    expect(yarnRamp(100)).toBe(1);
  });

  it('转速只会变慢，不会变快', () => {
    for (const method of METHODS) {
      for (const target of TARGETS) {
        speedRatios(method, target).forEach((r) => {
          expect(r).toBeLessThanOrEqual(1);
          expect(r).toBeGreaterThan(0);
        });
      }
    }
  });
});

describe('读数', () => {
  it('总读数', () => {
    expect(describeMethod('extrapolate', 8192)).toBe(
      '不改，读 8192 个词元：23 根指针要转到训练时没见过的角度（斜线部分）；最快的一根指针每步仍转 1 弧度，相邻词元照样分得清。',
    );
    expect(describeMethod('interpolate', 8192)).toBe(
      '位置插值，读 8192 个词元：没有指针转到训练时没见过的角度；最快的一根指针每步只转 0.250 弧度（原来 1 弧度），相邻词元靠得更近了。',
    );
    expect(describeMethod('base', 8192)).toContain('调大底数（底数从 10000 调到 40890）');
  });

  it('选中一根指针', () => {
    expect(describePointer('extrapolate', 8192, 63)).toBe(
      '第 63 根指针：转一圈要 54410 步。训练时最远隔 2047 步，只转到 14°；转速不变，读到 8192 个词元要转到 54°，其中 40° 训练时没见过。',
    );
    expect(describePointer('interpolate', 8192, 63)).toContain(
      '转速变成原来的 0.250，读到 8192 个词元要转到 14°，都在见过的范围里',
    );
    expect(describePointer('yarn', 8192, 0)).toContain('什么角度都见过；转速不变');
  });
});

describe('YaRN 给打分乘的系数', () => {
  it('不扩展时是 1；s = 16 时约 1.63，大于 1，相当于把温度调低', () => {
    expect(yarnScoreFactor(1)).toBe(1);
    expect(yarnScoreFactor(16).toFixed(2)).toBe('1.63');
  });
});
