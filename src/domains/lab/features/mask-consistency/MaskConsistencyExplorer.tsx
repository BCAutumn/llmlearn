import { useState } from 'react';
import { Slider } from '../../../../design-system/controls/Slider';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { MatrixGrid } from '../../../../design-system/viz/MatrixGrid';
import { TARGET_INPUT, TARGET_NEXT } from '../../shared/toy-translation/toy-translation';
import { compareGenerationWithTraining, SENTENCE_LENGTH } from './functions/mask-consistency';
import './MaskConsistencyExplorer.css';

const MASK_OPTIONS = [
  { key: 'on', label: '加掩码' },
  { key: 'off', label: '不加掩码' },
];
const quote = (words: readonly string[]) => words.map((w) => `“${w}”`).join('');

/** 生成到第 t 步时只算前 t 个词，训练时整句一次算：比较两边的各行是否相同。 */
export function MaskConsistencyExplorer() {
  const [step, setStep] = useState(3);
  const [maskOn, setMaskOn] = useState(true);
  const c = compareGenerationWithTraining(step, maskOn);
  const prefix = TARGET_INPUT.slice(0, step);
  const last = prefix[step - 1] ?? '';
  const next = TARGET_NEXT[step - 1] ?? '';
  const different = new Set(c.differentRows);
  const trainingLabels = TARGET_INPUT.map((w, i) =>
    i < step ? `${w} ${different.has(i) ? '≠' : '='}` : w,
  );

  let verdict: string;
  if (maskOn) {
    verdict = `加了掩码，这 ${step} 行和训练时整句算出的前 ${step} 行一模一样（标着 =）。训练时每个位置的处境，和生成时完全相同。`;
  } else if (step < SENTENCE_LENGTH) {
    const first = TARGET_INPUT[0];
    const future = TARGET_INPUT.slice(step);
    verdict = `不加掩码，这 ${step} 行全都和训练时不同（标着 ≠）。比如“${first}”这一行，训练时还看得到 ${quote(future)}，生成到这一步时它们还没写出来。`;
  } else {
    verdict =
      '不加掩码时，写到最后一步整句都在输入里，两边恰好一样。往回拖到前面几步看看：那时各行都和训练时不同。';
  }

  return (
    <div className="lab-maskc">
      <div className="lab-maskc__controls">
        <Slider
          label="生成到第几步"
          labelWidth="7em"
          min={1}
          max={SENTENCE_LENGTH}
          step={1}
          value={step}
          valueText={`第 ${step} 步`}
          onChange={setStep}
        />
        <ToggleGroup
          aria-label="掩码"
          options={MASK_OPTIONS}
          value={maskOn ? 'on' : 'off'}
          onChange={(key) => setMaskOn(key === 'on')}
        />
      </div>

      <div className="lab-maskc__matrices">
        <MatrixGrid
          name="生成时"
          subtitle={`只有前 ${step} 个词，${step} × ${step}`}
          values={c.generation}
          rowLabels={[...prefix]}
          colLabels={[...prefix]}
          highlight={{ rows: c.differentRows }}
          heat
          digits={2}
        />
        <MatrixGrid
          name="训练时"
          subtitle={`整句一次算，${SENTENCE_LENGTH} × ${SENTENCE_LENGTH}`}
          values={c.training}
          rowLabels={trainingLabels}
          colLabels={[...TARGET_INPUT]}
          highlight={{ rows: c.differentRows }}
          heat
          digits={2}
        />
      </div>

      <p className="lab-maskc__readout" aria-live="polite">
        第 {step} 步，解码器的输入是 {quote(prefix)}，用最后一行“{last}”预测下一个词“{next}”。
        {verdict}
      </p>
    </div>
  );
}
