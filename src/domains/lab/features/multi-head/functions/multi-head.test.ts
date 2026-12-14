import { describe, expect, it } from 'vitest';
import { WORDS } from '../../../shared/toy-sentence/toy-sentence';
import { toyHeadRows, toyMergedRow } from './multi-head';

// 正文“一个头只能有一种看法”里的数字都由这里复算
const EAT = WORDS.indexOf('吃');
const pct = (values: readonly number[]) => values.map((w) => Number((w * 100).toFixed(1)));
const round2 = (values: readonly number[]) => values.map((v) => Number(v.toFixed(2)));

describe('两个头各算各的', () => {
  const [object, subject] = toyHeadRows(EAT);

  it('头 1：“吃”的查询 (0, 2, 0)，权重集中在“苹果”', () => {
    expect(object?.query).toEqual([0, 2, 0]);
    expect(object?.scores).toEqual([0, 0, 1, 4]);
    expect(pct(object?.weights ?? [])).toEqual([7.2, 7.2, 12.9, 72.7]);
    expect(round2(object?.output ?? [])).toEqual([0.4, 1.52, 0.17]);
  });

  it('头 2：“吃”的查询 (0, 0, 2)，权重集中在“我”', () => {
    expect(subject?.query).toEqual([0, 0, 2]);
    expect(subject?.scores.map((s) => Number(s.toFixed(2)))).toEqual([4, 0.6, 0, 0]);
    expect(pct(subject?.weights ?? [])).toEqual([74.7, 10.5, 7.4, 7.4]);
    expect(round2(subject?.output ?? [])).toEqual([0.36, 0.19, 1.53]);
  });

  it('名词“苹果”在两个头里的查询都是零向量，只能平均分', () => {
    for (const head of toyHeadRows(WORDS.indexOf('苹果'))) {
      expect(head.query).toEqual([0, 0, 0]);
      expect(pct(head.weights)).toEqual([25, 25, 25, 25]);
    }
  });
});

describe('拼成一个大头', () => {
  const merged = toyMergedRow(EAT);
  const heads = toyHeadRows(EAT);

  it('大头的分数正好是两个头的分数之和', () => {
    const sum = (heads[0]?.scores ?? []).map((s, j) => s + (heads[1]?.scores[j] ?? NaN));
    expect(merged.dk).toBe(6);
    merged.scores.forEach((s, j) => expect(s).toBeCloseTo(sum[j] ?? NaN, 12));
  });

  it('只有一组权重：“我”和“苹果”各占 39.3%，输出是两者的平均', () => {
    expect(pct(merged.weights)).toEqual([39.3, 9.8, 11.6, 39.3]);
    expect(round2(merged.output)).toEqual([0.43, 0.84, 0.82, 0.43, 0.84, 0.82]);
  });
});
