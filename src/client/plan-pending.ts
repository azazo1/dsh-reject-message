import { keepPlanningAnswer, parsePlanReview, type PendingPlanReviewView } from './pending.ts'

/** 只接受这张卡所属会话当前仍在等待的同一份计划. */
export function planReviewPending(
  value: unknown,
  sessionId: string,
  requestKey: string,
  reviewId: string,
): PendingPlanReviewView | undefined {
  const review = parsePlanReview(value)
  if (review?.reviewId !== reviewId || review.pending.sessionId !== sessionId) return undefined
  return review.pending.key === requestKey ? review.pending : undefined
}

/** 原生 waterfall 自行撤卡, rpc 只有在答案被接受后才撤卡. */
export async function submitPlanFeedback(
  pending: PendingPlanReviewView, reviewId: string, declineLabel: string, message?: string,
): Promise<void> {
  const remote = pending.snapshot?.().channel === 'rpc'
  await pending.answer(keepPlanningAnswer(reviewId, declineLabel, message))
  if (remote) await pending.dismiss()
}
