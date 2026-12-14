import type { SourceReference } from '../../../shared/definitions/source-reference';
import type { ChapterData, PartId, PublicationStatus, SectionData } from './curriculum';

/**
 * 课程的运行时模型：由内容文件组装而来，页面和组件只消费这些类型，
 * 不直接接触内容集合的原始条目。
 */

export interface SectionModel {
  /** 内容集合里的 id，形如 `02-attention/math-warmup`。 */
  readonly id: string;
  readonly chapterId: string;
  readonly slug: string;
  /** 显示用编号，例如 "2.1"。按章内顺序连续编号，不受 order 取值间隔影响。 */
  readonly number: string;
  readonly title: string;
  readonly lede: string;
  readonly status: Exclude<PublicationStatus, 'planned'>;
  readonly sources: readonly SourceReference[];
}

export interface ChapterModel {
  readonly id: string;
  readonly number: number;
  readonly title: string;
  readonly question: string;
  readonly part: PartId;
  readonly status: PublicationStatus;
  readonly topics: readonly string[];
  readonly sections: readonly SectionModel[];
}

export interface PartModel {
  readonly id: PartId;
  readonly title: string;
  readonly question: string;
  readonly chapters: readonly ChapterModel[];
}

export interface Curriculum {
  readonly parts: readonly PartModel[];
  /** 按章号排序的全部章，包括规划中的。 */
  readonly chapters: readonly ChapterModel[];
}

/** 组装课程时需要的原始条目形状，与 Astro 内容集合条目的 { id, data } 一致。 */
export interface RawEntry<T> {
  readonly id: string;
  readonly data: T;
}

export type RawChapter = RawEntry<ChapterData>;
export type RawSection = RawEntry<SectionData>;
