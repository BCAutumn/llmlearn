import type { Curriculum } from '../../domains/curriculum/definitions/model';
import { parseSectionId } from '../../domains/curriculum/features/catalog/functions/build-curriculum';
import type { ConceptCardData } from '../../domains/glossary/definitions/card';
import { buildConceptCards } from '../../domains/glossary/features/concept-card/functions/build-cards';
import { loadConcepts } from '../../domains/glossary/features/concept-card/orchestration/load-concepts';
import { neighbourhood } from '../../domains/glossary/shared/concept-graph/concept-graph';
import { routes } from '../routing/routes';

/**
 * 跨领域的拼装：概念卡里“系统讲解于第几节”的链接需要课程信息，
 * 但概念领域不应该依赖课程领域，所以在应用层把两者接起来。
 */
export function sectionResolver(curriculum: Curriculum) {
  const sections = new Map(curriculum.chapters.flatMap((c) => c.sections).map((s) => [s.id, s]));
  return (sectionId: string) => {
    const section = sections.get(sectionId);
    if (section === undefined) return undefined;
    const { chapterId, slug } = parseSectionId(section.id);
    return { href: routes.section(chapterId, slug), label: `${section.number} ${section.title}` };
  };
}

/** 一个页面需要随页打包的概念卡：页面直接引用的概念，加上它们的相邻概念。 */
export async function cardsForPage(
  curriculum: Curriculum,
  referenced: readonly string[],
): Promise<ConceptCardData[]> {
  const concepts = await loadConcepts();
  const ids = neighbourhood(concepts, referenced, 1);
  return buildConceptCards(concepts, ids, {
    hrefFor: routes.concept,
    resolveSection: sectionResolver(curriculum),
  });
}

export async function allCards(curriculum: Curriculum): Promise<ConceptCardData[]> {
  const concepts = await loadConcepts();
  return buildConceptCards(concepts, new Set(concepts.map((c) => c.id)), {
    hrefFor: routes.concept,
    resolveSection: sectionResolver(curriculum),
  });
}
