import { describe, expect, it } from 'vitest';
import { WORDS } from '../../../shared/toy-sentence/toy-sentence';
import { isSymmetric, scoreTable } from './qkv-scores';

// 2.4 节正文里的数字都来自这里，改了数据要同步改正文
const percents = (values: readonly number[]) => values.map((v) => Number((v * 100).toFixed(1)));
const EAT = WORDS.indexOf('吃');
const APPLE = WORDS.indexOf('苹果');
const I = WORDS.indexOf('我');

describe('直接拿词向量打分', () => {
  const table = scoreTable('x');

  it('“吃”这一行的分数是 (0, 4, 4.25, 1)，权重约 0.8%、42.5%、54.6%、2.1%', () => {
    expect(table.scores[EAT]).toEqual([0, 4, 4.25, 1]);
    expect(percents(table.weights[EAT] ?? [])).toEqual([0.8, 42.5, 54.6, 2.1]);
  });

  it('打分矩阵是对称的：“吃”给“苹果”和“苹果”给“吃”都是 1 分', () => {
    expect(isSymmetric(table.scores)).toBe(true);
    expect(table.scores[EAT]?.[APPLE]).toBe(1);
    expect(table.scores[APPLE]?.[EAT]).toBe(1);
  });

  it('每个词给自己的分都是这一行里最高的', () => {
    table.scores.forEach((row, i) => {
      const max = Math.max(...row);
      expect(row[i]).toBe(max);
      expect(row.filter((s) => s === max)).toHaveLength(1);
    });
  });
});

describe('用查询和键打分', () => {
  const table = scoreTable('qk');

  it('“吃”的查询是 (0, 2, 0)，分数 (0, 0, 1, 4)，权重约 1.7%、1.7%、4.6%、92.0%', () => {
    expect(table.queries[EAT]).toEqual([0, 2, 0]);
    expect(table.scores[EAT]).toEqual([0, 0, 1, 4]);
    expect(percents(table.weights[EAT] ?? [])).toEqual([1.7, 1.7, 4.6, 92.0]);
  });

  it('不再对称：“吃”给“苹果”4 分，“苹果”给“吃”0 分', () => {
    expect(isSymmetric(table.scores)).toBe(false);
    expect(table.scores[EAT]?.[APPLE]).toBe(4);
    expect(table.scores[APPLE]?.[EAT]).toBe(0);
  });

  it('“我”的查询是 (2, 0, 0)，权重几乎平分给两个动词', () => {
    expect(table.queries[I]).toEqual([2, 0, 0]);
    expect(percents(table.weights[I] ?? [])).toEqual([0.9, 49.1, 49.1, 0.9]);
  });

  it('“苹果”的查询是零向量，四个分数相同，权重平均分配', () => {
    expect(table.queries[APPLE]).toEqual([0, 0, 0]);
    expect(percents(table.weights[APPLE] ?? [])).toEqual([25, 25, 25, 25]);
  });
});
