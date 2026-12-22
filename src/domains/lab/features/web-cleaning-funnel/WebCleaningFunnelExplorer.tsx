import { useState } from 'react';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { formatPercent } from '../../../../design-system/viz/format';
import { ValueBars } from '../../../../design-system/viz/ValueBars';
import { C4_BLOCKLIST_REMOVAL_RATES, FINEWEB_FUNNEL_STAGES } from '../../shared/data/corpus-specs';
import {
  blockKept,
  CLEANING_TABS,
  EXTRACT_MODES,
  extractStats,
  isCleaningTab,
  isExtractMode,
  MOCK_WEBPAGE_BLOCKS,
  type CleaningTab,
  type ExtractMode,
} from './functions/web-cleaning-funnel';
import './WebCleaningFunnelExplorer.css';

/** 网页清洗三视角：正文抽取对照、FineWeb 漏斗与 C4 脏词黑名单方言误杀审计。 */
export function WebCleaningFunnelExplorer() {
  const [tab, setTab] = useState<CleaningTab>('extract');
  const [extractMode, setExtractMode] = useState<ExtractMode>('wet');
  const [stageKey, setStageKey] = useState<string>(FINEWEB_FUNNEL_STAGES[0].key);

  const stats = extractStats(extractMode);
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
            aria-label="切换抽取方式"
            options={EXTRACT_MODES}
            value={extractMode}
            onChange={(key) => {
              if (isExtractMode(key)) setExtractMode(key);
            }}
          />

          <ul className="lab-wcf__blocks" aria-label="示意网页各区块留存情况">
            {MOCK_WEBPAGE_BLOCKS.map((block) => {
              const kept = blockKept(block, extractMode);
              return (
                <li
                  key={block.key}
                  className={`lab-wcf__block${kept ? '' : ' lab-wcf__block--dropped'}${block.isMainContent ? ' lab-wcf__block--main' : ''}`}
                >
                  <div className="lab-wcf__block-head">
                    <span className="lab-wcf__role">{block.role}</span>
                    <span className="lab-wcf__badge">{kept ? '保留' : '剔除'}</span>
                  </div>
                  <p className="lab-wcf__text">
                    {extractMode === 'raw' ? block.rawText : block.plainText}
                  </p>
                </li>
              );
            })}
          </ul>

          <p className="lab-wcf__readout" aria-live="polite">
            当前保留 <b>{stats.keptChars}</b> 个字符，其中有效正文 <b>{stats.mainChars}</b> 字符，
            正文纯度 <b>{formatPercent(stats.purity, 0)}</b>。
            {extractMode === 'wet' &&
              ' 粗抽纯文本只剥掉了 HTML 标签，把导航栏、Cookie 弹窗和页脚原样留了下来——FineWeb 消融证实，WET 虽比 Trafilatura 多出约 25% 词元，训出的模型反而更差。'}
            {extractMode === 'trafilatura' &&
              ' Trafilatura 根据网页结构精准定位正文区块，把四周反复出现的模板噪声统统剥离。'}
            {extractMode === 'raw' &&
              ' 原始 WARC 网页里一半以上字符都是尖括号标签和布局模板，不能直接喂给语言模型。'}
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
            Dodge 等（2021 §5.2–§5.3）审计发现，C4
            只要整页出现黑名单里的任意一个词就整篇删掉，导致非裔美国人英语的删除率（
            <b>42.0%</b>）约为白人主流英语（<b>6.2%</b>）的 <b>6.8 倍</b>
            ；随机人工核查 50 篇因含 “gay” 被删的页面中，
            <b>36%</b> 并无任何冒犯或色情内容（含 “lesbian” 的 50 篇中也有 <b>22%</b>
            ）。清洗不是越狠越好，粗暴规则会把少数群体声音整片抹掉。
          </p>
        </>
      )}
    </div>
  );
}
