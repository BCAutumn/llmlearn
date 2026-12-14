/**
 * 查表实验用的玩具词表和例句。切分方式、编号和向量里的数都是示意数值。
 *
 * 词表故意很小（11 个词元、每个 4 维），读者才能一眼看全整张嵌入矩阵；
 * 三个例句都含“苹果”，第一句含两次，用来演示“同一个词元查出同一行”。
 */

export interface VocabularyEntry {
  readonly token: string;
  readonly vector: readonly number[];
}

/** 编号就是在这张表里的位置，从 1 数起。 */
export const TOY_VOCABULARY: readonly VocabularyEntry[] = [
  { token: '我', vector: [0.3, -0.8, 0.1, 0.5] },
  { token: '在', vector: [-0.2, 0.4, -0.6, 0.1] },
  { token: '苹果', vector: [0.9, 0.2, -0.4, 0.7] },
  { token: '发布会', vector: [0.5, 0.8, -0.1, -0.3] },
  { token: '上', vector: [-0.5, -0.1, 0.3, 0.2] },
  { token: '吃', vector: [0.1, -0.6, 0.8, 0.4] },
  { token: '了', vector: [-0.1, 0.0, -0.2, -0.4] },
  { token: '一个', vector: [0.2, -0.3, -0.5, 0.0] },
  { token: '发布', vector: [0.6, 0.7, 0.0, -0.5] },
  { token: '新', vector: [-0.4, 0.5, 0.2, -0.2] },
  { token: '手机', vector: [0.7, 0.6, -0.3, 0.1] },
];

export const TOY_DIMENSION = 4;

export interface ToySentence {
  readonly text: string;
  readonly tokens: readonly string[];
}

export const TOY_SENTENCES: readonly ToySentence[] = [
  { text: '我在苹果发布会上吃苹果', tokens: ['我', '在', '苹果', '发布会', '上', '吃', '苹果'] },
  { text: '我吃了一个苹果', tokens: ['我', '吃', '了', '一个', '苹果'] },
  { text: '苹果发布了新手机', tokens: ['苹果', '发布', '了', '新', '手机'] },
];
