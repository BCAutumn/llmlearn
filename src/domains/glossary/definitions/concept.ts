import { z } from 'astro/zod';
import { sourceReferenceSchema } from '../../../shared/definitions/source-reference';

/**
 * 概念卡的数据契约。
 *
 * 一张概念卡是全书对某个术语的唯一权威解释：正文里的术语链接、侧栏卡片、
 * 术语表页面、发给 AI 的上下文，全部从这里取数据。所以字段要克制，
 * 每加一个字段都意味着所有卡片都要维护它。
 */

/** 概念 id 即 YAML 文件名：小写字母、数字和连字符，例如 `dot-product`。 */
export const CONCEPT_ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const conceptIdSchema = z.string().regex(CONCEPT_ID_PATTERN, {
  error: '概念 id 只能由小写字母、数字和连字符组成，例如 dot-product',
});

export const conceptSchema = z.object({
  /** 中文名，正文里 `[[id]]` 默认显示它。 */
  name: z.string().min(1),
  /** 英文名，读论文时对照用。 */
  en: z.string().min(1),
  aliases: z.array(z.string().min(1)).default([]),
  /** 一句话解释：卡片标题下的第一句，也是术语表里的那一行。 */
  summary: z.string().min(1),
  /**
   * 展开解释。段落之间空一行；可以写行内公式 `$...$`，也可以用 `[[id]]` 链接其他概念。
   * 不支持完整 Markdown：卡片是“短解释”，需要图和长推导的内容应该写进章节。
   */
  body: z.string().min(1),
  /** 读懂它之前最好先懂的概念。用来生成“先修”提示，也会做环检测。 */
  prerequisites: z.array(conceptIdSchema).default([]),
  related: z.array(conceptIdSchema).default([]),
  /** 首次系统讲解它的小节，格式为 `章节id/小节id`。尚未写到的概念可以留空。 */
  introducedIn: z.string().min(1).optional(),
  sources: z.array(sourceReferenceSchema).default([]),
});

export type ConceptId = z.infer<typeof conceptIdSchema>;
export type ConceptData = z.infer<typeof conceptSchema>;

/** 带 id 的完整概念：id 来自文件名，不写在文件内容里，避免两处不一致。 */
export interface Concept extends ConceptData {
  readonly id: ConceptId;
}
