import { useState } from 'react';
import { formatNumber, subscript } from '../../../../design-system/viz/format';
import { MatrixGrid } from '../../../../design-system/viz/MatrixGrid';
import { TOY_DIMENSION, TOY_SENTENCES, TOY_VOCABULARY } from './definitions/toy-vocabulary';
import { lookUp, positionsOf } from './functions/token-lookup';
import './TokenLookupExplorer.css';

const PAPER_DIMENSION = 512;
const DIMENSION_LABELS = Array.from({ length: TOY_DIMENSION }, (_, i) => `d${subscript(i + 1)}`);
const VOCABULARY_LABELS = TOY_VOCABULARY.map((entry, i) => `${i + 1} ${entry.token}`);
const EMBEDDING = TOY_VOCABULARY.map((entry) => entry.vector);

// 默认选中句子里第一次出现的“苹果”：三个例句都有它，第一句还出现了两次
const FOCUS_TOKEN = '苹果';
const firstFocus = (sentence: number) =>
  Math.max(0, TOY_SENTENCES[sentence]?.tokens.indexOf(FOCUS_TOKEN) ?? 0);

/** 选一句话，点其中一个词元，看它的编号对应嵌入矩阵的哪一行，又被放进 X 的哪一行。 */
export function TokenLookupExplorer() {
  const [sentence, setSentence] = useState(0);
  const [position, setPosition] = useState(firstFocus(0));

  const tokens = TOY_SENTENCES[sentence]?.tokens ?? [];
  const { ids, rows } = lookUp(tokens, TOY_VOCABULARY);
  const id = ids[position] ?? 1;
  const token = tokens[position] ?? '';
  const sameRows = positionsOf(ids, id);
  const vector = (TOY_VOCABULARY[id - 1]?.vector ?? []).map((v) => formatNumber(v, 1)).join(', ');

  const chooseSentence = (index: number) => {
    setSentence(index);
    setPosition(firstFocus(index));
  };

  return (
    <div className="lab-tok">
      <div className="lab-tok__sentences" role="group" aria-label="选择例句">
        {TOY_SENTENCES.map((s, i) => (
          <button
            key={s.text}
            type="button"
            className="lab-tok__sentence"
            aria-pressed={i === sentence}
            onClick={() => chooseSentence(i)}
          >
            {s.text}
          </button>
        ))}
      </div>

      <div>
        <p className="lab-tok__step">① 切成词元，每个词元换成词表里的编号</p>
        <div className="lab-tok__tokens" role="group" aria-label="切分出的词元">
          {tokens.map((t, i) => (
            <button
              key={`${sentence}-${i}`}
              type="button"
              className="lab-tok__token"
              aria-pressed={i === position}
              data-same={ids[i] === id}
              aria-label={`词元“${t}”，编号 ${ids[i] ?? ''}`}
              onPointerEnter={() => setPosition(i)}
              onFocus={() => setPosition(i)}
              onClick={() => setPosition(i)}
            >
              <span className="lab-tok__text">{t}</span>
              <span className="lab-tok__id">#{ids[i]}</span>
            </button>
          ))}
        </div>
      </div>

      <div>
        <p className="lab-tok__step">② 按编号到嵌入矩阵 E 里取出那一行，按顺序叠成 X</p>
        <div className="lab-tok__matrices">
          <MatrixGrid
            name="E"
            subtitle={`嵌入矩阵，${TOY_VOCABULARY.length} × ${TOY_DIMENSION}`}
            values={EMBEDDING}
            rowLabels={VOCABULARY_LABELS}
            colLabels={DIMENSION_LABELS}
            highlight={{ rows: [id - 1] }}
            digits={1}
          />
          <span className="lab-tok__arrow" aria-hidden="true">
            →
          </span>
          <MatrixGrid
            name="X"
            subtitle={`这句话，${tokens.length} × ${TOY_DIMENSION}`}
            values={rows}
            rowLabels={tokens.map((t, i) => `${i + 1} ${t}`)}
            colLabels={DIMENSION_LABELS}
            highlight={{ rows: sameRows.map((p) => p - 1) }}
            digits={1}
          />
        </div>
      </div>

      <p className="lab-tok__readout" aria-live="polite">
        <span>
          “{token}”的编号是 {id}，取出 E 的第 {id} 行（{vector}），放进 X 的第 {sameRows.join('、')}{' '}
          行。
          {sameRows.length > 1 && '这几行逐位相同。'}
        </span>
        <span className="lab-tok__shape">
          X 的形状：{tokens.length} × {TOY_DIMENSION}。在论文的基础模型里，同一句话是{' '}
          {tokens.length} × {PAPER_DIMENSION}。
        </span>
      </p>
    </div>
  );
}
