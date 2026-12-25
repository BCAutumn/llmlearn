import { useState } from 'react';
import { Slider } from '../../../../design-system/controls/Slider';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { LinePlot } from '../../../../design-system/viz/LinePlot';
import {
  BATCH_STEPS,
  batchFromSliderIndex,
  buildEpTrafficView,
  buildInferenceView,
  HOT_SKEW_OPTIONS,
  isSystemCostTab,
  NODE_LIMIT_OPTIONS,
  PRECISION_OPTIONS,
  SYSTEM_COST_TABS,
  SYSTEM_MODEL_OPTIONS,
  ULTRA_EP_OPTIONS,
  type SystemCostTab,
} from './functions/moe-system-cost-lab';
import './MoeSystemCostLabExplorer.css';

function formatGiB(gib: number): string {
  if (gib >= 1024) return `${(gib / 1024).toFixed(2)} TiB`;
  if (gib < 10) return `${gib.toFixed(2)} GiB`;
  return `${gib.toFixed(1)} GiB`;
}

/** 6.5 MoE 系统账单实验室：推理并发权重读取悖论 + 跨节点 EP All-to-All 拓扑。 */
export function MoeSystemCostLabExplorer() {
  const [tab, setTab] = useState<SystemCostTab>('inference');
  const [modelKey, setModelKey] = useState<string>('deepseek-v3');
  const [precision, setPrecision] = useState<'bf16' | 'fp4-fp8'>('bf16');
  const [batchIdx, setBatchIdx] = useState<number>(0);

  const [maxNodes, setMaxNodes] = useState<number>(4);
  const [hotSkew, setHotSkew] = useState<number>(2);
  const [ultraEp, setUltraEp] = useState<boolean>(false);

  const batchSize = batchFromSliderIndex(batchIdx);
  const { profile, curvePoints } = buildInferenceView(modelKey, batchSize, precision === 'fp4-fp8');
  const epRes = buildEpTrafficView(maxNodes, hotSkew, ultraEp);

  return (
    <div className="lab-msc">
      <ToggleGroup
        aria-label="切换 MoE 系统账单视图"
        options={SYSTEM_COST_TABS}
        value={tab}
        onChange={(k) => {
          if (isSystemCostTab(k)) setTab(k);
        }}
      />

      {tab === 'inference' ? (
        <>
          <div className="lab-msc__controls">
            <ToggleGroup
              aria-label="选择推理分析模型"
              options={SYSTEM_MODEL_OPTIONS}
              value={modelKey}
              onChange={setModelKey}
            />
            <ToggleGroup
              aria-label="选择权重存储精度"
              options={PRECISION_OPTIONS}
              value={precision}
              onChange={(k) => setPrecision(k === 'fp4-fp8' ? 'fp4-fp8' : 'bf16')}
            />
            <Slider
              label="并发批次 B"
              labelWidth="5.8em"
              min={0}
              max={BATCH_STEPS.length - 1}
              step={1}
              value={batchIdx}
              valueText={`B = ${batchSize} 词元/步`}
              onChange={setBatchIdx}
            />
          </div>

          <div className="lab-msc__kpis" aria-live="polite">
            <div className="lab-msc__kpi">
              <span className="lab-msc__kpi-label">预期唤醒路由专家</span>
              <b className="lab-msc__kpi-val">
                {profile.expectedRoutedHitCount.toFixed(1)} / {profile.totalRoutedExperts}（
                {(profile.expectedRoutedHitRatio * 100).toFixed(1)}%）
              </b>
            </div>
            <div className="lab-msc__kpi">
              <span className="lab-msc__kpi-label">单步读取 / 常驻权重</span>
              <b className="lab-msc__kpi-val">
                {formatGiB(profile.bytesReadGiB)} / {formatGiB(profile.totalWeightGiB)}
              </b>
            </div>
            <div className="lab-msc__kpi">
              <span className="lab-msc__kpi-label">平均每输出词元读取</span>
              <b className="lab-msc__kpi-val">{formatGiB(profile.avgBytesReadPerTokenGiB)}/词元</b>
            </div>
            <div className="lab-msc__kpi">
              <span className="lab-msc__kpi-label">MoE / 同总参稠密算术强度</span>
              <b className="lab-msc__kpi-val">
                {profile.arithmeticIntensity.toFixed(1)} vs.{' '}
                {profile.denseEquivIntensity.toFixed(1)} FLOPs/B
              </b>
            </div>
          </div>

          <div className="lab-msc__plot-card">
            <div className="lab-msc__plot-title">
              解码批次 B 增大时，路由专家被唤醒比例 1 − (1 − K/E)^B 迅速逼近 100%
            </div>
            <LinePlot
              aria-label="不同并发批次下 MoE 预期被唤醒路由专家比例"
              height={195}
              marginLeft={48}
              x={{
                domain: [0, 256],
                ticks: [1, 32, 64, 128, 192, 256],
                label: '批次大小 B',
              }}
              y={{
                domain: [0, 1.05],
                ticks: [0, 0.25, 0.5, 0.75, 1.0],
                format: (v) => `${Math.round(v * 100)}%`,
                label: '唤醒比例',
              }}
              series={[
                {
                  key: 'hit-curve',
                  variant: 'main',
                  points: curvePoints,
                },
              ]}
              markers={[
                {
                  key: 'current-b',
                  point: { x: batchSize, y: profile.expectedRoutedHitRatio },
                  emphasis: 'strong',
                  guides: true,
                  label: `B=${batchSize} (${(profile.expectedRoutedHitRatio * 100).toFixed(1)}%)`,
                  placement: batchSize > 160 ? ['below', 'left'] : ['above', 'right'],
                },
              ]}
            />
          </div>

          <p className="lab-msc__readout" aria-live="polite">
            在并发批次 <b>B = {batchSize}</b> 下，<b>{profile.modelName}</b> 单步需从显存搬运约{' '}
            <b>{formatGiB(profile.bytesReadGiB)}</b> 权重（占常驻总权重的{' '}
            <b>{(profile.readWeightRatio * 100).toFixed(1)}%</b>），但因同步吐出 {batchSize}{' '}
            个词元，<b>平均每词元分摊读取已降至 {formatGiB(profile.avgBytesReadPerTokenGiB)}</b>
            ，吞吐仍在随并发提升。同时须看清另一面：MoE 算术强度仅{' '}
            <b>
              {profile.arithmeticIntensity.toFixed(1)} FLOPs/Byte
            </b>，明显低于同总参稠密模型的{' '}
            <b>{profile.denseEquivIntensity.toFixed(1)} FLOPs/Byte</b>
            {precision === 'fp4-fp8'
              ? '（按权重压缩存储、计算前反量化回 BF16 执行矩阵乘估算，搬运量压至约 1/4 使算术强度相应提升约 4 倍，对照 H100 BF16 拐点约 295 FLOPs/Byte）'
              : '（H100 BF16 算力饱和拐点约 295 FLOPs/Byte）'}
            ——因此高并发 MoE 服务仍需更大批量、KV 缓存优化与大 EP 来提高权重复用率。
          </p>
        </>
      ) : (
        <>
          <div className="lab-msc__controls">
            <ToggleGroup
              aria-label="选择跨节点路由上限 M"
              options={NODE_LIMIT_OPTIONS}
              value={String(maxNodes)}
              onChange={(k) => setMaxNodes(Number(k))}
            />
            <ToggleGroup
              aria-label="选择热点专家倾斜倍率"
              options={HOT_SKEW_OPTIONS}
              value={String(hotSkew)}
              onChange={(k) => setHotSkew(Number(k))}
            />
            <ToggleGroup
              aria-label="切换 UltraEP 热点动态复制"
              options={ULTRA_EP_OPTIONS}
              value={ultraEp ? 'on' : 'off'}
              onChange={(k) => setUltraEp(k === 'on')}
            />
          </div>

          <div className="lab-msc__kpis" aria-live="polite">
            <div className="lab-msc__kpi">
              <span className="lab-msc__kpi-label">目标节点上限 / 最坏远端拷贝</span>
              <b className="lab-msc__kpi-val">
                {epRes.worstCaseTargetNodes} 节点 / 最坏 {epRes.worstCaseRemoteNodes} 远端（降{' '}
                {epRes.crossNodeReductionPct.toFixed(1)}%）
              </b>
            </div>
            <div className="lab-msc__kpi">
              <span className="lab-msc__kpi-label">均匀抽样教学模型期望命中</span>
              <b className="lab-msc__kpi-val">{epRes.expectedNodesHit.toFixed(2)} / 8 节点</b>
            </div>
            <div className="lab-msc__kpi">
              <span className="lab-msc__kpi-label">热点木桶排队拖慢</span>
              <b className="lab-msc__kpi-val">{epRes.stragglerSlowdown.toFixed(2)}×</b>
            </div>
          </div>

          <div className="lab-msc__nodes" aria-live="polite">
            <div className="lab-msc__nodes-title">
              EP = 64 跨 8 台 8 卡服务器（每机 32 个专家）：节点 0
              出发词元的最坏跨机投递示意（不强制含本地节点）
            </div>
            <div className="lab-msc__node-grid">
              {Array.from({ length: 8 }, (_, idx) => {
                const isSource = idx === 0;
                const isRemoteHit = !isSource && idx <= epRes.worstCaseRemoteNodes;
                return (
                  <div
                    key={idx}
                    className={`lab-msc__node ${
                      isSource
                        ? 'lab-msc__node--src'
                        : isRemoteHit
                          ? 'lab-msc__node--hit'
                          : 'lab-msc__node--skip'
                    }`}
                  >
                    <strong>节点 {idx}</strong>
                    <span>
                      专家 {idx * 32 + 1}–{(idx + 1) * 32}
                    </span>
                    <em>
                      {isSource
                        ? epRes.maxNodesPerToken >= 8
                          ? '出发节点（含本地）'
                          : '出发节点（最坏未入选）'
                        : isRemoteHit
                          ? '跨机 IB 投递'
                          : '屏蔽零流量'}
                    </em>
                  </div>
                );
              })}
            </div>
          </div>

          <p className="lab-msc__readout" aria-live="polite">
            以 DeepSeek-V3 的 <b>8 节点 × 8 卡（EP=64）</b> 为例：不加限制时 1 个词元的 Top-8
            专家平均命中 <b>5.29</b> 个节点、最坏跨越 <b>7</b> 个远端节点；设为{' '}
            <b>M = {epRes.maxNodesPerToken}</b> 后，目标节点上限由 8 降至{' '}
            <b>{epRes.worstCaseTargetNodes}</b>（降{' '}
            <b>{epRes.targetNodeReductionPct.toFixed(1)}%</b>），在受限候选池内精确无放回期望命中{' '}
            <b>{epRes.expectedNodesHit.toFixed(2)}</b> 个节点，即便出发节点未入选最坏也只跨{' '}
            <b>{epRes.worstCaseRemoteNodes}</b> 个远端节点（若含本地则为{' '}
            {Math.max(0, epRes.worstCaseTargetNodes - 1)} 个，最坏跨机降{' '}
            <b>{epRes.crossNodeReductionPct.toFixed(1)}%</b>）。
            {ultraEp
              ? `再叠加 UltraEP 热点动态双副本，${hotSkew.toFixed(1)}× 热点排队拖慢从 ${hotSkew.toFixed(2)}× 压低至约 ${epRes.stragglerSlowdown.toFixed(2)}×。`
              : `当出现 ${hotSkew.toFixed(1)}× 热点专家倾斜时，单卡长尾会把整组同步拖慢至 ${epRes.stragglerSlowdown.toFixed(2)}×；可切换开启 UltraEP 观察热点副本分流效果。`}
          </p>
        </>
      )}
    </div>
  );
}
