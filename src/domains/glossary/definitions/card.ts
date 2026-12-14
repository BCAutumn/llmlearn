import type { SourceReference } from '../../../shared/definitions/source-reference';
import type { ConceptId } from './concept';

/**
 * 发给浏览器的概念卡数据：构建期已经渲染好正文 HTML，并解析好所有链接，
 * 浏览器端只负责显示，不再做任何内容处理。
 */
export interface ConceptLink {
  readonly id: ConceptId;
  readonly name: string;
  readonly href: string;
}

export interface ConceptCardData {
  readonly id: ConceptId;
  readonly name: string;
  readonly en: string;
  readonly aliases: readonly string[];
  readonly summary: string;
  /** 构建期渲染的正文 HTML，只来自本仓库的概念卡文件。 */
  readonly bodyHtml: string;
  /** 正文纯文本，作为发给 AI 的权威定义。 */
  readonly bodyText: string;
  readonly href: string;
  readonly prerequisites: readonly ConceptLink[];
  readonly related: readonly ConceptLink[];
  readonly introducedIn: { readonly href: string; readonly label: string } | undefined;
  readonly sources: readonly SourceReference[];
}
