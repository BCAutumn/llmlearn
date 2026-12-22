import { useState } from 'react';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { ValueBars } from '../../../../design-system/viz/ValueBars';
import { H100_VRAM_GIB, type ZeroStage } from '../../shared/math/pretraining';
import {
  buildTpWalkthroughSteps,
  CLUSTER_MODELS,
  CLUSTER_PRESETS,
  clusterModelByKey,
  CP_CHOICES,
  DP_CHOICES,
  evaluateClusterPlan,
  formatStaticGiB,
  isParallelismTab,
  PARALLELISM_TABS,
  parseZeroStage,
  PP_CHOICES,
  TP_CHOICES,
  ZERO_STAGE_OPTIONS,
  type ParallelismTab,
} from './functions/parallelism-explorer';
import './ParallelismExplorer.css';

const TP_STEPS = buildTpWalkthroughSteps();

/** 5.5 分布式训练显存与张量并行分块矩阵交互实验。 */
export function ParallelismExplorer() {
  const [tab, setTab] = useState<ParallelismTab>('zero-4d');
  const [presetKey, setPresetKey] = useState<string>('8b-dp');
  const [modelKey, setModelKey] = useState<string>('llama3-8b');
  const [zeroStage, setZeroStage] = useState<ZeroStage>(0);
  const [tp, setTp] = useState<number>(1);
  const [cp, setCp] = useState<number>(1);
  const [pp, setPp] = useState<number>(1);
  const [dp, setDp] = useState<number>(8);
  const [tpStepKey, setTpStepKey] = useState<string>('step1');

  const applyPreset = (key: string) => {
    const found = CLUSTER_PRESETS.find((p) => p.key === key);
    if (!found) return;
    setPresetKey(found.key);
    setModelKey(found.modelKey);
    setZeroStage(found.zeroStage);
    setTp(found.tp);
    setCp(found.cp);
    setPp(found.pp);
    setDp(found.dp);
  };

  const model = clusterModelByKey(modelKey);
  const res = evaluateClusterPlan(model, zeroStage, tp, cp, pp, dp);
  const fitsH100 = res.totalStaticGiB <= H100_VRAM_GIB;
  const maxBar = Math.max(H100_VRAM_GIB, res.totalStaticGiB);
  const activePreset = CLUSTER_PRESETS.find((p) => p.key === presetKey);
  const tpStep = TP_STEPS.find((s) => s.key === tpStepKey) ?? TP_STEPS[0];

  return (
    <div className="lab-par">
      <ToggleGroup
        aria-label="切换分布式并行视图"
        options={PARALLELISM_TABS}
        value={tab}
        onChange={(key) => {
          if (isParallelismTab(key)) setTab(key);
        }}
      />

      {tab === 'zero-4d' ? (
        <>
          <div className="lab-par__controls">
            <ToggleGroup
              aria-label="选择经典集群配置"
              options={CLUSTER_PRESETS.map((p) => ({ key: p.key, label: p.label }))}
              value={presetKey}
              onChange={applyPreset}
            />
            <ToggleGroup
              aria-label="选择模型规模"
              options={CLUSTER_MODELS.map((m) => ({ key: m.key, label: m.label }))}
              value={modelKey}
              onChange={(key) => {
                setModelKey(key);
                setPresetKey('');
              }}
            />
            <ToggleGroup
              aria-label="选择 ZeRO 分片阶段"
              options={ZERO_STAGE_OPTIONS}
              value={String(zeroStage)}
              onChange={(key) => {
                setZeroStage(parseZeroStage(key));
                setPresetKey('');
              }}
            />

            <div className="lab-par__dims">
              <div className="lab-par__dim">
                <span className="lab-par__dim-label">张量并行 TP（推荐 ≤ 8 机内 NVLink）</span>
                <ToggleGroup
                  aria-label="选择张量并行度 TP"
                  options={TP_CHOICES.map((n) => ({ key: String(n), label: `TP=${n}` }))}
                  value={String(tp)}
                  onChange={(key) => {
                    setTp(Number(key));
                    setPresetKey('');
                  }}
                />
              </div>
              <div className="lab-par__dim">
                <span className="lab-par__dim-label">流水线并行 PP（按层跨机切分）</span>
                <ToggleGroup
                  aria-label="选择流水线并行度 PP"
                  options={PP_CHOICES.map((n) => ({ key: String(n), label: `PP=${n}` }))}
                  value={String(pp)}
                  onChange={(key) => {
                    setPp(Number(key));
                    setPresetKey('');
                  }}
                />
              </div>
              <div className="lab-par__dim">
                <span className="lab-par__dim-label">数据并行 DP / ZeRO 分片数</span>
                <ToggleGroup
                  aria-label="选择数据并行度 DP"
                  options={DP_CHOICES.map((n) => ({ key: String(n), label: `DP=${n}` }))}
                  value={String(dp)}
                  onChange={(key) => {
                    setDp(Number(key));
                    setPresetKey('');
                  }}
                />
              </div>
              <div className="lab-par__dim">
                <span className="lab-par__dim-label">上下文并行 CP（切长序列激活）</span>
                <ToggleGroup
                  aria-label="选择上下文并行度 CP"
                  options={CP_CHOICES.map((n) => ({ key: String(n), label: `CP=${n}` }))}
                  value={String(cp)}
                  onChange={(key) => {
                    setCp(Number(key));
                    setPresetKey('');
                  }}
                />
              </div>
            </div>
          </div>

          <div className="lab-par__kpis" aria-live="polite">
            <div className="lab-par__kpi">
              <span className="lab-par__kpi-label">集群总卡数 (TP×CP×PP×DP)</span>
              <b className="lab-par__kpi-val">{res.totalGpus.toLocaleString()} 张 GPU</b>
            </div>
            <div className="lab-par__kpi">
              <span className="lab-par__kpi-label">单卡静态训练显存</span>
              <b className="lab-par__kpi-val">{formatStaticGiB(res.totalStaticGiB)}</b>
            </div>
            <div className="lab-par__kpi">
              <span className="lab-par__kpi-label">相对单卡缩减</span>
              <b className="lab-par__kpi-val">{res.reductionFactor.toFixed(1)}×</b>
            </div>
            <div className="lab-par__kpi">
              <span className="lab-par__kpi-label">每步 DP 通信量</span>
              <b className="lab-par__kpi-val">
                {res.dpCommMultiplier === 0 ? '0（无 DP）' : `${res.dpCommMultiplier}Ψ_local`}
              </b>
            </div>
          </div>

          {res.tpExceedsNode && (
            <div className="lab-par__alert" role="status">
              注意：当前 TP = {tp} 超出了单台 8 卡 NVLink 服务器（900 GB/s）的范围，每层 4 次阻塞式
              All-Reduce 将被迫跨机走约 50 GB/s 的 InfiniBand，实际算力利用率会大幅下跌。
            </div>
          )}

          <div className="lab-par__bars">
            <ValueBars
              aria-label="单卡静态显存三项构成与 80 GiB H100 上限对照"
              rowHeight={32}
              bars={[
                {
                  key: 'weights',
                  label: 'BF16 权重',
                  ratio: res.weightsGiB / maxBar,
                  valueText: formatStaticGiB(res.weightsGiB),
                },
                {
                  key: 'grads',
                  label: 'BF16 梯度',
                  ratio: res.gradsGiB / maxBar,
                  valueText: formatStaticGiB(res.gradsGiB),
                },
                {
                  key: 'opt',
                  label: 'AdamW FP32 状态',
                  ratio: res.optimizerGiB / maxBar,
                  valueText: formatStaticGiB(res.optimizerGiB),
                },
                {
                  key: 'h100',
                  label: '单张 H100 显存上限',
                  ratio: H100_VRAM_GIB / maxBar,
                  valueText: '80 GiB',
                },
              ]}
            />
          </div>

          <p className="lab-par__readout" aria-live="polite">
            {activePreset ? `${activePreset.note} ` : ''}
            当前 <b>{model.label}</b> 在{' '}
            <b>
              TP={tp} · CP={cp} · PP={pp} · DP={dp}
            </b>{' '}
            与 <b>{ZERO_STAGE_OPTIONS[zeroStage].label}</b> 下，单卡静态状态占{' '}
            <b>{formatStaticGiB(res.totalStaticGiB)}</b>（
            {fitsH100
              ? `装得进 80 GiB 单卡，余约 ${formatStaticGiB(H100_VRAM_GIB - res.totalStaticGiB)} 给前向激活与缓存`
              : '仍超出 80 GiB 单卡静态容量，需提升 ZeRO 阶段或加大 TP / PP'}
            ）。
            {cp > 1 && ` 上下文并行 CP=${cp} 会把超长序列的前向激活显存同步切分为 1/${cp}。`}
          </p>
        </>
      ) : (
        <>
          <ToggleGroup
            aria-label="切换张量并行计算步骤"
            options={TP_STEPS.map((s) => ({ key: s.key, label: s.label }))}
            value={tpStep.key}
            onChange={setTpStepKey}
          />

          <div className="lab-par__tp-cards" aria-live="polite">
            <div className="lab-par__tp-card">
              <div className="lab-par__tp-head">
                <span>GPU 0（持有 A₁ 与 B₁）</span>
                <span className="lab-par__tp-badge">{tpStep.commBadge}</span>
              </div>
              <p className="lab-par__tp-eq">{tpStep.gpu0Text}</p>
            </div>
            <div className="lab-par__tp-card">
              <div className="lab-par__tp-head">
                <span>GPU 1（持有 A₂ 与 B₂）</span>
                <span className="lab-par__tp-badge">{tpStep.commBadge}</span>
              </div>
              <p className="lab-par__tp-eq">{tpStep.gpu1Text}</p>
            </div>
          </div>

          <div className="lab-par__tp-ref">
            <span>单卡全量参考：ReLU(x · A) · B = [2, 0, 0, 3] · B = [5, 4]</span>
            <span>整块 MLP 同步次数：仅 1 次 All-Reduce</span>
          </div>

          <p className="lab-par__readout" aria-live="polite">
            {tpStep.summary}
          </p>
        </>
      )}
    </div>
  );
}
