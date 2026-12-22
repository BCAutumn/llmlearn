import { useState } from 'react';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { formatPercent } from '../../../../design-system/viz/format';
import { ValueBars } from '../../../../design-system/viz/ValueBars';
import { C4_BLOCKLIST_REMOVAL_RATES, FINEWEB_FUNNEL_STAGES } from '../../shared/data/corpus-specs';
import {
  blockKept,
  blocksForPage,
  CLEANING_TABS,
  displayTextForBlock,
  EXTRACT_MODES,
  extractStats,
  isCleaningTab,
  isExtractMode,
  isSamplePageKey,
  SAMPLE_PAGES,
  type CleaningTab,
  type ExtractMode,
  type SamplePageKey,
} from './functions/web-cleaning-funnel';
import './WebCleaningFunnelExplorer.css';

/** 网页清洗三视角：完整网页清洗演练（含抽取失误例）、FineWeb 漏斗与 C4 脏词黑名单删除审计。 */
export function WebCleaningFunnelExplorer() {
  const [tab, setTab] = useState<CleaningTab>('extract');
  const [pageKey, setPageKey] = useState<SamplePageKey>('science');
  const [extractMode, setExtractMode] = useState<ExtractMode>('wet');
  const [stageKey, setStageKey] = useState<string>(FINEWEB_FUNNEL_STAGES[0].key);

  const blocks = blocksForPage(pageKey);
  const stats = extractStats(pageKey, extractMode);
  const activeStage =
    FINEWEB_FUNNEL_STAGES.find((s) => s.key === stageKey) ?? FINEWEB_FUNNEL_STAGES[0];
  const baseT = FINEWEB_FUNNEL_STAGES[0].tokensT;

  return (
    <div className="lab-wcf">
      <ToggleGroup
        aria-label="切换清洗环节视角"
        options={CLEANING_TABS}
        value={tab}
        onChange={(key) => {
          if (isCleaningTab(key)) setTab(key);
        }}
      />

      {tab === 'extract' && (
        <>
          <ToggleGroup
            aria-label="选择教学示意网页"
            options={SAMPLE_PAGES}
            value={pageKey}
            onChange={(key) => {
              if (isSamplePageKey(key)) setPageKey(key);
            }}
          />
          <ToggleGroup
            aria-label="切换清洗步骤"
            options={EXTRACT_MODES}
            value={extractMode}
            onChange={(key) => {
              if (isExtractMode(key)) setExtractMode(key);
            }}
          />

          <ul className="lab-wcf__blocks" aria-label="示意网页各区块留存情况">
            {blocks.map((block) => {
              const kept = blockKept(block, extractMode, stats.wholePageDropped);
              const badge = stats.wholePageDropped
                ? block.hitNaiveBlocklist === true
                  ? '命中敏感词 · 整页删除'
                  : '连带整页删除'
                : kept
                  ? extractMode === 'pii' && block.redactedText !== block.plainText
                    ? '保留 · 已脱敏'
                    : '保留'
                  : block.isMainContent
                    ? '误删正文'
                    : '剔除';
              return (
                <li
                  key={block.key}
                  className={`lab-wcf__block${kept ? '' : ' lab-wcf__block--dropped'}${block.isMainContent ? ' lab-wcf__block--main' : ''}`}
                >
                  <div className="lab-wcf__block-head">
                    <span className="lab-wcf__role">{block.role}</span>
                    <span className="lab-wcf__badge">{badge}</span>
                  </div>
                  <p className="lab-wcf__text">{displayTextForBlock(block, extractMode)}</p>
                </li>
              );
            })}
          </ul>

          <p className="lab-wcf__readout" aria-live="polite">
            当前保留 <b>{stats.keptChars}</b> 个字符，其中有效正文 <b>{stats.mainChars}</b> /{' '}
            {stats.totalMainChars} 字符（正文纯度 <b>{formatPercent(stats.purity, 0)}</b>
            ，正文保住比例 <b>{formatPercent(stats.mainRecall, 0)}</b>）。
            {extractMode === 'raw' &&
              ' 原始 WARC 网页里混杂着尖括号标签、页面导航与页脚模板，无法直接用于语言模型训练。'}
            {extractMode === 'wet' &&
              ' WET 只剥掉了 HTML 标签，导航、广告和页脚原样留作纯文本——FineWeb 对照实验观察到，WET 词元量虽多出约 25%，训出的模型在多项评测上反而更差。'}
            {extractMode === 'trafilatura' &&
              (pageKey === 'science'
                ? ' Trafilatura 剥掉了导航栏和版权页脚，保留了正文和英文学术引用，但作者联系方式（PII）仍留在文末，需要下一道脱敏工序处理。'
                : ' 正文抽取并不是 100% 完美的：面对非标准分栏页面时，抽取器既把放在侧栏卡片里的核心导语误删了，又把一段较长的灌水评论漏进了正文。')}
            {extractMode === 'pii' &&
              (pageKey === 'science'
                ? ' 正则脱敏把邮箱与手机号替换成 <EMAIL> 和 <PHONE> 占位符，既降低个人隐私风险，又保留了句子的语法连贯性。'
                : ' 这张页面里没有联系方式可替换，但前一步抽取留下的残缺导语和评论灌水仍会传给后续质量筛选阶段。')}
            {extractMode === 'blocklist' &&
              (stats.wholePageDropped
                ? ' 触发不看语境的关键词黑名单：仅仅因为延伸阅读提到了“艾滋病防治”这类正常公共卫生词汇，整篇物理科普页被连带删除——这就是 C4 审计中暴露出的误杀问题。'
                : ' 这张复杂排版页没有命中敏感词表，因此保持原状；但真正需要的其实是识别漏网评论与残缺上下文，而非关键词黑名单。')}
          </p>
        </>
      )}

      {tab === 'funnel' && (
        <>
          <div className="lab-wcf__bars">
            <ValueBars
              aria-label="FineWeb 从基础过滤到最终语料的词元留存漏斗"
              rowHeight={34}
              bars={FINEWEB_FUNNEL_STAGES.map((stage) => ({
                key: stage.key,
                label: stage.label,
                ratio: stage.tokensT / baseT,
                valueText: `${stage.tokensT}T · ${formatPercent(stage.tokensT / baseT, 0)}`,
              }))}
            />
          </div>
          <ToggleGroup
            aria-label="查看各阶段说明"
            options={FINEWEB_FUNNEL_STAGES.map((s) => ({
              key: s.key,
              label: `${s.tokensT}T 阶段`,
            }))}
            value={activeStage.key}
            onChange={setStageKey}
          />
          <p className="lab-wcf__readout" aria-live="polite">
            <b>{activeStage.label}</b>：{activeStage.note}
          </p>
        </>
      )}

      {tab === 'bias' && (
        <>
          <div className="lab-wcf__bars">
            <ValueBars
              aria-label="Dodge 等（2021）审计 C4 脏词黑名单对不同英语方言的删除比例"
              rowHeight={34}
              bars={C4_BLOCKLIST_REMOVAL_RATES.map((row) => ({
                key: row.key,
                label: row.label,
                ratio: row.removedRatio / 0.5,
                valueText: `删除 ${formatPercent(row.removedRatio, 1)}`,
              }))}
            />
          </div>
          <p className="lab-wcf__readout" aria-live="polite">
            Dodge 等（2021 §5.2–§5.3）先用方言主题模型估算各群体页面归属，再统计 C4 黑名单的
            <b>删除比例</b>：非裔美国人英语（<b>42.0%</b>）约为白人主流英语（<b>6.2%</b>
            ）的 <b>6.8 倍</b>
            。注意删除比例不等于误杀比例——其中既有真正有害的页面，也有正常讨论；作者进一步人工随机抽查
            50 篇因含 “gay” 被删的页面，确认其中 <b>36%</b> 并无冒犯或色情内容（含 “lesbian” 的 50
            篇中为 <b>22%</b>）。
          </p>
        </>
      )}
    </div>
  );
}
