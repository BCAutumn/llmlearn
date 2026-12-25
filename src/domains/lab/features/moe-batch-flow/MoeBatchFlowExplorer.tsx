import { useState } from 'react';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import {
  BATCH_EIGHT_TOKENS,
  BATCH_FLOW_STEPS,
  CAPACITY_MODE_OPTIONS,
  GPU_SPLIT_OPTIONS,
  isBatchFlowStep,
  simulateMoeBatchFlow,
  type BatchFlowStep,
} from './functions/moe-batch-flow';
import './MoeBatchFlowExplorer.css';

/** 6.3 节交互实验：8 词元、4 专家、Top-2 完整批处理（路由 → 派发 → 计算 → 回收），支持容量上限与两卡 EP 对照。 */
export function MoeBatchFlowExplorer() {
  const [step, setStep] = useState<BatchFlowStep>('dispatch');
  const [capMode, setCapMode] = useState<'dropless' | 'cap4'>('dropless');
  const [gpuMode, setGpuMode] = useState<'single' | 'ep2'>('single');

  const sim = simulateMoeBatchFlow(capMode === 'cap4' ? 4 : null, gpuMode === 'ep2');

  return (
    <div className="lab-mbf">
      <div className="lab-mbf__controls">
        <ToggleGroup
          aria-label="选择 MoE 批处理执行阶段"
          options={BATCH_FLOW_STEPS}
          value={step}
          onChange={(k) => {
            if (isBatchFlowStep(k)) setStep(k);
          }}
        />
        <div className="lab-mbf__toggles">
          <ToggleGroup
            aria-label="切换专家容量上限"
            options={CAPACITY_MODE_OPTIONS}
            value={capMode}
            onChange={(k) => setCapMode(k === 'cap4' ? 'cap4' : 'dropless')}
          />
          <ToggleGroup
            aria-label="切换单卡与两卡专家并行"
            options={GPU_SPLIT_OPTIONS}
            value={gpuMode}
            onChange={(k) => setGpuMode(k === 'ep2' ? 'ep2' : 'single')}
          />
        </div>
      </div>

      <div className="lab-mbf__kpis" aria-live="polite">
        <div className="lab-mbf__kpi">
          <span className="lab-mbf__kpi-label">输入词元 / 总派发槽位</span>
          <b className="lab-mbf__kpi-val">
            {sim.totalTokens} 词元 → {sim.totalSlots} 份（Top-2）
          </b>
        </div>
        <div className="lab-mbf__kpi">
          <span className="lab-mbf__kpi-label">各专家负载（最忙 / 最闲）</span>
          <b className="lab-mbf__kpi-val">
            [6, 5, 3, 2]（{sim.maxBucketLoad} : {sim.minBucketLoad} = 3×）
          </b>
        </div>
        <div className="lab-mbf__kpi">
          <span className="lab-mbf__kpi-label">当前丢弃槽位</span>
          <b className="lab-mbf__kpi-val">
            {sim.totalDroppedSlots} / {sim.totalSlots} 份
          </b>
        </div>
        <div className="lab-mbf__kpi">
          <span className="lab-mbf__kpi-label">
            {gpuMode === 'ep2' ? '跨卡 All-to-All 派发量' : '跨卡通信量'}
          </span>
          <b className="lab-mbf__kpi-val">
            {gpuMode === 'ep2' ? `${sim.crossGpuDispatchCount} 份往返` : '0（单卡本地）'}
          </b>
        </div>
      </div>

      {step === 'route' ? (
        <div className="lab-mbf__token-grid" aria-live="polite">
          {BATCH_EIGHT_TOKENS.map((t) => (
            <div key={t.index} className="lab-mbf__token-card">
              <div className="lab-mbf__token-head">
                <strong>
                  #{t.index}「{t.token}」
                </strong>
                {gpuMode === 'ep2' && <span className="lab-mbf__gpu-tag">GPU {t.homeGpu}</span>}
              </div>
              <div className="lab-mbf__picks">
                <span className="lab-mbf__pick">
                  首选 E{t.firstExpert}（{t.firstWeight.toFixed(2)}）
                </span>
                <span className="lab-mbf__pick lab-mbf__pick--sub">
                  次选 E{t.secondExpert}（{t.secondWeight.toFixed(2)}）
                </span>
              </div>
            </div>
          ))}
        </div>
      ) : step === 'dispatch' || step === 'compute' ? (
        <div className="lab-mbf__bucket-grid" aria-live="polite">
          {sim.buckets.map((bucket) => (
            <div key={bucket.expertId} className="lab-mbf__bucket">
              <div className="lab-mbf__bucket-head">
                <strong>专家 E{bucket.expertId}</strong>
                <span className="lab-mbf__bucket-meta">
                  {gpuMode === 'ep2' ? `驻留 GPU ${bucket.ownerGpu} · ` : ''}
                  收到 {bucket.received.length} 份
                  {bucket.droppedCount > 0 ? `（满容丢 ${bucket.droppedCount}）` : ''}
                </span>
              </div>
              <div className="lab-mbf__slot-list">
                {bucket.received.map((slot, idx) => (
                  <div
                    key={`${bucket.expertId}-${slot.tokenIndex}`}
                    className={`lab-mbf__slot ${slot.dropped ? 'lab-mbf__slot--dropped' : ''} ${
                      slot.crossGpu && !slot.dropped ? 'lab-mbf__slot--remote' : ''
                    }`}
                  >
                    <span>
                      {idx + 1}. #{slot.tokenIndex}「{slot.token}」
                    </span>
                    <span className="lab-mbf__slot-tag">
                      {slot.dropped
                        ? '超容跳过'
                        : step === 'compute'
                          ? `批算 E${bucket.expertId}(x)`
                          : slot.crossGpu
                            ? `GPU ${slot.homeGpu}→${slot.targetGpu}`
                            : '本地进桶'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="lab-mbf__token-grid" aria-live="polite">
          {sim.combineRows.map((row) => (
            <div
              key={row.index}
              className={`lab-mbf__token-card ${
                row.droppedBranches > 0 ? 'lab-mbf__token-card--warn' : ''
              }`}
            >
              <div className="lab-mbf__token-head">
                <strong>
                  #{row.index}「{row.token}」
                </strong>
                <span className="lab-mbf__gpu-tag">
                  {row.droppedBranches === 0
                    ? '2 路完整合成'
                    : row.keptBranches === 1
                      ? '缺 1 路输出'
                      : '两路全跳过（走残差）'}
                </span>
              </div>
              <div className="lab-mbf__picks">
                {row.activeBranches.map((br) => (
                  <span
                    key={br.expertId}
                    className={`lab-mbf__pick ${br.dropped ? 'lab-mbf__pick--dropped' : ''}`}
                  >
                    {br.dropped
                      ? `E${br.expertId} 已丢弃（0）`
                      : `${br.gateWeight.toFixed(2)}·E${br.expertId}(x)${br.crossGpu ? ' ⇄跨卡' : ''}`}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      <p className="lab-mbf__readout" aria-live="polite">
        {step === 'route' && (
          <>
            第 1 步（路由）：8 个词元并行与路由器矩阵做点积并选出 Top-2，产生 <b>16 条派发去向</b>
            。此时 8 个向量仍按原始句子顺序整齐排在一起，尚未重新分组。
          </>
        )}
        {step === 'dispatch' && (
          <>
            第 2 步（分组派发 Dispatch）：把原本按句子排列的 8 个向量复制并按目标专家重新装进 4
            个桶——你会看到 <b>E1 涌入 6 份、E2 涌入 5 份、E3 收到 3 份、E4 只有 2 份</b>
            ，最忙专家是最闲专家的 3 倍。
            {gpuMode === 'ep2'
              ? ` 在两卡 EP 下，共有 ${sim.crossGpuDispatchCount} 份向量需要通过跨卡 All-to-All 发往另一张 GPU。`
              : ' 试着切到“两卡 EP”观察跨卡 All-to-All 派发，或切到“容量上限 = 4”看溢出截断。'}
          </>
        )}
        {step === 'compute' && (
          <>
            第 3 步（专家批量计算）：每个专家把桶里收齐的向量拼成一块规整小矩阵，一次完成前馈网络
            FFN 矩阵乘法。
            {capMode === 'cap4'
              ? ` 开启容量上限 = 4 后，E1 只能处理前 4 份（丢弃「。」与「<eos>」），E2 丢弃「。」，总共 ${sim.totalDroppedSlots} 份被直接跳过；与此同时 E3、E4 却还留着空槽！`
              : ' 无丢词模式下全部 16 份都能算完，但 E1（6 份）耗时是 E4（2 份）的 3 倍，后者的显卡算完后必须等待 E1 收尾。'}
          </>
        )}
        {step === 'combine' && (
          <>
            第 4 步（回收合并 Combine）：把专家算好的输出向量按原位置编号送回各自的 8 个位置
            {gpuMode === 'ep2' ? '（两卡 EP 下需再跑一趟反向 All-to-All）' : ''}
            ，再乘上各自的门控系数加总并汇入残差连接。
            {capMode === 'cap4'
              ? ' 注意第 7 位「。」的 E1 和 E2 分支双双超容被丢弃，该词元在本层只能靠残差连接原样透传给下一层！'
              : ' 全部 8 个词元完整收回两路专家向量，随后整体送入下一层 Transformer。'}
          </>
        )}
      </p>
    </div>
  );
}
