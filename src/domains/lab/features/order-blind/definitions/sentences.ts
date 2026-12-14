/**
 * “狗咬人”实验的设置：三个词、每个词 4 维。词向量和三个投影矩阵都是随机生成的示意数值，
 * 保留一位小数，方便读者看清。用固定种子生成，构建期和浏览器里得到同一组数。
 */
import type { Matrix } from '../../../shared/math/linear-algebra';
import { seededNormal } from '../../../shared/math/random';

export const WORDS = ['狗', '咬', '人'] as const;
export type Word = (typeof WORDS)[number];

export const D_MODEL = 4;

const randomMatrix = (rows: number, cols: number, seed: number): number[][] => {
  const normal = seededNormal(seed);
  return Array.from({ length: rows }, () =>
    Array.from({ length: cols }, () => Math.round(normal() * 8) / 10),
  );
};

/** 每个词查表得到的向量，与它在句子里的位置无关。 */
export const EMBEDDING: Readonly<Record<Word, readonly number[]>> = (() => {
  const rows = randomMatrix(WORDS.length, D_MODEL, 11);
  return { 狗: rows[0] ?? [], 咬: rows[1] ?? [], 人: rows[2] ?? [] };
})();

export const W_Q: Matrix = randomMatrix(D_MODEL, D_MODEL, 23);
export const W_K: Matrix = randomMatrix(D_MODEL, D_MODEL, 37);
export const W_V: Matrix = randomMatrix(D_MODEL, D_MODEL, 41);

/** 句子 A 固定为“狗咬人”，句子 B 可以换成其余五种词序。 */
export const BASE_ORDER: readonly Word[] = ['狗', '咬', '人'];
export const OTHER_ORDERS: readonly (readonly Word[])[] = [
  ['人', '咬', '狗'],
  ['咬', '狗', '人'],
  ['咬', '人', '狗'],
  ['狗', '人', '咬'],
  ['人', '狗', '咬'],
];
