import { useState } from 'react';
import { Slider } from '../../../../design-system/controls/Slider';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import {
  CANDIDATE_REPLIES,
  COFFEE_PROMPT,
  computePairwiseScaleSummary,
  evaluateLengthBias,
  isPreferenceLabTab,
  isRatingMode,
  PREFERENCE_DATASETS,
  RATING_MODE_OPTIONS,
  TAB_OPTIONS,
  type PreferenceLabTab,
  type RatingMode,
} from './functions/preference-annotation-lab';
import './PreferenceAnnotationLabExplorer.css';

/** 8.1 偏好标注实验室：两两比较 vs 绝对打分、标注一致率，以及长度注水偏置显微镜。 */
export function PreferenceAnnotationLabExplorer() {
  const [tab, setTab] = useState<PreferenceLabTab>('pairwise');
  const [ratingMode, setRatingMode] = useState<RatingMode>('absolute');
  const [candidateK, setCandidateK] = useState(4);
  const [agreementPct, setAgreementPct] = useState(73);
  const [fluffPct, setFluffPct] = useState(75);

  const scaleSummary = computePairwiseScaleSummary(candidateK, agreementPct);
  const lengthEval = evaluateLengthBias(fluffPct);

  return (
    <div className="lab-pref">
      <div className="lab-pref__tabs">
        <ToggleGroup
          aria-label="切换偏好数据实验视图"
          options={TAB_OPTIONS}
          value={tab}
          onChange={(k) => {
            if (isPreferenceLabTab(k)) setTab(k);
          }}
        />
      </div>

      {tab === 'pairwise' ? (
        <>
          <div className="lab-pref__prompt">
            <span className="lab-pref__tag">贯穿全章示例提示词</span>
            <p className="lab-pref__prompt-text">{COFFEE_PROMPT}</p>
          </div>

          <div className="lab-pref__controls">
            <ToggleGroup
              aria-label="切换打分方式"
              options={RATING_MODE_OPTIONS}
              value={ratingMode}
              onChange={(k) => {
                if (isRatingMode(k)) setRatingMode(k);
              }}
            />
          </div>

          <div className="lab-pref__grid" aria-live="polite">
            {CANDIDATE_REPLIES.map((reply) => {
              const highlightTrap =
                ratingMode === 'absolute' && (reply.id === 'A' || reply.id === 'C');
              return (
                <article
                  key={reply.id}
                  className={`lab-pref__card ${highlightTrap ? 'lab-pref__card--trap' : ''}`}
                >
                  <header className="lab-pref__card-head">
                    <strong>
                      回复 {reply.id} · {reply.tag}
                    </strong>
                    {ratingMode === 'pairwise' ? (
                      <span className="lab-pref__badge lab-pref__badge--ok">
                        两位均排第 {reply.rank} 名
                      </span>
                    ) : (
                      <span className="lab-pref__badge lab-pref__badge--warn">
                        甲 {reply.strictScore} 分 / 乙 {reply.lenientScore} 分
                      </span>
                    )}
                  </header>
                  <p className="lab-pref__reply-text">{reply.summary}</p>
                </article>
              );
            })}
          </div>

          <p className="lab-pref__note" aria-live="polite">
            {ratingMode === 'absolute'
              ? '看高亮的两张卡片：严苛的标注员甲给最优回复 A 打 7 分，宽松的标注员乙却给迎合误导的回复 C 也打了 7 分。直接汇总绝对分，优劣瞬间错乱。'
              : '改成两两比较后，尺度差异完全消失：两位标注员各自排出的结果都是 A ≻ B ≻ C ≻ D，相对排序完全一致。'}
          </p>

          <div className="lab-pref__sliders">
            <Slider
              label="每题展示候选数 K"
              value={candidateK}
              min={2}
              max={9}
              step={1}
              valueText={`${candidateK} 个（拆出 ${scaleSummary.pairsPerPrompt} 组两两对）`}
              labelWidth="9.5em"
              onChange={setCandidateK}
            />
            <Slider
              label="标注员一致率"
              value={agreementPct}
              min={60}
              max={95}
              step={1}
              valueText={`${agreementPct}%（InstructGPT 实测 72.6%）`}
              labelWidth="9.5em"
              onChange={setAgreementPct}
            />
          </div>

          <div className="lab-pref__kpis" aria-live="polite">
            <div className="lab-pref__kpi">
              <span className="lab-pref__kpi-label">每题生成偏好对数 C(K, 2)</span>
              <b className="lab-pref__kpi-val">{scaleSummary.pairsPerPrompt} 组</b>
            </div>
            <div className="lab-pref__kpi">
              <span className="lab-pref__kpi-label">每 1,000 组对子中的标注分歧</span>
              <b className="lab-pref__kpi-val">约 {scaleSummary.disagreePerThousand} 组意见相反</b>
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="lab-pref__sliders">
            <Slider
              label="排版注水与套话比例"
              value={fluffPct}
              min={0}
              max={100}
              step={5}
              valueText={`${fluffPct}%（注水版约 ${lengthEval.paddedChars} 字，为精炼版 ${lengthEval.lengthRatio.toFixed(1)}×）`}
              labelWidth="10em"
              onChange={setFluffPct}
            />
          </div>

          <div className="lab-pref__bars" aria-live="polite">
            <div className="lab-pref__bar-row">
              <div className="lab-pref__bar-head">
                <span>未控长原始偏好裁判（含长度偏置）</span>
                <strong>
                  注水版胜率 {lengthEval.rawPaddedWinPct}%（
                  {lengthEval.rawWinner === 'padded' ? '注水版反超' : '精炼版胜出'}）
                </strong>
              </div>
              <div className="lab-pref__track">
                <div
                  className={`lab-pref__fill ${lengthEval.rawWinner === 'padded' ? 'lab-pref__fill--warn' : 'lab-pref__fill--ok'}`}
                  style={{ width: `${lengthEval.rawPaddedWinPct}%` }}
                />
                <span className="lab-pref__midline" aria-hidden="true" />
              </div>
            </div>

            <div className="lab-pref__bar-row">
              <div className="lab-pref__bar-head">
                <span>控长校准裁判（Dubois 2024 去偏思路）</span>
                <strong>
                  注水版胜率 {lengthEval.controlledPaddedWinPct}%（
                  {lengthEval.controlledWinner === 'padded' ? '注水版胜出' : '精炼诚实版胜出'}）
                </strong>
              </div>
              <div className="lab-pref__track">
                <div
                  className="lab-pref__fill lab-pref__fill--ok"
                  style={{ width: `${lengthEval.controlledPaddedWinPct}%` }}
                />
                <span className="lab-pref__midline" aria-hidden="true" />
              </div>
            </div>
          </div>

          <p className="lab-pref__note" aria-live="polite">
            {fluffPct === 0
              ? '注水比例为 0% 时，两段回复字数与信息完全一致，未控长裁判与控长校准裁判都精确给出 50% 对 50% 五五开；试着向右拖动滑块添加空泛套话与小标题。'
              : `相同核心论据下，把回复从 ${lengthEval.conciseChars} 字注水拉长到 ${lengthEval.paddedChars} 字（${lengthEval.lengthRatio.toFixed(1)}×）并堆砌小标题后，未控长裁判已把胜率倾向注水版（${lengthEval.rawPaddedWinPct}%）；剔除长度偏置后，精炼诚实版重新稳居上风。`}
          </p>

          <div className="lab-pref__datasets">
            {PREFERENCE_DATASETS.map((ds) => (
              <div key={ds.name} className="lab-pref__ds-card">
                <div className="lab-pref__ds-head">
                  <strong>
                    {ds.name}（{ds.year}）
                  </strong>
                  <span>{ds.scale}</span>
                </div>
                <p className="lab-pref__ds-meta">{ds.format}</p>
                <p className="lab-pref__ds-desc">{ds.highlight}</p>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
