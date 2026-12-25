import { useState } from 'react';
import { Slider } from '../../../../design-system/controls/Slider';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { LinePlot } from '../../../../design-system/viz/LinePlot';
import { ValueBars } from '../../../../design-system/viz/ValueBars';
import {
  buildPassAtKCurve,
  DATA_RECIPE_TABS,
  evaluateRejectionDemo,
  formatSampleCount,
  getRecipeByKey,
  isDataRecipeTab,
  SFT_DATA_RECIPES,
  type DataRecipeTab,
} from './functions/sft-data-recipe-lab';
import './SftDataRecipeLabExplorer.css';

const MAX_LOG10 = Math.log10(1_500_000);

/** 7.3 五套真实 SFT 数据配方对照与拒绝采样/模仿剪刀差实验室。 */
export function SftDataRecipeLabExplorer() {
  const [tab, setTab] = useState<DataRecipeTab>('recipes');
  const [selectedRecipeKey, setSelectedRecipeKey] = useState<string>('tulu3');
  const [basePassPct, setBasePassPct] = useState<number>(20);
  const [sampleK, setSampleK] = useState<number>(16);
  const [noisePct, setNoisePct] = useState<number>(10);

  const activeRecipe = getRecipeByKey(selectedRecipeKey);
  const rej = evaluateRejectionDemo(basePassPct, sampleK, noisePct);
  const curve = buildPassAtKCurve(basePassPct / 100);

  return (
    <div className="lab-sdr">
      <div className="lab-sdr__tabs">
        <ToggleGroup
          aria-label="切换指令数据实验视图"
          options={DATA_RECIPE_TABS}
          value={tab}
          onChange={(k) => {
            if (isDataRecipeTab(k)) setTab(k);
          }}
        />
      </div>

      {tab === 'recipes' ? (
        <>
          <div className="lab-sdr__controls">
            <ToggleGroup
              aria-label="选择要拆解的 SFT 数据配方"
              options={SFT_DATA_RECIPES.map((r) => ({ key: r.key, label: r.name }))}
              value={selectedRecipeKey}
              onChange={setSelectedRecipeKey}
            />
          </div>

          <div className="lab-sdr__bars">
            <div className="lab-sdr__section-title">
              各配方样本规模对数标尺（log₁₀ 规模跨度 1,500 倍）
            </div>
            <ValueBars
              aria-label="五套 SFT 数据配方规模对数对比"
              role="q"
              bars={SFT_DATA_RECIPES.map((r) => ({
                key: r.key,
                label:
                  r.key === 'lima'
                    ? 'LIMA'
                    : r.key === 'instructgpt'
                      ? 'InstructGPT'
                      : r.key === 'alpaca'
                        ? 'Alpaca'
                        : r.key === 'tulu3'
                          ? 'Tülu 3'
                          : 'DeepSeek-V3',
                ratio: r.log10Count / MAX_LOG10,
                valueText: formatSampleCount(r.sampleCount),
              }))}
            />
          </div>

          <div className="lab-sdr__recipe-card" aria-live="polite">
            <div className="lab-sdr__recipe-head">
              <strong>
                {activeRecipe.name}（{activeRecipe.year}）
              </strong>
              <span className="lab-sdr__badge">
                {activeRecipe.sampleCount.toLocaleString('en-US')} 条样本
              </span>
            </div>
            <div className="lab-sdr__recipe-row">
              <span>数据构成</span>
              <b>{activeRecipe.sourceType}</b>
            </div>
            <div className="lab-sdr__recipe-row">
              <span>实证表现</span>
              <b>{activeRecipe.headlineResult}</b>
            </div>
            <p className="lab-sdr__readout">{activeRecipe.roleInHistory}</p>
          </div>
        </>
      ) : (
        <>
          <div className="lab-sdr__sliders">
            <Slider
              label="基座单次通过率 p"
              min={10}
              max={60}
              step={5}
              value={basePassPct}
              valueText={`${basePassPct}%`}
              labelWidth="10.5em"
              onChange={setBasePassPct}
            />
            <Slider
              label="每题采样候选数 K"
              min={1}
              max={32}
              step={1}
              value={sampleK}
              valueText={`${sampleK} 条/题`}
              labelWidth="10.5em"
              onChange={setSampleK}
            />
            <Slider
              label="校验漏网/合成噪声率"
              min={0}
              max={50}
              step={5}
              value={noisePct}
              valueText={`${noisePct}%`}
              labelWidth="10.5em"
              onChange={setNoisePct}
            />
          </div>

          <div className="lab-sdr__kpis" aria-live="polite">
            <div className="lab-sdr__kpi">
              <span className="lab-sdr__kpi-label">至少采中 1 条合格解（pass@K）</span>
              <b className="lab-sdr__kpi-val">{(rej.passAtK * 100).toFixed(1)}%</b>
            </div>
            <div className="lab-sdr__kpi">
              <span className="lab-sdr__kpi-label">每条合格样本平均推理成本</span>
              <b className="lab-sdr__kpi-val">{rej.effectiveCostMultiplier.toFixed(1)}× 单次生成</b>
            </div>
            <div className="lab-sdr__kpi">
              <span className="lab-sdr__kpi-label">纯模仿“风格 − 推理”虚高差</span>
              <b className="lab-sdr__kpi-val">
                +{(rej.unverifiedStyleScore - rej.unverifiedReasoningScore).toFixed(0)} 分
              </b>
            </div>
          </div>

          <div className="lab-sdr__plot-card">
            <div className="lab-sdr__section-title">
              拒绝采样覆盖率曲线：1 − (1 − p)^K（标注当前 K = {sampleK}）
            </div>
            <LinePlot
              aria-label="拒绝采样 pass@K 随候选数 K 变化曲线"
              height={185}
              marginLeft={48}
              x={{
                domain: [1, 32],
                ticks: [1, 4, 8, 16, 24, 32],
                label: '每题采样数 K',
              }}
              y={{
                domain: [0, 100],
                ticks: [0, 25, 50, 75, 100],
                format: (v) => `${v}%`,
                label: 'pass@K',
              }}
              series={[
                {
                  key: 'pass-k',
                  points: curve,
                  variant: 'main',
                },
              ]}
              markers={[
                {
                  key: 'curr-k',
                  point: { x: sampleK, y: rej.passAtK * 100 },
                  emphasis: 'strong',
                  guides: true,
                  label: `K=${sampleK}: ${(rej.passAtK * 100).toFixed(1)}%`,
                  placement: ['below-right', 'above-left', 'below-left'],
                },
              ]}
            />
          </div>

          <div className="lab-sdr__bars">
            <div className="lab-sdr__section-title">
              教学示意对照（0–100 分）：可验证拒绝采样 vs. 无校验纯模仿（Gudibande 2023）
            </div>
            <ValueBars
              aria-label="拒绝采样与纯模仿的风格和推理得分对比"
              role="v"
              bars={[
                {
                  key: 'verified',
                  label: '验证拒绝·推理',
                  ratio: rej.verifiedReasoningScore / 100,
                  valueText: `${rej.verifiedReasoningScore.toFixed(0)} 分`,
                },
                {
                  key: 'imitate-style',
                  label: '纯模仿·风格',
                  ratio: rej.unverifiedStyleScore / 100,
                  valueText: `${rej.unverifiedStyleScore.toFixed(0)} 分`,
                },
                {
                  key: 'imitate-reason',
                  label: '纯模仿·推理',
                  ratio: rej.unverifiedReasoningScore / 100,
                  valueText: `${rej.unverifiedReasoningScore.toFixed(0)} 分`,
                },
              ]}
            />
          </div>

          <p className="lab-sdr__readout" aria-live="polite">
            单次通过率仅 <b>{basePassPct}%</b> 的难题，通过 <b>K = {sampleK}</b> 次拒绝采样（如
            Llama 3 常用的 10–30 路候选）可把至少采中一条正确轨迹的概率拉升到{' '}
            <b>{(rej.passAtK * 100).toFixed(1)}%</b>，代价是平均每收 1 条合格数据需消耗{' '}
            <b>{rej.effectiveCostMultiplier.toFixed(1)} 倍</b>
            单次推理算力；相比之下，若不做答案校验而直接蒸馏外部模型回复，表面排版风格虽能迅速冲到约{' '}
            <b>{rej.unverifiedStyleScore.toFixed(0)} 分</b>，真实推理能力却仍被困在约{' '}
            <b>{rej.unverifiedReasoningScore.toFixed(0)} 分</b>。
          </p>
        </>
      )}
    </div>
  );
}
