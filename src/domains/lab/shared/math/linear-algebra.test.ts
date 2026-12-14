import { describe, expect, it } from 'vitest';
import { concatColumns, dot, matmul, oneHot } from './linear-algebra';

describe('独热向量与查表', () => {
  // 正文“查表也是一次矩阵乘法”里手算的例子：4 个词元、3 维，查编号 3
  const E = [
    [0.2, -1.0, 0.5],
    [0.9, 0.1, -0.3],
    [-0.4, 0.7, 0.8],
    [0.0, 0.6, -0.2],
  ];

  it('独热向量乘嵌入矩阵，结果是 (−0.4, 0.7, 0.8)，即第 3 行', () => {
    expect(matmul([oneHot(3, 4)], E)).toEqual([[-0.4, 0.7, 0.8]]);
  });

  it('任意两个不同的独热向量点积为 0：谁也不比谁更“近”', () => {
    for (let a = 1; a <= 4; a += 1) {
      for (let b = 1; b <= 4; b += 1) {
        expect(dot(oneHot(a, 4), oneHot(b, 4))).toBe(a === b ? 1 : 0);
      }
    }
  });

  it('位置超出范围时报错，而不是悄悄返回全零向量', () => {
    expect(() => oneHot(0, 4)).toThrow();
    expect(() => oneHot(5, 4)).toThrow();
  });
});

describe('左右拼接', () => {
  it('每一行接在一起，行数不变、列数相加', () => {
    expect(
      concatColumns(
        [[1], [2]],
        [
          [3, 4],
          [5, 6],
        ],
      ),
    ).toEqual([
      [1, 3, 4],
      [2, 5, 6],
    ]);
  });

  it('行数不同时报错', () => {
    expect(() => concatColumns([[1]], [[1], [2]])).toThrow();
  });
});
