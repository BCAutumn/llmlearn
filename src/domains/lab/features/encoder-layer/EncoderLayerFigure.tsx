import './EncoderLayerFigure.css';

// 主干在 x = CX，从下往上读，和论文图 1 的方向一致；两条残差绕到右边的 RX
const CX = 190;
const RX = 330;
const BOX_W = 200;
const LEFT = CX - BOX_W / 2;
const PLUS_R = 11;

const DESCRIPTION =
  '一个编码器层，从下往上：输入 x 先进多头自注意力，输出和 x 相加，再做层归一化，得到 z；z 进前馈网络，输出和 z 相加，再做层归一化，得到这一层的输出。两条残差连接从子层旁边绕过去。整层叠 6 次，输入和输出都是 n × 512。';

function Box({ y, h, lines }: { y: number; h: number; lines: readonly string[] }) {
  const first = y + h / 2 - ((lines.length - 1) * 18) / 2 + 5;
  return (
    <g>
      <rect className="lab-enc__box" x={LEFT} y={y} width={BOX_W} height={h} rx={6} />
      {lines.map((line, i) => (
        <text
          key={line}
          className={i === 0 ? 'lab-enc__name' : 'lab-enc__note'}
          x={CX}
          y={first + i * 18}
          textAnchor="middle"
        >
          {line}
        </text>
      ))}
    </g>
  );
}

function Plus({ cy }: { cy: number }) {
  return (
    <g>
      <circle className="lab-enc__plus" cx={CX} cy={cy} r={PLUS_R} />
      <path className="lab-enc__line" d={`M${CX - 6} ${cy}H${CX + 6}M${CX} ${cy - 6}V${cy + 6}`} />
    </g>
  );
}

/** 绕过子层的残差：从分叉点向右，向上，再向左进 ⊕。 */
function Residual({ from, to, labelY }: { from: number; to: number; labelY: number }) {
  return (
    <g>
      <path
        className="lab-enc__residual"
        d={`M${CX} ${from}H${RX}V${to}H${CX + PLUS_R + 2}`}
        markerEnd="url(#lab-enc-arrow)"
      />
      <circle className="lab-enc__dot" cx={CX} cy={from} r={3.5} />
      <text className="lab-enc__note" x={RX + 8} y={labelY}>
        残差
      </text>
    </g>
  );
}

/** 向上的箭头，从 y1 画到 y2（y2 < y1）。 */
function Up({ y1, y2 }: { y1: number; y2: number }) {
  return (
    <line
      className="lab-enc__line"
      x1={CX}
      y1={y1}
      x2={CX}
      y2={y2}
      markerEnd="url(#lab-enc-arrow)"
    />
  );
}

/** 论文的一个编码器层。没有交互，由 EncoderLayer.astro 在构建期渲染成静态 SVG。 */
export function EncoderLayerFigure() {
  return (
    <svg className="lab-enc" viewBox="0 0 410 560" role="img" aria-label={DESCRIPTION}>
      <defs>
        <marker
          id="lab-enc-arrow"
          viewBox="0 0 10 10"
          refX={9}
          refY={5}
          markerWidth={7}
          markerHeight={7}
          orient="auto-start-reverse"
        >
          <path className="lab-enc__head" d="M0 0L10 5L0 10z" />
        </marker>
      </defs>

      <rect className="lab-enc__frame" x={60} y={78} width={300} height={432} rx={8} />
      <text className="lab-enc__repeat" x={368} y={98}>
        × 6
      </text>

      <text className="lab-enc__io" x={CX} y={26} textAnchor="middle">
        输出：n × 512，送入下一层
      </text>
      <Up y1={96} y2={36} />
      <Box y={96} h={36} lines={['层归一化']} />
      <Up y1={162 - PLUS_R} y2={133} />
      <Plus cy={162} />
      <Up y1={196} y2={162 + PLUS_R + 1} />
      <Box y={196} h={56} lines={['前馈网络', '每个词单独计算']} />
      <Up y1={300} y2={253} />
      <text className="lab-enc__var" x={CX - 10} y={283} textAnchor="end">
        z
      </text>
      <Residual from={278} to={162} labelY={224} />
      <Box y={300} h={36} lines={['层归一化']} />
      <Up y1={366 - PLUS_R} y2={337} />
      <Plus cy={366} />
      <Up y1={404} y2={366 + PLUS_R + 1} />
      <Box y={404} h={56} lines={['多头自注意力', '词与词交换信息']} />
      <Up y1={532} y2={461} />
      <text className="lab-enc__var" x={CX - 10} y={493} textAnchor="end">
        x
      </text>
      <Residual from={488} to={366} labelY={432} />
      <text className="lab-enc__io" x={CX} y={552} textAnchor="middle">
        输入 x：n × 512
      </text>
    </svg>
  );
}
