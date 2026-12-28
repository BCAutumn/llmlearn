import { useState } from 'react';
import { Slider } from '../../../../design-system/controls/Slider';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { ValueBars } from '../../../../design-system/viz/ValueBars';
import {
  formatParamsShort,
  isLoraInitMode,
  isLoraLabTab,
  isLoraModelKey,
  isLoraTargetScope,
  LORA_TAB_OPTIONS,
  parseToyRank,
  REAL_MODEL_OPTIONS,
  REAL_RANK_OPTIONS,
  runRealLoraComparison,
  runToyLoraDemo,
  SCOPE_OPTIONS,
  TOY_INIT_OPTIONS,
  TOY_RANK_OPTIONS,
  type LoraLabTab,
} from './functions/lora-rank-lab';
import type { LoraInitMode, LoraModelKey, LoraTargetScope } from '../../shared/math/sft';
import './LoraRankLabExplorer.css';

function formatMatVal(v: number): string {
  const clean = Math.abs(v) < 1e-9 ? 0 : v;
  return clean < 0 ? `−${Math.abs(clean).toFixed(2)}` : clean.toFixed(2);
}

function MatrixCard({
  title,
  subtitle,
  matrix,
  highlightNonZero = false,
}: {
  title: string;
  subtitle: string;
  matrix: readonly (readonly number[])[];
  highlightNonZero?: boolean;
}) {
  return (
    <div className="lab-lrl__mat-card">
      <div className="lab-lrl__mat-head">
        <strong>{title}</strong>
        <span>{subtitle}</span>
      </div>
      <div className="lab-lrl__mat-grid" role="table" aria-label={title}>
        {matrix.flatMap((row, r) =>
          row.map((val, c) => {
            const active = highlightNonZero && Math.abs(val) > 1e-6;
            return (
              <span
                key={`${r}-${c}`}
                className={`lab-lrl__cell ${active ? 'lab-lrl__cell--delta' : ''}`}
              >
                {formatMatVal(val)}
              </span>
            );
          }),
        )}
      </div>
    </div>
  );
}

/** 7.4 LoRA 4×4 低秩分解手算与真实大模型参数账单实验室。 */
export function LoraRankLabExplorer() {
  const [tab, setTab] = useState<LoraLabTab>('toy-matrix');
  const [toyRank, setToyRank] = useState<1 | 2 | 4>(1);
  const [toyAlpha, setToyAlpha] = useState<number>(2);
  const [initMode, setInitMode] = useState<LoraInitMode>('b-zero-a-gauss');

  const [modelKey, setModelKey] = useState<LoraModelKey>('llama3-8b');
  const [scope, setScope] = useState<LoraTargetScope>('all-linear');
  const [realRank, setRealRank] = useState<number>(16);

  const toy = runToyLoraDemo(toyRank, initMode, toyAlpha);
  const outputDiff = Math.sqrt(
    toy.yMerged.reduce((acc, y, i) => {
      const d = y - (toy.yBase[i] ?? 0);
      return acc + d * d;
    }, 0),
  );

  const real = runRealLoraComparison(modelKey, realRank, scope);
  const maxScopeParams = Math.max(...real.byScope.map((s) => s.stats.trainableParams));

  return (
    <div className="lab-lrl">
      <div className="lab-lrl__tabs">
        <ToggleGroup
          aria-label="切换 LoRA 实验视图"
          options={LORA_TAB_OPTIONS}
          value={tab}
          onChange={(k) => {
            if (isLoraLabTab(k)) setTab(k);
          }}
        />
      </div>

      {tab === 'toy-matrix' ? (
        <>
          <div className="lab-lrl__controls">
            <ToggleGroup
              aria-label="选择 4×4 矩阵低秩分解的秩 r"
              options={TOY_RANK_OPTIONS}
              value={String(toyRank)}
              onChange={(k) => setToyRank(parseToyRank(k))}
            />
            <ToggleGroup
              aria-label="选择初始化与微调状态"
              options={TOY_INIT_OPTIONS}
              value={initMode}
              onChange={(k) => {
                if (isLoraInitMode(k)) setInitMode(k);
              }}
            />
            <Slider
              label="缩放超参 α"
              labelWidth="6.4em"
              min={1}
              max={8}
              step={1}
              value={toyAlpha}
              valueText={`α = ${toyAlpha}（倍率 α/r = ${(toyAlpha / toyRank).toFixed(2)}×）`}
              onChange={setToyAlpha}
            />
          </div>

          <div className="lab-lrl__kpis" aria-live="polite">
            <div className="lab-lrl__kpi">
              <span className="lab-lrl__kpi-label">
                B(4×{toyRank}) + A({toyRank}×4) 参数
              </span>
              <b className="lab-lrl__kpi-val">
                {toy.loraParams} / {toy.baseParams}（{toy.paramRatioPct.toFixed(0)}%）
              </b>
            </div>
            <div className="lab-lrl__kpi">
              <span className="lab-lrl__kpi-label">相对原输出偏移 ‖y − y₀‖</span>
              <b className="lab-lrl__kpi-val">{outputDiff.toFixed(3)}</b>
            </div>
            <div className="lab-lrl__kpi">
              <span className="lab-lrl__kpi-label">反向梯度状态（‖∂L/∂B‖ / ‖∂L/∂A‖）</span>
              <b className="lab-lrl__kpi-val">
                {toy.gradientAlive
                  ? `畅通（${toy.gradNormB.toFixed(2)} / ${toy.gradNormA.toFixed(2)}）`
                  : '归零死锁（0.00 / 0.00）'}
              </b>
            </div>
          </div>

          <div className="lab-lrl__matrices" aria-live="polite">
            <MatrixCard title="冻结原权重 W₀" subtitle="4×4（不更新）" matrix={toy.w0} />
            <MatrixCard
              title={`低秩增量 ΔW = (${toy.alpha}/${toy.rank})·BA`}
              subtitle={`秩 ≤ ${toy.rank}`}
              matrix={toy.deltaW}
              highlightNonZero
            />
            <MatrixCard title="合并权重 W₀ + ΔW" subtitle="推理零额外延迟" matrix={toy.mergedW} />
          </div>

          <p className="lab-lrl__readout" aria-live="polite">
            {initMode === 'b-zero-a-gauss'
              ? `第 0 步把 B 设为全零、A 随机初始化：此时 ΔW 严格为全零矩阵（‖y − y₀‖ = 0.000），完整保留预训练基座初始能力；同时反向梯度 ∂L/∂B 范数为 ${toy.gradNormB.toFixed(2)} ≠ 0（随缩放倍率 α/r = ${(toyAlpha / toyRank).toFixed(2)}× 成比例变化），第 1 步即可打破对称启动学习。试着固定 α 不动、切换 r = 1 → 4，观察 α/r 自动缩小抵消多通路叠加；或拖动 α 直接放大步幅。`
              : initMode === 'both-zero'
                ? `如果把 A 和 B 同时初始化为全零：哪怕把缩放超参 α 拉满到 ${toyAlpha}，乘积 Ax = 0 与 Bᵀg_y = 0 仍同时成立，导致 ∂L/∂B 与 ∂L/∂A 同步归零死锁，整条旁路永远学不到任何更新。`
                : `微调结束后，直接按矩阵加法把 W₀ + (${toyAlpha}/${toyRank})·BA 合并成一张同尺寸 4×4 权重（当前输出偏移 ${outputDiff.toFixed(3)}；拖动 α 可直接观察增量矩阵与输出偏移等比例放大）。部署推理时彻底消失旁路计算，延迟与原模型严格一致。`}
          </p>
        </>
      ) : (
        <>
          <div className="lab-lrl__controls">
            <ToggleGroup
              aria-label="选择真实大模型规格"
              options={REAL_MODEL_OPTIONS}
              value={modelKey}
              onChange={(k) => {
                if (isLoraModelKey(k)) setModelKey(k);
              }}
            />
            <ToggleGroup
              aria-label="选择 LoRA 挂载范围"
              options={SCOPE_OPTIONS}
              value={scope}
              onChange={(k) => {
                if (isLoraTargetScope(k)) setScope(k);
              }}
            />
            <ToggleGroup
              aria-label="选择低秩维度 r"
              options={REAL_RANK_OPTIONS}
              value={String(realRank)}
              onChange={(k) => setRealRank(Number(k))}
            />
          </div>

          <div className="lab-lrl__kpis" aria-live="polite">
            <div className="lab-lrl__kpi">
              <span className="lab-lrl__kpi-label">可训练参数量（占总参）</span>
              <b className="lab-lrl__kpi-val">
                {formatParamsShort(real.active.trainableParams)}（
                {real.active.trainableSharePct.toFixed(3)}%）
              </b>
            </div>
            <div className="lab-lrl__kpi">
              <span className="lab-lrl__kpi-label">相对全参压缩倍数</span>
              <b className="lab-lrl__kpi-val">
                {Math.round(real.active.compressionFactor).toLocaleString('en-US')}×
              </b>
            </div>
            <div className="lab-lrl__kpi">
              <span className="lab-lrl__kpi-label">BF16 适配器文件大小</span>
              <b className="lab-lrl__kpi-val">
                {real.active.adapterMiB >= 1024
                  ? `${(real.active.adapterMiB / 1024).toFixed(2)} GiB`
                  : `${real.active.adapterMiB.toFixed(1)} MiB`}{' '}
                （全模型 {real.active.fullWeightsGiB.toFixed(1)} GiB）
              </b>
            </div>
          </div>

          <div className="lab-lrl__bars">
            <div className="lab-lrl__section-title">
              同模型 {real.active.modelLabel}、r = {realRank} 下三档挂载范围的参数量对照
            </div>
            <ValueBars
              aria-label="不同挂载范围的 LoRA 可训练参数量对照"
              role="k"
              bars={real.byScope.map((item) => ({
                key: item.scope,
                label: item.shortLabel,
                ratio: maxScopeParams > 0 ? item.stats.trainableParams / maxScopeParams : 0,
                valueText: `${formatParamsShort(item.stats.trainableParams)} (${item.stats.trainableSharePct.toFixed(2)}%)`,
              }))}
            />
          </div>

          <p className="lab-lrl__readout" aria-live="polite">
            在 <b>{real.active.modelLabel}</b> 上按当前配置（每层挂{' '}
            <b>{real.active.adaptedMatricesPerLayer}</b> 个矩阵、秩 <b>r = {realRank}</b>
            ），仅需训练 <b>{formatParamsShort(real.active.trainableParams)}</b> 参数（全参的{' '}
            <b>{real.active.trainableSharePct.toFixed(3)}%</b>），单个客户专属适配器文件占约{' '}
            <b>
              {real.active.adapterMiB >= 1024
                ? `${(real.active.adapterMiB / 1024).toFixed(2)} GiB`
                : `${real.active.adapterMiB.toFixed(1)} MiB`}
            </b>
            （十进制{' '}
            {real.active.adapterDecimalMB >= 1000
              ? `${(real.active.adapterDecimalMB / 1000).toFixed(2)} GB`
              : `${real.active.adapterDecimalMB.toFixed(1)} MB`}
            ）。现代实战（QLoRA 与 2025《LoRA Without Regret》）均证实，把 LoRA 挂在含 SwiGLU MLP
            在内的<b>全线性层</b>上，
            {real.active.trainableSharePct <= 1
              ? '当前参数仍不到全参 1%，就能显著缩小与全参微调的能力差距。'
              : `高秩下可训练参数约占全参 ${real.active.trainableSharePct.toFixed(2)}%，虽超过 1% 仍远低于全参微调的 100%，可为大规模多域 SFT 提供更充足的更新秩容量。`}
          </p>
        </>
      )}
    </div>
  );
}
