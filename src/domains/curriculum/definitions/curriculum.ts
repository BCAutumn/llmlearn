import { z } from 'astro/zod';
import { sourceReferenceSchema } from '../../../shared/definitions/source-reference';

/**
 * 课程结构的数据契约：部分（part）→ 章（chapter）→ 节（section）。
 *
 * - 章的元数据写在 src/content/chapters/<章id>.yaml；
 * - 节的正文写在 src/content/sections/<章id>/<节slug>.mdx。
 * 节属于哪一章由所在目录决定，不在 frontmatter 里重复填写，避免两处不一致。
 */

/** 写作状态。planned 的章只出现在课程地图上，不生成正文页。 */
export const publicationStatusSchema = z.enum(['planned', 'draft', 'published']);
export type PublicationStatus = z.infer<typeof publicationStatusSchema>;

/**
 * 全书分为几个部分，对应训练一个大模型的先后阶段。
 * 部分很少变动，所以用枚举而不是单独的内容集合。
 */
export const PART_IDS = [
  'origins',
  'architecture',
  'pretraining',
  'post-training',
  'using',
  'reading',
] as const;
export const partIdSchema = z.enum(PART_IDS);
export type PartId = z.infer<typeof partIdSchema>;

export interface PartInfo {
  readonly id: PartId;
  readonly title: string;
  /** 这一部分回答的问题，课程地图上显示。 */
  readonly question: string;
}

export const PARTS: readonly PartInfo[] = [
  { id: 'origins', title: '起点', question: '语言模型从哪里来？' },
  { id: 'architecture', title: '模型结构', question: '模型内部长什么样？' },
  { id: 'pretraining', title: '预训练', question: '模型怎样从海量文本里学会语言？' },
  { id: 'post-training', title: '后训练', question: '会续写的模型怎样变成会回答的助手？' },
  { id: 'using', title: '使用与评估', question: '模型怎样生成、怎样被评测、怎样跑起来？' },
  { id: 'reading', title: '读报告', question: '怎样读懂一份真实的技术报告？' },
];

export const chapterSchema = z.object({
  number: z.int().positive(),
  title: z.string().min(1),
  /** 一句话说明这一章解决什么问题，课程地图和章首页都会显示。 */
  question: z.string().min(1),
  part: partIdSchema,
  status: publicationStatusSchema,
  /** 本章计划覆盖的主题，规划阶段就填写，方便读者和贡献者看到全貌。 */
  topics: z.array(z.string().min(1)).min(1),
});

export type ChapterData = z.infer<typeof chapterSchema>;

export const sectionSchema = z.object({
  title: z.string().min(1),
  /** 导语：一两句话说明这一节读完能得到什么。 */
  lede: z.string().min(1),
  /** 章内顺序，从 1 开始。 */
  order: z.int().positive(),
  status: publicationStatusSchema.exclude(['planned']),
  /** 本节的主要出处，显示在节末。具体论断的出处写在正文旁注里。 */
  sources: z.array(sourceReferenceSchema).default([]),
});

export type SectionData = z.infer<typeof sectionSchema>;
