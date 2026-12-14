import { readdirSync, readFileSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { CONCEPT_ID_PATTERN, conceptSchema, type Concept } from '../../../definitions/concept';

/**
 * 在 Astro 内容层之外直接读取概念卡文件。
 *
 * 为什么需要它：remark 插件在 astro.config 里注册，运行时内容层还不可用，
 * 但插件必须知道有哪些概念才能校验 `[[id]]`。测试里的内容完整性检查也用它。
 * 解析用的是和内容层同一个 schema，保证两边对“合法概念卡”的判断一致。
 */
export function readConceptFiles(directory: URL): Concept[] {
  const dir = fileURLToPath(directory);
  return readdirSync(dir)
    .filter((file) => extname(file) === '.yaml')
    .sort()
    .map((file) => {
      const id = basename(file, '.yaml');
      if (!CONCEPT_ID_PATTERN.test(id)) {
        throw new Error(`概念文件名不合法：${file}（只能用小写字母、数字和连字符）`);
      }
      const raw: unknown = parse(readFileSync(join(dir, file), 'utf8'));
      const result = conceptSchema.safeParse(raw);
      if (!result.success) {
        throw new Error(`概念卡 ${file} 格式错误：\n${result.error.message}`);
      }
      return { id, ...result.data };
    });
}
