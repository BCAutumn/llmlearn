import type { ReactNode } from 'react';
import type { ModelFamily } from './definitions/families';
import './TransformerOverviewFigure.css';

// 左塔是编码器，右塔是解码器，从下往上读，和论文图 1 的方向一致
const EX = 100;
const DX = 360;
const GAP_X = 230;
const BOX_W = 156;
const FRAME_W = 172;

const PAPER_DESCRIPTION =
  'Transformer 的全貌，从下往上读。左边是编码器：原文查嵌入、加位置编码，经过 6 个编码器层，每层是自注意力和前馈网络，各带残差和层归一化。右边是解码器：右移一位的译文查嵌入、加位置编码，经过 6 个解码器层，每层是带掩码的自注意力、交叉注意力和前馈网络。编码器的输出作为键和值送进交叉注意力，查询来自解码器。解码器顶上是线性层和 softmax，输出下一个词的概率。';

const FAMILY_DESCRIPTION: Record<ModelFamily, string> = {
  'encoder-decoder':
    '编码器加解码器，和 2017 年的原版结构相同，各 12 层。左边的编码器读输入，右边的解码器每层是带掩码的自注意力、交叉注意力和前馈网络，交叉注意力查编码器的输出。顶上输出下一个词的概率。',
  'encoder-only':
    '只用编码器，12 层。右边的解码器整个变淡，表示去掉了。编码器每层是不加掩码的自注意力和前馈网络；最后一层每个位置的向量经过线性层和 softmax，输出被遮住的词的概率。',
  'decoder-only':
    '只用解码器，12 层。左边的编码器变淡，表示去掉了；没有编码器可查，解码器里的交叉注意力也去掉了，每层只剩带掩码的自注意力和前馈网络。顶上输出下一个词的概率。',
};

/** 每座塔底下的两行字：输入叫什么，例句长什么样。 */
interface Io {
  readonly title: string;
  readonly words: string;
}

const PAPER_IO: { encoder: Io; decoder: Io } = {
  encoder: { title: '原文', words: 'I love eating apples' },
  decoder: { title: '译文，右移一位', words: '<s> 我 爱 吃 苹果' },
};

// 家族版用 3.1 节的例句（T5 论文表 3），只写开头几个词，避免超出图的宽度
const FAMILY_IO: Record<ModelFamily, { encoder: Io; decoder: Io }> = {
  'encoder-decoder': {
    encoder: { title: '输入', words: 'Thank you <X> me …' },
    decoder: { title: '输出，右移一位', words: '<s> <X> for inviting …' },
  },
  'encoder-only': {
    encoder: { title: '输入', words: 'Thank you [MASK] …' },
    decoder: { title: '', words: '' },
  },
  'decoder-only': {
    encoder: { title: '', words: '' },
    decoder: { title: '输入，右移一位', words: '<s> Thank you for …' },
  },
};

function Box({
  cx,
  y,
  h,
  name,
  note,
  thin = false,
}: {
  cx: number;
  y: number;
  h: number;
  name: string;
  note?: string;
  thin?: boolean;
}) {
  const nameY = note === undefined ? y + h / 2 + 5.5 : y + h / 2 - 2;
  return (
    <g>
      <rect
        className={thin ? 'lab-tf__norm' : 'lab-tf__box'}
        x={cx - BOX_W / 2}
        y={y}
        width={BOX_W}
        height={h}
        rx={6}
      />
      <text
        className={thin ? 'lab-tf__norm-text' : 'lab-tf__name'}
        x={cx}
        y={thin ? y + h / 2 + 5 : nameY}
        textAnchor="middle"
      >
        {name}
      </text>
      {note !== undefined && (
        <text className="lab-tf__note" x={cx} y={y + h / 2 + 16} textAnchor="middle">
          {note}
        </text>
      )}
    </g>
  );
}

/** 一个子层后面的“残差 + 层归一化”，画成一条矮的浅色框。 */
function AddNorm({ cx, y }: { cx: number; y: number }) {
  return <Box cx={cx} y={y} h={26} name="残差 + 层归一化" thin />;
}

/** 向上的箭头，从 y1 画到 y2（y2 < y1）。 */
function Up({ x, y1, y2 }: { x: number; y1: number; y2: number }) {
  return (
    <line className="lab-tf__line" x1={x} y1={y1} x2={x} y2={y2} markerEnd="url(#lab-tf-arrow)" />
  );
}

/** 一座塔：两个子层（编码器层，或去掉交叉注意力的解码器层），框住表示重复 layers 次。 */
function TwoSublayerTower({
  cx,
  name,
  layers,
  attention,
}: {
  cx: number;
  name: string;
  layers: number;
  attention: string;
}) {
  return (
    <g>
      <text className="lab-tf__repeat" x={cx - FRAME_W / 2} y={260}>
        {name} × {layers}
      </text>
      <rect
        className="lab-tf__frame"
        x={cx - FRAME_W / 2}
        y={268}
        width={FRAME_W}
        height={204}
        rx={8}
      />
      <AddNorm cx={cx} y={282} />
      <Up x={cx} y1={322} y2={308} />
      <Box cx={cx} y={322} h={36} name="前馈网络" />
      <Up x={cx} y1={372} y2={358} />
      <AddNorm cx={cx} y={372} />
      <Up x={cx} y1={412} y2={398} />
      <Box cx={cx} y={412} h={46} name={attention} note="多头" />
    </g>
  );
}

/** 原版的解码器：三个子层，中间是交叉注意力。 */
function FullDecoderTower({ layers }: { layers: number }) {
  return (
    <g>
      <text className="lab-tf__repeat" x={DX - FRAME_W / 2} y={155}>
        解码器 × {layers}
      </text>
      <rect
        className="lab-tf__frame"
        x={DX - FRAME_W / 2}
        y={162}
        width={FRAME_W}
        height={310}
        rx={8}
      />
      <Up x={DX} y1={174} y2={130} />
      <AddNorm cx={DX} y={174} />
      <Up x={DX} y1={214} y2={200} />
      <Box cx={DX} y={214} h={36} name="前馈网络" />
      <Up x={DX} y1={268} y2={250} />
      <AddNorm cx={DX} y={268} />
      <Up x={DX} y1={308} y2={294} />
      <Box cx={DX} y={308} h={46} name="交叉注意力" note="多头" />
      <Up x={DX} y1={372} y2={354} />
      <text className="lab-tf__qkv" x={DX + 8} y={367}>
        Q
      </text>
      <AddNorm cx={DX} y={372} />
      <Up x={DX} y1={412} y2={398} />
      <Box cx={DX} y={412} h={46} name="带掩码的自注意力" note="多头" />
    </g>
  );
}

/** 塔底的嵌入层和输入。被去掉的那座塔没有输入，只留变淡的嵌入层，整座塔一起变淡。 */
function Inputs({ cx, io }: { cx: number; io: Io }) {
  return (
    <g>
      <Up x={cx} y1={500} y2={458} />
      <Box cx={cx} y={500} h={34} name="嵌入 + 位置编码" />
      <Up x={cx} y1={568} y2={534} />
      {io.title !== '' && (
        <text className="lab-tf__note" x={cx} y={586} textAnchor="middle">
          {io.title}
        </text>
      )}
      {io.words !== '' && (
        <text className="lab-tf__io" x={cx} y={610} textAnchor="middle">
          {io.words}
        </text>
      )}
    </g>
  );
}

/** 一部分要不要变淡：变淡表示这个家族把它去掉了。 */
function Part({ faded, children }: { faded: boolean; children: ReactNode }) {
  return (
    <g className="lab-tf__part" data-faded={faded || undefined}>
      {children}
    </g>
  );
}

export interface TransformerOverviewFigureProps {
  /** 省略时画论文图 1（6 层，翻译的例子）；给出时画某个家族留下了哪些部分。 */
  family?: ModelFamily | undefined;
}

/**
 * 论文图 1 的重画：编码器、解码器和输出层。
 * 静态版由 TransformerOverview.astro 在构建期渲染；家族版由切换按钮驱动，去掉的部分变淡。
 */
export function TransformerOverviewFigure({ family }: TransformerOverviewFigureProps) {
  const layers = family === undefined ? 6 : 12;
  const io = family === undefined ? PAPER_IO : FAMILY_IO[family];
  const encoderGone = family === 'decoder-only';
  const decoderGone = family === 'encoder-only';
  const description = family === undefined ? PAPER_DESCRIPTION : FAMILY_DESCRIPTION[family];

  return (
    <svg className="lab-tf" viewBox="0 0 460 624" role="img" aria-label={description}>
      <defs>
        <marker
          id="lab-tf-arrow"
          viewBox="0 0 10 10"
          refX={9}
          refY={5}
          markerWidth={7}
          markerHeight={7}
          orient="auto-start-reverse"
        >
          <path className="lab-tf__head" d="M0 0L10 5L0 10z" />
        </marker>
      </defs>

      {/* 解码器顶上：线性层和 softmax */}
      <Part faded={decoderGone}>
        <text className="lab-tf__io" x={DX} y={16} textAnchor="middle">
          下一个词的概率
        </text>
        <Up x={DX} y1={36} y2={24} />
        <Box cx={DX} y={36} h={32} name="softmax" />
        <Up x={DX} y1={84} y2={68} />
        <Box cx={DX} y={84} h={46} name="线性层" note="和嵌入层共用矩阵" />
      </Part>

      {/* 解码器。只用解码器时，交叉注意力没有东西可查，整层只剩两个子层 */}
      <Part faded={decoderGone}>
        {family === 'decoder-only' ? (
          <>
            <Up x={DX} y1={282} y2={130} />
            <TwoSublayerTower cx={DX} name="解码器" layers={layers} attention="带掩码的自注意力" />
          </>
        ) : (
          <FullDecoderTower layers={layers} />
        )}
        <Inputs cx={DX} io={io.decoder} />
      </Part>

      {/* 编码器 */}
      <Part faded={encoderGone}>
        <TwoSublayerTower cx={EX} name="编码器" layers={layers} attention="自注意力" />
        <Inputs cx={EX} io={io.encoder} />
      </Part>

      {/* 编码器的输出绕到右边，作为键和值送进交叉注意力 */}
      {family !== 'decoder-only' && (
        <Part faded={decoderGone}>
          <path
            className="lab-tf__line"
            d={`M${EX} 282V240H${GAP_X}V331H${DX - BOX_W / 2}`}
            markerEnd="url(#lab-tf-arrow)"
          />
          <text className="lab-tf__note" x={GAP_X - 6} y={232} textAnchor="end">
            编码器的输出
          </text>
          <text className="lab-tf__qkv" x={GAP_X + 4} y={324}>
            K、V
          </text>
        </Part>
      )}

      {/* 只用编码器时，最后一层每个位置的向量直接接一个输出层，猜被遮住的词 */}
      {family === 'encoder-only' && (
        <g>
          <text className="lab-tf__io" x={EX} y={130} textAnchor="middle">
            被遮住的词的概率
          </text>
          <Up x={EX} y1={158} y2={138} />
          <Box cx={EX} y={158} h={46} name="线性层 + softmax" note="只看被遮住的位置" />
          <Up x={EX} y1={282} y2={204} />
        </g>
      )}
    </svg>
  );
}
