import { z } from 'astro/zod';

/**
 * 学习进度的数据结构（存在读者自己的浏览器里）。
 * 版本号写进存储键：结构变了就换新键，旧数据自然失效，不做迁移。
 */
export const PROGRESS_STORAGE_KEY = 'llmlearn:progress:v1';

export const sectionProgressSchema = z.object({
  /** 已答对的测验 id。 */
  solved: z.array(z.string()),
  completed: z.boolean(),
});

export const progressStateSchema = z.object({
  sections: z.record(z.string(), sectionProgressSchema),
});

export type SectionProgress = z.infer<typeof sectionProgressSchema>;
export type ProgressState = z.infer<typeof progressStateSchema>;

export const EMPTY_SECTION_PROGRESS: SectionProgress = { solved: [], completed: false };
