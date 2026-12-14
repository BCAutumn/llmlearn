import type { ConceptCardData, ConceptLink } from '../../../definitions/card';
import type { Concept, ConceptId } from '../../../definitions/concept';
import {
  conceptTextToPlain,
  renderConceptText,
} from '../../../shared/concept-text/render-concept-text';

export interface CardBuildContext {
  readonly hrefFor: (id: ConceptId) => string;
  /** 把 `章id/小节id` 解析成链接和显示文字；由页面层提供，概念领域不直接依赖课程领域。 */
  readonly resolveSection: (sectionId: string) => { href: string; label: string } | undefined;
}

export function buildConceptCards(
  all: readonly Concept[],
  ids: ReadonlySet<ConceptId>,
  context: CardBuildContext,
): ConceptCardData[] {
  const byId = new Map(all.map((c) => [c.id, c]));
  const nameOf = (id: string) => byId.get(id)?.name;
  const link = (id: ConceptId): ConceptLink => ({
    id,
    name: nameOf(id) ?? id,
    href: context.hrefFor(id),
  });

  return all
    .filter((concept) => ids.has(concept.id))
    .map((concept) => ({
      id: concept.id,
      name: concept.name,
      en: concept.en,
      aliases: concept.aliases,
      summary: concept.summary,
      bodyHtml: renderConceptText(concept.body, { nameOf, hrefFor: context.hrefFor }),
      bodyText: conceptTextToPlain(concept.body, { nameOf }),
      href: context.hrefFor(concept.id),
      prerequisites: concept.prerequisites.map(link),
      related: concept.related.map(link),
      introducedIn:
        concept.introducedIn === undefined
          ? undefined
          : context.resolveSection(concept.introducedIn),
      sources: concept.sources,
    }));
}
