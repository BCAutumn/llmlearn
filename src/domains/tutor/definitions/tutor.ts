/**
 * AI 导师领域的公开契约。其他领域（概念卡、小节页）只通过这里和导师协作：
 * 派发一个“请求提问”事件，导师的对话框接住它。互相不引用对方的内部实现。
 */

/** 读者想问的对象：一个概念，或者一整个小节。 */
export type TutorTopic =
  | {
      readonly kind: 'concept';
      readonly name: string;
      readonly en: string;
      readonly summary: string;
      /** 概念卡正文的纯文本（公式保留 LaTeX）。作为教材的权威定义交给 AI。 */
      readonly body: string;
    }
  | {
      readonly kind: 'section';
      readonly number: string;
      readonly title: string;
      readonly lede: string;
      readonly chapterTitle: string;
      /** 本节用到的概念名，帮助 AI 判断读者已经学到哪里。 */
      readonly concepts: readonly string[];
    };

export const LEARNER_BACKGROUNDS = [
  'student',
  'data',
  'evaluation',
  'product',
  'engineering',
  'other',
] as const;
export type LearnerBackground = (typeof LEARNER_BACKGROUNDS)[number];

export const LEARNER_BACKGROUND_LABELS: Record<LearnerBackground, string> = {
  student: '在校学生',
  data: '做数据（采集、清洗、标注）',
  evaluation: '做评测',
  product: '做产品或运营',
  engineering: '做工程开发',
  other: '其他',
};

export interface LearnerProfile {
  readonly background: LearnerBackground;
}

/** 请求打开导师对话框的 DOM 事件名与载荷。 */
export const ASK_TUTOR_EVENT = 'tutor:ask' as const;

export interface AskTutorDetail {
  readonly topic: TutorTopic;
}

// 让 document.addEventListener('tutor:ask', …) 拿到带类型的 detail，监听方不需要类型断言
declare global {
  interface DocumentEventMap {
    [ASK_TUTOR_EVENT]: CustomEvent<AskTutorDetail>;
  }
}

export function requestTutor(detail: AskTutorDetail): void {
  document.dispatchEvent(new CustomEvent<AskTutorDetail>(ASK_TUTOR_EVENT, { detail }));
}
