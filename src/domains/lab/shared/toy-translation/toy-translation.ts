/**
 * 2.8 节的玩具翻译：把英文 “I love eating apples” 译成“我爱吃苹果”。
 * 编码器读英文原文，解码器写中文译文；两个实验（三种注意力、掩码与生成）共用这一组数。
 *
 * 为了和前面几节接上，原文四个词直接沿用 2.4 节“我、爱、吃、苹果”的 3 维向量，
 * 译文一侧在开头补一个起始符 <s>。所有数都是示意数值，正文里引用的数由各实验的测试复算。
 */
import type { Matrix } from '../math/linear-algebra';
import { X } from '../toy-sentence/toy-sentence';

export const SOURCE_WORDS = ['I', 'love', 'eating', 'apples'] as const;

/** 解码器的输入：译文整体右移一位，开头是起始符。 */
export const TARGET_INPUT = ['<s>', '我', '爱', '吃', '苹果'] as const;

/** 每个位置要预测的词：正是输入里它后面的那个词，最后一个位置预测结束符。 */
export const TARGET_NEXT = ['我', '爱', '吃', '苹果', '</s>'] as const;

/** 原文的词向量：沿用 2.4 节的四个向量，I 对应“我”，love 对应“爱”，依此类推。 */
export const X_SOURCE: Matrix = X;

/** 起始符 <s> 的向量取全 0：它不代表任何内容，只表示“开始写”。 */
export const START_VECTOR = [0, 0, 0] as const;

/** 解码器输入的词向量：<s> 加上 2.4 节的四个向量。 */
export const X_TARGET: Matrix = [START_VECTOR, ...X];

/**
 * 交叉注意力缩放后的分数 S / √dₖ，行是译文的位置，列是原文的词。
 * 手工设定：每个位置主要看“它要写的下一个词”在原文里对应的那个词，
 * 例如 <s> 这一行要写“我”，就主要看 I。最后一行要写结束符，没有特别对应的词，分数比较平。
 * 真实模型的交叉注意力由训练学出来，不会这么整齐。
 */
export const CROSS_SCALED: Matrix = [
  [3, 0.5, 0, 0],
  [0.5, 3, 1, 0],
  [0, 1, 3, 0.5],
  [0, 0, 1, 3],
  [0.5, 0.5, 0.5, 1.5],
];
