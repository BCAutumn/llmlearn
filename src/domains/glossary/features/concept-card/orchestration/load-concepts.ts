import { getCollection } from 'astro:content';
import type { Concept } from '../../../definitions/concept';
import { findConceptGraphIssues } from '../../../shared/concept-graph/concept-graph';

/**
 * 读取全部概念卡并做完整性检查。概念图有问题时让构建失败，
 * 错误信息逐条列出，方便作者一次改完。
 */
let cached: Promise<Concept[]> | undefined;

export function loadConcepts(): Promise<Concept[]> {
  cached ??= getCollection('concepts').then((entries) => {
    const concepts = entries.map((entry) => ({ id: entry.id, ...entry.data }));
    const issues = findConceptGraphIssues(concepts);
    if (issues.length > 0) throw new Error(`概念卡检查未通过：\n- ${issues.join('\n- ')}`);
    return concepts;
  });
  return cached;
}
