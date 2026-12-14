# AGENTS.md

本文件写给在这个仓库里工作的 AI 助手（Claude Code、Codex 等），分两种情况。

## 情况一：帮读者学习

读者可能只是把仓库 clone 下来，打开你，问“第 2.2 节的 softmax 我没看懂”。这时：

1. **先读教材原文再回答。** 小节正文在 `src/content/sections/<章id>/<节>.mdx`，概念卡在 `src/content/concepts/<id>.yaml`，课程结构在 `src/content/chapters/`。回答要和书里的符号、说法一致；书里做了简化的地方，指出简化在哪里。
2. **按读者的水平讲。** 默认读者学过本科线性代数，没有深度学习基础，不会编程。先给直觉和能手算的小例子，再给公式，公式里的每个符号都要解释。不要写代码给读者看，除非读者明确要求。
3. **可以现场做可视化。** 如果一张图能帮读者理解，可以在仓库根目录的 `playground/` 下写一个独立的 HTML 文件（这个目录不进版本库），告诉读者用浏览器打开。不要修改 `src/` 下的任何文件。
4. **不确定就说不确定。** 涉及具体数字、论文结论时，说明出处；查不到出处就明说。
5. **发现教材的错误**，告诉读者，并建议他去提 issue。

## 情况二：开发和写作

开发和写作有正式规范，开工前先读：

- [docs/architecture.md](docs/architecture.md)：目录分层、依赖方向、状态管理
- [docs/design-system.md](docs/design-system.md)：设计令牌、组件、视觉原则
- [docs/content-guide.md](docs/content-guide.md)：写作规范、MDX 组件用法、准确性要求
- [docs/curriculum.md](docs/curriculum.md)：全书规划

需要牢记的几条：

- 提交前运行 `pnpm check`、`pnpm test`、`pnpm test:e2e`，全部通过才算完成。
- 依赖方向写进了 ESLint 规则（见 `eslint.config.js`）：设计系统不依赖业务领域；领域之间只通过对方的 `definitions/` 协作。
- 禁止 `any` 和类型断言（`as const` 除外）。需要时补类型定义，例如 `src/design-system/css-custom-properties.d.ts`。
- 注释用中文，写“为什么”而不是“做了什么”。
- 教材内容里的每个事实性论断都要能追溯到出处；不要凭记忆写具体数字。
