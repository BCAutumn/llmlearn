import { useState } from 'react';
import { Slider } from '../../../../design-system/controls/Slider';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { ValueBars } from '../../../../design-system/viz/ValueBars';
import { inspectUtf8Chars } from '../../shared/math/bpe';
import {
  BPE_SNAPSHOTS,
  BPE_TABS,
  CHINESE_VOCAB_COMPARE,
  isBpeTab,
  MAX_BPE_STEPS,
  UNSEEN_WORD_TRACE,
  UTF8_EXAMPLES,
  type BpeTab,
} from './functions/bpe-step-through';
import './BpeStepThroughExplorer.css';

/** BPE 分词器训练逐步演示 + 已学规则切分新词与中文词表对照 + UTF-8 字节拆解演示。 */
export function BpeStepThroughExplorer() {
  const [tab, setTab] = useState<BpeTab>('merge');
  const [step, setStep] = useState(0);
  const [utf8Key, setUtf8Key] = useState<string>(UTF8_EXAMPLES[0].key);

  const snap = BPE_SNAPSHOTS[step] ?? BPE_SNAPSHOTS[0];
  const initialTokens = BPE_SNAPSHOTS[0]?.totalTokens ?? 1;
  const maxPairCount = Math.max(1, ...(snap?.topPairs.map((p) => p.count) ?? [1]));

  const utf8Example = UTF8_EXAMPLES.find((e) => e.key === utf8Key) ?? UTF8_EXAMPLES[0];
  const utf8Chars = inspectUtf8Chars(utf8Example.text);
  const totalBytes = utf8Chars.reduce((acc, c) => acc + c.hexBytes.length, 0);

  return (
    <div className="lab-bpe">
      <ToggleGroup
        aria-label="切换 BPE 演示视角"
        options={BPE_TABS}
        value={tab}
        onChange={(key) => {
          if (isBpeTab(key)) setTab(key);
        }}
      />

      {tab === 'merge' && snap !== undefined && (
        <>
          <Slider
            label="合并步数 k"
            labelWidth="5.8em"
            min={0}
            max={MAX_BPE_STEPS}
            step={1}
            value={step}
            valueText={`第 ${step} 步`}
            onChange={setStep}
          />

          <div className="lab-bpe__metrics" aria-live="polite">
            <span>
              词表大小：<b>{snap.vocabSize}</b>（初始 11 + {step} 次合并）
            </span>
            <span>
              语料总词元：<b>{snap.totalTokens}</b>（初始 {initialTokens}）
            </span>
          </div>

          <div className="lab-bpe__grid">
            <div className="lab-bpe__panel">
              <div className="lab-bpe__panel-title">当前语料切分状态（词尾标记 &lt;/w&gt;）</div>
              <ul className="lab-bpe__words">
                {snap.words.map((item) => (
                  <li key={item.word} className="lab-bpe__word-row">
                    <span className="lab-bpe__freq">×{item.freq}</span>
                    <span className="lab-bpe__tokens">
                      {item.symbols.map((sym, idx) => {
                        const isNew =
                          snap.mergedThisStep !== null && sym === snap.mergedThisStep.merged;
                        return (
                          <span
                            key={`${item.word}-${idx}`}
                            className={`lab-bpe__tok${isNew ? ' lab-bpe__tok--new' : ''}`}
                          >
                            {sym}
                          </span>
                        );
                      })}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="lab-bpe__panel">
              <div className="lab-bpe__panel-title">下一步最高频相邻对（候选排名）</div>
              {snap.topPairs.length > 0 ? (
                <div className="lab-bpe__bars">
                  <ValueBars
                    aria-label="当前语料相邻符号对频次"
                    rowHeight={28}
                    bars={snap.topPairs.slice(0, 5).map((p) => ({
                      key: `${p.left}+${p.right}`,
                      label: `${p.left} + ${p.right}`,
                      ratio: p.count / maxPairCount,
                      valueText: `${p.count} 次`,
                    }))}
                  />
                </div>
              ) : (
                <p className="lab-bpe__empty">已全部合并成整词。</p>
              )}
            </div>
          </div>

          <p className="lab-bpe__readout" aria-live="polite">
            {snap.mergedThisStep === null ? (
              <>
                第 0 步：从单个字符和词尾标记 <code>&lt;/w&gt;</code> 出发，共有 11
                个基础符号，整份语料拆成 <b>{snap.totalTokens}</b> 个词元。向右拖动滑块，看最高频的{' '}
                <code>e + s</code>（出现 9 次）如何被率先合并。
              </>
            ) : (
              <>
                第 {step} 步把最高频相邻对 <code>{snap.mergedThisStep.left}</code> +{' '}
                <code>{snap.mergedThisStep.right}</code>（出现 {snap.mergedThisStep.count}{' '}
                次）合并成新词元 <b>{snap.mergedThisStep.merged}</b>。已学会的合并词元：
                {snap.learnedTokens.map((t) => `「${t}」`).join('、')}。
              </>
            )}
          </p>
        </>
      )}

      {tab === 'encode' && (
        <>
          <div className="lab-bpe__panel">
            <div className="lab-bpe__panel-title">
              用前 5 条已学规则切分未见过的新词：<code>lowest</code>
            </div>
            <ul className="lab-bpe__words" aria-label="对新词 lowest 依次套用已学合并规则的过程">
              {UNSEEN_WORD_TRACE.map((entry, idx) => (
                <li key={idx} className="lab-bpe__word-row">
                  <span className="lab-bpe__step-tag">
                    {entry.rule === null ? '初始' : `规则 ${entry.ruleIndex}`}
                  </span>
                  <span className="lab-bpe__tokens">
                    {entry.symbols.map((sym, sIdx) => {
                      const isNew = entry.rule !== null && sym === entry.rule.merged;
                      return (
                        <span
                          key={`${idx}-${sIdx}`}
                          className={`lab-bpe__tok${isNew ? ' lab-bpe__tok--new' : ''}`}
                        >
                          {sym}
                        </span>
                      );
                    })}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div className="lab-bpe__panel">
            <div className="lab-bpe__panel-title">
              同一句中文在两套示意词表下的切分对照：“人工智能正在改变世界”
            </div>
            <ul className="lab-bpe__words">
              {CHINESE_VOCAB_COMPARE.map((item) => (
                <li key={item.key} className="lab-bpe__zh-row">
                  <div className="lab-bpe__zh-head">
                    <span>{item.label}</span>
                    <b>{item.tokens.length} 个词元</b>
                  </div>
                  <div className="lab-bpe__tokens">
                    {item.tokens.map((tok, tIdx) => (
                      <span key={`${item.key}-${tIdx}`} className="lab-bpe__tok">
                        {tok}
                      </span>
                    ))}
                  </div>
                  <p className="lab-bpe__empty">{item.note}</p>
                </li>
              ))}
            </ul>
          </div>

          <p className="lab-bpe__readout" aria-live="polite">
            训练语料里从未出现过 <code>lowest</code>
            ，但分词器无需重新训练：只需按训练学到的优先级依次套用合并规则，就把它拆成了已有词元{' '}
            <b>low</b> 与 <b>est&lt;/w&gt;</b>
            。随后每个词元映射成词表里的整数编号，再送入神经网络。
          </p>
        </>
      )}

      {tab === 'utf8' && (
        <>
          <ToggleGroup
            aria-label="选择一段 UTF-8 字节拆解示例"
            options={UTF8_EXAMPLES.map((e) => ({ key: e.key, label: e.label }))}
            value={utf8Example.key}
            onChange={setUtf8Key}
          />

          <ul className="lab-bpe__utf8-list" aria-label="逐字符 UTF-8 十六进制字节拆解">
            {utf8Chars.map((item, idx) => (
              <li key={`${item.char}-${idx}`} className="lab-bpe__utf8-card">
                <span className="lab-bpe__utf8-char">{item.char}</span>
                <span className="lab-bpe__utf8-bytes">
                  {item.hexBytes.map((hex, bIdx) => (
                    <code key={`${idx}-${bIdx}`} className="lab-bpe__byte">
                      {hex}
                    </code>
                  ))}
                </span>
                <span className="lab-bpe__utf8-count">{item.hexBytes.length} 字节</span>
              </li>
            ))}
          </ul>

          <p className="lab-bpe__readout" aria-live="polite">
            共 <b>{utf8Chars.length}</b> 个字符 → 展开为 <b>{totalBytes}</b> 个 UTF-8 基础字节。
            {utf8Example.note}
          </p>
        </>
      )}
    </div>
  );
}
