/**
 * 2018 年之后的三个家族：留下 Transformer 的哪一半。
 * 层数都取各家族代表模型的基础版：T5-base 编码器、解码器各 12 层（Raffel 等，2019，§3.1.1），
 * BERT-base 12 层（Devlin 等，2018，§3），GPT 12 层（OpenAI 公开的 finetune-transformer-lm 代码，n_layer = 12）。
 */
export type ModelFamily = 'encoder-decoder' | 'encoder-only' | 'decoder-only';

export interface FamilyInfo {
  readonly key: ModelFamily;
  /** 切换按钮上的字 */
  readonly label: string;
  /** 图下方的说明 */
  readonly readout: string;
}

export const FAMILIES: readonly FamilyInfo[] = [
  {
    key: 'encoder-decoder',
    label: '编码器加解码器',
    readout:
      '代表：T5（Google，2019）。两座塔都留着，和 2017 年的原版一样：编码器读输入，解码器一边写，一边用交叉注意力查编码器的输出。T5-base 的编码器和解码器各 12 层。',
  },
  {
    key: 'encoder-only',
    label: '只用编码器',
    readout:
      '代表：BERT（Google，2018）。只留下左边的编码器，自注意力不加掩码，每个词都看得见整句。它不一个词一个词地写，最后一层给每个位置一个向量；预训练时，用被遮住的那几个位置的向量去猜原来的词。BERT-base 有 12 层。',
  },
  {
    key: 'decoder-only',
    label: '只用解码器',
    readout:
      '代表：GPT（OpenAI，2018）。只留下右边的解码器。没有编码器可查，交叉注意力也一并去掉，每层只剩带掩码的自注意力和前馈网络，和编码器的层只差一个掩码。GPT 有 12 层。',
  },
];

export const isModelFamily = (key: string): key is ModelFamily =>
  FAMILIES.some((f) => f.key === key);
