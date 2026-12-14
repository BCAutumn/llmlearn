import { chapterPath, conceptIndexPath, conceptPath, sectionPath, withBase } from './paths';

/** 绑定了当前部署 base 的路径函数，页面和组件统一从这里取链接。 */
const BASE = import.meta.env.BASE_URL;

export const routes = {
  home: (): string => withBase(BASE, ''),
  kit: (): string => withBase(BASE, 'kit/'),
  concepts: (): string => conceptIndexPath(BASE),
  concept: (conceptId: string): string => conceptPath(BASE, conceptId),
  chapter: (chapterId: string): string => chapterPath(BASE, chapterId),
  section: (chapterId: string, sectionSlug: string): string =>
    sectionPath(BASE, chapterId, sectionSlug),
  asset: (path: string): string => withBase(BASE, path),
};
