import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { planReviewPending, submitPlanFeedback } from '../src/client/plan-pending.ts'

const planCarrier = (sessionId: string, key: string) => ({
  kind: 'plan-review' as const,
  key,
  sessionId,
  questions: [{
    id: 'plan-review',
    detail: '# Ship\n',
    options: [{ label: 'Approve' }, { label: 'Keep planning' }],
    intent: { kind: 'plan-review', approve: 'Approve' },
  }],
  answer: async () => {},
  dismiss: async () => {},
})

describe('原生计划卡', () => {
  it('只接受当前会话, 请求和问题全部匹配的计划', () => {
    const current = planCarrier('a', 'k1')
    const match = (pending: unknown) => planReviewPending(pending, 'a', 'k1', 'plan-review')
    assert.equal(match(current), current)
    assert.equal(match(undefined), undefined)
    assert.equal(match(planCarrier('b', 'k1')), undefined)
    assert.equal(match(planCarrier('a', 'k2')), undefined)
    assert.equal(planReviewPending(current, 'a', 'k1', 'other'), undefined)
  })

  for (const channel of ['rpc', 'waterfall']) {
    it(`${channel} 提交描述后按通道决定是否关闭`, async () => {
      const calls: unknown[] = []
      const pending = {
        ...planCarrier('a', 'k1'), snapshot: () => ({ channel }),
        async answer(value: unknown) { calls.push(value) },
        async dismiss() { calls.push('dismiss') },
      }
      await submitPlanFeedback(pending, 'id', 'decline', 'revise')
      assert.deepEqual(calls, [
        { answers: [{ id: 'id', selected: ['decline'], custom: 'revise' }] },
        ...channel === 'rpc' ? ['dismiss'] : [],
      ])
    })
  }
})
