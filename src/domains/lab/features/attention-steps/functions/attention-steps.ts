import { attentionSteps } from '../../../shared/math/scaled-attention';
import { W_K, W_Q, W_V, X } from '../../../shared/toy-sentence/toy-sentence';

/** 2.5 节正文用的那一组：2.4 节的“我爱吃苹果”，值矩阵取单位矩阵。 */
export const TOY_STEPS = attentionSteps(X, W_Q, W_K, W_V);
