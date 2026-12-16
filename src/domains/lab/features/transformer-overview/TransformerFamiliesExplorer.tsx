import { useState } from 'react';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { FAMILIES, isModelFamily, type ModelFamily } from './definitions/families';
import { TransformerOverviewFigure } from './TransformerOverviewFigure';

/** 三个家族各留下 Transformer 的哪一半：切换家族，去掉的部分变淡。 */
export function TransformerFamiliesExplorer() {
  const [family, setFamily] = useState<ModelFamily>('encoder-decoder');
  const info = FAMILIES.find((f) => f.key === family);

  return (
    <div className="lab-tf-families">
      <ToggleGroup
        aria-label="看哪一个家族的结构"
        options={FAMILIES}
        value={family}
        onChange={(key) => {
          if (isModelFamily(key)) setFamily(key);
        }}
      />
      <TransformerOverviewFigure family={family} />
      <p className="lab-tf-families__readout" aria-live="polite">
        {info?.readout}
      </p>
    </div>
  );
}
