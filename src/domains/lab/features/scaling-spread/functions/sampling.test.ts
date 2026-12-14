import { describe, expect, it } from 'vitest';
import { standardDeviation } from '../../../shared/math/random';
import { softmax } from '../../../shared/math/softmax';
import {
  DK_OPTIONS,
  INITIAL_SEED,
  KEY_COUNT,
  PAPER_DK,
  SAMPLE_COUNT,
  TRIAL_COUNT,
} from '../definitions/sampling';
import { averageTopWeight, histogram, sampleDotProducts, sampleOneQuery } from './sampling';

describe('点积的标准差随 √dₖ 增长', () => {
  it('dₖ = 64 时，不缩放的标准差约为 8，缩放后约为 1', () => {
    const raw = sampleDotProducts(PAPER_DK, SAMPLE_COUNT, INITIAL_SEED, false);
    const scaled = sampleDotProducts(PAPER_DK, SAMPLE_COUNT, INITIAL_SEED, true);
    expect(Math.abs(standardDeviation(raw) - 8)).toBeLessThan(0.4);
    expect(Math.abs(standardDeviation(scaled) - 1)).toBeLessThan(0.05);
  });

  it('dₖ = 64 时，约三分之二的点积落在 ±8 之内（正文说“大约三分之二”）', () => {
    const raw = sampleDotProducts(PAPER_DK, SAMPLE_COUNT, INITIAL_SEED, false);
    const inside = raw.filter((v) => Math.abs(v) < 8).length / raw.length;
    expect(inside).toBeGreaterThan(0.64);
    expect(inside).toBeLessThan(0.72);
  });

  it('维度翻 4 倍，标准差约翻 2 倍', () => {
    const sd = (dk: number) =>
      standardDeviation(sampleDotProducts(dk, SAMPLE_COUNT, INITIAL_SEED, false));
    expect(sd(256) / sd(64)).toBeGreaterThan(1.8);
    expect(sd(256) / sd(64)).toBeLessThan(2.2);
  });

  it('不缩放时，dₖ 越大，softmax 越接近只选一个；缩放后不随 dₖ 变化', () => {
    const top = (dk: number, scaled: boolean) =>
      averageTopWeight(dk, KEY_COUNT, TRIAL_COUNT, INITIAL_SEED, scaled);
    const raw = DK_OPTIONS.map((dk) => top(dk, false));
    // 平均下来，最大权重随 dₖ 单调上升，dₖ = 512 时超过 90%
    raw.forEach((value, i) => i > 0 && expect(value).toBeGreaterThan(raw[i - 1] ?? 1));
    expect(raw.at(-1)).toBeGreaterThan(0.9);
    // 缩放后，无论 dₖ 多大，都和 dₖ = 1 时差不多（8 个键平均分是 12.5%）
    DK_OPTIONS.forEach((dk) => {
      expect(top(dk, true)).toBeGreaterThan(0.25);
      expect(top(dk, true)).toBeLessThan(0.45);
    });
  });

  it('默认那次抽样：dₖ = 64 时，不缩放的最大权重远大于缩放后', () => {
    const top = (scaled: boolean) =>
      Math.max(...softmax(sampleOneQuery(PAPER_DK, KEY_COUNT, INITIAL_SEED, scaled)));
    expect(top(false)).toBeGreaterThan(0.9);
    expect(top(true)).toBeLessThan(0.5);
  });

  it('同一个种子画出同一张图（构建期和浏览器里必须一致）', () => {
    expect(sampleDotProducts(16, 50, 9, false)).toEqual(sampleDotProducts(16, 50, 9, false));
  });
});

describe('直方图', () => {
  it('范围内的值按格计数，范围外的单独计数', () => {
    expect(histogram([-100, -1, 0, 0.5, 3, 4, 100], 4, 2)).toEqual({
      counts: [0, 1, 2, 1],
      outside: 3,
    });
  });
});

describe('softmax 饱和时几乎不再响应分数的变化', () => {
  // 正文的手算例子：把第一个分数加 0.1，看它的权重变了多少
  const first = (a: number, b: number) => softmax([a, b])[0] ?? NaN;

  it('分数 (0, 1)：权重从 26.9% 变成 28.9%', () => {
    expect(Number((first(0, 1) * 100).toFixed(1))).toBe(26.9);
    expect(Number((first(0.1, 1) * 100).toFixed(1))).toBe(28.9);
  });

  it('分数 (0, 8)：权重从 0.034% 变成 0.037%，变化小了约 570 倍', () => {
    expect(Number((first(0, 8) * 100).toFixed(3))).toBe(0.034);
    expect(Number((first(0.1, 8) * 100).toFixed(3))).toBe(0.037);
    // 正文：“第一行变了 2 个百分点，第二行只变了约 0.0035 个百分点”
    expect(Number(((first(0.1, 1) - first(0, 1)) * 100).toFixed(1))).toBe(2);
    expect(Number(((first(0.1, 8) - first(0, 8)) * 100).toFixed(4))).toBe(0.0035);
    const ratio = (first(0.1, 1) - first(0, 1)) / (first(0.1, 8) - first(0, 8));
    expect(Math.round(ratio / 10) * 10).toBe(570);
  });
});
