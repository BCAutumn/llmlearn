import { useState } from 'react';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import {
  BEHAVIOR_CASES,
  getBehaviorCase,
  getRegimeStats,
  getToyLossSummary,
  isBaseVsInstructTab,
  isLossModeKey,
  isPromptCaseKey,
  LENGTH_RATIO_REGIMES,
  LOSS_MODE_OPTIONS,
  TAB_OPTIONS,
  TOY_QA_STEPS,
  type BaseVsInstructTab,
  type LossModeKey,
  type PromptCaseKey,
} from './functions/base-vs-instruct-lab';
import type { LengthRatioRegime } from '../../shared/math/sft';
import './BaseVsInstructLabExplorer.css';

/** 7.1 基座续写 vs. 指令回答对照，以及损失掩码手算实验室。 */
export function BaseVsInstructLabExplorer() {
  const [tab, setTab] = useState<BaseVsInstructTab>('behavior');
  const [caseKey, setCaseKey] = useState<PromptCaseKey>('qa');
  const [lossMode, setLossMode] = useState<LossModeKey>('prompt-masked');
  const [regimeKey, setRegimeKey] = useState<LengthRatioRegime['key']>('short-qa');

  const activeCase = getBehaviorCase(caseKey);
  const toySummary = getToyLossSummary();
  const regimeStats = getRegimeStats(regimeKey);

  const isMasked = lossMode === 'prompt-masked';
  const activeLoss = isMasked ? toySummary.maskedLoss : toySummary.fullLoss;
  const activeSupervisedPct = isMasked ? regimeStats.supervisedSharePct : 100;

  return (
    <div className="lab-bvi">
      <div className="lab-bvi__tabs">
        <ToggleGroup
          aria-label="切换基座与微调对照视图"
          options={TAB_OPTIONS}
          value={tab}
          onChange={(k) => {
            if (isBaseVsInstructTab(k)) setTab(k);
          }}
        />
      </div>

      {tab === 'behavior' ? (
        <>
          <div className="lab-bvi__controls">
            <ToggleGroup
              aria-label="选择测试指令类型"
              options={BEHAVIOR_CASES.map((c) => ({ key: c.key, label: c.label }))}
              value={caseKey}
              onChange={(k) => {
                if (isPromptCaseKey(k)) setCaseKey(k);
              }}
            />
          </div>

          <div className="lab-bvi__prompt" aria-live="polite">
            <span className="lab-bvi__tag">用户输入</span>
            <p className="lab-bvi__prompt-text">{activeCase.prompt}</p>
          </div>

          <div className="lab-bvi__compare" aria-live="polite">
            <article className="lab-bvi__card lab-bvi__card--base">
              <header className="lab-bvi__card-head">
                <strong>预训练基座（Base）</strong>
                <span className="lab-bvi__pill lab-bvi__pill--warn">顺着语料续写</span>
              </header>
              <p className="lab-bvi__output">{activeCase.baseContinuation}</p>
              <p className="lab-bvi__why">{activeCase.baseWhy}</p>
            </article>

            <article className="lab-bvi__card lab-bvi__card--sft">
              <header className="lab-bvi__card-head">
                <strong>指令微调模型（Instruct / SFT）</strong>
                <span className="lab-bvi__pill lab-bvi__pill--ok">听懂指令并停笔</span>
              </header>
              <p className="lab-bvi__output">{activeCase.instructAnswer}</p>
              <p className="lab-bvi__why">{activeCase.instructWhy}</p>
            </article>
          </div>
        </>
      ) : (
        <>
          <div className="lab-bvi__controls">
            <ToggleGroup
              aria-label="选择损失计算范围"
              options={LOSS_MODE_OPTIONS}
              value={lossMode}
              onChange={(k) => {
                if (isLossModeKey(k)) setLossMode(k);
              }}
            />
            <ToggleGroup
              aria-label="选择指令与回复长度比例情景"
              options={LENGTH_RATIO_REGIMES.map((r) => ({ key: r.key, label: r.label }))}
              value={regimeKey}
              onChange={(k) => {
                if (k === 'short-qa' || k === 'long-answer' || k === 'long-inst-short-ans') {
                  setRegimeKey(k);
                }
              }}
            />
          </div>

          <div className="lab-bvi__kpis" aria-live="polite">
            <div className="lab-bvi__kpi">
              <span className="lab-bvi__kpi-label">7 词元手算例平均损失</span>
              <b className="lab-bvi__kpi-val">{activeLoss.toFixed(3)} nats</b>
            </div>
            <div className="lab-bvi__kpi">
              <span className="lab-bvi__kpi-label">当前情景指令 / 回复词元</span>
              <b className="lab-bvi__kpi-val">
                {regimeStats.regime.promptTokens} / {regimeStats.regime.responseTokens}（比例{' '}
                {regimeStats.instToRespRatio >= 1
                  ? `${regimeStats.instToRespRatio.toFixed(0)}:1`
                  : `1:${(1 / regimeStats.instToRespRatio).toFixed(0)}`}
                ）
              </b>
            </div>
            <div className="lab-bvi__kpi">
              <span className="lab-bvi__kpi-label">
                {isMasked ? '当前情景有效监督词元占比' : '全序列损失中提示词元占比'}
              </span>
              <b className="lab-bvi__kpi-val">
                {isMasked
                  ? `${activeSupervisedPct.toFixed(1)}%`
                  : `${(100 - regimeStats.supervisedSharePct).toFixed(1)}%（手算例损失占 ${toySummary.promptLossSharePct.toFixed(1)}%）`}
              </b>
            </div>
          </div>

          <div className="lab-bvi__ratio-bar" aria-live="polite">
            <div className="lab-bvi__ratio-head">
              <span>当前情景序列构成（{regimeStats.regime.label}）</span>
              <span>
                提示 {regimeStats.regime.promptTokens} 词元 · 回复{' '}
                {regimeStats.regime.responseTokens} 词元
              </span>
            </div>
            <div className="lab-bvi__ratio-track">
              <span
                className={`lab-bvi__ratio-prompt ${isMasked ? 'lab-bvi__ratio-prompt--masked' : 'lab-bvi__ratio-prompt--active'}`}
                style={{ width: `${100 - regimeStats.supervisedSharePct}%` }}
              >
                {isMasked ? '提示（mask=0）' : '提示（算损失）'}
              </span>
              <span
                className="lab-bvi__ratio-resp"
                style={{ width: `${regimeStats.supervisedSharePct}%` }}
              >
                回复
              </span>
            </div>
          </div>

          <div className="lab-bvi__tokens" aria-live="polite">
            <div className="lab-bvi__tokens-title">
              正文 7 词元手算对照：切换上方“损失计算范围”观察哪些位置反传梯度
            </div>
            <div className="lab-bvi__token-grid">
              {TOY_QA_STEPS.map((step, i) => {
                const nll = toySummary.perTokenNll[i];
                const active = step.prob !== null && (!isMasked || step.isAssistantTarget);
                return (
                  <div
                    key={step.index}
                    className={`lab-bvi__tok ${active ? 'lab-bvi__tok--active' : 'lab-bvi__tok--muted'}`}
                  >
                    <span className="lab-bvi__tok-role">
                      {step.isAssistantTarget
                        ? '助手目标'
                        : step.prob === null
                          ? '起始位'
                          : '提示/前缀'}
                    </span>
                    <code className="lab-bvi__tok-text">{step.token}</code>
                    <span className="lab-bvi__tok-meta">
                      {step.prob === null ? '无前文' : `p=${step.prob.toFixed(2)}`}
                    </span>
                    <span className="lab-bvi__tok-loss">
                      {nll === null || nll === undefined
                        ? '—'
                        : active
                          ? `−ln p = ${nll.toFixed(3)}`
                          : '掩码=0（忽略）'}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <p className="lab-bvi__readout" aria-live="polite">
            <strong>{regimeStats.regime.label}</strong>（{regimeStats.regime.sampleCount}，指令{' '}
            {regimeStats.regime.promptTokens} 词元 / 回复 {regimeStats.regime.responseTokens}{' '}
            词元）：
            {isMasked ? regimeStats.regime.promptMaskNote : regimeStats.regime.instructionModelNote}
          </p>
        </>
      )}
    </div>
  );
}
