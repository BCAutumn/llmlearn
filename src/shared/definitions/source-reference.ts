import { z } from 'astro/zod';

/**
 * 出处（文献引用）的数据契约，章节和概念卡共用。
 *
 * 放在全局 shared：它不属于任何一个业务领域，而且足够稳定。
 * 教材的每个事实性论断都应该能追溯到这里的一条出处。
 */
export const sourceReferenceSchema = z.object({
  /** 出处标题，例如论文名。 */
  title: z.string().min(1),
  url: z.url(),
  /** 出处内的位置，例如 "§3.2" 或 "图 1"，方便读者对照原文。 */
  locator: z.string().min(1).optional(),
});

export type SourceReference = z.infer<typeof sourceReferenceSchema>;
