import { useState } from 'react';
import { Slider } from '../../../../design-system/controls/Slider';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { ValueBars } from '../../../../design-system/viz/ValueBars';
import {
  ALIGNMENTS,
  chatTotals,
  DEPTHS,
  describeChat,
  formatShare,
  isAlignment,
  MAX_TURNS,
  turnBlocks,
  type Alignment,
  type BlockState,
  type ChatModel,
} from './functions/chat-reuse';
import './ChatReuseExplorer.css';

const STATE_NAMES: Readonly<Record<BlockState, string>> = {
  new: '新算',
  recomputed: '重算',
  reused: '直接取用',
};

// 两种比法里最大的总量（单轮计算量一样多、聊满 MAX_TURNS 轮），条按它定满格，切换比法时条的长短可以直接比
const FULL_SHARE = chatTotals('compute', MAX_TURNS).encoderDecoder;

function depthText(model: ChatModel, alignment: Alignment): string {
  const depth = DEPTHS[alignment][model];
  return model === 'decoder-only'
    ? `${depth.decoder} 层`
    : `编码器 ${depth.encoder} 层 + 解码器 ${depth.decoder} 层`;
}

function History({ model, turns }: { model: ChatModel; turns: number }) {
  const rows = Array.from({ length: turns }, (_, i) => i + 1);
  const last = turnBlocks(model, turns);
  const counts = (state: BlockState) => last.filter((b) => b.state === state).length;
  const summary =
    model === 'decoder-only'
      ? `第 ${turns} 轮新算 ${counts('new')} 段，直接取用 ${counts('reused')} 段`
      : `第 ${turns} 轮新算 ${counts('new')} 段，重算 ${counts('recomputed')} 段`;
  return (
    <div
      className="lab-chat__history"
      role="img"
      aria-label={`每一轮各段话的处理方式。${summary}。`}
    >
      {rows.map((t) => (
        <div key={t} className="lab-chat__row" data-current={t === turns ? '' : undefined}>
          <span className="lab-chat__turn" aria-hidden="true">
            {t}
          </span>
          {turnBlocks(model, t).map((block, j) => (
            <span key={j} className="lab-chat__block" data-state={block.state} aria-hidden="true">
              {block.speaker === 'user' ? '问' : '答'}
            </span>
          ))}
        </div>
      ))}
    </div>
  );
}

/** 多轮对话：每一轮各段话是新算、重算还是直接取用，聊到第几轮一共算了多少。 */
export function ChatReuseExplorer() {
  const [turns, setTurns] = useState(6);
  const [alignment, setAlignment] = useState<Alignment>('params');
  const totals = chatTotals(alignment, turns);

  return (
    <div className="lab-chat">
      <div className="lab-chat__controls">
        <Slider
          label="聊到第几轮"
          labelWidth="5.5em"
          min={1}
          max={MAX_TURNS}
          step={1}
          value={turns}
          valueText={`第 ${turns} 轮`}
          onChange={setTurns}
        />
        <ToggleGroup
          aria-label="两种模型怎样配大小"
          options={ALIGNMENTS.map((a) => ({ key: a.key, label: a.name }))}
          value={alignment}
          onChange={(key) => {
            if (isAlignment(key)) setAlignment(key);
          }}
        />
      </div>

      <div className="lab-chat__panels">
        {(['decoder-only', 'encoder-decoder'] as const).map((model) => (
          <div key={model} className="lab-chat__panel">
            <p className="lab-chat__title">
              {model === 'decoder-only' ? '只用解码器' : '编码器加解码器'}
              <span className="lab-chat__depth">{depthText(model, alignment)}</span>
            </p>
            <History model={model} turns={turns} />
          </div>
        ))}
      </div>

      <p className="lab-chat__legend">
        {(['new', 'recomputed', 'reused'] as const).map((state) => (
          <span key={state} className="lab-chat__legend-item">
            <span className="lab-chat__key" data-state={state} aria-hidden="true" />
            {STATE_NAMES[state]}
          </span>
        ))}
        <span className="lab-chat__legend-note">每一行是一轮，问是用户说的，答是模型写的</span>
      </p>

      <ValueBars
        aria-label="聊到这一轮为止的总计算量"
        rowHeight={32}
        bars={[
          {
            key: 'decoder-only',
            label: '只用解码器',
            ratio: totals.decoderOnly / FULL_SHARE,
            valueText: `${formatShare(totals.decoderOnly)} 份`,
          },
          {
            key: 'encoder-decoder',
            label: '编码器加解码器',
            ratio: totals.encoderDecoder / FULL_SHARE,
            valueText: `${formatShare(totals.encoderDecoder)} 份`,
          },
        ]}
      />

      <p className="lab-chat__unit">
        条是聊到这一轮为止一共算了多少。1 份是只用解码器的模型聊一轮的计算量。
      </p>

      <p className="lab-chat__readout" aria-live="polite">
        {describeChat(alignment, turns)}
      </p>
    </div>
  );
}
