import { useState } from 'react';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import {
  FAILURE_MODE_OPTIONS,
  getChatTemplateInspection,
  isChatTemplateStyle,
  isTemplateFailureMode,
  TEMPLATE_STYLE_OPTIONS,
} from './functions/chat-template-inspector';
import type { ChatTemplateStyle, TemplateFailureMode } from '../../shared/math/sft';
import './ChatTemplateInspectorExplorer.css';

const SPEAKER_LABEL: Record<'system' | 'user' | 'assistant' | 'tool', string> = {
  system: '系统',
  user: '用户',
  assistant: '助手',
  tool: '工具返回',
};

/** 7.2 对话模板、特殊词元、多轮损失掩码与模板故障诊断实验室。 */
export function ChatTemplateInspectorExplorer() {
  const [style, setStyle] = useState<ChatTemplateStyle>('llama3');
  const [failure, setFailure] = useState<TemplateFailureMode>('normal');
  const [selectedId, setSelectedId] = useState<string>('');

  const view = getChatTemplateInspection(style, failure);
  const activeSeg =
    view.segments.find((s) => s.id === selectedId) ??
    view.segments.find((s) => s.lossMask === 1) ??
    view.segments[0];

  return (
    <div className="lab-cti">
      <div className="lab-cti__controls">
        <ToggleGroup
          aria-label="选择对话模板协议"
          options={TEMPLATE_STYLE_OPTIONS}
          value={style}
          onChange={(k) => {
            if (isChatTemplateStyle(k)) {
              setStyle(k);
              setSelectedId('');
            }
          }}
        />
        <ToggleGroup
          aria-label="选择正常或模板故障场景"
          options={FAILURE_MODE_OPTIONS}
          value={failure}
          onChange={(k) => {
            if (isTemplateFailureMode(k)) setFailure(k);
          }}
        />
      </div>

      <div className="lab-cti__kpis" aria-live="polite">
        <div className="lab-cti__kpi">
          <span className="lab-cti__kpi-label">当前模板来源</span>
          <b className="lab-cti__kpi-val">{view.source}</b>
        </div>
        <div className="lab-cti__kpi">
          <span className="lab-cti__kpi-label">参与交叉熵损失的片段</span>
          <b className="lab-cti__kpi-val">
            {view.supervisedSegments} / {view.totalSegments} 段（其余掩码为 0）
          </b>
        </div>
      </div>

      <div className="lab-cti__stream" aria-live="polite">
        <div className="lab-cti__stream-head">
          <strong>模型实际读入的一维词元流（点击任意片段查看掩码原因）</strong>
          <span className="lab-cti__legend">
            <span className="lab-cti__dot lab-cti__dot--on" /> 算损失（mask=1）
            <span className="lab-cti__dot lab-cti__dot--off" /> 仅读上文（mask=0）
          </span>
        </div>

        <div className="lab-cti__chips">
          {view.segments.map((seg) => {
            const isSelected = activeSeg?.id === seg.id;
            return (
              <button
                key={seg.id}
                type="button"
                className={`lab-cti__seg ${
                  seg.lossMask === 1 ? 'lab-cti__seg--on' : 'lab-cti__seg--off'
                } ${seg.kind === 'control' ? 'lab-cti__seg--ctrl' : ''} ${
                  isSelected ? 'lab-cti__seg--selected' : ''
                }`}
                onClick={() => setSelectedId(seg.id)}
              >
                <span className="lab-cti__seg-meta">
                  {SPEAKER_LABEL[seg.speaker]} · mask={seg.lossMask}
                  {seg.tokenId ? ` · ID ${seg.tokenId}` : ''}
                </span>
                <code className="lab-cti__seg-text">
                  {seg.text.replace(/\n/g, '↵\n').replace(/\n$/, '')}
                </code>
              </button>
            );
          })}
        </div>

        {activeSeg ? (
          <div className="lab-cti__detail">
            <strong>
              选中片段（{SPEAKER_LABEL[activeSeg.speaker]}，损失掩码 = {activeSeg.lossMask}）
            </strong>
            <span>{activeSeg.note}</span>
          </div>
        ) : null}
      </div>

      <div
        className={`lab-cti__sim ${failure === 'normal' ? 'lab-cti__sim--ok' : 'lab-cti__sim--warn'}`}
        aria-live="polite"
      >
        <div className="lab-cti__sim-head">
          <strong>
            {failure === 'normal' ? '推理表现：边界清晰、正常停机' : '故障现场：解码失控示意'}
          </strong>
        </div>
        <p className="lab-cti__sim-output">{view.simulatedOutput}</p>
        <p className="lab-cti__readout">{view.failureDiagnosis}</p>
      </div>
    </div>
  );
}
