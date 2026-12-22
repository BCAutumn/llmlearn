import { useState } from 'react';
import { Slider } from '../../../../design-system/controls/Slider';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { formatNumber } from '../../../../design-system/viz/format';
import {
  BENCHMARK_QUESTION,
  checkNgramOverlap,
  CONTAMINATION_TABS,
  isContaminationTab,
  isPermScenario,
  LEAKAGE_VARIANTS,
  PERM_SCENARIOS,
  permutationSummary,
  SHUFFLED_SCORES,
  type ContaminationTab,
  type PermScenario,
} from './functions/contamination-detector';
import './ContaminationDetectorExplorer.css';

function PermutationStrip({ scenario }: { scenario: PermScenario }) {
  const summary = permutationSummary(scenario);
  const minX = -2.6;
  const maxX = -2.08;
  const toX = (v: number) => Number((28 + ((v - minX) / (maxX - minX)) * 504).toFixed(2));

  return (
    <svg
      className="lab-cont__svg"
      viewBox="0 0 560 124"
      role="img"
      aria-label={`黑盒置换检验示意：20 次打乱顺序的得分分布在 -2.55 到 -2.24 之间，当前原始发布顺序得分为 ${summary.canonicalScore}，p 值约 ${formatNumber(summary.pValue, 3)}`}
    >
      <line className="lab-cont__axis" x1={28} x2={532} y1={68} y2={68} />
      {[-2.5, -2.4, -2.3, -2.2, -2.1].map((tick) => (
        <g key={tick}>
          <line className="lab-cont__tick-line" x1={toX(tick)} x2={toX(tick)} y1={68} y2={74} />
          <text className="lab-cont__tick" x={toX(tick)} y={90} textAnchor="middle">
            {formatNumber(tick, 1)}
          </text>
        </g>
      ))}
      <text className="lab-cont__axis-label" x={532} y={114} textAnchor="end">
        整份测试集的平均对数概率（越靠近 0 / 越靠右，表示模型越觉得该顺序“眼熟”）
      </text>

      {SHUFFLED_SCORES.map((s, i) => (
        <circle key={i} className="lab-cont__dot-muted" cx={toX(s)} cy={52 - (i % 3) * 8} r={4.5} />
      ))}

      <line
        className="lab-cont__canon-line"
        x1={toX(summary.canonicalScore)}
        x2={toX(summary.canonicalScore)}
        y1={24}
        y2={68}
      />
      <circle className="lab-cont__dot-strong" cx={toX(summary.canonicalScore)} cy={30} r={6} />
      <text
        className="lab-cont__canon-label"
        x={Math.min(460, Math.max(96, toX(summary.canonicalScore)))}
        y={16}
        textAnchor="middle"
      >
        原始发布顺序（{formatNumber(summary.canonicalScore, 3)}）
      </text>
    </svg>
  );
}

/** 数据污染检测对比：n-gram 去污在改写/翻译面前为何失效 + Oren（2024）黑盒置换检验直觉。 */
export function ContaminationDetectorExplorer() {
  const [tab, setTab] = useState<ContaminationTab>('ngram');
  const [variantKey, setVariantKey] = useState<string>(LEAKAGE_VARIANTS[0].key);
  const [n, setN] = useState(13);
  const [scenario, setScenario] = useState<PermScenario>('clean');

  const check = checkNgramOverlap(variantKey, n);
  const perm = permutationSummary(scenario);

  return (
    <div className="lab-cont">
      <ToggleGroup
        aria-label="切换数据污染检测视角"
        options={CONTAMINATION_TABS}
        value={tab}
        onChange={(key) => {
          if (isContaminationTab(key)) setTab(key);
        }}
      />

      {tab === 'ngram' ? (
        <>
          <div className="lab-cont__controls">
            <ToggleGroup
              aria-label="选择训练集泄露形态"
              options={LEAKAGE_VARIANTS.map((v) => ({ key: v.key, label: v.label }))}
              value={check.variant.key}
              onChange={setVariantKey}
            />
            <Slider
              label="去污窗口 n"
              labelWidth="5.8em"
              min={5}
              max={13}
              step={1}
              value={n}
              valueText={`${n}-gram`}
              onChange={setN}
            />
          </div>

          <div className="lab-cont__pair">
            <div className="lab-cont__box">
              <div className="lab-cont__box-title">评测基准原题（Test）</div>
              <p className="lab-cont__quote">{BENCHMARK_QUESTION}</p>
            </div>
            <div className="lab-cont__box">
              <div className="lab-cont__box-title">混入训练集的文本（Train）</div>
              <p className="lab-cont__quote">{check.variant.text}</p>
            </div>
          </div>

          <div className="lab-cont__verdict" aria-live="polite">
            <span>
              命中的 {n}-gram 数：<b>{check.sharedCount}</b> / {check.totalTestNgrams}
            </span>
            <span
              className={`lab-cont__pill${check.caught ? ' lab-cont__pill--ok' : ' lab-cont__pill--miss'}`}
            >
              {check.caught ? '被 n-gram 去污拦下' : '漏网！成功绕过 n-gram 去污'}
            </span>
          </div>

          <p className="lab-cont__readout">{check.variant.note}</p>
        </>
      ) : (
        <>
          <ToggleGroup
            aria-label="切换模型污染状态示意"
            options={PERM_SCENARIOS}
            value={scenario}
            onChange={(key) => {
              if (isPermScenario(key)) setScenario(key);
            }}
          />

          <div className="lab-cont__strip-wrap">
            <PermutationStrip scenario={scenario} />
          </div>

          <p className="lab-cont__readout" aria-live="polite">
            原始发布顺序在 {perm.total} 种排列（原始顺序 + 20 次随机打乱）中排第 <b>{perm.rank}</b>{' '}
            名，对应单侧 p 值 = {perm.rank} / {perm.total} ≈ <b>{formatNumber(perm.pValue, 3)}</b>。
            {scenario === 'clean'
              ? ' 如果模型从没见过测试集文件，题目按哪种顺序排对它都一样，原始顺序自然落在随机点群中间（p 远大于 0.05）。'
              : ' 当模型在预训练时连同文件原顺序一起吞了进去，它会觉得“官方原顺序”异常顺口、得分孤零零甩开所有随机打乱（p < 0.05），从而在完全不看训练集的前提下给出严格统计证据。'}
          </p>
        </>
      )}
    </div>
  );
}
