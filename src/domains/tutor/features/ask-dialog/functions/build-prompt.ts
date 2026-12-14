import {
  LEARNER_BACKGROUND_LABELS,
  type LearnerProfile,
  type TutorTopic,
} from '../../../definitions/tutor';

/**
 * 生成发给任意大模型的提问提示词。
 *
 * 设计要点：
 * 1. 教材的定义原文放在提示词里，并要求 AI 以它为准。这能减少 AI 自由发挥出的错误，
 *    也让 AI 的讲法和书里的符号、术语保持一致。
 * 2. 写明读者只有线性代数基础、没有深度学习和编程背景，避免 AI 一上来就写代码或堆术语。
 * 3. 提示词不依赖任何特定厂商的格式，复制到哪个 AI 都能用。
 */

export interface PromptInput {
  readonly bookTitle: string;
  readonly topic: TutorTopic;
  readonly question: string;
  readonly profile: LearnerProfile;
}

function topicBlock(topic: TutorTopic): string {
  if (topic.kind === 'concept') {
    return [
      `我正在学习的概念：${topic.name}（${topic.en}）`,
      '',
      '教材对它的解释（请以此为准，符号和说法尽量与之一致）：',
      `一句话：${topic.summary}`,
      topic.body,
    ].join('\n');
  }
  const concepts =
    topic.concepts.length > 0 ? `\n这一节用到的概念：${topic.concepts.join('、')}` : '';
  return [
    `我正在读：${topic.chapterTitle}，第 ${topic.number} 节「${topic.title}」`,
    `这一节的导语：${topic.lede}${concepts}`,
  ].join('\n');
}

export function buildTutorPrompt({ bookTitle, topic, question, profile }: PromptInput): string {
  const asked = question.trim();
  return [
    `你是一位耐心、严谨的老师，正在帮我读一本叫《${bookTitle}》的大语言模型入门教材。`,
    '',
    '关于我：',
    `- 背景：${LEARNER_BACKGROUND_LABELS[profile.background]}`,
    '- 数学：学过本科线性代数（向量、矩阵、矩阵乘法），没有深度学习基础，不会编程。',
    '',
    topicBlock(topic),
    '',
    asked === '' ? '请用另一种方式给我讲一遍。' : `我的问题：${asked}`,
    '',
    '回答要求：',
    '1. 先给直觉和一个具体的小例子（用小数字，能手算），再给公式；公式里的每个符号都要说明含义。',
    '2. 不要写代码，不要引入我没学过的术语；必须用到时先用一句话解释它。',
    '3. 如果教材的说法做了简化，请指出简化在哪里；如果你不确定，请直接说不确定。',
    '4. 结尾出一道能检验我是否真懂的小题，先不要给答案。',
  ].join('\n');
}
