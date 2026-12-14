import { getCollection } from 'astro:content';
import type { Curriculum } from '../../../definitions/model';
import { buildCurriculum } from '../functions/build-curriculum';

/**
 * 从内容集合读取章和节，组装成课程模型。构建期每个页面都会调用，
 * 结果在模块内缓存，避免几十个页面重复组装。
 */
let cached: Promise<Curriculum> | undefined;

export function loadCurriculum(): Promise<Curriculum> {
  cached ??= Promise.all([getCollection('chapters'), getCollection('sections')]).then(
    ([chapters, sections]) => buildCurriculum(chapters, sections),
  );
  return cached;
}
