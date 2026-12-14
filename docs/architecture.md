# 架构

本项目是一个静态站点：Astro 7 负责把内容构建成 HTML，React 只用于需要交互的“岛”（插图、测验、侧栏、对话框）。没有后端，读者的进度和偏好只存在他自己的浏览器里。

## 分层与依赖方向

依赖只能从上往下：

| 层       | 路径                 | 职责                                                         |
| -------- | -------------------- | ------------------------------------------------------------ |
| 路由     | `src/pages/`         | 框架固定的位置。每个文件只做拼装：取数据、选版式、放组件     |
| 应用层   | `src/app/`           | 版式、站内路径、MDX 组件登记、跨领域拼装（`orchestration/`） |
| 业务领域 | `src/domains/`       | 四个领域，见下表                                             |
| 设计系统 | `src/design-system/` | 设计令牌与组件，不知道任何章节、概念、测验的存在             |
| 全局共享 | `src/shared/`        | 与业务无关的稳定能力，目前只有出处的数据契约和本地存储读写   |

这些规则写进了 `eslint.config.js` 的 `no-restricted-imports`，违反时 `pnpm check` 会报错：

- 设计系统不能引用领域、应用层和路由；
- 全局 shared 不能引用设计系统、领域、应用层；
- 领域不能引用应用层；领域之间只能引用对方的 `definitions/`（公开契约），其余协作在应用层完成。

同一领域内，一个 feature 不直接引用另一个 feature 的内部文件；被多个 feature 共用的逻辑放进领域的 `shared/`。这一条目前靠代码评审保证。

## 四个领域

| 领域              | 通用语言                 | 主要内容                                                                                                                                                                                                                                          |
| ----------------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `curriculum` 课程 | 部分、章、节、进度、测验 | 课程结构组装与校验（`features/catalog`）、本章线路（`section-nav`）、全书线路图（`route-map`）、测验（`quiz`）、标记完成（`completion`）；进度规则与存储在 `shared/progress`                                                                      |
| `glossary` 概念   | 概念卡、先修、术语链接   | 正文 `[[id]]` 语法的 remark 插件（`features/term-markup`）、概念卡与侧栏（`concept-card`）；概念文本格式和概念图规则在 `shared/`                                                                                                                  |
| `lab` 实验        | 交互实验                 | 每个实验一个 feature（点积、矩阵乘法、softmax 温度、查表、上下文混合、查询与键、软查找、缩放、多头等）；共用的数学在 `shared/math`，几张图共用的“词的平面”在 `shared/word-plane`，2.4、2.5 两节共用的玩具句子“我爱吃苹果”在 `shared/toy-sentence` |
| `tutor` AI 导师   | 提问、读者背景、提示词   | 提问对话框（生成并复制提示词）、提问按钮；公开契约在 `definitions/tutor.ts`                                                                                                                                                                       |

跨领域协作的两个例子：

- 概念卡要显示“在第几节系统讲解”，需要课程信息。概念领域不引用课程领域，而是由应用层的 `src/app/orchestration/concept-cards.ts` 传入一个解析函数。
- 概念卡上的“问 AI”按钮属于概念领域，对话框属于导师领域。两者通过导师领域公开的 `tutor:ask` 事件协作（`src/domains/tutor/definitions/tutor.ts`），互不引用内部实现。

## feature 内部的划分

按需使用这些子目录，没有内容就不建：

- `definitions/`：类型、schema、常量；
- `functions/`：纯函数和规则，可以单独测试；
- `orchestration/`：多步流程、读写浏览器存储、调用外部能力；
- `store/`：只保存状态（nanostores），动作只做同步写入；
- `adapters/`：对接文件系统等外部能力（例如构建期直接读取概念卡文件）。

React 组件只负责显示和把事件交给 orchestration，规则不写在组件里。

## 状态

- 学习进度：`src/domains/curriculum/shared/progress/`。规则在 `functions/progress-rules.ts`，状态在 `store/`，本地存储读写在 `orchestration/progress-flow.ts`。存储键带版本号，结构变化时换新键。
- 读者背景：`src/domains/tutor/features/ask-dialog/store/`，同样由 orchestration 负责持久化。
- 读取本地存储时一律用 schema 校验，格式不符就当作没有存过。

## 内容管线

1. `src/content.config.ts`（框架固定位置）把三个内容目录接到各领域定义的 schema 上。
2. MDX 经过 `remark-math`、概念链接插件、`rehype-katex` 处理。公式在构建期渲染，浏览器不加载 KaTeX 脚本。
3. 概念链接插件在构建开始时读取全部概念卡；正文引用不存在的概念时，构建失败并给出文件和行号。
4. 插件把本页引用的概念写进 frontmatter，页面据此只打包本页用到的概念卡及其相邻概念。

## 框架固定的目录

Astro 要求 `src/pages/` 和 `src/content.config.ts` 在固定位置，这是对 domains 结构的有意偏离。这两处只做胶水，不写业务逻辑。

## 测试

- `pnpm test`（Vitest）：纯规则和真实内容的完整性检查。真实内容检查在 `tests/content/`，包括课程结构、概念图、公式语法、中文加粗写法和行内公式断行。
- `pnpm test:e2e`（Playwright）：读者主路径（术语 → 概念卡 → 问 AI）、测验与进度、手机版式、所有资源同源、子路径部署。会先构建根路径和 `/llmlearn/` 子路径两份站点。

不写锁定样式或快照的测试。
