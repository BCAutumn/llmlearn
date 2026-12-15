import { describe, expect, it } from 'vitest';
import { attentionSteps } from '../../../shared/math/scaled-attention';
import { W_K, W_Q, W_V, X } from '../../../shared/toy-sentence/toy-sentence';
import { kindView } from './attention-kinds';

const pct = (ratio: number | undefined) => Math.round((ratio ?? Number.NaN) * 1000) / 10;

describe('三种注意力（正文和图注引用的数）', () => {
  it('编码器自注意力和 2.5 节的权重矩阵完全相同：原文沿用了那四个向量', () => {
    expect(kindView('encoder').weights).toEqual(attentionSteps(X, W_Q, W_K, W_V).weights);
  });

  it('解码器自注意力加掩码后，右上三角是 −∞，权重是 0', () => {
    const view = kindView('decoder');
    view.masked.forEach((row, i) =>
      row.forEach((s, j) => {
        expect(s === Number.NEGATIVE_INFINITY).toBe(j > i);
        if (j > i) expect(view.weights[i]?.[j]).toBe(0);
      }),
    );
    // <s> 只能看自己
    expect(view.weights[0]).toEqual([1, 0, 0, 0, 0]);
  });

  it('加掩码时，“吃”这一行只能看前四个词，给自己 37.3%', () => {
    expect(pct(kindView('decoder').weights[3]?.[3])).toBe(37.3);
  });

  it('不加掩码时，“吃”这一行把 67.8% 的权重给了“苹果”，正是它要预测的词', () => {
    expect(pct(kindView('decoder', false).weights[3]?.[4])).toBe(67.8);
  });

  it('不加掩码时，“我”这一行分给“爱”43.5%，“爱”正是它要预测的词', () => {
    expect(pct(kindView('decoder', false).weights[1]?.[2])).toBe(43.5);
  });

  it('最后一个位置后面没有词，加不加掩码都一样', () => {
    expect(kindView('decoder').weights[4]).toEqual(kindView('decoder', false).weights[4]);
  });

  it('交叉注意力是 5 × 4，<s> 这一行把 84.6% 的权重给了 I', () => {
    const view = kindView('cross');
    expect(view.weights.length).toBe(5);
    expect(view.weights[0]?.length).toBe(4);
    expect(pct(view.weights[0]?.[0])).toBe(84.6);
  });
});
