import type { Concept, ConceptId } from '../../definitions/concept';
import { conceptRefsIn } from '../concept-text/render-concept-text';

/**
 * 概念之间的关系检查与遍历。
 *
 * 先修关系必须无环：A 要先懂 B、B 又要先懂 A，读者就无从下手。
 * 关联（related）和正文链接允许互相指向，只检查存在性。
 */

export function findConceptGraphIssues(concepts: readonly Concept[]): string[] {
  const ids = new Set(concepts.map((c) => c.id));
  const issues: string[] = [];

  for (const concept of concepts) {
    const check = (kind: string, refs: readonly string[]) => {
      for (const ref of refs) {
        if (ref === concept.id) issues.push(`${concept.id}：${kind}里引用了自己`);
        else if (!ids.has(ref)) issues.push(`${concept.id}：${kind}里引用了不存在的概念 "${ref}"`);
      }
    };
    check('先修概念', concept.prerequisites);
    check('相关概念', concept.related);
    check('正文链接', conceptRefsIn(concept.body));
  }

  const cycle = findPrerequisiteCycle(concepts);
  if (cycle !== undefined) issues.push(`先修关系出现循环：${cycle.join(' → ')}`);
  return issues;
}

/** 深度优先找一条先修环；没有环时返回 undefined。 */
export function findPrerequisiteCycle(concepts: readonly Concept[]): ConceptId[] | undefined {
  const byId = new Map(concepts.map((c) => [c.id, c]));
  const state = new Map<ConceptId, 'visiting' | 'done'>();
  const path: ConceptId[] = [];

  const visit = (id: ConceptId): ConceptId[] | undefined => {
    const mark = state.get(id);
    if (mark === 'done') return undefined;
    if (mark === 'visiting') return [...path.slice(path.indexOf(id)), id];
    state.set(id, 'visiting');
    path.push(id);
    for (const next of byId.get(id)?.prerequisites ?? []) {
      if (!byId.has(next)) continue;
      const found = visit(next);
      if (found !== undefined) return found;
    }
    path.pop();
    state.set(id, 'done');
    return undefined;
  };

  for (const concept of concepts) {
    const found = visit(concept.id);
    if (found !== undefined) return found;
  }
  return undefined;
}

/**
 * 从一组起点出发，沿先修、相关和正文链接向外走 depth 步，得到需要随页面打包的概念。
 * 走得太远会让每页都带上整本术语表；走一步足够读者在侧栏里点开相邻概念，
 * 更远的概念由卡片里的链接跳转到概念页。
 */
export function neighbourhood(
  concepts: readonly Concept[],
  seeds: Iterable<ConceptId>,
  depth: number,
): Set<ConceptId> {
  const byId = new Map(concepts.map((c) => [c.id, c]));
  const result = new Set<ConceptId>();
  let frontier = [...seeds].filter((id) => byId.has(id));
  frontier.forEach((id) => result.add(id));

  for (let step = 0; step < depth; step += 1) {
    const next: ConceptId[] = [];
    for (const id of frontier) {
      const concept = byId.get(id);
      if (concept === undefined) continue;
      for (const ref of [
        ...concept.prerequisites,
        ...concept.related,
        ...conceptRefsIn(concept.body),
      ]) {
        if (byId.has(ref) && !result.has(ref)) {
          result.add(ref);
          next.push(ref);
        }
      }
    }
    frontier = next;
  }
  return result;
}
