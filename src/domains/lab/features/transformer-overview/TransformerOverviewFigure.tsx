import './TransformerOverviewFigure.css';

// 左塔是编码器，右塔是解码器，从下往上读，和论文图 1 的方向一致
const EX = 100;
const DX = 360;
const GAP_X = 230;
const BOX_W = 156;
const FRAME_W = 172;

const DESCRIPTION =
  'Transformer 的全貌，从下往上读。左边是编码器：原文查嵌入、加位置编码，经过 6 个编码器层，每层是自注意力和前馈网络，各带残差和层归一化。右边是解码器：右移一位的译文查嵌入、加位置编码，经过 6 个解码器层，每层是带掩码的自注意力、交叉注意力和前馈网络。编码器的输出作为键和值送进交叉注意力，查询来自解码器。解码器顶上是线性层和 softmax，输出下一个词的概率。';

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

/** 论文图 1 的重画：编码器、解码器和输出层。没有交互，由 TransformerOverview.astro 在构建期渲染。 */
export function TransformerOverviewFigure() {
  return (
    <svg className="lab-tf" viewBox="0 0 460 624" role="img" aria-label={DESCRIPTION}>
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
      <text className="lab-tf__io" x={DX} y={16} textAnchor="middle">
        下一个词的概率
      </text>
      <Up x={DX} y1={36} y2={24} />
      <Box cx={DX} y={36} h={32} name="softmax" />
      <Up x={DX} y1={84} y2={68} />
      <Box cx={DX} y={84} h={46} name="线性层" note="和嵌入层共用矩阵" />

      {/* 解码器：6 层，每层三个子层 */}
      <text className="lab-tf__repeat" x={DX - FRAME_W / 2} y={155}>
        解码器 × 6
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

      {/* 编码器：6 层，每层两个子层 */}
      <text className="lab-tf__repeat" x={EX - FRAME_W / 2} y={260}>
        编码器 × 6
      </text>
      <rect
        className="lab-tf__frame"
        x={EX - FRAME_W / 2}
        y={268}
        width={FRAME_W}
        height={204}
        rx={8}
      />
      <AddNorm cx={EX} y={282} />
      <Up x={EX} y1={322} y2={308} />
      <Box cx={EX} y={322} h={36} name="前馈网络" />
      <Up x={EX} y1={372} y2={358} />
      <AddNorm cx={EX} y={372} />
      <Up x={EX} y1={412} y2={398} />
      <Box cx={EX} y={412} h={46} name="自注意力" note="多头" />

      {/* 编码器的输出绕到右边，作为键和值送进交叉注意力 */}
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

      {/* 两边的输入 */}
      {[
        { cx: EX, title: '原文', words: 'I love eating apples' },
        { cx: DX, title: '译文，右移一位', words: '<s> 我 爱 吃 苹果' },
      ].map(({ cx, title, words }) => (
        <g key={title}>
          <Up x={cx} y1={500} y2={458} />
          <Box cx={cx} y={500} h={34} name="嵌入 + 位置编码" />
          <Up x={cx} y1={568} y2={534} />
          <text className="lab-tf__note" x={cx} y={586} textAnchor="middle">
            {title}
          </text>
          <text className="lab-tf__io" x={cx} y={610} textAnchor="middle">
            {words}
          </text>
        </g>
      ))}
    </svg>
  );
}
